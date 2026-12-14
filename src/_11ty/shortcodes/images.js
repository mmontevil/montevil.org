const OUTLINE_RAISED = ["rss", "user", "thumb", "date"];
const FILLED = [
  "pdf",
  "bib",
  "reference",
  "twitter",
  "academia",
  "researchgate",
  "googlescholar",
  "orcid",
  "github",
  "mastodon",
  "hal",
];
const FILLED_LEFT = ["pdf", "bib"];

function iconClass(id) {
  if (FILLED_LEFT.includes(id)) return "svgfill svgfillL";
  if (FILLED.includes(id)) return "svgfill";
  if (OUTLINE_RAISED.includes(id)) return "svgnofill svgup";
  return "svgnofill";
}

export default function icon(id, label) {
  return `<svg class="icon ${iconClass(id)}" role="img" aria-label="${label}" focusable="false"><use xlink:href="#symbol-${id}" /></svg>`;
}
