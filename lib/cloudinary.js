// Credentials come from .env — never from a source file.
// See .env.example for the three values you need.

import { v2 as cloudinary } from "cloudinary";
import { Cloudinary } from "@cloudinary/url-gen";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloudName || !apiKey || !apiSecret) {
  console.error("\n  Missing Cloudinary credentials.\n  Run:  cp .env.example .env   then fill in your keys.\n");
  process.exit(1);
}

// The server SDK — signs uploads and admin calls. Needs the secret.
cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret,
  secure: true,
  analytics: false, // keeps the ?_a= tracking parameter off the URLs on screen
});

// The URL builder — turns a chain of actions into a delivery URL.
// Public by nature: it only ever needs the cloud name.
const cld = new Cloudinary({
  cloud: { cloudName },
  url: { secure: true, analytics: false },
});

export { cloudinary, cld };
