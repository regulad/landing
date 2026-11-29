import { headers } from "next/headers";
import { DomUtils, parseDocument } from "htmlparser2";
import { measure, render } from "takumi-js";
import { OMIT_ATTRIBUTE, PARTICLES_ATTRIBUTE } from "./markers";
import { particleFrames } from "./particles";

/** A node of Takumi's measurement of a page's layout. */
type MeasuredNode = Awaited<ReturnType<typeof measure>>;

// A page of the site as an image, for the OpenGraph cards (portalCard.ts): the page itself, as the
// site serves it, drawn by Takumi (takumi-js) from its own HTML and the stylesheets it links,
// without a browser. Takumi lays out block, inline, flex and grid, applies the stylesheets'
// cascade, @media at the image's viewport included, and reads the fonts their @font-face rules
// name, variable fonts at the weights the page asks for.
//
// The page comes over HTTP, from the deployment answering the request: Next.js has no supported
// way for a route to render another in its own process. Parker is unhappy with this; should it
// break, the replacement is Next.js's internals (AGENTS.md, "The OpenGraph cards").
//
// A few things don't come across as they are, so they're patched (patchCss, and the markup in
// pageImage):
// - Scripts, and whatever carries OMIT_ATTRIBUTE (markers.ts), such as the clapboard, are left out.
//   What only a script draws is left out with them, but for the particle background, whose area
//   (PARTICLES_ATTRIBUTE) gets each frame tsParticles draws (particles.ts), where its canvas goes.
// - :link becomes [href]: Takumi matches neither :link nor :visited, and a fresh visitor has visited
//   nothing, so every link with an href is a :link.
// - Takumi 2.22.1 drops a shorthand that mixes value types when it's !important in a stylesheet,
//   though it applies the longhands (https://github.com/kane50613/takumi/issues/2797). So those
//   the site uses are split: text-decoration becomes text-decoration-line, and border, or a side's,
//   becomes its width, style and colour (splitBorder). Once that's fixed, these patches can go.
// - URLs become absolute, so Takumi fetches fonts and images from the page's own origin.

type Element = ReturnType<typeof DomUtils.findAll>[number];

/** Elements whose content never draws, or that only work in a browser. */
const OMITTED = new Set(["script", "noscript", "template", "link", "meta", "title"]);

/**
 * Headers that let a fetch through Vercel's Deployment Protection, which guards preview deployments:
 * the secret of the project's Protection Bypass for Automation, which Vercel provides as
 * VERCEL_AUTOMATION_BYPASS_SECRET when it has one.
 */
function protectionBypass(): Record<string, string> {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    return secret ? { "x-vercel-protection-bypass": secret } : {};
}

/** `url` fetched with the protection bypass, failing on an error status. */
async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
    const response = await fetch(url, { ...init, headers: { ...init?.headers, ...protectionBypass() } });
    if (!response.ok) throw new Error(`Fetching ${url} for an OpenGraph card: ${response.status} ${response.statusText}`);
    return response;
}

/** The origin of the deployment answering this request, which serves the pages the cards show. */
export async function requestOrigin(): Promise<string> {
    const requestHeaders = await headers();
    const host = requestHeaders.get("host");
    if (!host) throw new Error("The request has no Host header, so there's no site to draw the card's pages from");
    const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() ?? "http";
    return `${protocol}://${host}`;
}

/** The values of border-style, which tell a border shorthand's style from its width and colour. */
const BORDER_STYLES = new Set(["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"]);
/** A border width: a keyword, a length, or a math function, which a colour never is. */
const BORDER_WIDTH = /^(?:thin|medium|thick|[-+]?[\d.]+[a-z%]*|(?:calc|min|max|clamp)\(.*\))$/i;

/**
 * `border` or a side's shorthand, `property`, with `value`, as its width, style and colour
 * longhands, each !important. A part the shorthand leaves out takes its initial value, as it does
 * in the shorthand.
 */
function splitBorder(property: string, value: string): string {
    // Its parts, split at spaces outside parentheses, since a colour such as rgb(0 0 0) has some.
    const parts = value.match(/(?:[^\s(]+|\([^)]*\))+/g) ?? [];
    const style = parts.find((part) => BORDER_STYLES.has(part.toLowerCase()));
    const width = parts.find((part) => part !== style && BORDER_WIDTH.test(part));
    const color = parts.filter((part) => part !== style && part !== width).join(" ");
    return [
        `${property}-width: ${width ?? "medium"} !important`,
        `${property}-style: ${style ?? "none"} !important`,
        `${property}-color: ${color || "currentColor"} !important`,
    ].join("; ");
}

/** A stylesheet's text, from `url`, patched for Takumi (see above). */
function patchCss(text: string, url: URL): string {
    return text
        .replace(/url\((['"]?)([^'")]+)\1\)/g, (match, _quote, reference: string) =>
            reference.startsWith("data:") ? match : `url("${new URL(reference, url).href}")`,
        )
        .replace(/:link(?![\w-])/g, "[href]")
        // next/font's metric fallbacks, "<family> Fallback", name the device's own fonts, which
        // Takumi never reads, and it warns of each on every render.
        .replace(/,\s*(['"]?)[^,;{}'"]+? Fallback\1(?=\s*[;,}!])/g, "")
        .replace(
            /(?<![\w-])text-decoration\s*:\s*((?:none|underline|overline|line-through)(?:\s+(?:underline|overline|line-through))*)\s*!important/g,
            "text-decoration-line: $1 !important",
        )
        .replace(/(?<![\w-])(border(?:-(?:top|right|bottom|left))?)\s*:\s*([^;{}!]+?)\s*!important/g, (_, property: string, value: string) =>
            splitBorder(property, value),
        );
}

/** `pixels`, RGBA, over white, as a browser's canvas is where nothing on the page has a background. */
function overWhite(pixels: Uint8Array): Buffer {
    const out = Buffer.alloc(pixels.length);
    for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3] / 255;
        for (let channel = 0; channel < 3; channel++) out[i + channel] = Math.round(pixels[i + channel] * alpha + 255 * (1 - alpha));
        out[i + 3] = 255;
    }
    return out;
}

/** A page, as a card shows it, a frame at a time. */
export interface Page {
    /** Whether it moves, so that each frame differs from the last. */
    readonly animated: boolean;
    /** Its next frame, a step after the last, as RGBA over white: the same each time for a still page. */
    next(): Promise<Buffer>;
    /** Frees what draws it. */
    close(): void;
}

/** A text no page contains, which finds the particle area's box in Takumi's measurement. */
const MEASURE_MARKER = "og-particles-area-measure-marker";

/**
 * The page at `path` of the site at `origin`, laid out in a viewport `scale` times smaller than
 * `size` and drawn at `scale` times, as a screen of that pixel density shows it, as `size`'s RGBA,
 * a step of `stepMs` a frame. Where it has a particle background (PARTICLES_ATTRIBUTE), tsParticles
 * draws it (particles.ts), a frame a step, and the page is drawn around each.
 */
export async function loadPage(origin: string, path: string, size: { width: number; height: number }, scale: number, stepMs: number): Promise<Page> {
    const pageUrl = new URL(path, origin);
    const document = parseDocument(await (await fetchOk(pageUrl.href)).text(), { lowerCaseAttributeNames: false });

    const stylesheets = DomUtils.findAll((element) => element.name === "link" && element.attribs.rel === "stylesheet", document.children);
    const css = await Promise.all(
        stylesheets.map(async (link) => {
            const url = new URL(link.attribs.href, pageUrl);
            return patchCss(await (await fetchOk(url.href)).text(), url);
        }),
    );

    const omitted = DomUtils.findAll((element: Element) => OMITTED.has(element.name) || OMIT_ATTRIBUTE in element.attribs, document.children);
    for (const element of omitted) DomUtils.removeElement(element);
    for (const image of DomUtils.findAll((element) => element.name === "img", document.children)) {
        if (image.attribs.src) image.attribs.src = new URL(image.attribs.src, pageUrl).href;
        // src alone: Takumi doesn't choose from a srcset.
        delete image.attribs.srcset;
        delete image.attribs.sizes;
    }
    const root = DomUtils.findOne((element) => element.name === "html", document.children);
    if (!root) throw new Error(`${pageUrl.href} has no <html> to draw`);

    // Its fonts and images, fetched with the protection bypass, and from the page's origin only.
    const fetching = { fetch: fetchOk, allowUrl: (url: string) => new URL(url).origin === pageUrl.origin };
    const draw = async (sources: { src: string; data: Uint8Array }[] = []) =>
        overWhite(await render(DomUtils.getOuterHTML(root), { ...size, devicePixelRatio: scale, css, format: "raw", images: { ...fetching, sources } }));

    const area = DomUtils.findOne((element) => PARTICLES_ATTRIBUTE in element.attribs, document.children);
    if (!area) {
        const still = await draw();
        return { animated: false, next: async () => still, close: () => {} };
    }

    // The particle area's CSS size, which only layout knows: Takumi measures the page with a block
    // filling the area, as the frames' image will, holding a marker text that finds its node. The
    // text sits in a block of its own, not loose in the area, which has a ::before, so Takumi would
    // wrap loose text in an anonymous line box of its own.
    const marker = parseDocument(`<div style="display:block;width:100%;height:100%">${MEASURE_MARKER}</div>`).children[0];
    DomUtils.appendChild(area, marker);
    const viewport = { width: size.width / scale, height: size.height / scale };
    const measured = await measure(DomUtils.getOuterHTML(root), { ...viewport, css, images: fetching });
    DomUtils.removeElement(marker);
    const find = (node: MeasuredNode): MeasuredNode | undefined =>
        node.runs.some((run) => run.text.includes(MEASURE_MARKER)) ? node : node.children.map(find).find(Boolean);
    const box = find(measured);
    if (!box) throw new Error(`Takumi's measurement of ${pageUrl.href} has no particle area`);

    // The area shows each frame as the canvas does, filling it.
    const particles = await particleFrames({ width: box.width, height: box.height }, scale, stepMs);
    const image = parseDocument(`<img alt="" style="display:block;width:100%;height:100%">`).children[0] as Element;
    DomUtils.appendChild(area, image);
    let step = 0;
    return {
        animated: true,
        next: async () => {
            // A URL of its own a frame, so Takumi never reuses the last frame's image.
            image.attribs.src = new URL(`/__og-particles/${step++}.png`, pageUrl).href;
            return draw([{ src: image.attribs.src, data: particles.next() }]);
        },
        close: () => particles.close(),
    };
}
