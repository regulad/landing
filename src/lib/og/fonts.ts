import { readFile } from "node:fs/promises";
import { join } from "node:path";

// The faces the OpenGraph cards (src/lib/og/) draw the sides' pages in, the same faces the pages
// use (src/app/layout.tsx). Satori reads only TTF, OTF and WOFF, and next/font has only WOFF2, so
// these are @fontsource's WOFFs of the same families, read at build, as Next.js's own docs read fonts
// for ImageResponse.

type Weight = 400 | 500 | 700;
type Style = "normal" | "italic";

/** A font for ImageResponse's `fonts`. */
export interface OgFont {
    name: string;
    data: Buffer;
    weight: Weight;
    style: Style;
}

/** @fontsource's latin WOFF of `family` at `weight` and `style`. */
async function face(name: string, family: string, weight: Weight, style: Style): Promise<OgFont> {
    const file = join(process.cwd(), "node_modules", "@fontsource", family, "files", `${family}-latin-${weight}-${style}.woff`);
    return { name, data: await readFile(file), weight, style };
}

/** Every face either side's card draws in. */
export const OG_FONTS: Promise<OgFont[]> = Promise.all([
    face("Libre Franklin", "libre-franklin", 400, "normal"),
    face("Libre Franklin", "libre-franklin", 500, "normal"),
    face("Libre Franklin", "libre-franklin", 700, "normal"),
    face("Tinos", "tinos", 400, "normal"),
    face("Tinos", "tinos", 400, "italic"),
    face("Tinos", "tinos", 700, "normal"),
    face("Cousine", "cousine", 400, "normal"),
]);
