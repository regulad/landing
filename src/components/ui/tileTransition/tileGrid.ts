// The tile grid that both of the transition's overlays draw: the sleight overlay's borders, on the
// main thread (sleightOverlay.ts), and the final overlay's tiles, in its worker
// (finalOverlay.worker.ts). The final overlay replaces the sleight overlay in one frame, so the two
// have to agree to the device pixel; both take their geometry from here, and the transition's look
// is tuned here.

/** The window, in CSS pixels, and the device pixel ratio to draw at. */
export interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

/** A tile's target size, in CSS pixels; the grid rounds up to cover the viewport. */
export const TILE_SIZE = 56;
/** The width of the border inset into each tile, in CSS pixels. */
export const BORDER_WIDTH = 5;
/** #6666, the border's colour: grey 0x66 at alpha 0x66. */
export const BORDER_GREY = 0x66;
export const BORDER_ALPHA = 0x66 / 0xff;
/** How long the sleight overlay takes to fade the borders in, in milliseconds. */
export const BORDER_FADE_MS = 350;
/** The borders' fade-in curve: a steep ease-out, chosen by eye, so they land at once and settle. */
export const BORDER_FADE_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
/** The delay between one diagonal of tiles and the next as they turn away, in milliseconds. */
export const STAGGER_MS = 10;
/** How long each tile takes to turn away, in milliseconds. */
export const FLIP_MS = 350;
/**
 * How far, either way, a tile's start strays from its diagonal's, in milliseconds. Each tile's
 * share is fixed, from a hash of its position (finalOverlay.worker.ts).
 */
export const JITTER_MS = 40;
/**
 * How far into the reveal, the final overlay's tiles turning away, a click on the clapboard during
 * a transition waits to be accepted, in milliseconds: queueing the next transition and starting
 * its sleight overlay's fade (tileTransition.tsx). A reveal that's over sooner (revealDuration)
 * accepts it at its end.
 */
export const MANDATORY_LENGTH_BEFORE_BUFFERED_INPUT_ACCEPTED_MS = 400;

export interface Grid {
  columns: number;
  rows: number;
}

export function gridFor({ width, height }: Viewport): Grid {
  return { columns: Math.ceil(width / TILE_SIZE), rows: Math.ceil(height / TILE_SIZE) };
}

/** How long a reveal lasts on `grid`, at most, in milliseconds: until the last diagonal's latest tile has turned. */
export function revealDuration({ columns, rows }: Grid): number {
  return STAGGER_MS * (columns + rows - 2) + JITTER_MS + FLIP_MS;
}

/** The viewport's size in whole device pixels, which both overlays' canvases take. */
export function devicePixels({ width, height, dpr }: Viewport): { width: number; height: number } {
  return { width: Math.round(width * dpr), height: Math.round(height * dpr) };
}

/**
 * Where edge `i` of `count` tiles falls across `length` device pixels: `i * length / count`
 * rounded to a whole pixel, in integer arithmetic so that the worker's shader (which repeats it
 * with GLSL ints) gets exactly the same pixel.
 */
export function edge(i: number, count: number, length: number): number {
  return Math.floor((2 * i * length + count) / (2 * count));
}

/** The border's width in whole device pixels, at least one. */
export function borderPixels(dpr: number): number {
  return Math.max(1, Math.round(BORDER_WIDTH * dpr));
}
