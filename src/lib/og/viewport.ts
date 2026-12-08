// The size the OpenGraph images are tuned at, and the viewport their pages are laid out in. They're
// here rather than in pairCard.ts, which imports Node.js's modules, so that the browser can take
// them too: the blog's transition grows a page from its OpenGraph still, laid out as the still is
// (src/components/ui/blogTransition/).

/** OpenGraph's usual card: the size the cards' look is tuned at (PAGE_SCALE). */
export const OG_SIZE = { width: 1200, height: 630 } as const;

/**
 * How many times its size each page is drawn at OG_SIZE, as on a screen of that pixel density: each
 * is laid out in a viewport this many times smaller than OG_SIZE (OG_VIEWPORT), which fills it. Any
 * value of 1 or more works. Up to 1.5625 the viewport is 768 pixels wide or more, Tailwind's md
 * breakpoint, and the work side lays out wide; above it, narrow. A card draws its pages
 * RENDER_DIVISOR times smaller (pairCard.ts).
 */
export const PAGE_SCALE = 1.5;

/** The viewport a page is laid out in at OG_SIZE, in CSS pixels: OG_SIZE, PAGE_SCALE times smaller. */
export const OG_VIEWPORT = { width: OG_SIZE.width / PAGE_SCALE, height: OG_SIZE.height / PAGE_SCALE } as const;
