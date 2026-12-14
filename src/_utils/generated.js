// Machine-generated data files live in _cache/ (see BIB/updatebib.sh,
// _scripts/scholar.js, postcss.config.js).
// eleventy.config.js registers them as global data under their usual names.
// Hand-maintained data (people.json, websiteid.json, ...) stays in src/_data/.
import fs from 'fs';

const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));

export function loadGeneratedData() {
  return {
    bibM: readJson('_cache/bibM.json'),
    bibconf: readJson('_cache/bibconf.json'),
    bibconf2: readJson('_cache/bibconf2.json'),
    scholar2: readJson('_cache/scholar2.json'),
    // Written by postcss-hash during `build:sass`; absent on a fresh clone until then.
    hashes_css: fs.existsSync('_cache/hashes_css.json')
      ? readJson('_cache/hashes_css.json')
      : {},
  };
}
