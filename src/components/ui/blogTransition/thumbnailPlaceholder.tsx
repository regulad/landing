import { useId } from "react";
import { OMIT_ATTRIBUTE } from "@/lib/og/markers";
import { OG_VIEWPORT } from "@/lib/og/viewport";

// What a still of a page shows on /play/blog (BlogThumbnail) until it has loaded, in place of the blurDataURL
// that next/image's `placeholder="blur"` takes (Parker, 2026-12-08): a still is drawn when it's first asked
// for, which takes seconds (AGENTS.md, "The OpenGraph cards"), and has no blurDataURL, since none exists until
// it's drawn. So it's a fake: a play page as a still shows one, in blocks, blurred, in the page's own colors
// (classic.css's --classic-* tokens), so that it's in the scheme the page is, but muted (Parker, 2026-12-08). It
// throbs while it waits, as a skeleton in a Suspense fallback does, but for a visitor who prefers reduced motion. The
// OpenGraph images leave it out (OMIT_ATTRIBUTE), since Takumi draws a page's images before it draws the page.

/**
 * How far the blocks are blurred, in the viewport's CSS pixels: enough that they read as a page blurred, as a
 * thumbnail of an entry's own is beside them, rather than as a skeleton of one.
 */
const BLUR = 14;

/**
 * How far past the box's edges the page's background goes under the blocks, so that the blur reads background there
 * rather than transparency, as if the page went on past the box (Parker, 2026-12-08): farther than the blur reaches,
 * which is about 3 standard deviations for a Gaussian, and about 2.8 for the three box blurs the Filter Effects spec
 * lets a browser draw one with.
 */
const MARGIN = 4 * BLUR;

/**
 * How saturated the placeholder is, as a share of the page's colors, which at full strength were too strong (Parker,
 * 2026-12-08).
 */
const SATURATION = 0.3;

/**
 * How far down the blocks are moved from where the still draws them, in the viewport's CSS pixels, so that the header's,
 * 8 px from the top, have some clearance from it, and their blur isn't cut off sharply at the edge (Parker, 2026-12-08).
 */
const OFFSET = BLUR;

/**
 * How much of a line of text's block its glyphs cover, about: a block of text drawn whole is far darker than text. The
 * header's logo, name and links are drawn at it too, which, muted, makes their link blue a gray-blue (Parker,
 * 2026-12-08), where whole they were the placeholder's strongest color.
 */
const TEXT_OPACITY = 0.45;

/** One of the page's blocks, with the token it's filled with, so that it follows the scheme. */
type Block = Readonly<{ x: number; y: number; width: number; height: number; fill: string; opacity?: number }>;

/**
 * A play page, in its still's viewport (OG_VIEWPORT), by the boxes of what /og/play/blog/lipsum's still drew there
 * (2026-12-08; the search box's, once it was 13.1875em wide, by /og/play's): the header's logo, name, links, search
 * box and button, and the rule under it; then the title, tags, day, the rule under them, and eight lines of text. The
 * title is wider than lipsum's, as a title is.
 */
const BLOCKS: readonly Block[] = [
    { x: 32, y: 8, width: 39, height: 35, fill: "--classic-link", opacity: TEXT_OPACITY },
    { x: 79, y: 16, width: 187, height: 21, fill: "--classic-link", opacity: TEXT_OPACITY },
    { x: 274, y: 22, width: 53, height: 15, fill: "--classic-link", opacity: TEXT_OPACITY },
    { x: 335, y: 22, width: 31, height: 15, fill: "--classic-link", opacity: TEXT_OPACITY },
    { x: 493, y: 17, width: 211, height: 25, fill: "--classic-border-dark" },
    { x: 495, y: 19, width: 207, height: 21, fill: "--classic-field" },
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

/** The page's background, and the filter's region, past the box's edges by MARGIN. */
const EXTENT = {
    x: -MARGIN,
    y: -MARGIN,
    width: OG_VIEWPORT.width + 2 * MARGIN,
    height: OG_VIEWPORT.height + 2 * MARGIN,
};

/**
 * A still's placeholder, over the whole of its box, behind its image: a play page, in blocks, blurred and muted, which
 * throbs. The throb fades the whole of it, which shows the page's own background behind it, so that only the blocks
 * seem to fade, and the browser's compositor draws it without filtering the blocks again each frame.
 */
export function StillPlaceholder() {
    const filter = useId();
    return (
        <svg
            {...{ [OMIT_ATTRIBUTE]: "" }}
            aria-hidden
            className="absolute inset-0 size-full overflow-hidden motion-safe:animate-pulse"
            viewBox={`0 0 ${OG_VIEWPORT.width} ${OG_VIEWPORT.height}`}
            preserveAspectRatio="none"
        >
            {/* In sRGB, as a CSS filter function's and next/image's blur placeholder's are, rather than SVG's linearRGB. */}
            <filter id={filter} filterUnits="userSpaceOnUse" {...EXTENT} colorInterpolationFilters="sRGB">
                <feGaussianBlur stdDeviation={BLUR} />
                <feColorMatrix type="saturate" values={String(SATURATION)} />
            </filter>
            <g filter={`url(#${filter})`}>
                <rect {...EXTENT} style={{ fill: "var(--classic-canvas)" }} />
                <g transform={`translate(0 ${OFFSET})`}>
                    {BLOCKS.map(({ fill, opacity, ...box }, index) => (
                        <rect key={index} {...box} style={{ fill: `var(${fill})`, fillOpacity: opacity }} />
                    ))}
                </g>
            </g>
        </svg>
    );
}
