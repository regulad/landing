// The sleight overlay: the tile grid's borders, drawn over the live page the moment the clapboard is
// clicked and faded in. The page is captured and the final overlay prepared behind it meanwhile;
// the final overlay then replaces it in one frame, unnoticed, since it draws the same borders on
// the same device pixels (tileGrid.ts). It hides once the new route has committed, before the
// tiles turn away, so nothing lies between them and the new page.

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
} from "./tileGrid";

/**
 * Draws the grid's borders for `viewport` onto `canvas`: a band along every edge between tiles,
 * and along the viewport's own edges, each a tile's inset border wide on either side of the edge.
 */
export function drawSleight(canvas: HTMLCanvasElement, viewport: Viewport): void {
  const { width, height } = devicePixels(viewport);
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const { columns, rows } = gridFor(viewport);
  const border = borderPixels(viewport.dpr);
  const bands = new Path2D();
  for (let i = 0; i <= columns; i++) bands.rect(edge(i, columns, width) - border, 0, 2 * border, height);
  for (let j = 0; j <= rows; j++) bands.rect(0, edge(j, rows, height) - border, width, 2 * border);

  const context = canvas.getContext("2d")!;
  context.clearRect(0, 0, width, height);
  context.fillStyle = `rgb(${BORDER_GREY} ${BORDER_GREY} ${BORDER_GREY} / ${BORDER_ALPHA})`;
  // One fill of one path, so where bands cross they aren't painted twice: the final overlay's
  // shader colours each pixel of a border once.
  context.fill(bands, "nonzero");
}

/** Fades the borders in, on the compositor. */
export function fadeIn(canvas: HTMLCanvasElement): Animation {
  return canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: BORDER_FADE_MS,
    easing: BORDER_FADE_EASING,
    fill: "forwards",
  });
}
