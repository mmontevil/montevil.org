// merge-lang.js — pandoc's bibtex→csljson conversion drops the `language`
// field, so inject it back into the CSL JSON from the .bib source.
//   node merge-lang.js <file.bib> <file.json>
// The JSON is rewritten in place, each entry gains `language: "fr"|"en"|...`.
import fs from "fs/promises";
import parser from "bib2json";

const [bibFile, jsonFile] = process.argv.slice(2);
const bib = parser(await fs.readFile(bibFile, "utf8"));
const langs = {};
for (const e of bib.entries ?? []) {
  const fields = e.Fields ?? e.fields ?? {};
  const key = Object.keys(fields).find((k) => k.toLowerCase() === "language");
  const v = key ? fields[key] : null;
  const lang = (Array.isArray(v) ? v[0] : v)?.toString().trim().toLowerCase();
  if (lang) langs[e.EntryKey ?? e.citekey] = lang;
}
const arr = JSON.parse(await fs.readFile(jsonFile, "utf8"));
let n = 0;
for (const e of arr) if (langs[e.id]) { e.language = langs[e.id]; n++; }
await fs.writeFile(jsonFile, JSON.stringify(arr, null, 1) + "\n");
console.log(`merge-lang: ${n}/${arr.length} entries got language from ${bibFile}`);
