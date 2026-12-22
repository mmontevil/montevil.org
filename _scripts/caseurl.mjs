
import fs from "node:fs";
import path from "node:path";

const DIST = "_site";
const map = {};

// Build lowercase URL → canonical URL mapping
for (const file of fs.readdirSync(DIST, { recursive: true })) {
  const fullPath = path.join(DIST, file);

  if (fs.statSync(fullPath).isDirectory()) continue;

  const url = "/" + file.split(path.sep).join("/");
  const real = url.replace(/\/index\.html$/, "/");
  const key = real.toLowerCase().replace(/(.)\/$/, "$1");

  map[key] = real;
}

// Write URL map
fs.writeFileSync(
  path.join(DIST, "case-map.json"),
  JSON.stringify(map)
);

// Redirect script
const script = `<script>
fetch("/case-map.json")
  .then(r => r.json())
  .then(map => {
    const here = decodeURI(location.pathname);
    const key = here.toLowerCase().replace(/(.)\\/$/, "$1");
    const real = map[key];

    if (real && real !== here) {
      location.replace(encodeURI(real) + location.search + location.hash);
    }
  })
  .catch(() => {});
</script>`;

// Inject into root 404.html only
const page = path.join(DIST, "404.html");

let html = fs.existsSync(page)
  ? fs.readFileSync(page, "utf8")
  : '<!doctype html><meta charset="utf-8"><title>Page not found</title><p>Page not found.</p>';

if (!html.includes("/case-map.json")) {
  html = html.includes("</body>")
    ? html.replace("</body>", script + "</body>")
    : html + script;
}

fs.writeFileSync(page, html);

console.log("Case-insensitive URL redirects generated.");
