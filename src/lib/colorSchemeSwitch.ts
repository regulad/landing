// The stylesheet of an SVG that carries a picture in both color schemes, each whole, in a child of its root of class
// `light` and one of class `dark`: it shows the one for prefers-color-scheme, since the site's dark mode follows it and
// nothing else (AGENTS.md, "Dark mode"). The site's icon (siteIcon.ts) and each Mermaid diagram (rehypeMermaid.ts) are
// such SVGs. Its rules reach only the root's children, so a class inside the picture, such as a diagram's own
// `classDef dark`, isn't hidden. A renderer that doesn't match the query inside an image, as the OpenGraph images'
// Takumi doesn't, draws the light one.
//
// rehypeMermaid.ts, which Node.js loads by itself, imports it, so it imports nothing.

/** The rules, for a `<style>` of the SVG's own. */
export const COLOR_SCHEME_SWITCH =
    ":root>.dark{display:none}@media (prefers-color-scheme:dark){:root>.light{display:none}:root>.dark{display:inline}}";
