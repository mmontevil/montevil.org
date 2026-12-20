import fs from "fs";
import slugify from "../../_utils/slugify.js";
import tagFilter from "../../_utils/tagfilter.js";
import { refpubMarkers } from "../../_utils/bibref.js";
import { isMainVersion } from "./archive.js";

export function tags(collection) {
  const tagsCollection = new Map();
  let max = 0;

  for (const item of collection.getAll()) {
    if (!isMainVersion(item)) continue;
    if (item.data.layout === "talk") continue; // talks are not tagged
    // Only the curated frontmatter `tags` are site tags. The bib `keyword`
    // field (journal keywords) still shows in publication meta but must not
    // create tag pages.
    let itemTags = tagFilter(item.data.tags || []);

    for (const tag of itemTags) {
      const number = (tagsCollection.get(tag) || 0) + 1;
      max = Math.max(max, number);
      tagsCollection.set(tag, number);
    }
  }

  const minLog = Math.log(1);
  const maxLog = Math.log(max);

  const tags = [];

  for (const [tag, number] of tagsCollection.entries()) {
    const factor = (Math.log(number) - minLog) / (maxLog - minLog);

    const tagSlug = slugify(tag); // options live in _utils/slugify.js

    const newTag = {
      tag,
      slug: tagSlug,
      number,
      factor,
      step: Math.ceil(factor * 4) + 1,
    };

    const tagLogoPath = `assets/logos/${tagSlug}.png`;
    if (fs.existsSync(`src/${tagLogoPath}`)) {
      newTag.logo = tagLogoPath;
    }

    const tagContentPath = `src/tags/${tagSlug}.md`;
    if (fs.existsSync(tagContentPath)) {
      newTag.description = refpubMarkers(fs.readFileSync(tagContentPath, "utf8").replace(/^---\n[\s\S]*?\n---\n?/, ""));
    }
    const tagContentFrPath = `src/tags/${tagSlug}-fr.md`;
    if (fs.existsSync(tagContentFrPath)) {
      newTag.descriptionFr = refpubMarkers(fs.readFileSync(tagContentFrPath, "utf8").replace(/^---\n[\s\S]*?\n---\n?/, ""));
    }

    tags.push(newTag);
  }

  tags.sort((a, b) =>
    a.tag.localeCompare(b.tag, "en", { ignorePunctuation: true }),
  );

  return tags;
}

export function mainTags(collection) {
  const minContentsNumber = 5;
  const tagsCollection = new Map();
  let max = 0;

  for (const item of collection.getAll()) {
    if (!isMainVersion(item)) continue;
    if ("tags" in item.data) {
      for (const tag of item.data.tags) {
        const number = (tagsCollection.get(tag) || 0) + 1;
        max = Math.max(max, number);
        tagsCollection.set(tag, number);
      }
    }
  }

  const maxLog = Math.log(max);

  const tags = [];
  for (const [tag, number] of tagsCollection.entries()) {
    if (number >= minContentsNumber) {
      const factor = Math.log(number) / maxLog;
      tags.push({
        tag,
        number,
        factor,
        step: Math.ceil(factor * 2) + 1,
      });
    }
  }

  tags.sort((a, b) =>
    a.tag.localeCompare(b.tag, "en", { ignorePunctuation: true }),
  );

  return tags;
}
