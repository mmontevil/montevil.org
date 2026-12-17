# _scripts

Maintenance scripts. All report by default; anything that modifies sources
needs an explicit `--apply`.

## Links & DOIs

| command | script | what it does |
|---|---|---|
| `npm run checkLink` | `linkcheck.js` | crawl the dev server (localhost:8080), report broken links with status |
| `npm run checklinks` | `check-ext-links.mjs` | check every unique external URL of the built `_site` in parallel; writes `_cache/dead-links.json` (hard-dead only: 404/410/ENOTFOUND/expired cert, excluding doi.org and montevil.org self-links) |
| `npm run links:unlink` | `unlink-dead.mjs` | dry-run report of dead links it *would* strip from `_cache/bibconf*.json`, `_cache/people.json`, `src/` (`--apply` to write) |
| `npm run wayback` | `wayback-check.mjs` | Wayback availability API for the dead website links → `_cache/wayback.json`; `-- --cdx` re-queries the snapshot-less ones via the CDX API (skips media files and dois) |
| `npm run wayback:bibconf` / `wayback:src` | `wayback-apply.mjs` | replace dead links with their Wayback snapshot in `BIB/bibconf.bib` / `src/**`; originals preserved as comments + report; `--apply` to write |
| `npm run doi:fix` | `fix-dois.mjs` | normalize DOI links in publications, verify via doi.org/Crossref, keep dead ones |
| `npm run doi:review` | `review-dois.mjs` | local web UI (localhost:8090) to review dead DOIs: ok/bad/custom per entry, apply, rescan; decisions in `_cache/doi-review.json` |
| `npm run linkrefs` | `link-refs.mjs` | link in-text citations to bibitems, add ids/DOIs, mark `<!-- ***tocheck*** -->` |

## Content & bib

| command | script | what it does |
|---|---|---|
| `npm run bib` | `BIB/updatebib.sh` | regenerate `_cache/bib*.json` and `src/assets/bib/*.bib` from `BIB/*.bib` |
| `npm run translate -- <file>` | `make-bilingual.mjs` | scaffold the `-fr` twin of a page (French version at `/fr/...`) |
| `npm run fromdoc` | `from-doc.mjs` | build a publication page from a latex/docx/odt file |
| `npm run clean-classes` | `clean-classes.mjs` | normalize class attributes in publication njk |
| `npm run people:clean` | `clean-people.mjs` | remove dead gsid/url/site from `_cache/people.json`, `src/_data/people.json`, and blank dead gsids in `_cache/scholar2.json`; removed values logged to `_cache/people-removed.json` |
| `npm run people` | `updateAuthors.js` | refresh scholar data (needs a visible browser for captcha) |
| `npm run scholar` | `scholar.js` | refresh `_cache/scholar2.json` (cited-by) |
| `npm run webmention` | `update-webmention.cjs` | refresh webmention cache |
| `npm run addlink` | `addInternalCitations.js` | add internal cross-citations |
| `npm run autoref:apply` | `apply-autoref.mjs` | apply autoref matches |
| `npm run checkAnchor` | `testanchors.js` | check anchors |
| `npm run sprite` | `generate-svg-sprite.js` | rebuild the SVG sprite |
