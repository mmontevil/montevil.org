// Pages at src/programs/<name>/index.*, sorted by their `order` front matter.
import { isMainVersion } from "./archive.js";

export default function programs(collectionApi) {
  return collectionApi
    .getAll()
    .filter(
      (item) =>
        /^\.\/src\/programs\/[^/]+\/index\..*$/.test(item.inputPath) &&
        isMainVersion(item),
    )
    .sort((a, b) => a.data.order.localeCompare(b.data.order));
}
