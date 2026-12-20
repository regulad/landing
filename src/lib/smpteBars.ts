// SMPTE color bars, EG 1's at 75%, for the Mermaid 13 extensions that paint a diagram's boxes with them
// (mermaidPacketPaint.ts and mermaidGanttPaint.ts), in the colors the NTSC raster's figure in content/blog/dl30rock.mdx
// draws them in. Their tiers take 8, 1 and 3 of 12 shares of the picture's height, as the NTSC figure's rows do.
//
// An extension's postRender hook can edit the SVG Mermaid drew, but only as Mermaid's allow-list lets it, which the draw
// step checks again after the hook: no <pattern> or <clipPath>, no paint-order, and an element only appended after its
// siblings. So the bars are plain rects, each running on to its box's right edge and each tier to its bottom, under the
// next, so no seam shows between them; a label over them is drawn twice, first stroked in the box's own fill, as a halo.
//
// The casts to Attrs skip only the branding of the allow-list's types: the draw step checks every value written here.
// rehypeMermaid.ts loads this through Node.js's own import(), so it imports nothing Node.js can't load by itself.

import type { ExtensionPlugin } from "mermaid";

type Hook = NonNullable<ExtensionPlugin["postRender"]>;
export type Tree = Parameters<Hook>[0];
export type SvgNode = ReturnType<Tree["find"]>[number];
export type Attrs = NonNullable<Parameters<Tree["append"]>[2]>;
type AttrName = Parameters<Tree["getAttr"]>[1];

/** SMPTE EG 1's color bars at 75%: each tier's share of the picture's height, then its bars' shares of the width. */
const TIERS = [
    [8 / 12, [[1 / 7, "#c0c0c0"], [1 / 7, "#c0c000"], [1 / 7, "#00c0c0"], [1 / 7, "#00c000"], [1 / 7, "#c000c0"], [1 / 7, "#c00000"], [1 / 7, "#0000c0"]]],
    [1 / 12, [[1 / 7, "#0000c0"], [1 / 7, "#131313"], [1 / 7, "#c000c0"], [1 / 7, "#131313"], [1 / 7, "#00c0c0"], [1 / 7, "#131313"], [1 / 7, "#c0c0c0"]]],
    // -I, white, +Q and black at 5/4 of a bar each, then PLUGE's three blacks at 1/3 of a bar each, and black.
    [3 / 12, [[5 / 28, "#00214c"], [5 / 28, "#ffffff"], [5 / 28, "#32006a"], [5 / 28, "#131313"], [1 / 21, "#090909"], [1 / 21, "#131313"], [1 / 21, "#1d1d1d"], [1 / 7, "#131313"]]],
] as const;

/** How wide a label's halo is, in the diagram's units. */
const HALO_WIDTH = 4;

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Where the picture of the bars is, against a box that shows part of it: it spans `left` to `right` across, and is
 * `height` tall, of which the box shows from `offset` down. A box that shows the whole picture is
 * `{ left: x, right: x + width, height, offset: 0 }`.
 */
export type Picture = { left: number; right: number; height: number; offset: number };

/** Appends the part of the bars' picture that `box` shows to `parent`, as rects. */
export function paintBars(tree: Tree, parent: SvgNode, box: Box, picture: Picture) {
    const { left, right, height, offset } = picture;
    let tierStart = 0;
    for (const [share, bars] of TIERS) {
        const tierTop = Math.max(Math.round(tierStart * height), offset) - offset;
        tierStart += share;
        if (tierTop >= box.height) continue;
        let barStart = 0;
        for (const [barShare, color] of bars) {
            const barLeft = Math.max(Math.round(left + barStart * (right - left)), box.x);
            barStart += barShare;
            if (barLeft >= box.x + box.width) continue;
            const rect = { x: barLeft, y: box.y + tierTop, width: box.x + box.width - barLeft, height: box.height - tierTop };
            tree.append(parent, "rect", { ...rect, fill: color } as Attrs);
        }
    }
}

/** Appends a copy of a text element to `parent`, with those of the attributes `names` lists that it has, and `extra`. */
export function copyText(tree: Tree, text: SvgNode, parent: SvgNode, names: readonly AttrName[], extra: Record<string, string | number> = {}) {
    const attrs: Record<string, string | number> = {};
    for (const name of names) {
        const value = tree.getAttr(text, name);
        if (value !== undefined) attrs[name] = value;
    }
    const copy = tree.append(parent, "text", { ...attrs, ...extra } as Attrs);
    const content = tree.children(text).map((child) => tree.textOf(child) ?? "").join("");
    if (content !== "") tree.appendText(copy, content);
}

/** Appends a label to `parent` over the bars, as a copy over a copy stroked in `fill`, the fill of the box it's in. */
export function haloLabel(tree: Tree, label: SvgNode, parent: SvgNode, names: readonly AttrName[], fill: string | undefined) {
    copyText(tree, label, parent, names, { stroke: fill ?? "none", "stroke-width": HALO_WIDTH, "stroke-linejoin": "round" });
    copyText(tree, label, parent, names);
}
