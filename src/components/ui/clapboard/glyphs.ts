// The clapboard's play and pause glyphs: filled, with corners that ease into their edges. Each
// glyph's viewBox is the glyph's own bounds, so it fills the box it's drawn in. Icon sets draw
// theirs inside a margin: react-icons 5.7.0's filled play and pause from Ionicons, Heroicons,
// Tabler and Bootstrap cover 44-64% of their box's width and 56-75% of its height. figma-squircle
// rounds rectangles only, so the corners are rounded here.

type Point = readonly [x: number, y: number];

export interface Glyph {
  d: string;
  viewBox: string;
}

/** How far back from each corner its curve starts, in the units the shapes below are drawn in. */
const CORNER = 4;

/** The point CORNER units from `from` toward `to`. */
function toward(from: Point, to: Point): Point {
  const scale = CORNER / Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [from[0] + (to[0] - from[0]) * scale, from[1] + (to[1] - from[1]) * scale];
}

/**
 * Where a corner's curve reaches furthest along one axis, if it turns back within the curve. The
 * curve leaves its edge at `a`, turns at the corner `c` and joins the next edge at `b`, with both
 * control points on `c`: B(t) = (1 − t)³a + (1 − (1 − t)³ − t³)c + t³b. Its derivative,
 * 3(1 − t)²(c − a) + 3t²(b − c), is zero where ((1 − t) / t)² = (c − b) / (c − a), which falls
 * inside the curve only when `c` lies beyond both `a` and `b`.
 */
function reach(a: number, c: number, b: number): number[] {
  const ratio = (c - b) / (c - a);
  if (!(ratio > 0)) return [];
  const t = 1 / (1 + Math.sqrt(ratio));
  const s = 1 - t;
  return [s ** 3 * a + (1 - s ** 3 - t ** 3) * c + t ** 3 * b];
}

/**
 * A glyph filling the polygons through `shapes`' corners, each corner rounded by a cubic Bézier that
 * leaves the edge CORNER units before it and joins the next edge CORNER units after it, with both
 * control points on the corner. The curvature is zero where each curve meets its edges, so the
 * corner eases in, as a squircle's does, where a circular arc would bend at once.
 */
function glyph(...shapes: readonly (readonly Point[])[]): Glyph {
  const xs: number[] = [];
  const ys: number[] = [];
  let d = "";
  for (const corners of shapes) {
    corners.forEach((corner, i) => {
      const a = toward(corner, corners.at(i - 1)!);
      const b = toward(corner, corners[(i + 1) % corners.length]);
      d += `${i === 0 ? "M" : "L"}${a} C${corner} ${corner} ${b}`;
      xs.push(a[0], b[0], ...reach(a[0], corner[0], b[0]));
      ys.push(a[1], b[1], ...reach(a[1], corner[1], b[1]));
    });
    d += "Z";
  }
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { d, viewBox: `${left} ${top} ${Math.max(...xs) - left} ${Math.max(...ys) - top}` };
}

/** An equilateral triangle pointing right, 30 tall and 30 × √3/2 ≈ 26 wide. */
export const PLAY = glyph([[0, 0], [26, 15], [0, 30]]);

/** Two bars as wide and tall as the triangle, 9 wide with 8 between them. */
export const PAUSE = glyph(
  [[0, 0], [9, 0], [9, 30], [0, 30]],
  [[17, 0], [26, 0], [26, 30], [17, 30]],
);
