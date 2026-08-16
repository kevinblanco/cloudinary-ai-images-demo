import { cloudinary } from "../lib/cloudinary.js";

const TEMPLATE = "samples/canvas";
const BRAND_INK = "#0D1E32"; // the card ground
const BRAND_SKY = "#0095FF"; // the accent


export function uploadListingPhoto(file, publicId) {
  return cloudinary.uploader.upload(file, {
    public_id: publicId,
    eager: [{ effect: "background_removal" }],
    eager_async: true,
  });
}

/* Calculates the height of the title block based on its content and formatting. */
function titleBlockHeight(title, type) {
  const charsPerLine = Math.max(8, Math.round(type.wrap / (type.title * 0.52)));
  const lines = Math.max(1, Math.ceil(title.length / charsPerLine));
  return lines * Math.round(type.title * 1.15);
}

/* ── 2 ─── The listing card ──────────────────────────────────────────────────
 * The same template with the product composited in */

export function listingCard({ title, price, eyebrow, product }, format) {
  
  const f = SOCIAL_FORMATS[format];
  const eyebrowY = f.type.titleY + titleBlockHeight(title, f.type) + f.type.gap;

  return cloudinary.url(TEMPLATE, {
    transformation: [

      // The template, cropped to this platform's shape.
      { crop: "fill", width: f.width, height: f.height, gravity: "auto" },
      { effect: "colorize:78", color: BRAND_INK },

      // The product, cut out of whatever photo it was shot in.
      { overlay: product.replace(/\//g, ":") },
      { effect: "background_removal" },
      { effect: "dropshadow:azimuth_215;elevation_40;spread_25" },
      { effect: "trim" },
      { crop: "fit", width: f.product.width, height: f.product.height },
      { flags: "layer_apply", gravity: f.product.gravity, y: f.product.y },

      {
        overlay: { font_family: "Roboto", font_size: f.type.eyebrow, font_weight: "bold", text: eyebrow },
        color: BRAND_SKY,
      },
      { flags: "layer_apply", gravity: "south_west", x: f.type.x, y: eyebrowY },
      {
        overlay: { font_family: "Roboto", font_size: f.type.title, font_weight: "bold", text: title },
        color: "white",
        width: f.type.wrap,
        crop: "fit",
      },
      { flags: "layer_apply", gravity: "south_west", x: f.type.x, y: f.type.titleY },

      {
        overlay: { font_family: "Roboto", font_size: f.type.price, font_weight: "bold", text: price },
        color: "white",
      },
      { flags: "layer_apply", gravity: "south_west", x: f.type.x, y: f.type.priceY },
      { quality: "auto", fetch_format: "auto" },
    ],
  });
}

/* ── 3 ─── Every platform, from the one template ─────────────────────────── */

export const SOCIAL_FORMATS = {
  openGraph: {
    label: "Open Graph",
    note: "1200×630 — link previews in Slack, iMessage, X, LinkedIn.",
    width: 1200,
    height: 630,
    product: { width: 520, height: 430, gravity: "east", y: 0 },
    type: { x: 72, wrap: 560, eyebrow: 26, title: 58, price: 42, titleY: 200, priceY: 110, gap: 26 },
  },
  instagramPost: {
    label: "Instagram post",
    note: "1080×1080 — the square feed.",
    width: 1080,
    height: 1080,
    product: { width: 790, height: 500, gravity: "north", y: 130 },
    type: { x: 80, wrap: 880, eyebrow: 30, title: 76, price: 52, titleY: 225, priceY: 120, gap: 30 },
  },
  instagramStory: {
    label: "Instagram story",
    note: "1080×1920 — full screen, vertical.",
    width: 1080,
    height: 1920,
    product: { width: 880, height: 720, gravity: "north", y: 300 },
    type: { x: 84, wrap: 900, eyebrow: 36, title: 96, price: 64, titleY: 370, priceY: 240, gap: 36 },
  },
  pinterestPin: {
    label: "Pinterest pin",
    note: "1000×1500 — the 2:3 pin.",
    width: 1000,
    height: 1500,
    product: { width: 800, height: 600, gravity: "north", y: 190 },
    type: { x: 74, wrap: 840, eyebrow: 32, title: 82, price: 56, titleY: 300, priceY: 180, gap: 32 },
  },
};

export function everyFormat(listing) {
  return Object.entries(SOCIAL_FORMATS).map(([platform, format]) => ({
    platform,
    label: format.label,
    note: format.note,
    width: format.width,
    height: format.height,
    url: listingCard(listing, platform),
  }));
}




/* ────────────────────────────────────────────────────────────────────────────
 * Helper function, what the browser renders.
 * ──────────────────────────────────────────────────────────────────────────── */

export function buildCards(listing) {
  return everyFormat(listing).map((card) => ({
    label: card.label,
    note: card.note,
    url: card.url,
    ratio: card.width / card.height,
    code: `listingCard(listing, "${card.platform}")`,
  }));
}
