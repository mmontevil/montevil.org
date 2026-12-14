// Builds a Cloudinary URL that overlays text on the site's background image.
const BASE =
  "https://res.cloudinary.com/mmontevil/image/fetch/w_1200,h_630,c_fill,q_auto,f_auto/";
const BACKGROUND = "/https://montevil.org/assets/limbes2.jpg";
const encode = (text) => encodeURIComponent(text).replaceAll("%2C", "%252C");

export default function ogImage(title, tagline = "") {
  const bottom = tagline
    ? { box: "w_1100,c_limit", x: 50, text: tagline }
    : { box: "w_600,c_fit", x: 150, text: "Maël Montévil" };

  return (
    BASE +
    `w_520,c_fit,co_rgb:691449,g_north_west,x_680,y_50,l_text:Georgia_40_bold:${encode(title)},e_shadow:90/` +
    `${bottom.box},co_rgb:ede1e6,g_south_west,x_${bottom.x},y_30,l_text:Georgia_40:${encode(bottom.text)}` +
    BACKGROUND
  );
}
