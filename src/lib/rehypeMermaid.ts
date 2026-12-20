// A rehype plugin, which next.config.ts runs on content/'s MDX: it draws each ```mermaid code block as a picture, at
// build. Mermaid 13 draws the diagram as SVG in Node.js, without a browser, and the block becomes a paragraph of nothing
// but an image of it, as a Markdown image on a line of its own is, which src/mdx-components.tsx draws as it does a
// photo, with its size. The image is a data URL, as FLink's icons are, so it runs after rehype-mdx-import-media, which makes an import of any URL
// that isn't http(s) or a path from the root, a data URL's included, and before rehypeHighlight.ts, which would
// highlight the block's source.
//
// - Dark mode: Mermaid draws the diagram twice, in redux-color, its default theme, and in redux-dark-color, that
//   theme's dark counterpart, and the SVG carries both, with the stylesheet that shows the one for prefers-color-scheme
//   (colorSchemeSwitch.ts), as the site's icon does. Mermaid 13.0.0-beta.5's own `auto` theme gives only its named
//   colors a dark value: a palette's colors, such as each subgraph's fill and border, stay the light theme's
//   (`palette()` in @mermaid-js/core's src/theme/theme.ts), so a subgraph stayed pastel in dark mode, under a title in
//   the dark theme's near-white. The two themes lay a diagram out alike; the SVG takes the larger of their sizes anyway.
// - Its face: Arimo, the open face metric-compatible with Arial, beside the play side's Tinos and Cousine. An image can
//   neither use the page's faces nor fetch any, so the SVG carries each face it draws with, Fontsource's latin file of
//   it whole, rather than leaving its text to the device's fonts (AGENTS.md, "Goals"). Without a DOM, Mermaid measures
//   text from tables of a few fonts' advances, and a family it has no table for, as Arimo, by Arial's, which Arimo
//   matches. The tables cover only ASCII and Latin-1, as the latin file does: other text is measured as an average
//   letter, and drawn in the device's fonts.
// - Its icons: `fa:fa-car` and Mermaid 12's other Font Awesome prefixes, which Mermaid's icons extension
//   (@mermaid-js/plugin-icons) draws as SVG shapes from Font Awesome Free 7's Iconify packs, so nothing loads Font
//   Awesome's font or stylesheet. Mermaid's docs register Font Awesome 6's packs, which Iconify archived once 7 came out.
//   Font Awesome's Pro styles and kits (`fal`, `fad`, `fak`) have no free pack, and are shown as written. The icons'
//   license, CC BY 4.0, asks for credit, so each diagram's SVG credits the packs it draws from, from their own info. A
//   pack's loader runs once in a Mermaid instance, for the first diagram that names it, so each diagram gets an
//   instance of its own, whose loaders that run are the packs it draws from.
// - Its paint: a packet diagram's front matter can ask for backgrounds behind groups of its fields, and for SMPTE color
//   bars across fields, under `packetPaint`, which the extension in mermaidPacketPaint.ts draws; a gantt chart's can ask
//   for SMPTE color bars in its sections' bars, under `ganttPaint`, which the extension in mermaidGanttPaint.ts draws.
// - Its alt text: the diagram's accTitle and accDescr, or its source without them.
// - Its own URL, which src/mdx-components.tsx links the image to, so that a click opens the diagram in a new tab, where it
//   can be zoomed: no browser opens a data URL as a page of its own (MDN's "data: URLs", "Security issues"). Each diagram
//   is named by its SVG's SHA-256, as `<hash>.svg`, and the file exports them all, by name, as `diagrams`, which
//   src/app/diagram/[file]/route.ts serves at /diagram/<name>. The image carries that path as a `diagram` prop.
// - A diagram Mermaid can't parse fails the build at its line. Mermaid's warnings, such as for an icon no pack has
//   (`fal:fa-car`), go to the build's log, since @mdx-js/loader reports a file's errors but not its warnings.
//
// @next/mdx loads this with Node.js's own import(), not through the bundler, so it imports nothing Node.js can't load by
// itself.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { icons as iconsExtension } from "@mermaid-js/plugin-icons";
import { createMermaid } from "mermaid";
import { COLOR_SCHEME_SWITCH } from "./colorSchemeSwitch.ts";
import { ganttPaint } from "./mermaidGanttPaint.ts";
import { packetPaint } from "./mermaidPacketPaint.ts";

/** What this reads and writes of a hast node; hast's own types aren't one of the site's dependencies. */
type HastNode = {
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: HastNode[];
    position?: { start: { line: number } };
    data?: unknown;
};

/** What this uses of a VFile; vfile's own types aren't one of the site's dependencies either. */
type File = {
    path?: string;
    fail(reason: string, options: { place: { line: number; column?: number }; cause: unknown }): never;
};

/**
 * Mermaid's config for every diagram, under what its own front matter sets: the family it draws with, and is measured
 * as, Arimo, alone, since it's always there. The OpenGraph images' Takumi warns of a family no font provides.
 */
const CONFIG = { fontFamily: "Arimo" } as const;

/** The theme a diagram is drawn in for each color scheme, by the class colorSchemeSwitch.ts shows it by. */
const THEMES = { light: "redux-color", dark: "redux-dark-color" } as const;

/** Arimo's faces a diagram may draw with: Mermaid marks text only bold or italic, by attribute or in its stylesheet. */
const FACES = [
    { weight: 400, style: "normal", needed: () => true },
    { weight: 700, style: "normal", needed: (svg: string) => BOLD.test(svg) },
    { weight: 400, style: "italic", needed: (svg: string) => ITALIC.test(svg) },
    { weight: 700, style: "italic", needed: (svg: string) => BOLD.test(svg) && ITALIC.test(svg) },
] as const;
const BOLD = /font-weight\s*[=:]\s*"?(?:bold|[6-9]00)/;
const ITALIC = /font-style\s*[=:]\s*"?(?:italic|oblique)/;

/**
 * The icon packs a diagram may draw from, by the prefix it names them with: Font Awesome Free's, for Mermaid 12's label
 * prefixes, `fa` and `fas` its solid style, as Font Awesome 5 and 6's classes were.
 */
const ICON_PACKS = {
    fa: () => import("@iconify-json/fa7-solid"),
    fas: () => import("@iconify-json/fa7-solid"),
    far: () => import("@iconify-json/fa7-regular"),
    fab: () => import("@iconify-json/fa7-brands"),
};

/** An icon pack's info: its name, author and license, among others. */
type PackInfo = Awaited<ReturnType<(typeof ICON_PACKS)[keyof typeof ICON_PACKS]>>["info"];

/** A Mermaid instance for one diagram, which adds the info of each icon pack the diagram names to `used`. */
async function diagramMermaid(used: Set<PackInfo>) {
    const mermaid = createMermaid();
    await mermaid.registerExternalDiagrams([iconsExtension, packetPaint, ganttPaint]);
    mermaid.registerIconPacks(
        Object.entries(ICON_PACKS).map(([name, pack]) => ({
            name,
            loader: async () => {
                const { icons, info } = await pack();
                used.add(info);
                return icons;
            },
        })),
    );
    return mermaid;
}

/** A comment in the SVG crediting an icon pack, from its own info: its name, author and license. */
function credit({ name, version, author, license }: PackInfo): string {
    const parts = [`${name} ${version ?? ""}`.trim(), `by ${author.name}`, author.url, license.title, license.url];
    return `<!-- ${parts.filter(Boolean).join(", ")} -->`;
}

const fontFaces = new Map<string, string>();

/** The @font-face rule of Arimo's face of `weight` and `style`, its latin file inline. */
function fontFace(weight: number, style: string): string {
    const key = `${weight}-${style}`;
    let rule = fontFaces.get(key);
    if (rule === undefined) {
        const path = fileURLToPath(import.meta.resolve(`@fontsource/arimo/files/arimo-latin-${key}.woff2`));
        const data = readFileSync(path).toString("base64");
        rule = `@font-face{font-family:Arimo;font-weight:${weight};font-style:${style};src:url(data:font/woff2;base64,${data}) format("woff2")}`;
        fontFaces.set(key, rule);
    }
    return rule;
}

/** Whether `node` is a ```mermaid block's <pre>, and if so, its <code>. */
function mermaidCode(node: HastNode): HastNode | undefined {
    if (node.type !== "element" || node.tagName !== "pre") return undefined;
    const [code, ...rest] = (node.children ?? []).filter((child) => child.type === "element");
    const className = code?.properties?.className;
    const isMermaid = code?.tagName === "code" && Array.isArray(className) && className.includes("language-mermaid");
    return isMermaid && rest.length === 0 ? code : undefined;
}

/**
 * An ESM export of `diagrams`, an object of each diagram's SVG by its name, for MDX to compile into the file: as estree,
 * which an mdxjsEsm node carries, as rehype-mdx-import-media builds its imports.
 */
function diagramsExport(diagrams: Map<string, string>): HastNode {
    const literal = (value: string) => ({ type: "Literal", value });
    const properties = [...diagrams].map(([name, svg]) => ({
        type: "Property",
        kind: "init",
        method: false,
        shorthand: false,
        computed: false,
        key: literal(name),
        value: literal(svg),
    }));
    const declaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [{ type: "VariableDeclarator", id: { type: "Identifier", name: "diagrams" }, init: { type: "ObjectExpression", properties } }],
    };
    const body = [{ type: "ExportNamedDeclaration", declaration, specifiers: [], source: null, attributes: [] }];
    return { type: "mdxjsEsm", value: "", data: { estree: { type: "Program", sourceType: "module", body } } };
}

/** Every ```mermaid block in `node`, with its parent and where it sits there. */
function mermaidBlocks(node: HastNode, found: { parent: HastNode; index: number; code: HastNode }[] = []) {
    node.children?.forEach((child, index) => {
        const code = mermaidCode(child);
        if (code) found.push({ parent: node, index, code });
        else mermaidBlocks(child, found);
    });
    return found;
}

export default function rehypeMermaid() {
    return async (tree: HastNode, file: File) => {
        const diagrams = new Map<string, string>();
        for (const { parent, index, code } of mermaidBlocks(tree)) {
            const packs = new Set<PackInfo>();
            const mermaid = await diagramMermaid(packs);
            const pre = parent.children![index];
            const source = (code.children ?? []).map((child) => child.value ?? "").join("");
            // The block's first line of source, below its fence.
            const firstLine = (pre.position?.start.line ?? 0) + 1;
            let model: { accTitle?: string; accDescr?: string };
            const drawings: ({ scheme: string } & Awaited<ReturnType<typeof mermaid.render>>)[] = [];
            try {
                model = (await mermaid.prepare(source, { config: CONFIG })).parse.model as typeof model;
                for (const [scheme, theme] of Object.entries(THEMES)) {
                    // The id prefixes the ids inside the drawing, so the two drawings' don't collide.
                    drawings.push({ scheme, ...(await mermaid.render(scheme, source, { config: { ...CONFIG, theme } })) });
                }
            } catch (error) {
                const { line = 1, column = 1 } = error as { line?: number; column?: number };
                file.fail(`Mermaid can't draw this diagram: ${(error as Error).message}`, {
                    place: { line: firstLine + line - 1, column },
                    cause: error,
                });
            }
            for (const warning of new Set(drawings.flatMap((drawn) => drawn.warnings.map(({ message }) => message)))) {
                console.warn(`Mermaid: ${file.path}:${firstLine}: ${warning}`);
            }

            // Mermaid's SVGs inside one that carries the faces, the icons' credits and the stylesheet that shows one of
            // them, rather than putting those into Mermaid's own markup.
            const drawn = drawings.map(({ scheme, svg }) => `<g class="${scheme}">${svg}</g>`).join("");
            const faces = FACES.filter((face) => face.needed(drawn)).map((face) => fontFace(face.weight, face.style));
            const width = Math.ceil(Math.max(...drawings.map((drawing) => drawing.width)));
            const height = Math.ceil(Math.max(...drawings.map((drawing) => drawing.height)));
            const svg =
                `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
                `${[...packs].map(credit).join("")}<style>${faces.join("")}${COLOR_SCHEME_SWITCH}</style>${drawn}</svg>`;
            const alt = [model.accTitle, model.accDescr].filter(Boolean).join(": ") || source.trim();
            const name = `${createHash("sha256").update(svg).digest("hex")}.svg`;
            diagrams.set(name, svg);
            const image: HastNode = {
                type: "element",
                tagName: "img",
                properties: { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt, width, height, diagram: `/diagram/${name}` },
                children: [],
            };
            parent.children![index] = { type: "element", tagName: "p", properties: {}, children: [image], position: pre.position };
        }
        if (diagrams.size > 0) tree.children?.unshift(diagramsExport(diagrams));
    };
}
