// The sleight overlay: the tile grid's borders, drawn over the live page the moment the clapboard is
// clicked and faded in. The page is captured and the final overlay prepared behind it meanwhile;
// the final overlay then replaces it in one frame, unnoticed, since it draws the same borders on
// the same device pixels (tileGrid.ts). It hides once the new route has committed, before the
// tiles turn away, so nothing lies between them and the new page.

// With its extension, so that Node.js can load this module for the OpenGraph cards, which the
// site's adapter draws at build (src/lib/og/buildCards.ts).
import {
  BORDER_ALPHA,
  BORDER_FADE_EASING,
  BORDER_FADE_MS,
  BORDER_GREY,
  borderPixels,
  devicePixels,
  edge,
  gridFor,
  type Viewport,
} from "./tileGrid.ts";

/**
 * What drawBorders draws with: a 2D context over a canvas of the viewport's device pixels, the
 * browser's or @napi-rs/canvas's, which the OpenGraph cards draw the transition with
 * (src/lib/og/cardTiles.ts).
 */
export interface BorderContext {
  fillStyle: unknown;
  beginPath(): void;
  rect(x: number, y: number, width: number, height: number): void;
  fill(fillRule?: CanvasFillRule): void;
}

/**
 * Draws the grid's borders for `viewport` with `context`: a band along every edge between tiles,
 * and along the viewport's own edges, each a tile's inset border wide on either side of the edge.
 */
export function drawBorders(context: BorderContext, viewport: Viewport): void {
  const { width, height } = devicePixels(viewport);
  const { columns, rows } = gridFor(viewport);
  const border = borderPixels(viewport.dpr);
  context.beginPath();
  for (let i = 0; i <= columns; i++) context.rect(edge(i, columns, width) - border, 0, 2 * border, height);
  for (let j = 0; j <= rows; j++) context.rect(0, edge(j, rows, height) - border, width, 2 * border);
  context.fillStyle = `rgb(${BORDER_GREY} ${BORDER_GREY} ${BORDER_GREY} / ${BORDER_ALPHA})`;
  // One fill of one path, so where bands cross they aren't painted twice: the final overlay's
  // shader colours each pixel of a border once.
  context.fill("nonzero");
}

/** Draws the grid's borders for `viewport` onto `canvas`, sized to it (drawBorders). */
export function drawSleight(canvas: HTMLCanvasElement, viewport: Viewport): void {
  const { width, height } = devicePixels(viewport);
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, width, height);
  drawBorders(context, viewport);
}

/** Fades the borders in, on the compositor. */
export function fadeIn(canvas: HTMLCanvasElement): Animation {
  return canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: BORDER_FADE_MS,
    easing: BORDER_FADE_EASING,
    fill: "forwards",
  });
}
