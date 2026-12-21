// tagref.js — single source for "a tag as a link": slug, URL and display
// label in a given language. Labels come from src/tags/<slug>[-fr].md
// (via tagLabels.js), so translations live in the tag files only.
//   tagRefFor("closure", "fr") → { slug: "closure",
//     url: "/fr/tags/closure/", label: "clôture organisationnelle", lang: "fr" }
import tagLabels from "../_data/tagLabels.js";
import slugify from "./slugify.js";

export const tagRefFor = (tag, lang) => {
  const l = lang === "fr" ? "fr" : "en";
  const slug = slugify(String(tag));
  const entry = tagLabels[slug] || {};
  return {
    slug,
    lang: l,
    url: (l === "fr" ? "/fr" : "") + "/tags/" + slug + "/",
    label: entry[l] ?? entry.en ?? tag,
  };
};

// language of the page being rendered, from its URL (/fr/... prefix)
export const pageLang = (pageUrl) =>
  (pageUrl ?? "").startsWith("/fr/") ? "fr" : "en";
