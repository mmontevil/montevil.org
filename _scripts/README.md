# _scripts

Maintenance scripts. All report by default; anything that modifies sources
needs an explicit `--apply`. Dead links in njk/md/bib files are reviewed and
edited manually — no script removes them.

## Links & DOIs

| command | script | what it does |
|---|---|---|
| `npm run start2` / `serve:site` | `serve-site.mjs` | build the production site then serve `_site` at localhost:8080 (production-only transforms like the image lightbox are active; dev `npm start` skips them) |
| `npm run links:internal` | `linkcheck-internal.js` | crawl the dev server (localhost:8080) with linkinator, report broken links (internal + external) with status |
| `npm run links:external` | `linkcheck-external.mjs` | check every unique external URL of the built `_site` in parallel; writes `_sanitation/dead-links.json` (hard-dead only: 404/410/ENOTFOUND/expired cert, excluding doi.org and montevil.org self-links) |
| `npm run wayback` | `wayback-check.mjs` | Wayback availability API for the dead website links → `_sanitation/wayback.json`; `-- --cdx` re-queries the snapshot-less ones via the CDX API (skips media files and dois) |
| `npm run wayback:bibconf` / `wayback:src` | `wayback-apply.mjs` | replace dead links with their Wayback snapshot in `BIB/bibconf.bib` / `src/**`; originals preserved as comments + report; `--apply` to write |
| `npm run doi:fix` | `fix-dois.mjs` | normalize DOI links in publications, verify via doi.org/Crossref, keep dead ones |
| `npm run doi:review` | `review-dois.mjs` | local web UI (localhost:8090) to review dead DOIs: ok/bad/custom per entry, apply, rescan; decisions in `_sanitation/doi-review.json` |
| `npm run links:refs` | `links-refs.mjs` | **edits `src/`**: link in-text citations to bibitems, add ids/DOIs, mark `<!-- ***tocheck*** -->` (the `links:internal`/`links:external` checkers only *report* on the built site) |

## Content & bib

| command | script | what it does |
|---|---|---|
| `npm run data:bib` | `BIB/updatebib.sh` | regenerate `_cache/bib*.json` and `src/assets/bib/*.bib` from `BIB/*.bib` |
| `npm run add:translate -- <file>` | `make-bilingual.mjs` | scaffold the `-fr` twin of a page (French version at `/fr/...`) |
| `npm run add:fromdoc` | `from-doc.mjs` | build a publication page from a latex/docx/odt file |
| `npm run clean:classes` | `clean-classes.mjs` | normalize class attributes in publication njk |
| `npm run data:people` | `updateAuthors.js` | refresh scholar data (needs a visible browser for captcha); profiles that 404 are cleaned up on the spot: gsid and scholar url removed from `_cache/people.json`, matching gsids blanked in `_cache/scholar2.json` cited-by lists, all removals logged to `_sanitation/people-removed.json` |
| `npm run data:scholar` | `scholar.js` | refresh `_cache/scholar2.json` (cited-by) |
| `npm run data:webmention` | `update-webmention.cjs` | refresh webmention cache |
| `npm run autoref:apply` | `apply-autoref.mjs` | apply autoref matches |
| `npm run data:sprite` | `generate-svg-sprite.js` | rebuild the SVG sprite |
| `npm run tags:extract` | `tags-extract.mjs` | corpus-level TF-IDF keyphrase extraction (n-grams 1-3 over title+abstract+body of all pages): top keyphrases split into existing-tag matches vs NEW candidate tags, plus per-page keyphrases for untagged pages -> `_sanitation/tags-extract.json` |
| `npm run tags:review` | `tags-review-md.mjs` | render `_sanitation/tags-review.json` as `_sanitation/tags-review.md`: final vocabulary with df counts up top, then per page current vs proposed with explicit remove/add lines |
| `npm run tags:apply` | `tags-apply-review.mjs` | apply `_sanitation/tags-review.json` to src/: rewrite each page's frontmatter tags to the proposed list (other tagged pages get normalized through the vocab merges/case/drops) |
