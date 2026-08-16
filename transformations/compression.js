import { cloudinary, cld } from "../lib/cloudinary.js";

import { scale } from "@cloudinary/url-gen/actions/resize";
import { quality, format } from "@cloudinary/url-gen/actions/delivery";

const DISPLAY_WIDTH = 1200;


export function uploadProductImage(file, publicId) {
  return cloudinary.uploader.upload(file, {
    public_id: publicId,
    eager: [{ width: DISPLAY_WIDTH, crop: "scale", quality: "auto", fetch_format: "auto" }],
    eager_async: true,
  });
}

/* ── 1 ─── q_auto and f_auto ──────────────────────────────────────────────────────────
 * `q_auto` picks the quality. `f_auto` picks the format  */

export function optimized(publicId) {
  return cld
    .image(publicId)
    .delivery(quality("auto"))
    .delivery(format("auto"))
    .toURL();
}

/* ── 2 ─── Send the size you actually display ─────────────────────────────────. */

export function sizedForDisplay(publicId, width = DISPLAY_WIDTH) {
  return cld
    .image(publicId)
    .resize(scale().width(width))
    .delivery(quality("auto"))
    .delivery(format("auto"))
    .toURL();
}

/* ── 3 ─── q_auto four settings demo ───────────────────────────────────
 *     q_auto:best · q_auto:good · q_auto:eco · q_auto:low  */

export function atQuality(publicId, level, width = DISPLAY_WIDTH) {
  return cld
    .image(publicId)
    .resize(scale().width(width))
    .delivery(quality(`auto:${level}`))
    .delivery(format("auto"))
    .toURL();
}


/* ── 4 ─── When transparency matters ──────────────────────────────────────────
 * `f_auto` will not throw your alpha channel away — for a cutout it lands on
 * WebP, which keeps transparency and is dramatically smaller than the PNG.
 */

export function asFormat(publicId, fmt, width = DISPLAY_WIDTH) {
  return cld
    .image(publicId)
    .resize(scale().width(width))
    .delivery(quality("auto"))
    .delivery(format(fmt))
    .toURL();
}





export function buildVariants(publicId) {
  return [
    {
      label: "Original",
      note: "The file exactly as uploaded. This is the baseline.",
      url: cld.image(publicId).toURL(),
      code: "cld.image(id).toURL()",
      baseline: true,
    },
    {
      label: "q_auto + f_auto",
      note: "Two words. Same pixels on screen.",
      url: optimized(publicId),
      code: ".delivery(quality('auto'))\n.delivery(format('auto'))",
    },
    {
      label: "+ sized for display",
      note: `Resized to ${DISPLAY_WIDTH}px first — usually the biggest win.`,
      url: sizedForDisplay(publicId),
      code: `.resize(scale().width(${DISPLAY_WIDTH}))\n.delivery(quality('auto'))\n.delivery(format('auto'))`,
    },
  ];
}

export function buildQualityLadder(publicId) {
  const notes = {
    best: "A hero image, where quality carries the page.",
    good: "The default. Right most of the time.",
    eco: "Lists and cards, seen at a glance.",
    low: "Thumbnails nobody will ever zoom into.",
  };
  return ["best", "good", "eco", "low"].map((level) => ({
    label: `q_auto:${level}`,
    note: notes[level],
    url: atQuality(publicId, level),
    code: `.delivery(quality('auto:${level}'))`,
  }));
}

