// Local replacement for eleventy-plugin-link_to. The plugin indexes
// collections.all, which now contains the /fr/ mirrors too — every URL
// exists twice, so partial matches became ambiguous ("Found multiple paths
// or URL containing 'tags/disruption/'") and unresolved links rendered as
// relative hrefs. Here only the main (non-/fr/) pages are indexed, and the
// resolved URL keeps its leading slash so the frVersionLinks transform can
// prefix it on French pages.

const logPrefix = "[link_to] ";

let cache = { all: null, slugs: null, paths: null, dup: null };

function buildIndex(all) {
  const slugs = new Map();
  const paths = new Map();
  const dup = new Set();
  for (const item of all) {
    if (item.url?.startsWith("/fr/")) continue;
    if (dup.has(item.fileSlug) || (slugs.has(item.fileSlug) && slugs.get(item.fileSlug))) {
      dup.add(item.fileSlug);
      slugs.set(item.fileSlug, null);
    } else if (!slugs.has(item.fileSlug)) {
      slugs.set(item.fileSlug, item);
    }
    paths.set(item.filePathStem.replace(/\/index$/, "/"), item);
    paths.set(item.url, item);
  }
  cache = { all, slugs, paths, dup };
}

function resolve(slug) {
  const { slugs, paths, dup } = cache;
  if (dup.has(slug)) {
    console.log(
      `${logPrefix}Multiple contents have the same slug '${slug}', use filePathStem or URL instead`,
    );
    return null;
  }
  let found = slugs.get(slug) || paths.get(slug);
  if (!found) {
    const partialSlugs = [...slugs.keys()].filter(
      (s) => slugs.get(s) && s.includes(slug),
    );
    if (partialSlugs.length === 1) {
      found = slugs.get(partialSlugs[0]);
    } else if (partialSlugs.length > 1) {
      console.log(
        `${logPrefix}Found multiple slugs containing '${slug}', couldn't decide:\n- ${partialSlugs.join("\n- ")}`,
      );
    } else {
      const partialPaths = [...paths.keys()].filter((p) => p.includes(slug));
      if (partialPaths.length === 1) {
        found = paths.get(partialPaths[0]);
      } else if (partialPaths.length > 1) {
        console.log(
          `${logPrefix}Found multiple paths or URL containing '${slug}', couldn't decide:\n- ${partialPaths.join("\n- ")}`,
        );
      } else {
        console.log(`${logPrefix}Couldn't find any content with slug '${slug}'`);
      }
    }
  }
  return found;
}

export default function linkToPlugin(eleventyConfig) {
  eleventyConfig.addNunjucksTag("link_to", (nunjucksEngine) => {
    return new (function () {
      this.tags = ["link_to"];

      this.parse = function (parser, nodes, lexer) {
        const tok = parser.nextToken();
        const args = parser.parseSignature(null, true);
        parser.advanceAfterBlockEnd(tok.value);
        return new nodes.CallExtensionAsync(this, "run", args);
      };

      this.run = function (context, slug, callback) {
        const all = context.ctx.collections?.all;
        if (cache.all !== all) buildIndex(all ?? []);
        const found = slug ? resolve(slug) : null;
        if (!slug) console.log(`${logPrefix}slug is either null or undefined`);
        callback(
          null,
          new nunjucksEngine.runtime.SafeString(found ? found.url : slug),
        );
      };
    })();
  });
}
