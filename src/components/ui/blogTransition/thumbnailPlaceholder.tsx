import { useId } from "react";
import { OMIT_ATTRIBUTE } from "@/lib/og/markers";
import { OG_VIEWPORT } from "@/lib/og/viewport";

// What a still of a page shows on /blog (BlogThumbnail) until it has loaded, in place of the blurDataURL
// that next/image's `placeholder="blur"` takes (Parker, 2026-12-08): a still is drawn when it's first asked
// for, which takes seconds (AGENTS.md, "The OpenGraph cards"), and has no blurDataURL, since none exists until
// it's drawn. So it's a fake: a play page as a still shows one, in blocks, blurred, in the page's own colors
// (classic.css's --classic-* tokens), so that it's in the scheme the page is. The OpenGraph images leave it out
// (OMIT_ATTRIBUTE), since Takumi draws a page's images before it draws the page.

/**
 * How far the blocks are blurred, in the viewport's CSS pixels: enough that they read as a page blurred, as a
 * thumbnail of an entry's own is beside them, rather than as a skeleton of one.
 */
const BLUR = 14;

/** How much of a line of text's block its glyphs cover, about: a block of text drawn whole is far darker than text. */
const TEXT_OPACITY = 0.45;

/** One of the page's blocks, with the token it's filled with, so that it follows the scheme. */
type Block = Readonly<{ x: number; y: number; width: number; height: number; fill: string; opacity?: number }>;

/**
 * A play page, in its still's viewport (OG_VIEWPORT), by the boxes of what /og/c/blog/lipsum's still drew there
 * (2026-12-08): the header's logo, name, links, search box and button, and the rule under it; then the title,
 * tags, day, the rule under them, and eight lines of text. The title is wider than lipsum's, as a title is.
 */
const BLOCKS: readonly Block[] = [
    { x: 32, y: 8, width: 39, height: 35, fill: "--classic-link" },
    { x: 79, y: 16, width: 187, height: 21, fill: "--classic-link" },
    { x: 274, y: 22, width: 53, height: 15, fill: "--classic-link" },
    { x: 335, y: 22, width: 31, height: 15, fill: "--classic-link" },
    { x: 476, y: 17, width: 228, height: 25, fill: "--classic-border-dark" },
    { x: 478, y: 19, width: 224, height: 21, fill: "--classic-field" },
    { x: 709, y: 17, width: 59, height: 25, fill: "--classic-button-face" },
    { x: 8, y: 52, width: 784, height: 1, fill: "--classic-border-dark" },
    { x: 32, y: 80, width: 240, height: 28, fill: "--classic-canvas-text", opacity: TEXT_OPACITY },
    { x: 32, y: 137, width: 116, height: 15, fill: "--classic-canvas-text", opacity: TEXT_OPACITY },
    { x: 32, y: 176, width: 201, height: 12, fill: "--classic-canvas-text", opacity: TEXT_OPACITY },
    { x: 32, y: 210, width: 736, height: 1, fill: "--classic-border-dark" },
    ...Array.from({ length: 8 }, (_, line): Block => ({
        x: 32, y: 231 + line * 19.3, width: line === 7 ? 211 : 736, height: 13, fill: "--classic-canvas-text", opacity: TEXT_OPACITY,
    })),
];

/** A still's placeholder, over the whole of its box, behind its image: a play page, in blocks, blurred. */
export function StillPlaceholder() {
    const filter = useId();
    return (
        <svg
            {...{ [OMIT_ATTRIBUTE]: "" }}
            aria-hidden
            className="absolute inset-0 size-full"
            viewBox={`0 0 ${OG_VIEWPORT.width} ${OG_VIEWPORT.height}`}
            preserveAspectRatio="none"
        >
            <filter id={filter}>
                <feGaussianBlur stdDeviation={BLUR} />
            </filter>
            <rect width="100%" height="100%" style={{ fill: "var(--classic-canvas)" }} />
            <g filter={`url(#${filter})`}>
                {BLOCKS.map(({ fill, opacity, ...box }, index) => (
                    <rect key={index} {...box} style={{ fill: `var(${fill})`, fillOpacity: opacity }} />
                ))}
            </g>
        </svg>
    );
}
