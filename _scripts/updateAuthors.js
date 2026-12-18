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
const scholar2Path = path.join(appRoot, "_cache", "scholar2.json");
const removedPath = path.join(appRoot, "_sanitation", "people-removed.json");

let res = {};
const deadGsids = new Set(); // scholar profiles found dead this run
const removed = []; // {key, field, value} — logged, never silently dropped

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

        if (titre === "Error 404 (Not Found)!!1") {
          // dead account: drop the gsid (and a scholar url) so the dead link
          // does not reappear; everything removed is logged, not lost
          const key = slugify(entry.shortname);
          deadGsids.add(gsid);
          if (res[key] && res[key].gsid) {
            removed.push({ key, field: "gsid", value: res[key].gsid });
            console.log(`  DEAD account ${key}: gsid ${res[key].gsid} removed`);
            delete res[key].gsid;
          }
          if (res[key] && typeof res[key].url === "string" && res[key].url.includes("scholar.google")) {
            removed.push({ key, field: "url", value: res[key].url });
            console.log(`  DEAD account ${key}: scholar url removed`);
            delete res[key].url;
          }
        } else {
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

    // blank dead gsids in scholar2.json cited-by lists (keeps authors/authorsid
    // aligned so dead scholar links stop reappearing on publication pages)
    if (deadGsids.size) {
      try {
        const s2 = JSON.parse(syncFs.readFileSync(scholar2Path, "utf8"));
        let blanked = 0;
        for (const e of Object.values(s2)) {
          for (const c of e.citing || []) {
            if (!Array.isArray(c.authorsid)) continue;
            for (let i = 0; i < c.authorsid.length; i++) {
              if (c.authorsid[i] && deadGsids.has(c.authorsid[i])) {
                removed.push({ key: "scholar2:" + (e.entrykey || e.id || "?"), field: "authorsid", value: c.authorsid[i] });
                c.authorsid[i] = "";
                blanked++;
              }
            }
          }
        }
        if (blanked) {
          syncFs.writeFileSync(scholar2Path, JSON.stringify(s2, null, 2));
          console.log(`scholar2.json: ${blanked} dead gsids blanked`);
        }
      } catch (e) {
        console.log("scholar2.json: skipped (" + e.message + ")");
      }

      // merge this run's removals with previous ones
      let prev = [];
      try { prev = JSON.parse(syncFs.readFileSync(removedPath, "utf8")); } catch {}
      const seen = new Set(prev.map((r) => r.key + "|" + r.field + "|" + r.value));
      for (const r of removed) if (!seen.has(r.key + "|" + r.field + "|" + r.value)) prev.push(r);
      syncFs.mkdirSync(path.dirname(removedPath), { recursive: true });
      syncFs.writeFileSync(removedPath, JSON.stringify(prev, null, 2));
      console.log(`${removed.length} removals this run -> ${removedPath} (${prev.length} total logged)`);
    }
  }
})();
