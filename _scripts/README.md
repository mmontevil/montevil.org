# _scripts

Maintenance scripts. All report by default; anything that modifies sources
needs an explicit `--apply`. Dead links in njk/md/bib files are reviewed and
edited manually — no script removes them.

## Links & DOIs

| command | script | what it does |
|---|---|---|
| `npm run links:internal` | `linkcheck-internal.js` | crawl the dev server (localhost:8080) with linkinator, report broken links (internal + external) with status |
| `npm run links:external` | `linkcheck-external.mjs` | check every unique external URL of the built `_site` in parallel; writes `_sanitation/dead-links.json` (hard-dead only: 404/410/ENOTFOUND/expired cert, excluding doi.org and montevil.org self-links) |
| `npm run wayback` | `wayback-check.mjs` | Wayback availability API for the dead website links → `_sanitation/wayback.json`; `-- --cdx` re-queries the snapshot-less ones via the CDX API (skips media files and dois) |
| `npm run wayback:bibconf` / `wayback:src` | `wayback-apply.mjs` | replace dead links with their Wayback snapshot in `BIB/bibconf.bib` / `src/**`; originals preserved as comments + report; `--apply` to write |
| `npm run doi:fix` | `fix-dois.mjs` | normalize DOI links in publications, verify via doi.org/Crossref, keep dead ones |
| `npm run doi:review` | `review-dois.mjs` | local web UI (localhost:8090) to review dead DOIs: ok/bad/custom per entry, apply, rescan; decisions in `_sanitation/doi-review.json` |
| `npm run linkrefs` | `link-refs.mjs` | link in-text citations to bibitems, add ids/DOIs, mark `<!-- ***tocheck*** -->` |

## Content & bib

| command | script | what it does |
|---|---|---|
| `npm run bib` | `BIB/updatebib.sh` | regenerate `_cache/bib*.json` and `src/assets/bib/*.bib` from `BIB/*.bib` |
| `npm run translate -- <file>` | `make-bilingual.mjs` | scaffold the `-fr` twin of a page (French version at `/fr/...`) |
| `npm run fromdoc` | `from-doc.mjs` | build a publication page from a latex/docx/odt file |
| `npm run clean-classes` | `clean-classes.mjs` | normalize class attributes in publication njk |
| `npm run people:clean` | `clean-people.mjs` | remove dead gsid/url/site from `_cache/people.json`, `src/_data/people.json`, and blank dead gsids in `_cache/scholar2.json`; removed values logged to `_sanitation/people-removed.json` |
| `npm run people` | `updateAuthors.js` | refresh scholar data (needs a visible browser for captcha); profiles that 404 are cleaned up on the spot: gsid and scholar url removed from `_cache/people.json`, matching gsids blanked in `_cache/scholar2.json` cited-by lists, all removals logged to `_sanitation/people-removed.json` |
| `npm run scholar` | `scholar.js` | refresh `_cache/scholar2.json` (cited-by) |
| `npm run webmention` | `update-webmention.cjs` | refresh webmention cache |
| `npm run addlink` | `addInternalCitations.js` | add internal cross-citations |
| `npm run autoref:apply` | `apply-autoref.mjs` | apply autoref matches |
| `npm run checkAnchor` | `testanchors.js` | check anchors |
| `npm run sprite` | `generate-svg-sprite.js` | rebuild the SVG sprite |
| `npm run tags:extract` | `tags-extract.mjs` | corpus-level TF-IDF keyphrase extraction (n-grams 1-3 over title+abstract+body of all pages): top keyphrases split into existing-tag matches vs NEW candidate tags, plus per-page keyphrases for untagged pages -> `_sanitation/tags-extract.json` |
| `npm run tags:suggest` | `tags-suggest.mjs` | report-only tag helper: vocabulary + counts, near-duplicate tags, keywords missing from the tagFilter substitution map, and suggested tags for untagged pages -> `_sanitation/tags-report.json` |
| `npm run tags:llm` | `tags-llm.mjs` | ask a local Ollama model (`--model`, default qwen3.5:4b; needs `ollama serve`) to judge tag suggestions by TOPIC: keep/drop the word-overlap candidates per publication, propose better vocabulary tags or new topic phrases, flag off-topic current tags, and propose vocabulary merges. Report-only -> `_sanitation/tags-llm.json` (partial progress in `tags-llm-partial.json`); `--limit N` to run a subset |
| `npm run tags:sanitize` | `tags-sanitize.mjs` | vocabulary sanitization via Ollama with a LONGER excerpt (abstract + body, `--excerpt` chars, default 4000): one global pass proposes merges for df<=2 tags, flags df>=20 as too generic and irrelevant tags for dropping; one pass per tagged page judges current tags (keep/remove) and may add up to 3 vocab tags. Report-only -> `_sanitation/tags-sanitize.json` |
| `npm run tags:review` | `tags-review-md.mjs` | render `_sanitation/tags-review.json` as `_sanitation/tags-review.md`: final vocabulary with df counts up top, then per page current vs proposed with explicit remove/add lines |
| `node _scripts/tags-apply-review.mjs` | `tags-apply-review.mjs` | apply `_sanitation/tags-review.json` to src/: rewrite each page's frontmatter tags to the proposed list (other tagged pages get normalized through the vocab merges/case/drops) |
