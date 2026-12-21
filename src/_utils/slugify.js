// Same semantics as Eleventy v4's built-in `slugify` filter (the one templates
// use): @sindresorhus/slugify with decamelize: false. Verified byte-identical
// output on every real input in the repo (frontmatter tags, tag labels en/fr,
// page titles, bib titles and container-titles, markdown headings, author
// names in people.json) — the old custom "%"→" " replacement matched nothing.
import slugify from "@sindresorhus/slugify";

export default (string) => slugify(String(string), { decamelize: false });
