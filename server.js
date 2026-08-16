/* A deliberately small Node server: node:http, no framework, no upload
 * middleware. The browser POSTs the raw file bytes, so there is no multipart
 * parsing to do. All the interesting code lives in transformations/. */

import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

import {
  uploadProductImage,
  buildVariants,
} from "./transformations/background-removal.js";

import {
  uploadProductImage as uploadForCompression,
  buildVariants as buildCompressionVariants,
  buildQualityLadder,
} from "./transformations/compression.js";

import {
  uploadListingPhoto,
  buildCards,
} from "./transformations/social-images.js";

const PUBLIC_DIR = fileURLToPath(new URL("./public", import.meta.url));
const PORT = process.env.PORT || 3000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

// Collect the raw request body. The browser sends the file bytes as-is.
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        reject(new Error("File is larger than 10 MB."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

/* ── Measuring ────────────────────────────────────────────────────────────────
 * f_auto negotiates on the request's Accept header, so we have to ask the way a
 * browser asks or the numbers would be for a format nobody is served. This is
 * the header Chrome sends.
 *
 * A brand new derived image answers 423 while Cloudinary renders it, so retry
 * until it lands. Every measurement after that is a cache hit. */

const BROWSER_ACCEPT = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

async function measure(url, attempt = 0) {
  try {
    const res = await fetch(url, {
      headers: { accept: BROWSER_ACCEPT },
      signal: AbortSignal.timeout(20000),
    });
    if (res.status === 423 && attempt < 12) {
      await new Promise((r) => setTimeout(r, 2000));
      return measure(url, attempt + 1);
    }
    if (!res.ok) return { bytes: null, format: null };
    // Read the body rather than trusting content-length — it is always present
    // here, but this way the number is the number of bytes that actually moved.
    const bytes = (await res.arrayBuffer()).byteLength;
    return { bytes, format: (res.headers.get("content-type") || "").replace("image/", "") };
  } catch {
    return { bytes: null, format: null };
  }
}

// Measure a list of variants in parallel and work out what each one saved
// against the baseline — the entry flagged `baseline`, or the first one.
async function withSizes(variants) {
  const measured = await Promise.all(
    variants.map(async (v) => ({ ...v, ...(await measure(v.url)) }))
  );
  const baseline = measured.find((v) => v.baseline) || measured[0];
  return measured.map((v) => ({
    ...v,
    savedPct:
      v === baseline || !v.bytes || !baseline.bytes
        ? null
        : Math.round((1 - v.bytes / baseline.bytes) * 100),
  }));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  /* ── Video 1 — background removal ──────────────────────────────────────── */

  /* POST /api/background-removal/upload — raw image bytes in, variant URLs out. */
  if (req.method === "POST" && url.pathname === "/api/background-removal/upload") {
    try {
      const bytes = await readBody(req);
      if (!bytes.length) return json(res, 400, { error: "No file received." });

      const contentType = req.headers["content-type"] || "image/jpeg";
      const dataUri = `data:${contentType};base64,${bytes.toString("base64")}`;

      // This is EXAMPLE 2 — the same call the catalog loop makes.
      const uploaded = await uploadProductImage(dataUri, `demo/${randomUUID()}`);

      return json(res, 200, {
        publicId: uploaded.public_id,
        variants: buildVariants(uploaded.public_id),
      });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message || "Upload failed." });
    }
  }

  /* GET /api/background-removal/variants?publicId=… — the same grid for an
   * existing asset, so the demo works without uploading anything. */
  if (req.method === "GET" && url.pathname === "/api/background-removal/variants") {
    const publicId = url.searchParams.get("publicId");
    if (!publicId) return json(res, 400, { error: "publicId is required." });
    return json(res, 200, { publicId, variants: buildVariants(publicId) });
  }

  /* GET /api/social/cards?title=&price=&eyebrow=&product= */
  if (req.method === "GET" && url.pathname === "/api/social/cards") {
    const listing = {
      title: url.searchParams.get("title") || "Untitled listing",
      price: url.searchParams.get("price") || "",
      eyebrow: url.searchParams.get("eyebrow") || "",
      product: url.searchParams.get("product") || "samples/shoe",
    };
    return json(res, 200, { listing, cards: buildCards(listing) });
  }

  /* POST /api/social/upload?title=… — upload a product photo, then build the
   * set of cards around it. */
  if (req.method === "POST" && url.pathname === "/api/social/upload") {
    try {
      const bytes = await readBody(req);
      if (!bytes.length) return json(res, 400, { error: "No file received." });

      const contentType = req.headers["content-type"] || "image/jpeg";
      const dataUri = `data:${contentType};base64,${bytes.toString("base64")}`;
      const uploaded = await uploadListingPhoto(dataUri, `demo/${randomUUID()}`);

      const listing = {
        title: url.searchParams.get("title") || "Untitled listing",
        price: url.searchParams.get("price") || "",
        eyebrow: url.searchParams.get("eyebrow") || "",
        product: uploaded.public_id,
      };
      return json(res, 200, { listing, cards: buildCards(listing) });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message || "Upload failed." });
    }
  }


  /* POST /api/compression/upload */
  if (req.method === "POST" && url.pathname === "/api/compression/upload") {
    try {
      const bytes = await readBody(req);
      if (!bytes.length) return json(res, 400, { error: "No file received." });

      const contentType = req.headers["content-type"] || "image/jpeg";
      const dataUri = `data:${contentType};base64,${bytes.toString("base64")}`;
      const uploaded = await uploadForCompression(dataUri, `demo/${randomUUID()}`);

      const publicId = uploaded.public_id;
      const [variants, ladder] = await Promise.all([
        withSizes(buildCompressionVariants(publicId)),
        withSizes(buildQualityLadder(publicId)),
      ]);
      return json(res, 200, { publicId, variants, ladder });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message || "Upload failed." });
    }
  }

  /* GET /api/compression/variants?publicId=… — measured sizes for one asset. */
  if (req.method === "GET" && url.pathname === "/api/compression/variants") {
    const publicId = url.searchParams.get("publicId");
    if (!publicId) return json(res, 400, { error: "publicId is required." });
    try {
      const [variants, ladder] = await Promise.all([
        withSizes(buildCompressionVariants(publicId)),
        withSizes(buildQualityLadder(publicId)),
      ]);
      return json(res, 200, { publicId, variants, ladder });
    } catch (err) {
      console.error(err);
      return json(res, 500, { error: err.message || "Could not measure." });
    }
  }

  /* Static files. */
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = join(PUBLIC_DIR, normalize(pathname));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const file = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(file);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

server.listen(PORT, () => {
  console.log(`\n  Images at the edge — running at http://localhost:${PORT}\n`);
});
