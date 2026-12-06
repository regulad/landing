// A rehype plugin, which next.config.ts runs on content/'s MDX: it draws each ```mermaid code block as a picture, at
// build. Mermaid 13 draws the diagram as SVG in Node.js, without a browser, and the block becomes a paragraph of nothing
// but an image of it, as a Markdown image on a line of its own is, which src/mdx-components.tsx draws as it does a
// photo, with its size, so the play side's load over the modem draws it in bands as it does a photo (modemLine.ts). The
// image is a data URL, as FLink's icons are, so it runs after rehype-mdx-import-media, which makes an import of any URL
// that isn't http(s) or a path from the root, a data URL's included, and before rehypeHighlight.ts, which would
// highlight the block's source.
//
// - Dark mode: Mermaid's `auto` theme, whose stylesheet inside the SVG colors it for prefers-color-scheme, as the site's
//   icon's does (AGENTS.md, "Dark mode").
// - Its face: Arimo, the open face metric-compatible with Arial, beside the play side's Tinos and Cousine. An image can
//   neither use the page's faces nor fetch any, so the SVG carries each face it draws with, Fontsource's latin file of
//   it whole, rather than leaving its text to the device's fonts (AGENTS.md, "Goals"). Without a DOM, Mermaid measures
//   text from tables of a few fonts' advances, and a family it has no table for, as Arimo, by Arial's, which Arimo
//   matches. The tables cover only ASCII and Latin-1, as the latin file does: other text is measured as an average
//   letter, and drawn in the device's fonts.
// - Its alt text: the diagram's accTitle and accDescr, or its source without them.
// - A diagram Mermaid can't parse fails the build at its line. Mermaid's warnings, such as for an icon (`fa:fa-car`),
//   which it draws only with an icons plugin, which this doesn't register, go to the build's log, since @mdx-js/loader
//   reports a file's errors but not its warnings.
//
// @next/mdx loads this with Node.js's own import(), not through the bundler, so it imports nothing Node.js can't load by
// itself.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createMermaid } from "mermaid";

/** What this reads and writes of a hast node; hast's own types aren't one of the site's dependencies. */
type HastNode = {
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: HastNode[];
    position?: { start: { line: number } };
};

/** What this uses of a VFile; vfile's own types aren't one of the site's dependencies either. */
type File = {
    path?: string;
    fail(reason: string, options: { place: { line: number; column?: number }; cause: unknown }): never;
};

/**
 * Mermaid's config for every diagram, under what its own front matter sets: its theme, and the family it draws with, and
 * is measured as, Arimo, alone, since it's always there. The OpenGraph images' Takumi warns of a family no font provides.
 */
const CONFIG = { theme: "auto", fontFamily: "Arimo" } as const;

/** Arimo's faces a diagram may draw with: Mermaid marks text only bold or italic, by attribute or in its stylesheet. */
const FACES = [
    { weight: 400, style: "normal", needed: () => true },
    { weight: 700, style: "normal", needed: (svg: string) => BOLD.test(svg) },
    { weight: 400, style: "italic", needed: (svg: string) => ITALIC.test(svg) },
    { weight: 700, style: "italic", needed: (svg: string) => BOLD.test(svg) && ITALIC.test(svg) },
] as const;
const BOLD = /font-weight\s*[=:]\s*"?(?:bold|[6-9]00)/;
const ITALIC = /font-style\s*[=:]\s*"?(?:italic|oblique)/;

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
    const mermaid = createMermaid();
    return async (tree: HastNode, file: File) => {
        for (const { parent, index, code } of mermaidBlocks(tree)) {
            const pre = parent.children![index];
            const source = (code.children ?? []).map((child) => child.value ?? "").join("");
            // The block's first line of source, below its fence.
            const firstLine = (pre.position?.start.line ?? 0) + 1;
            const options = { config: CONFIG };
            let model: { accTitle?: string; accDescr?: string };
            let drawn: Awaited<ReturnType<typeof mermaid.render>>;
            try {
                model = (await mermaid.prepare(source, options)).parse.model as typeof model;
                drawn = await mermaid.render("diagram", source, options);
            } catch (error) {
                const { line = 1, column = 1 } = error as { line?: number; column?: number };
                file.fail(`Mermaid can't draw this diagram: ${(error as Error).message}`, {
                    place: { line: firstLine + line - 1, column },
                    cause: error,
                });
            }
            for (const warning of drawn.warnings) {
                console.warn(`Mermaid: ${file.path}:${firstLine}: ${warning.message}`);
            }

            const faces = FACES.filter((face) => face.needed(drawn.svg)).map((face) => fontFace(face.weight, face.style));
            // Mermaid's SVG inside one that carries the faces, rather than a stylesheet put into Mermaid's own markup.
            const width = Math.ceil(drawn.width);
            const height = Math.ceil(drawn.height);
            const svg =
                `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
                `<style>${faces.join("")}</style>${drawn.svg}</svg>`;
            const alt = [model.accTitle, model.accDescr].filter(Boolean).join(": ") || source.trim();
            const image: HastNode = {
                type: "element",
                tagName: "img",
                properties: { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt, width, height },
                children: [],
            };
            parent.children![index] = { type: "element", tagName: "p", properties: {}, children: [image], position: pre.position };
        }
    };
}
