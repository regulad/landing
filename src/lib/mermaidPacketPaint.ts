// A Mermaid 13 extension, which rehypeMermaid.ts registers, that paints a packet diagram where its front matter asks,
// under `packetPaint`. Each entry names fields by a range of bytes, as the diagram numbers them, and takes every field
// that lies within it:
//
// - `groups`, a list of `{ bytes: "41-76", color: "#e69f00" }`: a background behind each group's fields, as a
//   flowchart's subgraph is behind its nodes, which follows the group from row to row and reaches past its fields over
//   their byte numbers. Its color is drawn at FILL_OPACITY, over either scheme's page, and whole as its border.
// - `bars`, a list of ranges, such as `"80-127"`: SMPTE color bars across the fields, EG 1's at 75%, in the colors the
//   NTSC raster's figure in content/blog/dl30rock.mdx draws them in. They're one picture whose rows are the fields'
//   rows, stacked without the gaps between them, so the first row shows the picture's top and the last its bottom, as
//   a slice codes a picture's macroblocks, top row first. Its tiers take 8, 1 and 3 of 12 shares of the height, as the
//   NTSC figure's rows do, so three rows put the castellations at the top of the third.
//
// Mermaid's packet diagram draws every field in its theme's fill, with no classDef or style, and nothing in it groups
// fields. An extension's postRender hook can edit the SVG Mermaid drew, but only as Mermaid's allow-list lets it, which
// the draw step checks again after the hook: no <pattern> or <clipPath>, no paint-order, and an element only appended
// after its siblings. So the bars are plain rects, each running on to its field's right edge and each tier to its
// bottom, under the next, so no seam shows between them; a label over them is drawn twice, first stroked in the field's
// own fill, as a halo. A group's background is drawn after every field, with each field's box cut out of it (evenodd),
// and the byte numbers are moved after it, so it covers neither. The room for it is the diagram's own spacing: it
// reaches past its fields across and below by half of `packet.paddingX`, less SPACE, and above by what's left of the
// space over each row. The SVG's viewBox grows to take it in, and with it the size `render()` gives.
//
// The casts to Attrs skip only the branding of the allow-list's types: the draw step checks every value written here.
// rehypeMermaid.ts loads this through Node.js's own import(), so it imports nothing Node.js can't load by itself.

import type { ExtensionPlugin } from "mermaid";

type Hook = NonNullable<ExtensionPlugin["postRender"]>;
type Tree = Parameters<Hook>[0];
type SvgNode = ReturnType<Tree["find"]>[number];
type Attrs = NonNullable<Parameters<Tree["append"]>[2]>;

/** SMPTE EG 1's color bars at 75%: each tier's share of the picture's height, then its bars' shares of the width. */
const TIERS = [
    [8 / 12, [[1 / 7, "#c0c0c0"], [1 / 7, "#c0c000"], [1 / 7, "#00c0c0"], [1 / 7, "#00c000"], [1 / 7, "#c000c0"], [1 / 7, "#c00000"], [1 / 7, "#0000c0"]]],
    [1 / 12, [[1 / 7, "#0000c0"], [1 / 7, "#131313"], [1 / 7, "#c000c0"], [1 / 7, "#131313"], [1 / 7, "#00c0c0"], [1 / 7, "#131313"], [1 / 7, "#c0c0c0"]]],
    // -I, white, +Q and black at 5/4 of a bar each, then PLUGE's three blacks at 1/3 of a bar each, and black.
    [3 / 12, [[5 / 28, "#00214c"], [5 / 28, "#ffffff"], [5 / 28, "#32006a"], [5 / 28, "#131313"], [1 / 21, "#090909"], [1 / 21, "#131313"], [1 / 21, "#1d1d1d"], [1 / 7, "#131313"]]],
] as const;

/** How wide a label's halo is, in the diagram's units. */
const HALO_WIDTH = 4;
/** How opaque a group's background is, and how wide its border. */
const FILL_OPACITY = 0.3;
const BORDER_WIDTH = 1.5;
/** The space left between two groups' backgrounds, in the diagram's units. */
const SPACE = 3;

/** A text element's attributes that a copy of it keeps: those the packet diagram writes on its labels and byte numbers. */
const TEXT_ATTRS = ["class", "x", "y", "text-anchor", "dominant-baseline", "font-size", "font-weight", "fill"] as const;

type Options = { groups: { bytes: string; color: string }[]; bars: string[] };
type Field = { rect: SvgNode; from: number; to: number; x: number; y: number; width: number; height: number };
type Row = { lo: number; hi: number; top: number; bottom: number };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The diagram's `packetPaint`, checked, since its keys are known to Mermaid's validator but their values aren't. */
function options(config: unknown): Options | undefined {
    const raw = isRecord(config) ? config.packetPaint : undefined;
    if (raw === undefined) return undefined;
    const { groups = [], bars = [] } = isRecord(raw) ? raw : {};
    const isGroup = (group: unknown) => isRecord(group) && typeof group.bytes === "string" && typeof group.color === "string";
    if (!Array.isArray(groups) || !groups.every(isGroup)) throw new Error('packetPaint: groups must be a list of { bytes: "a-b", color }');
    if (!Array.isArray(bars) || !bars.every((range) => typeof range === "string")) throw new Error('packetPaint: bars must be a list of "a-b" ranges');
    return { groups, bars } as Options;
}

/** A range of bytes, `"a-b"`, or `"a"` for one. */
function range(text: string): [number, number] {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(text);
    if (match === null) throw new Error(`packetPaint: "${text}" isn't a range of bytes, such as "80-127"`);
    return [Number(match[1]), Number(match[2] ?? match[1])];
}

/** The fields that lie within `bytes`; none fails the build, as a typo. */
function within(fields: readonly Field[], bytes: string): Field[] {
    const [from, to] = range(bytes);
    const found = fields.filter((field) => field.from >= from && field.to <= to);
    if (found.length === 0) throw new Error(`packetPaint: no field lies within bytes ${bytes}`);
    return found;
}

/** Appends a copy of a text element to `parent`, with `extra` attributes. */
function copyText(tree: Tree, text: SvgNode, parent: SvgNode, extra: Record<string, string | number> = {}) {
    const attrs: Record<string, string | number> = {};
    for (const name of TEXT_ATTRS) {
        const value = tree.getAttr(text, name);
        if (value !== undefined) attrs[name] = value;
    }
    const copy = tree.append(parent, "text", { ...attrs, ...extra } as Attrs);
    const content = tree.children(text).map((child) => tree.textOf(child) ?? "").join("");
    if (content !== "") tree.appendText(copy, content);
}

/** Paints the bars across `fields`, inside each field's own group, over its fill and under its outline and label. */
function paintBars(tree: Tree, fields: readonly Field[]) {
    const left = Math.min(...fields.map((field) => field.x));
    const right = Math.max(...fields.map((field) => field.x + field.width));
    const tops = [...new Set(fields.map((field) => field.y))].sort((a, b) => a - b);
    // Where each row starts in the picture, which is its rows stacked without the gaps between them.
    const start = new Map<number, number>();
    let height = 0;
    for (const top of tops) {
        start.set(top, height);
        height += Math.max(...fields.filter((field) => field.y === top).map((field) => field.height));
    }
    for (const field of fields) {
        const group = tree.parent(field.rect)!;
        const label = tree.children(group).find((node) => tree.tag(node) === "text" && tree.getAttr(node, "class") === "packetLabel");
        if (label !== undefined) tree.remove(label);
        const offset = start.get(field.y)!;
        let tierStart = 0;
        for (const [share, bars] of TIERS) {
            const tierTop = Math.max(Math.round(tierStart * height), offset) - offset;
            tierStart += share;
            if (tierTop >= field.height) continue;
            let barStart = 0;
            for (const [barShare, color] of bars) {
                const barLeft = Math.max(Math.round(left + barStart * (right - left)), field.x);
                barStart += barShare;
                if (barLeft >= field.x + field.width) continue;
                const box = { x: barLeft, y: field.y + tierTop, width: field.x + field.width - barLeft, height: field.height - tierTop };
                tree.append(group, "rect", { ...box, fill: color } as Attrs);
            }
        }
        const { x, y, width, height: fieldHeight } = field;
        tree.append(group, "rect", { x, y, width, height: fieldHeight, fill: "none", stroke: tree.getAttr(field.rect, "stroke") } as Attrs);
        if (label !== undefined) {
            const halo = { stroke: tree.getAttr(field.rect, "fill") ?? "none", "stroke-width": HALO_WIDTH, "stroke-linejoin": "round" };
            copyText(tree, label, group, halo);
            copyText(tree, label, group);
        }
    }
}

/** The outline of rows of boxes, each joined to the next across the gap between them where they overlap, as path data. */
function outline(rows: readonly Row[]): string {
    const runs: Row[][] = [];
    for (const row of rows) {
        const run = runs.at(-1);
        const last = run?.at(-1);
        if (run && last && Math.max(last.lo, row.lo) < Math.min(last.hi, row.hi)) run.push(row);
        else runs.push([row]);
    }
    return runs
        .map((run) => {
            // Down the right side, then up the left, stepping in and out at each gap.
            const points: [number, number][] = [[run[0].lo, run[0].top], [run[0].hi, run[0].top]];
            run.forEach((row, i) => {
                points.push([row.hi, row.bottom]);
                const next = run[i + 1];
                if (next) {
                    const edge = Math.min(row.hi, next.hi);
                    points.push([edge, row.bottom], [edge, next.top], [next.hi, next.top]);
                }
            });
            for (let i = run.length - 1; i >= 0; i--) {
                const row = run[i];
                points.push([row.lo, row.bottom]);
                const previous = run[i - 1];
                if (previous) {
                    const edge = Math.max(row.lo, previous.lo);
                    points.push([row.lo, row.top], [edge, row.top], [edge, previous.bottom]);
                }
            }
            return `M${points.map(([x, y]) => `${x} ${y}`).join("L")}Z`;
        })
        .join("");
}

/** Paints each group's background, after every field, and moves the byte numbers after it; grows the viewBox to fit. */
function paintGroups(tree: Tree, svg: SvgNode, fields: readonly Field[], groups: Options["groups"], paddingX: number) {
    const [viewX, viewY, viewWidth, viewHeight] = (tree.getAttr(svg, "viewBox") ?? "").split(/\s+/).map(Number);
    let [minX, minY, maxX, maxY] = [viewX, viewY, viewX + viewWidth, viewY + viewHeight];
    const across = Math.max(0, (paddingX - SPACE) / 2);
    // The space over each row, where its byte numbers are: as much over the first as between rows.
    const above = Math.max(0, Math.min(...fields.map((field) => field.y)) - viewY - SPACE - across);
    const layer = tree.append(svg, "g", { class: "packetGroups" } as Attrs);
    for (const { bytes, color } of groups) {
        const members = within(fields, bytes);
        const rows = [...new Set(members.map((field) => field.y))]
            .sort((a, b) => a - b)
            .map((top): Row => {
                const row = members.filter((field) => field.y === top);
                return {
                    lo: Math.min(...row.map((field) => field.x)) - across,
                    hi: Math.max(...row.map((field) => field.x + field.width)) + across,
                    top: top - above,
                    bottom: top + Math.max(...row.map((field) => field.height)) + across,
                };
            });
        const shape = outline(rows);
        const holes = members.map(({ x, y, width, height }) => `M${x} ${y}h${width}v${height}h${-width}Z`).join("");
        tree.append(layer, "path", { d: shape + holes, fill: color, "fill-opacity": FILL_OPACITY, "fill-rule": "evenodd" } as Attrs);
        tree.append(layer, "path", { d: shape, fill: "none", stroke: color, "stroke-width": BORDER_WIDTH } as Attrs);
        const reach = BORDER_WIDTH / 2;
        minX = Math.min(minX, Math.floor(Math.min(...rows.map((row) => row.lo)) - reach));
        maxX = Math.max(maxX, Math.ceil(Math.max(...rows.map((row) => row.hi)) + reach));
        minY = Math.min(minY, Math.floor(Math.min(...rows.map((row) => row.top)) - reach));
        maxY = Math.max(maxY, Math.ceil(Math.max(...rows.map((row) => row.bottom)) + reach));
    }
    const numbers = tree.append(svg, "g", { class: "packetBytes" } as Attrs);
    for (const text of tree.find((node) => tree.tag(node) === "text" && (tree.getAttr(node, "class") ?? "").startsWith("packetByte"))) {
        copyText(tree, text, numbers);
        tree.remove(text);
    }
    tree.setAttr(svg, "viewBox", [minX, minY, maxX - minX, maxY - minY]);
    const style = tree.getAttr(svg, "style");
    if (style !== undefined) tree.setAttr(svg, "style", style.replace(/max-width:[\d.]+px/, `max-width:${maxX - minX}px`) as Attrs["style"]);
}

export const packetPaint: ExtensionPlugin = {
    id: "packet-paint",
    config: { id: "packet-paint", keys: { packetPaint: { groups: 0, bars: 0 } } },
    postRender(tree, ctx) {
        const asked = options(ctx.config);
        if (asked === undefined) return;
        if (ctx.diagram !== "packet") throw new Error(`packetPaint: paints only a packet diagram, not a ${ctx.diagram} diagram`);
        const fields = tree.find({ tag: "rect", class: "packetBlock" }).map((rect): Field => {
            const number = (name: "x" | "y" | "width" | "height") => Number(tree.getAttr(rect, name));
            const [from, to] = range(tree.getAttr(rect, "data-id") ?? "");
            return { rect, from, to, x: number("x"), y: number("y"), width: number("width"), height: number("height") };
        });
        const barred = [...new Set(asked.bars.flatMap((bytes) => within(fields, bytes)))];
        if (barred.length > 0) paintBars(tree, barred);
        if (asked.groups.length > 0) {
            const { paddingX = 5 } = ((ctx.config as { packet?: { paddingX?: number } }).packet ?? {});
            paintGroups(tree, tree.find({ tag: "svg" })[0], fields, asked.groups, paddingX);
        }
    },
};
