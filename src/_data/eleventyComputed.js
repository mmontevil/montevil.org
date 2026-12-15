// Global computed data. Every NAMED export is a computed key available on all pages.
// Anything that is only a helper must therefore stay un-exported.

import tagFilter from "../_utils/tagfilter.js";
import { makeDiceIndex, bestDiceMatch } from "../_utils/dice.js";
import slugify from "../_utils/slugify.js";
import { readFromCache } from "../_utils/cache.js";
import { SUBMITTED } from "../_utils/dates.js";
const WEBMENTION_CACHE = "_cache/webmentions.json";

/* ------------------ Webmentions ------------------ */

// Cache written by `npm run webmention`: { lastFetched, webmentions: [...] }
let webmentionCache;
const loadWebmentions = () =>
  (webmentionCache ??=
    readFromCache(WEBMENTION_CACHE, { webmentions: [] }).webmentions ?? []);

// Same page whatever the scheme, `www.`, case or trailing slash.
const normalizeUrl = (url = "") =>
  url
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[#?].*$/, "")
    .replace(/\/$/, "");

// Every webmention targeting the current page. Only computed for pages whose
// layout sets `computeMentions` (content.njk); `likes`, `reposts`, ... derive from it.
export function allMentions(data) {
  if (!data.computeMentions) return [];
  const homepage = data.pkg?.homepage ?? data.websiteid?.url ?? "";
  const self = normalizeUrl(homepage + data.page.url);
  return loadWebmentions().filter((m) => normalizeUrl(m["wm-target"]) === self);
}

/* ------------------ Dates ------------------ */
// Date formatting lives in _11ty/filters/dates.js (luxon) and _utils/dates.js;
// the `formattedDate` template filter is the one entry point. "Submitted"
// handling is centralized in _utils/dates.js.

/* ------------------ Authors ------------------ */

function textAuthors(data) {
  let text = "";
  if (data.layout === "link" && Array.isArray(data.authors)) {
    data.authors.forEach((author, i) => {
      text += author.name;
      if (i < data.authors.length - 2) text += ", ";
      if (i === data.authors.length - 2) text += " and ";
    });
  }
  return text;
}

/* ------------------ Metadata ------------------ */

function titleRaw(data) {
  if (data.layout === "link") {
    return `${textAuthors(data)}:\n“${data.title}”`;
  }
  return data.title || "???";
}

/* ------------------ OpenGraph ------------------ */

function ogType(data) {
  if (["publication", "post", "link", "note", "talk"].includes(data.layout)) {
    return "article";
  }
  return "website";
}

function ogTitle(data) {
  if (data.page.url === "/") return "Maël Montévil's research page";
  return removeEmojis(titleRaw(data));
}

function ogImageTitle(data) {
  if (data.page.url === "/") return data.pkg.title;
  if (["publication", "post", "link", "note", "talk"].includes(data.layout)) {
    return removeEmojis(titleRaw(data));
  }
  return "";
}

function ogTags(data) {
  return tags(data)
    .map((t) => `#${tagToHashtag(t)}`)
    .join("%20%20");
}

function ogImageTagline(data) {
  if (data.page.url === "/") return "";
  if (["publication", "post", "link", "note", "talk"].includes(data.layout)) {
    return ogTags(data);
  }
  return "";
}

/* ------------------ Bibliography ------------------ */

export function bibentry(data) {
  let res = {};
  for (const entry in data.bibM) {
    if (data.bibM[entry].id === data.page.fileSlug) {
      res = data.bibM[entry];
    }
  }
  return res;
}

export function gsentry(data) {
  // Guard: missing or invalid title
  if (!data || typeof data.title !== "string") {
    return {};
  }

  if (data.layout !== "publication") {
    return {};
  }

  const baseTitle = data.title.trim();
  if (!baseTitle) {
    return {};
  }

  const titleStr = slugify(baseTitle.toLowerCase());

  const { entries, slugs, dice } = sluggedScholarEntries(data.scholar2);
  const { index: best, score } = bestDiceMatch(titleStr, dice);

  // Entries without a title sit at the end of `dice` with an empty slug and
  // can never win (score NaN), matching the old `if (!entrySlug) continue`.
  if (best >= 0 && score > 0.6) {
    return entries[best];
  }
  return {};
}

// Slugified scholar titles + bigram index, computed once per scholar2 object
// (WeakMap keyed on the data object, so `--serve` rebuilds with fresh data
// recompute). Entries without a title get an empty slug, which scores NaN.
const scholarSlugs = new WeakMap();
function sluggedScholarEntries(scholar2) {
  let cached = scholarSlugs.get(scholar2);
  if (!cached) {
    const entries = Array.isArray(scholar2)
      ? scholar2
      : Object.values(scholar2 || {});
    const slugs = entries.map((entry) =>
      entry?.title ? slugify(entry.title.toLowerCase()) : "",
    );
    cached = { entries, slugs, dice: makeDiceIndex(slugs) };
    scholarSlugs.set(scholar2, cached);
  }
  return cached;
}

/* ------------------ Mentions ------------------ */

function webmentionsByType(mentions, type) {
  if (!Array.isArray(mentions)) return [];
  return mentions.filter((m) => m["wm-property"] === type);
}

function uniqByKeepLast(arr, key) {
  if (!Array.isArray(arr)) return [];

  return [...new Map(arr.map((x) => [key(x), x])).values()];
}

export function citationSize(data) {
  return data.gsentry?.citing?.length || 0;
}

export function allMentionsSize(data) {
  return data.mentionsSize + data.citationSize;
}

export function mentionsScore(data) {
  return (data.mentionsSize / 3 / 175 + data.citationSize) / 175;
}

export function likes(data) {
  return uniqByKeepLast(
    webmentionsByType(data.allMentions, "like-of"),
    (x) => x.author.url,
  );
}

export const likesSize = (d) => d.likes.length;
export const reposts = (d) => webmentionsByType(d.allMentions, "repost-of");
export const repostsSize = (d) => d.reposts.length;
export const replies = (d) => webmentionsByType(d.allMentions, "in-reply-to");
export const repliesSize = (d) => d.replies.length;
export const mentions = (d) => webmentionsByType(d.allMentions, "mention-of");
export const mentionsSize = (d) => d.mentions.length;

/* ------------------ Tags & Category ------------------ */

function tagToHashtag(tag = "") {
  const words = String(tag).replace(/[-\.]/g, " ").split(" ").filter(Boolean);
  if (words.length === 0) return "";
  return (
    words[0] +
    words
      .slice(1)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join("")
  );
}

export function tags(data) {
  let t = [];
  if (data.layout === "publication" && data.keyword) {
    t = data.keyword.split(",");
  }
  if (data.tags !== undefined) {
    t = [...new Set([].concat(...t, ...data.tags))];
  }
  return tagFilter(t).sort((a, b) =>
    a.localeCompare(b, "en", { ignorePunctuation: true }),
  );
}
export function video(data) {
  return data?.bibentryconf?.fields?.video;
}
export function category(data) {
  let res = data.category ? [...data.category] : [];
  if (data.video && !res.includes("video")) res.push("video");
  if (res.includes("talks")) {
    if (data.entry?.type === "book" && !res.includes("events"))
      res.push("events");
    if (
      data.bibentryconf?.fields?.eventtype === "media" &&
      !res.includes("media")
    ) {
      res.push("media");
    }
  }
  return res;
}

/* ------------------ Utils ------------------ */

function removeEmojis(content = "") {
  return String(content).replace(
    /(?:[\u2700-\u27bf]|[\ud800-\udfff][\udc00-\udfff]|[\u2600-\u26FF])/g,
    "",
  );
}

// Language
export const lang = (data) => {
  // Pages under /fr/ or /en/ (the archive trees) follow the URL prefix.
  const urlLang = (data.page?.url ?? "").split("/")[1];
  if (urlLang === "fr" || urlLang === "en") return urlLang;
  let language = data.lang;
  if (data.bibentryconf?.fields?.language) {
    language = data.bibentryconf.fields.language;
  }
  return language === "fr" || language === "en" ? language : "en";
};

// Attribute date
export const attributeDate = (data) => data.page.date;

// Site-version prefix of the current page ("/fr" on French-version pages).
export const vprefix = (data) =>
  (data.page?.url ?? "").startsWith("/fr/") ? "/fr" : "";

// hreflang pair for the current page: { en, fr }.
export const altUrls = (data) => {
  const url = data.page?.url ?? "/";
  return url.startsWith("/fr/")
    ? { en: url.slice(3) || "/", fr: url }
    : { en: url, fr: "/fr" + url };
};

// Bibentry configuration
export const bibentryconf = (data) => {
  let res = {};
  if (data.entry) {
    for (const e in data.bibconf2) {
      if (data.bibconf2[e].entrykey === data.entry.id) {
        res = data.bibconf2[e];
      }
    }
  }
  return res;
};

// Title
export const title = (data) =>
  data.titlePrefix
    ? data.titlePrefix + (data.bibentry.title || data.title)
    : data.bibentry.title || data.title;

export const auteurssimple = (data) => {
  let res = [];
  if (data.bibentry && data.bibentry.author) {
    for (const auth of data.bibentry.author) {
      res.push(auth.given + " " + auth.family);
    }
  }
  return res;
};

export const auteurs = async (data) => {
  // These reads declare dependencies, so Eleventy computes bibentry/entry first.
  data.bibentry;
  data.entry;
  let databib;
  if (data.layout === "publication") databib = data.bibentry;
  if (data.layout === "talk") databib = data.entry;
  const authors = databib?.author;
  if (!Array.isArray(authors) || authors.length === 0) {
    return "";
  }

  const { author } = await import("../_11ty/shortcodes/authors.js");

  const people = data.people;
  const nbAuteurs = authors.length;

  let output = "";
  let index = 0;

  for (const auth of authors) {
    const revindex = authors.length - index;

    if (auth.given && auth.given[0]) {
      output += await author(
        `${auth.given[0]} ${auth.family}`,
        "",
        people,
        true,
        nbAuteurs,
      );
    } else {
      output += auth.literal || "";
    }

    if (revindex > 2) {
      output += ", ";
    } else if (revindex === 2) {
      output += " & ";
    }

    index++;
  }

  return output;
};

export const datepub = (data) => {
  data.bibentry; // dependency declaration, see `auteurs`
  data.entry;
  if (!(data.layout === "publication" || data.layout === "talk")) return;
  let databib;
  if (data.layout === "publication") databib = data.bibentry;
  if (data.layout === "talk") databib = data.entry;

  const parts = databib?.issued?.["date-parts"][0];

  if (!Array.isArray(parts) || !parts[0]) {
    return SUBMITTED;
  }

  const [year, month, day] = parts;

  const pad = (n) => String(n).padStart(2, "0");

  if (year && month && day) {
    return `${year}-${pad(month)}-${pad(day)}`;
  }

  if (year && month) {
    return `${year}-${pad(month)}-01`;
  }

  return `${year}-01-01`;
};

export default {
  opengraph: {
    type: (data) => ogType(data),
    title: (data) => ogTitle(data),
    image: {
      title: (data) => ogImageTitle(data),
      tagline: (data) => ogImageTagline(data),
    },
  },
};
