import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cn } from "@/lib/utils";
import styles from "./logo.module.css";
import { LogoSpin } from "./logoSpin";

// Parker's mark: regulad/brand's Logo Vector, from the submodule. Its markup goes into the page
// rather than an <img>, so that its stroke can be drawn in the colour of the text around it
// (currentColor), and heavier than the export's (STROKE_MULTIPLIER). Both are set on the SVG's own
// stroke attributes, not by CSS, so anything that draws the page's HTML draws them, as the
// OpenGraph cards' renderer does (src/lib/og/pageImage.ts), which applies no stylesheet inside an
// SVG. It's read at build, as Next.js's own docs read files for metadata images, and @vercel/nft
// traces the read. Mode=Light's export, though the stroke's colour is replaced either way.
//
// Licensed otherwise: the mark isn't under the site's CC BY-NC-SA 4.0 (footerLines in
// src/constants.ts). regulad/brand's README reserves all rights to it.
const LOGO_VECTOR = readFileSync(
    join(process.cwd(), "regulad/brand/data/Logo Vector/Mode=Light/Logo Vector.svg"),
    "utf8",
);

/** The first value of attribute `name` in `markup`, which the export always writes. */
function attribute(markup: string, name: string): string {
    const value = new RegExp(`\\s${name}="([^"]*)"`).exec(markup)?.[1];
    if (value === undefined) throw new Error(`Logo Vector.svg has no ${name}`);
    return value;
}

// Figma sizes the export to the mark's outline at the stroke it was drawn with: the viewBox lies
// half that stroke beyond the path (measured in Chrome: the path spans x 4 to 351.67 and y 4 to
// 324.57 of 0 0 355 325, at stroke-width 8.01082).
const ROOT = /<svg\b[^>]*>/.exec(LOGO_VECTOR)?.[0] ?? "";
const [VIEW_X, VIEW_Y, VIEW_WIDTH, VIEW_HEIGHT] = attribute(ROOT, "viewBox").split(/\s+/).map(Number);
const EXPORT_STROKE = Number(attribute(LOGO_VECTOR, "stroke-width"));

// How many times the export's stroke the logo is drawn with, for tuning by eye. Each logo clamps
// it to at least 1, the drawing as Figma made it, and to at most what makes its stroke as wide on
// screen as the stems of the text beside it (`stemWidth`). Parker chose 2.3 by eye, which draws it
// 1.5 px wide on the work side and 2 px on the play side. The stems would be about 3 and 4 times,
// which merges the face, the curl by the ear and the hand's inner lines into a blot.
const STROKE_MULTIPLIER = 2.3;

/**
 * The logo, `height` em tall with its stroke, and as wide as its proportions, slightly wider than
 * tall, make that. `stemWidth`, in em, is the stem width of the text beside it, which its stroke
 * never exceeds on screen. With `spins`, the pointer spins it (logoSpin.tsx).
 */
export function Logo({
    className,
    height,
    stemWidth,
    spins = false,
}: Readonly<{ className?: string; height: number; stemWidth: number; spins?: boolean }>) {
    // The path's height, without the export's stroke, which the viewBox adds back at the stroke
    // drawn.
    const pathHeight = VIEW_HEIGHT - EXPORT_STROKE;
    // The stroke, in the SVG's units, at which its share of the logo's height is the stem's.
    const stemShare = stemWidth / height;
    const stemStroke = (stemShare * pathHeight) / (1 - stemShare);
    // Should the stem be thinner than the export's stroke, 1 wins, as a minimum does in CSS's clamp().
    const stroke = Math.max(Math.min(STROKE_MULTIPLIER * EXPORT_STROKE, stemStroke), EXPORT_STROKE);
    // The viewBox grows by half the difference between the strokes on every side, so the whole
    // stroke fits and the logo's box bounds what it draws. Where the outline reaches a butt cap end
    // on, as at the bottom, it reaches a little less far than a full half-stroke, so a little room
    // is left there.
    const viewHeight = pathHeight + stroke;
    const grow = (stroke - EXPORT_STROKE) / 2;
    const viewBox = [VIEW_X - grow, VIEW_Y - grow, VIEW_WIDTH + 2 * grow, viewHeight].join(" ");
    const markup = LOGO_VECTOR.replace(ROOT, ROOT.replace(/\sviewBox="[^"]*"/, ` viewBox="${viewBox}"`))
        .replace(/\sstroke="[^"]*"/g, ' stroke="currentColor"')
        .replace(/\sstroke-width="[^"]*"/g, ` stroke-width="${stroke}"`);

    // Its size comes from `height` and its proportions, so a flex row never squeezes it.
    const box = {
        className: cn("inline-block shrink-0", styles.logo, className),
        style: { height: `${height}em`, aspectRatio: (VIEW_WIDTH + 2 * grow) / viewHeight },
    };
    if (spins) return <LogoSpin {...box} height={height} markup={markup} />;
    return (
        <span
            aria-hidden="true"
            {...box}
            // The SVG from Parker's own repository, with its viewBox grown for the stroke and its
            // stroke drawn in the text's colour, at `stroke`.
            dangerouslySetInnerHTML={{ __html: markup }}
        />
    );
}
