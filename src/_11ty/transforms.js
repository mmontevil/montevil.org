// Production-only HTML transforms.
import htmlmin from "html-minifier-next";
import imagesResponsiver from "../_utils/responsiver.js";
import imagesResponsiverConfig from "./images-responsiver-config.js";

const isHtml = (outputPath) => outputPath?.endsWith(".html");

// Paths that exist only at the site root (assets, files served as-is), so they
// must not be prefixed with /fr on the French version of a page.
const ROOT_ONLY_PREFIX = /^(assets|css|js)\//;
const ROOT_ONLY_FILE =
  /^(\.well-known\/|(favicon|manifest\.webmanifest|sitemap\.xml|_redirects|_headers|robots\.txt|humans\.txt|opensearch\.xml|service-worker\.js(\.map)?|workbox-[^/]*|404\.html|offline(-fallback)?\.html)$)/;
const ASSET_EXT = /\.(jpg|jpeg|png|gif|svg|ico|webmanifest|xml|txt|map|js|woff2?|ttf|pdf|webp|mov|kmz|zip|csv|gz|bib|r|htm)$/i;
const isRootOnly = (path) =>
  ROOT_ONLY_PREFIX.test(path) ||
  ROOT_ONLY_FILE.test(path) ||
  (!path.includes("/") && ASSET_EXT.test(path));

// On the French version of a page (/fr/…), point internal links to the /fr/
// version of the target page. Anchors marked data-noprefix (e.g. the EN|FR
// switcher, which links to the *other* language version) are left alone.
export function prefixFrLinks(content, pageUrl) {
  if (!pageUrl?.startsWith("/fr/") || !content.includes('href="/')) {
    return content;
  }
  return content.replace(/<a\b([^>]*)>/g, (tag, attrs) => {
    if (attrs.includes("data-noprefix")) return tag;
    return tag.replace(/href="\/(?!fr\/)([^"]*)"/, (match, path) =>
      isRootOnly(path) ? match : `href="/fr/${path}"`,
    );
  });
}

// Registered on every build (see eleventy.config.js): prefix internal links
// with /fr on the French version of each page.
export function registerFrVersionLinks(eleventyConfig) {
  eleventyConfig.addTransform("frVersionLinks", function (content) {
    if (!isHtml(this.page.outputPath)) return content;
    return prefixFrLinks(content, this.page.url);
  });
}

export function registerProductionTransforms(eleventyConfig) {
  eleventyConfig.addTransform("htmlmin", async function (content) {
    if (!isHtml(this.page.outputPath)) return content;
    // Options: https://github.com/j9t/html-minifier-next#options-quick-reference
    return htmlmin.minify(content, {
      collapseBooleanAttributes: true,
      decodeEntities: true,
      minifyCSS: true,
      minifyJS: true,
      preventAttributesEscaping: true,
      removeComments: true,
      removeOptionalTags: true,
      removeRedundantAttributes: true,
    });
  });

  eleventyConfig.addTransform(
    "imagesResponsiver",
    async (content, outputPath) =>
      isHtml(outputPath)
        ? imagesResponsiver(content, imagesResponsiverConfig)
        : content,
  );
}
