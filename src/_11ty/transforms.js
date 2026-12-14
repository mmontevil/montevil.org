// Production-only HTML transforms.
import htmlmin from "html-minifier-next";
import imagesResponsiver from "../_utils/responsiver.js";
import imagesResponsiverConfig from "./images-responsiver-config.js";

const isHtml = (outputPath) => outputPath?.endsWith(".html");

export function registerProductionTransforms(eleventyConfig) {
  eleventyConfig.addTransform("htmlmin", async function (content) {
    if (!isHtml(this.page.outputPath)) return content;
    // Options: https://github.com/j9t/html-minifier-next#options-quick-reference
    return htmlmin.minify(content, {
      collapseBooleanAttributes: true,
      decodeEntities: true,
      minifyCSS: true,
      minifyJS: true,
      preventAttributesEscaping: true,
      removeComments: true,
      removeOptionalTags: true,
      removeRedundantAttributes: true,
    });
  });

  eleventyConfig.addTransform(
    "imagesResponsiver",
    async (content, outputPath) =>
      isHtml(outputPath)
        ? imagesResponsiver(content, imagesResponsiverConfig)
        : content,
  );
}
