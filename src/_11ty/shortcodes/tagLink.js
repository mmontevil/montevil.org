// tagLink.js — render a tag chip for the current page's language:
//   {% tagLink tag %}  →  <a href="/fr/tags/closure/" rel="tag"
//                          class="p-category metalink">clôture organisationnelle</a>
// on /fr/ pages, English URL/label elsewhere. URL and label always come
// from tagRefFor, so they cannot drift apart.
import { tagRefFor, pageLang } from "../../_utils/tagref.js";

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export default function tagLink(tag, lang) {
  // lang may be passed explicitly (macro contexts); otherwise derive it
  // from the page URL.
  const ref = tagRefFor(tag, lang || pageLang(this.page?.url));
  return `<a href="${ref.url}" rel="tag" class="p-category metalink">${esc(ref.label)}</a>`;
}
