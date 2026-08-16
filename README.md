# Images at the edge

A deliberately small demo of what Cloudinary can do with image manipulation at the edge using AI ( no ML pipeline, no infrastructure to run).

Three capabilities, one tab each:

| # | Capability | Status |
|---|---|---|
| 1 | Remove backgrounds automatically with AI | ready |
| 2 | Compress images without losing quality | ready |
| 3 | Generate social / Open Graph images automatically | ready |

## Run it

```bash
npm install
cp .env.example .env   # then paste in your three Cloudinary values
npm start
```

Open <http://localhost:3000>. Drop in a photo, or click one of the sample
images if you do not have one handy.

## Where the interesting code is

**[`transformations/background-removal.js`](transformations/background-removal.js)**
**[`transformations/compression.js`](transformations/compression.js)**
**[`transformations/social-images.js`](transformations/social-images.js)**

The rest of the repo is scaffolding to look at the results:

```
server.js                  node:http, no framework; also measures file sizes
lib/cloudinary.js          reads .env, configures both SDKs
transformations/           the code the videos are about
public/                    the three-tab UI
```

## Dependencies

Two, both from Cloudinary:

- `cloudinary`: the server SDK. Signs uploads. Needs your API secret.
- `@cloudinary/url-gen`: builds delivery URLs. Only ever needs the cloud name.

As you can see, this is simple and perfect, there is no need for a framework, no upload middleware, no build step. CLAUDINARY IS AWESOME! 


