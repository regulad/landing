import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import styles from "./logo.module.css";

// Parker's mark: regulad/brand's Logo Vector, from the submodule. Its markup goes into the page
// rather than an <img>, so that CSS can draw its stroke in the colour of the text around it, and
// heavier than the export's (STROKE_MULTIPLIER, logo.module.css). It's read at build, as Next.js's own docs read
// files for metadata images, and @vercel/nft traces the read. Mode=Light's export, though the
// stroke's colour is replaced either way.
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
 * The logo drawn `height` em tall beside text whose stems are `stemWidth` em wide: the export's
 * markup with its viewBox grown for the stroke, the stroke in the SVG's units, and the logo's width
 * over its height.
 */
function logoDrawing(height: number, stemWidth: number): { markup: string; stroke: number; aspectRatio: number } {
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
    const markup = LOGO_VECTOR.replace(ROOT, ROOT.replace(/\sviewBox="[^"]*"/, ` viewBox="${viewBox}"`));
    return { markup, stroke, aspectRatio: (VIEW_WIDTH + 2 * grow) / viewHeight };
}

/**
 * The logo, `height` em tall with its stroke, and as wide as its proportions, slightly wider than
 * tall, make that. `stemWidth`, in em, is the stem width of the text beside it, which its stroke
 * never exceeds on screen.
 */
export function Logo({ className, height, stemWidth }: Readonly<{ className?: string; height: number; stemWidth: number }>) {
    const { markup, stroke, aspectRatio } = logoDrawing(height, stemWidth);
    return (
        <span
            aria-hidden="true"
            // Its size comes from `height` and its proportions, so a flex row never squeezes it.
            className={cn("inline-block shrink-0", styles.logo, className)}
            style={{
                height: `${height}em`,
                aspectRatio,
                "--logo-stroke-width": stroke,
            } as CSSProperties}
            // The SVG from Parker's own repository, with its viewBox grown for the stroke.
            dangerouslySetInnerHTML={{ __html: markup }}
        />
    );
}

/**
 * The logo as Logo draws it, as a standalone SVG whose stroke is drawn in `color` by its own
 * attributes rather than by logo.module.css, for renderers without the page's stylesheets, as the
 * OpenGraph cards' Satori is (src/lib/og/). Its width over its height comes with it.
 */
export function logoSvg(height: number, stemWidth: number, color: string): { svg: string; aspectRatio: number } {
    const { markup, stroke, aspectRatio } = logoDrawing(height, stemWidth);
    const svg = markup
        .replace(/\sstroke="[^"]*"/g, ` stroke="${color}"`)
        .replace(/\sstroke-width="[^"]*"/g, ` stroke-width="${stroke}"`);
    return { svg, aspectRatio };
}
