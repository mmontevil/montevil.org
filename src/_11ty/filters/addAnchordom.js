// Appends a "#" deep link to every h2-h6 that has an id.
const HEADING = /<(h[2-6])([^>]*)\sid="([^"]+)"([^>]*)>([\s\S]*?)<\/\1>/gi;

const anchor = (id) => `
      <a class="deeplink" href="#${id}" aria-hidden="true">
        <svg class="icon" role="img" focusable="false" aria-label="Anchor">
          <use xlink:href="#symbol-anchor" />
        </svg>
      </a>`;

export default async function addAnchordom(html) {
  return html.replace(
    HEADING,
    (_, tag, before, id, after, inner) =>
      `<${tag}${before} id="${id}"${after}>${inner}${anchor(id)}</${tag}>`,
  );
}
