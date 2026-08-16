/* Browser side. Sends the raw file bytes to the server — no FormData, no
   multipart, nothing to parse on the other end. */

const $ = (sel) => document.querySelector(sel);

/* ── Tabs ─────────────────────────────────────────────────────────────────── */

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("is-active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("is-active"));
    tab.classList.add("is-active");
    $(`#${tab.dataset.tab}`).classList.add("is-active");
  });
});

/* ── Shared helpers ───────────────────────────────────────────────────────── */

const setStatus = (el, text, isError = false) => {
  el.hidden = !text;
  el.textContent = text || "";
  el.classList.toggle("is-error", isError);
};

const kb = (bytes) =>
  bytes == null
    ? "—"
    : bytes >= 1024 * 1024
      ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
      : `${Math.round(bytes / 1024)} KB`;

// Split the URL so the transformation segment can be highlighted on its own
// line, the way the brand guide asks for URL boxes.
function urlBox(url) {
  const [base, rest] = url.split("/image/upload/");
  if (!rest) return `<div class="urlbox">${url}</div>`;
  // Everything before the vNNN version segment is transformation; the rest is
  // the asset itself (which can contain slashes of its own).
  const match = rest.match(/^(.*?)(v\d+\/.+)$/);
  const transform = match ? match[1] : "";
  const asset = match ? match[2] : rest;
  return `<div class="urlbox">${base}/image/upload/<span class="t">${transform}</span>${asset}</div>`;
}

function statsRow(v) {
  if (v.bytes === undefined) return "";
  const saved =
    v.savedPct == null
      ? ""
      : `<span class="badge ${v.savedPct < 0 ? "is-worse" : ""}">${
          v.savedPct < 0 ? "+" : "−"
        }${Math.abs(v.savedPct)}%</span>`;
  const fmt = v.format ? `<span class="fmt">${v.format}</span>` : "";
  return `<div class="stats"><span class="kb">${kb(v.bytes)}</span>${saved}${fmt}</div>`;
}

// `alpha` draws the checkerboard behind the image — only worth doing where
// transparency is actually the thing being shown.
function renderCards(container, variants, { alpha = false } = {}) {
  container.innerHTML = variants
    .map(
      (v) => `
      <article class="card">
        <div class="card-head">
          <h3>${v.label}</h3>
          <p>${v.note}</p>
        </div>
        <div class="shot${alpha ? " is-alpha" : ""}" data-url="${v.url}">
          <div class="pending">Rendering at the edge…</div>
        </div>
        ${statsRow(v)}
        <pre class="snippet">${v.code}</pre>
        ${urlBox(v.url)}
      </article>`
    )
    .join("");

  container.querySelectorAll(".shot").forEach((shot) => loadShot(shot));
}

/* The first request for a new transformation can return 423 while Cloudinary
   renders it. Retry until it lands, then it is cached from there on. */
function loadShot(shot, attempt = 0) {
  const img = new Image();
  img.src = attempt === 0 ? shot.dataset.url : `${shot.dataset.url}?retry=${attempt}`;

  img.onload = () => {
    shot.innerHTML = "";
    shot.appendChild(img);
  };

  img.onerror = () => {
    const pending = shot.querySelector(".pending");
    if (attempt >= 25) {
      if (pending) pending.textContent = "Could not render this one.";
      return;
    }
    if (pending && attempt > 1) pending.textContent = "Still rendering…";
    setTimeout(() => loadShot(shot, attempt + 1), 2000);
  };
}

/* Wire a dropzone up to a handler. Both tabs use the same interaction. */
function wireDropzone({ zone, input, browse, onFile, sampleAttr, onSample }) {
  browse.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    if (input.files[0]) onFile(input.files[0]);
  });

  ["dragenter", "dragover"].forEach((evt) =>
    zone.addEventListener(evt, (e) => {
      e.preventDefault();
      zone.classList.add("is-over");
    })
  );
  ["dragleave", "drop"].forEach((evt) =>
    zone.addEventListener(evt, (e) => {
      e.preventDefault();
      zone.classList.remove("is-over");
    })
  );
  zone.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  });

  document.querySelectorAll(`[${sampleAttr}]`).forEach((btn) => {
    btn.addEventListener("click", () => onSample(btn.getAttribute(sampleAttr)));
  });
}

const postFile = (endpoint, file) =>
  fetch(endpoint, {
    method: "POST",
    headers: { "content-type": file.type },
    body: file, // the raw bytes, nothing wrapped around them
  }).then(async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  });

const getJson = (url) =>
  fetch(url).then(async (res) => {
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  });

/* ── Video 1 — background removal ─────────────────────────────────────────── */

const status1 = $("#status");
const grid1 = $("#grid");

wireDropzone({
  zone: $("#dropzone"),
  input: $("#file"),
  browse: $("#browse"),
  sampleAttr: "data-sample",
  onFile: async (file) => {
    if (!file.type.startsWith("image/")) return setStatus(status1, "That is not an image.", true);
    grid1.innerHTML = "";
    setStatus(status1, "Uploading…");
    try {
      const data = await postFile("/api/background-removal/upload", file);
      setStatus(status1, `Uploaded as ${data.publicId} — building the transformations.`);
      renderCards(grid1, data.variants, { alpha: true });
    } catch (err) {
      setStatus(status1, err.message || "Upload failed.", true);
    }
  },
  onSample: async (publicId) => {
    grid1.innerHTML = "";
    setStatus(status1, "Building the transformations…");
    try {
      const data = await getJson(
        `/api/background-removal/variants?publicId=${encodeURIComponent(publicId)}`
      );
      setStatus(status1, `Using ${publicId} — building the transformations.`);
      renderCards(grid1, data.variants, { alpha: true });
    } catch (err) {
      setStatus(status1, err.message || "Something went wrong.", true);
    }
  },
});

/* ── Video 3 — social images ──────────────────────────────────────────────── */

const status3 = $("#status3");
const grid3 = $("#grid3");
let currentProduct = "samples/shoe";

const listingQuery = () =>
  new URLSearchParams({
    title: $("#s-title").value,
    price: $("#s-price").value,
    eyebrow: $("#s-eyebrow").value,
    product: currentProduct,
  });

async function generateCards() {
  setStatus(status3, "Compositing the set…");
  try {
    const data = await getJson(`/api/social/cards?${listingQuery()}`);
    setStatus(status3, "One template, one listing, four platforms.");
    renderCards(grid3, data.cards);
  } catch (err) {
    setStatus(status3, err.message || "Something went wrong.", true);
  }
}

$("#s-generate").addEventListener("click", generateCards);

// Enter anywhere in the form regenerates, so the demo can be driven by typing.
document.querySelectorAll(".composer input[type=text]").forEach((input) => {
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") generateCards();
  });
});

document.querySelectorAll("[data-product]").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentProduct = btn.dataset.product;
    document
      .querySelectorAll("[data-product]")
      .forEach((b) => b.classList.toggle("is-picked", b === btn));
    generateCards();
  });
});

$("#s-upload-trigger").addEventListener("click", () => $("#s-file").click());
$("#s-file").addEventListener("change", async () => {
  const file = $("#s-file").files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) return setStatus(status3, "That is not an image.", true);
  setStatus(status3, "Uploading, then compositing the set…");
  try {
    const data = await postFile(`/api/social/upload?${listingQuery()}`, file);
    currentProduct = data.listing.product;
    document.querySelectorAll("[data-product]").forEach((b) => b.classList.remove("is-picked"));
    setStatus(status3, "Using your photo — cut out and composited onto every format.");
    renderCards(grid3, data.cards);
  } catch (err) {
    setStatus(status3, err.message || "Upload failed.", true);
  }
});

/* ── Video 2 — compression ────────────────────────────────────────────────── */

const status2 = $("#status2");
const grid2 = $("#grid2");
const ladder2 = $("#ladder2");

const showCompression = (data) => {
  renderCards(grid2, data.variants);
  renderCards(ladder2, data.ladder);
};

wireDropzone({
  zone: $("#dropzone2"),
  input: $("#file2"),
  browse: $("#browse2"),
  sampleAttr: "data-sample2",
  onFile: async (file) => {
    if (!file.type.startsWith("image/")) return setStatus(status2, "That is not an image.", true);
    grid2.innerHTML = "";
    ladder2.innerHTML = "";
    setStatus(status2, "Uploading, then measuring every variant…");
    try {
      const data = await postFile("/api/compression/upload", file);
      setStatus(status2, `Uploaded as ${data.publicId}. Sizes below are measured, not estimated.`);
      showCompression(data);
    } catch (err) {
      setStatus(status2, err.message || "Upload failed.", true);
    }
  },
  onSample: async (publicId) => {
    grid2.innerHTML = "";
    ladder2.innerHTML = "";
    setStatus(status2, "Measuring every variant — this takes a moment the first time…");
    try {
      const data = await getJson(
        `/api/compression/variants?publicId=${encodeURIComponent(publicId)}`
      );
      setStatus(status2, `Using ${publicId}. Sizes below are measured, not estimated.`);
      showCompression(data);
    } catch (err) {
      setStatus(status2, err.message || "Something went wrong.", true);
    }
  },
});
