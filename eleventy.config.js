import { IdAttributePlugin, RenderPlugin } from "@11ty/eleventy";
import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";
import eleventyNavigationPlugin from "@11ty/eleventy-navigation";
import pluginRss from "@11ty/eleventy-plugin-rss";
import embedYouTube from "eleventy-plugin-youtube-embed";
import readingTime from "eleventy-plugin-reading-time";
import pluginTOC from "eleventy-plugin-nesting-toc";
import linkToPlugin from "./src/_11ty/linkTo.js";

import config from "./pack11ty.config.js";
import createMarkdown from "./src/_11ty/markdown.js";
import {
  registerFrVersionLinks,
  registerProductionTransforms,
} from "./src/_11ty/transforms.js";
import { loadGeneratedData } from "./src/_utils/generated.js";

// collections
import * as tagCollections from "./src/_11ty/collections/tags.js";
import programs from "./src/_11ty/collections/programs.js";
import {
  contentItems,
  allKeys,
  futureTalks,
  archivesall,
  publicationsall,
  articlesall,
  chaptersall,
  booksall,
  variaall,
  talksall,
  linksall,
  latestvideoall,
  latestpublicationsall,
  latesteventsall,
  byTypeLang,
  yearsOf,
  inYear,
} from "./src/_11ty/collections/archive.js";

// filters (every named export becomes a filter with the same name)
import * as collectionFilters from "./src/_11ty/filters/collection.js";
import * as bibciteFilters from "./src/_11ty/filters/bibcite.js";
import * as arrayFilters from "./src/_11ty/filters/array.js";
import * as dateFilters from "./src/_11ty/filters/dates.js";
import * as fileFilters from "./src/_11ty/filters/file.js";
import * as stringFilters from "./src/_11ty/filters/string.js";
import * as htmlFilters from "./src/_11ty/filters/html.js";
import * as i18nFilters from "./src/_11ty/filters/i18n.js";
import addAnchor from "./src/_11ty/filters/addAnchordom.js";
import linkCitations from "./src/_11ty/filters/linkCitations.js";

// shortcodes
import ogImage from "./src/_11ty/shortcodes/ogImage.js";
import includeRaw from "./src/_11ty/shortcodes/include_raw.js";
import icon from "./src/_11ty/shortcodes/images.js";
import {
  author,
  renderCitedBy,
  loadPeopleCache,
  savePeopleCache,
} from "./src/_11ty/shortcodes/authors.js";
import addAutoref, { saveAutorefCache } from "./src/_11ty/shortcodes/addAutoref.js";
import purgeCss from "./src/_11ty/shortcodes/purgecss.js";
import tagLink from "./src/_11ty/shortcodes/tagLink.js";
import { ebookShortcode } from "./src/_11ty/shortcodes/ebook.js";

const addAll = (add, namespace) =>
  Object.entries(namespace).forEach(([name, fn]) => add(name, fn));

export default async function (eleventyConfig) {
  // src/assets/avatars/mentions/ contains byte-identical files differing only
  // by case (Wikipedia-logo.png / wikipedia-logo.png); fine on Linux.
  eleventyConfig.configureErrorReporting({ caseCollisions: "allow" });

  /* ---------------- Build lifecycle ---------------- */
  eleventyConfig.on("eleventy.before", () => {
    loadPeopleCache();
  });
  eleventyConfig.on("eleventy.after", () => {
    savePeopleCache();
    saveAutorefCache();
    i18nFilters.saveMissingTranslations();
  });

  eleventyConfig.addGlobalData(
    "NODE_ENV",
    process.env.NODE_ENV || "development",
  );
  // Generated files from _cache/ (bibliography, scholar, people, css hashes)
  for (const [key, value] of Object.entries(loadGeneratedData())) {
    eleventyConfig.addGlobalData(key, value);
  }

  /* ---------------- Collections ---------------- */
  addAll(eleventyConfig.addCollection.bind(eleventyConfig), tagCollections);
  addAll(eleventyConfig.addCollection.bind(eleventyConfig), {
    contentItems,
    allKeys,
    futureTalks,
    archivesall,
    publicationsall,
    articlesall,
    chaptersall,
    booksall,
    variaall,
    talksall,
    linksall,
    latestvideoall,
    latestpublicationsall,
    latesteventsall,
  });
  eleventyConfig.addCollection("programs", programs);

  /* ---------------- Filters ---------------- */
  const addFilter = eleventyConfig.addFilter.bind(eleventyConfig);
  [
    collectionFilters,
    bibciteFilters,
    arrayFilters,
    dateFilters,
    fileFilters,
    stringFilters,
    htmlFilters,
    i18nFilters,
  ].forEach((namespace) => addAll(addFilter, namespace));

  // Whole data cascade as an object, for templates that need to pass "all
  // data" to an include/macro (nunjucks macros don't see ambient page data):
  // {% set item = true | allData %}
  eleventyConfig.addFilter("allData", function () {
    return this.ctx;
  });
  eleventyConfig.addFilter("addAnchor", addAnchor);
  eleventyConfig.addFilter("linkCitations", linkCitations);
  eleventyConfig.addFilter("byTypeLang", byTypeLang);
  eleventyConfig.addFilter("yearsOf", yearsOf);
  eleventyConfig.addFilter("inYear", inYear);
  eleventyConfig.addFilter("base64", (value) =>
    Buffer.from(value, "utf8").toString("base64")
  );
  /* ---------------- Shortcodes ---------------- */
  eleventyConfig.addShortcode("ogImage", ogImage);
  eleventyConfig.addShortcode("include_raw", includeRaw);
  eleventyConfig.addShortcode("icon", icon);
  eleventyConfig.addShortcode("author", author);
  eleventyConfig.addShortcode("renderCitedBy", renderCitedBy);
  eleventyConfig.addShortcode("addAutoref", addAutoref);
  eleventyConfig.addShortcode("purgeCss", purgeCss);
  eleventyConfig.addShortcode("tagLink", tagLink);
  eleventyConfig.addAsyncShortcode("ebook", ebookShortcode);

  /* ---------------- Plugins ---------------- */
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addPlugin(IdAttributePlugin);
  eleventyConfig.addPlugin(RenderPlugin);
  eleventyConfig.addPlugin(embedYouTube, { lite: true });
  eleventyConfig.addPlugin(readingTime);
  eleventyConfig.addPlugin(eleventyNavigationPlugin);
  eleventyConfig.addPlugin(linkToPlugin);
  eleventyConfig.addPlugin(pluginTOC, {
    tags: ["h2", "h3", "h4", "h5", "h6"],
    wrapperClass: "autotoc indent",
    ignoredElements: ["a"],
  });
  eleventyConfig.addPlugin(pluginRss);

  /* ---------------- Markdown ---------------- */
  const md = createMarkdown();
  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addFilter("markdownify", (s) => md.render(s));
  eleventyConfig.addPairedShortcode("markdown", (content) =>
    md.render(content),
  );

  /* ---------------- Transforms ---------------- */
  registerFrVersionLinks(eleventyConfig);
  if (process.env.NODE_ENV === "production") {
    registerProductionTransforms(eleventyConfig);
  }

  /* ---------------- Passthrough copy ---------------- */
  const { src } = config.dir;
  eleventyConfig.addPassthroughCopy(
    `${src}/**/*.{jpg,jpeg,png,gif,svg,kmz,zip,css,bib,pdf,webp,mov,woff,ttf,woff2,ico,htm,r,csv,gz}`,
  );
  eleventyConfig.addPassthroughCopy(`${src}/assets/**/*.{js,htl}`);
  [
    ".well-known/*.txt",
    "_headers",
    "opensearch.xml",
    "manifest.webmanifest",
  ].forEach((file) => eleventyConfig.addPassthroughCopy(`${src}/${file}`));

  /* ---------------- Final config ---------------- */
  eleventyConfig.setUseGitIgnore(false);
  eleventyConfig.setQuietMode(true);

  return {
    templateFormats: ["md", "njk"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    dataTemplateEngine: "njk",
    dir: {
      input: config.dir.src,
      output: config.dir.dist,
      includes: "_includes",
      layouts: "_layouts",
      data: "_data",
    },
  };
}
