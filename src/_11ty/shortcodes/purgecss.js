// purgeCss.js (ESM)

import { PurgeCSS } from "purgecss";

// Purge page-specific `cssFiles` against the page `content`. Only call this
// with page CSS — critical.css (layout chrome: navigation, .submenu, .overlay)
// is inlined unpurged, since `content` does not include the layout markup.
export default async function purgeCss(content, cssFiles) {
  const purgecssResult = await new PurgeCSS().purge({
    content: [
      {
        raw: `<html><body>${content}</body></html>`,
        extension: "html",
      },
    ],
    css: [{ raw: cssFiles }],
    safelist: {
      greedy: [
        /data-theme$/,
        /.*lightbox.*/,
        /.*equation.*/,
        /.*mjx.*/,
        /.*selected-B.*/,
        /.*target.*/,
      ],
    },
  });

  let cssMerge = "";

  if (purgecssResult.length) {
    for (const result of purgecssResult) {
      cssMerge += result.css;
    }
  }

  return cssMerge;
}
