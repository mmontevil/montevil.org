#!/usr/bin/env node
// serve-site.mjs — serve the production build (_site) locally, e.g. after
// `npm run start2`, to test what production actually does (image lightbox,
// service worker, transforms). Dev `npm start` skips the production-only
// transforms, so some features are invisible there.
//   node _scripts/serve-site.mjs [port]     (default 8080, same as links:internal)
import http from "http";
import fs from "fs";
import path from "path";

const ROOT = "_site";
const PORT = Number(process.argv[2]) || 8080;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".bib": "application/x-bibtex; charset=utf-8",
  ".map": "application/json",
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (urlPath.endsWith("/")) urlPath += "index.html";
  let file = path.join(ROOT, urlPath);
  if (!file.startsWith(ROOT)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  if (!fs.existsSync(file) && fs.existsSync(file + ".html"))
    file += ".html";
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, "404.html"); // SPA-style fallback to the 404 page
    res.writeHead(404, { "content-type": MIME[".html"] });
  } else {
    res.writeHead(200, {
      "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
    });
  }
  fs.createReadStream(file).pipe(res);
});

server.listen(PORT, () => {
  console.log(`serving ${ROOT}/ at http://localhost:${PORT}/ (Ctrl+C to stop)`);
});
