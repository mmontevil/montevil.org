import markdownIt from 'markdown-it';
import markdownItFootnote from 'markdown-it-footnote';
import markdownItAnchor from 'markdown-it-anchor';
import markdownItAttrs from 'markdown-it-attrs';
import markdownItSpan from 'markdown-it-bracketed-spans';
import markdownItContainer from 'markdown-it-container';
import markdownItAbbr from 'markdown-it-abbr';
import { html5Media } from 'markdown-it-html5-media';

import slugify from '../_utils/slugify.js';

const headingLevel = (tag) => parseInt(tag.replace(/^h/i, ''), 10);

/** Shifts every heading down so that the page <h1> stays the only h1. */
function markdownItHeadingLevel(md, { firstLevel }) {
  if (typeof firstLevel === 'string') firstLevel = headingLevel(firstLevel);
  const offset = firstLevel - 1;
  if (!firstLevel || isNaN(firstLevel) || offset < 1 || offset > 6) return;

  md.core.ruler.push('adjust-heading-levels', (state) => {
    state.tokens.forEach((token, i) => {
      if (token.type !== 'heading_close') return;
      const open = state.tokens[i - 2];
      const tag = 'h' + Math.min(headingLevel(open.tag) + offset, 6);
      open.tag = tag;
      token.tag = tag;
    });
  });
}

export default function createMarkdown() {
  const md = markdownIt({ html: true, breaks: true, linkify: true })
    .use(markdownItHeadingLevel, { firstLevel: 2 })
    .use(markdownItFootnote)
    .use(markdownItAnchor, {
      level: [2, 3, 4],
      slugify,
      permalink: markdownItAnchor.permalink.ariaHidden({
        placement: 'after',
        visuallyHiddenClass: 'visually-hidden',
        class: 'deeplink',
        symbol: '<svg class="icon"><use xlink:href="#symbol-anchor"/></svg>',
      }),
    })
    .use(markdownItAttrs)
    .use(markdownItSpan)
    .use(markdownItAbbr)
    .use(html5Media);

  for (const name of ['lead', 'info', 'success', 'warning', 'error']) {
    md.use(markdownItContainer, name);
  }
  return md;
}
