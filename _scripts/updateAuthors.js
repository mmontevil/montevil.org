import { chromium } from "patchright";
import { promises as fs } from "fs";
import syncFs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

import slugify from "../src/_utils/slugify.js";

dotenv.config();

/**
 * Sleep helper
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * ESM replacements for __filename / __dirname
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolve app root (replacement for require.main.filename)
 */
const appRoot = path.resolve(__dirname, "..");
const cachePath = path.join(appRoot, "_cache", "people.json");

let res = {};

(async function example() {
  // Persistent profile so a manually solved captcha / cookies are kept between runs
  // (same setup as scholar.js).
  const profilePath = path.join(process.cwd(), "chrome-profile");
  const context = await chromium.launchPersistentContext(profilePath, {
    headless: false, // visible, so you can solve captchas yourself
    viewport: null,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  const page = context.pages()[0] || (await context.newPage());

  try {
    const file = await fs.readFile(cachePath, "utf8");
    res = JSON.parse(file) || {};

    const authors = Object.values(res) || [];
    const outdated = [
      "91n7gC0AAAAJ",
      "NaC6mSsAAAAJ",
      "r0hRIEwAAAAJ",
      "us2IQTMAAAAJ",
    ];

    for (const entry of authors) {
      const gsid = entry.gsid;

      if (gsid && gsid !== "" && !outdated.includes(gsid)) {
        console.log("https://scholar.google.fr/citations?user=" + gsid);

        await page.goto("https://scholar.google.fr/citations?user=" + gsid);
        await page.waitForLoadState("domcontentloaded");
        await sleep(3110);

        const titre = await page.title();

        if (titre !== "Error 404 (Not Found)!!1") {
          const urls = await page
            .locator("xpath=//div[@id='gsc_prf_ivh']/a")
            .all();

          for (const url of urls) {
            const urlRes = await url.getAttribute("href");
            res[slugify(entry.shortname)].url = urlRes;
          }

          const nameel = page.locator("xpath=//div[@id='gsc_prf_in']");

          res[slugify(entry.shortname)].fullName = (
            (await nameel.textContent()) || ""
          ).replaceAll('"', "");

          // the first gsc_prf_il under gsc_prf_i is the affiliation; Scholar now
          // renders several of them (affiliation, homepage, interests)
          const affiliationel = page
            .locator("xpath=//div[@id='gsc_prf_i']/div[@class='gsc_prf_il']")
            .first();

          res[slugify(entry.shortname)].affiliation = (
            (await affiliationel.textContent()) || ""
          ).replaceAll('"', "");
        }
      }
    }
  } finally {
    await context.close();
    const likeJSON = JSON.stringify(res, null, 2);
    syncFs.writeFileSync(cachePath, likeJSON);
  }
})();
