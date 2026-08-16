import { cloudinary, cld } from "../lib/cloudinary.js";

import { Transformation } from "@cloudinary/url-gen";
import { backgroundRemoval, dropShadow, sepia } from "@cloudinary/url-gen/actions/effect";
import { fit, fill } from "@cloudinary/url-gen/actions/resize";
import { source } from "@cloudinary/url-gen/actions/underlay";
import { image } from "@cloudinary/url-gen/qualifiers/source";

/* ── 1 ─── One parameter ───────────────────────────────*/

export function cutout(publicId) {
  return cld
    .image(publicId)
    .effect(backgroundRemoval())
    .format("png") // PNG carries the transparency
    .toURL();
}

/* ── 2 ─── The same thing, for the whole catalog ──────────────────────────────
 * `eager` builds the cutout at upload time instead of on first view, so the
 * very first shopper gets a warm cache. `eager_async` means the upload call
 * returns immediately and the work happens in the background.
 *
 */

export function uploadProductImage(file, publicId) {
  return cloudinary.uploader.upload(file, {
    public_id: publicId,
    eager: [{ effect: "background_removal" }],
    eager_async: true,
  });
}

/* ── 3 ─── Effects stack ──────────────────────────────────────────────────────
 * No background at all + a filter and a shadow, chained in the
 * order they should apply. The result is still a transparent PNG, so it drops
 * onto whatever your page already has behind it.
 */

export function vintageCutout(publicId) {
  return cld
    .image(publicId)
    .effect(backgroundRemoval())
    .effect(sepia())
    .effect(dropShadow().azimuth(215).elevation(45).spread(40))
    .format("png")
    .toURL();
}

/* ── 4 ─── Cut out and composited, in one URL ─────────────────────────────────
 * An underlay is a layer that goes *behind* the image.
 *
 * `samples/canvas` ships with every Cloudinary account. 
 *
 * `fit` bounds both sides instead of just the width, so a portrait photo off a
 * phone lands inside the backdrop instead of running past it. */

const backdrop = () =>
  source(
    image("samples/canvas").transformation(
      new Transformation().resize(fill().width(1200).height(900))
    )
  );

export function onBackdrop(publicId) {
  return cld
    .image(publicId)
    .effect(backgroundRemoval())
    .resize(fit().width(1000).height(760))
    .underlay(backdrop())
    .format("png")
    .toURL();
}

/* ── 5 ─── a studio shot sample ──────────────────────────────────────────────────
 * A cutout pasted on a background looks pasted on a background.
 *
 * Effects apply to the product, not to the backdrop — the backdrop is
 * composited in afterwards, so the shadow falls across it. */

export function studioShot(publicId) {
  return cld
    .image(publicId)
    .effect(backgroundRemoval())
    .effect(dropShadow().azimuth(215).elevation(45).spread(40))
    .resize(fit().width(1000).height(760))
    .underlay(backdrop())
    .format("png")
    .toURL();
}




export function buildVariants(publicId) {
  return [
    {
      label: "Original",
      note: "Straight off the phone. Untouched.",
      url: cld.image(publicId).toURL(),
      code: "cld.image(id).toURL()",
    },
    {
      label: "Cutout",
      note: "One effect. Transparent PNG.",
      url: cutout(publicId),
      code: ".effect(backgroundRemoval())\n.format('png')",
    },
    {
      label: "Filter and shadow",
      note: "Effects stacked. Still transparent — no backdrop.",
      url: vintageCutout(publicId),
      code: ".effect(backgroundRemoval())\n.effect(sepia())\n.effect(dropShadow().azimuth(215)\n  .elevation(45).spread(40))",
    },
    {
      label: "On a backdrop",
      note: "Removed, resized, composited — one URL.",
      url: onBackdrop(publicId),
      code: ".effect(backgroundRemoval())\n.resize(fit().width(1000).height(760))\n.underlay(backdrop())",
    },
    {
      label: "Studio shot",
      note: "Add a light source and it reads as photographed.",
      url: studioShot(publicId),
      code: ".effect(backgroundRemoval())\n.effect(dropShadow().azimuth(215)\n  .elevation(45).spread(40))\n.resize(fit().width(1000).height(760))\n.underlay(backdrop())",
    },
  ];
}
