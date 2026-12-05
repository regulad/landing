import { readFileSync } from "node:fs";
import { join } from "node:path";

// The site's icon: regulad/brand's Logo with Background, from the submodule, in both its modes. Each
// export goes in whole, as a nested <svg>, and a stylesheet inside the icon shows the one for the
// color scheme, since the site's dark mode follows prefers-color-scheme and nothing else (AGENTS.md,
// "Dark mode"); a browser draws an SVG icon in its own scheme. Chrome 80, Firefox 41 and Safari 26
// draw SVG icons. It's read at build, as logo.tsx reads the mark: an icon that uses no request-time
// API is prerendered.
//
// Licensed otherwise: the mark isn't under the site's CC BY-NC-SA 4.0 (footerLines in
// src/constants.ts). regulad/brand's README reserves all rights to it.
const LIGHT = readFileSync(
    join(process.cwd(), "regulad/brand/data/Logo with Background/Mode=Light/Logo with Background.svg"),
    "utf8",
);
const DARK = readFileSync(
    join(process.cwd(), "regulad/brand/data/Logo with Background/Mode=Dark/Logo with Background.svg"),
    "utf8",
);

export const contentType = "image/svg+xml";

/** The first value of attribute `name` on the root of `markup`, which the export always writes. */
function rootAttribute(markup: string, name: string): number {
    const root = /<svg\b[^>]*>/.exec(markup)?.[0] ?? "";
    const value = new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1];
    if (value === undefined) throw new Error(`Logo with Background.svg has no ${name}`);
    return Number(value);
}

// The export is a little wider than tall (470 x 463), and an icon is square, so the icon is the
// centered square of it, which crops only background: the mark keeps a margin on every side.
const WIDTH = rootAttribute(LIGHT, "width");
const HEIGHT = rootAttribute(LIGHT, "height");
const SIDE = Math.min(WIDTH, HEIGHT);
const VIEW_BOX = [(WIDTH - SIDE) / 2, (HEIGHT - SIDE) / 2, SIDE, SIDE].join(" ");

/** `markup` with `className` on its root, which carries its own width and height, at 0, 0. */
function withClass(markup: string, className: string): string {
    return markup.replace(/<svg\b/, `<svg class="${className}"`);
}

const ICON =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW_BOX}">` +
    "<style>.dark{display:none}@media (prefers-color-scheme:dark){.light{display:none}.dark{display:inline}}</style>" +
    withClass(LIGHT, "light") +
    withClass(DARK, "dark") +
    "</svg>";

export default function Icon(): Response {
    // A generated icon's response goes out as it is, so it names its own type.
    return new Response(ICON, { headers: { "Content-Type": contentType } });
}
