// A Mermaid 13 extension, which rehypeMermaid.ts registers, that paints a gantt chart where its front matter asks, under
// `ganttPaint`: `bars`, a list of section names, such as `["SMPTE grid"]`, fills each bar of those sections with SMPTE
// color bars (smpteBars.ts), the whole picture in each, as each bar stands for one frame. A name no section has fails
// the build, as a typo would. Milestones and `vert` markers are left as they are.
//
// The chart draws every bar and then every bar's label in one group, and an extension can only append an element after
// its siblings (smpteBars.ts), so the color bars come after every label. So every label is drawn again after them, one
// inside a painted bar over a halo in the bar's fill, and the original removed, so none is covered. A painted bar's
// outline is drawn again over its color bars, square, since nothing can clip them to the rounded corners Mermaid gives
// it.
//
// The SVG names each bar's task by its AST id (`data-ast`), but not its section. A section's tasks follow its `section`
// statement in the AST, which postParse reads, into this render's scratch state, for postRender.
//
// The casts to Attrs skip only the branding of the allow-list's types: the draw step checks every value written here.
// rehypeMermaid.ts loads this through Node.js's own import(), so it imports nothing Node.js can't load by itself.

import type { ExtensionPlugin } from "mermaid";
import { type Attrs, copyText, haloLabel, paintBars, type SvgNode, type Tree } from "./smpteBars.ts";

/** A task label's attributes that a copy of it keeps: those the gantt chart writes on them. */
const TEXT_ATTRS = ["class", "data-id", "x", "y", "text-anchor", "font-size", "font-weight", "font-style", "fill"] as const;

/** What this reads of the gantt chart's AST: its statements, flat and in source order. */
type Statement = { id: string; type: string; text?: string };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The diagram's `ganttPaint`, checked, since its keys are known to Mermaid's validator but their values aren't. */
function options(config: unknown): string[] | undefined {
    const raw = isRecord(config) ? config.ganttPaint : undefined;
    if (raw === undefined) return undefined;
    const { bars = [] } = isRecord(raw) ? raw : {};
    if (!Array.isArray(bars) || !bars.every((name) => typeof name === "string")) throw new Error("ganttPaint: bars must be a list of section names");
    return bars as string[];
}

/** An element's classes. */
const classes = (tree: Tree, node: SvgNode) => (tree.getAttr(node, "class") ?? "").split(/\s+/);

export const ganttPaint: ExtensionPlugin = {
    id: "gantt-paint",
    config: { id: "gantt-paint", keys: { ganttPaint: { bars: 0 } } },
    postParse(ast, ctx) {
        // Each task's section, by the task's AST id, as its bar's `data-ast` gives it.
        const sections = new Map<string, string>();
        let section: string | undefined;
        for (const statement of (ast.children ?? []) as Statement[]) {
            if (statement.type === "Section") section = (statement.text ?? "").trim();
            else if (statement.type === "Task" && section !== undefined) sections.set(statement.id, section);
        }
        ctx.state.sections = sections;
        return ast;
    },
    postRender(tree, ctx) {
        const asked = options(ctx.config);
        if (asked === undefined) return;
        if (ctx.diagram !== "gantt") throw new Error(`ganttPaint: paints only a gantt chart, not a ${ctx.diagram} diagram`);
        const sections = ctx.state.sections as Map<string, string>;
        const named = new Set(sections.values());
        for (const name of asked) if (!named.has(name)) throw new Error(`ganttPaint: no section is named "${name}"`);

        const painted = tree.find((node) => {
            if (tree.tag(node) !== "rect") return false;
            const kinds = classes(tree, node);
            if (!kinds.includes("task") || kinds.includes("milestone") || kinds.includes("vert")) return false;
            return asked.includes(sections.get(tree.getAttr(node, "data-ast") ?? "") ?? "");
        });
        if (painted.length === 0) return;
        const group = tree.parent(painted[0])!;
        // Each painted bar's fill, by its task's id, which its label's `data-id` gives too.
        const fills = new Map<string | undefined, string | undefined>();
        for (const rect of painted) {
            const number = (name: "x" | "y" | "width" | "height") => Number(tree.getAttr(rect, name));
            const box = { x: number("x"), y: number("y"), width: number("width"), height: number("height") };
            paintBars(tree, group, box, { left: box.x, right: box.x + box.width, height: box.height, offset: 0 });
            const outline = { stroke: tree.getAttr(rect, "stroke"), "stroke-width": tree.getAttr(rect, "stroke-width") };
            tree.append(group, "rect", { ...box, fill: "none", ...outline } as Attrs);
            fills.set(tree.getAttr(rect, "data-id"), tree.getAttr(rect, "fill"));
        }
        // Inside its bar, a label's class is `taskText`; beside it, `taskTextOutsideRight` or `…Left`.
        for (const label of tree.children(group).filter((node) => tree.tag(node) === "text")) {
            const id = tree.getAttr(label, "data-id");
            if (fills.has(id) && classes(tree, label).includes("taskText")) haloLabel(tree, label, group, TEXT_ATTRS, fills.get(id));
            else copyText(tree, label, group, TEXT_ATTRS);
            tree.remove(label);
        }
    },
};
