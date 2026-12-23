import { LinkChecker } from "linkinator";
import chalk from "chalk";

const BASE_URL = "http://localhost:8080/";
const SKIP = ["webmention", "researchgate\\.net", "cloudinary\\.com"];
const LOGGER_MAP = {
  OK: chalk.green("."),
  BROKEN: chalk.red("!"),
  SKIPPED: chalk.yellow("?"),
};

const start = process.argv[2];   // page to start from (optional)
const section = process.argv[3]; // e.g. /publications/ : also check the pages in it
const inSection = section && new URL(section, start).href;

const queue = [start || BASE_URL];
const seen = new Set(queue);
const brokenLinks = [];

const checker = new LinkChecker();
checker.on("link", (link) => {
  process.stdout.write(LOGGER_MAP[link.state]);
  if (link.state === "BROKEN") brokenLinks.push(link);
  // add newly found pages of the section to the list
  const url = link.url.split(/[#?]/)[0];
  const isPage = /(\/|\.html?|\/[^/.]+)$/i.test(url);
  if (inSection && link.state === "OK" && url.startsWith(inSection) && isPage && !seen.has(url)) {
    seen.add(url);
    queue.push(url);
  }
});

for (const path of queue) { // the queue grows while we go
  await checker.check({
    path,
    recurse: !start,       // no URL given: crawl the whole site
    checkFragments: true,  // check #anchors
    linksToSkip: SKIP,
  });
}

console.log(`\nChecked ${inSection ? `${queue.length} pages. ` : ""}Found ${brokenLinks.length} broken links:`);
for (const link of brokenLinks) {
  const missingAnchor = link.status === 200 && link.url.includes("#");
  console.log("");
  console.log(link.url);
  console.log("  ", "STATUS:", missingAnchor ? "anchor not found" : link.status);
  console.log("  ", "TEXT:", link.displayText || "");
  console.log("  ", "SOURCE:", link.parent ? new URL(link.parent).pathname : "?");
}
