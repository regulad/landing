import { headers } from "next/headers";
import { DomUtils, parseDocument } from "htmlparser2";
import { render } from "takumi-js";
import { OMIT_ATTRIBUTE } from "./omit";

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
// - Scripts, and whatever carries OMIT_ATTRIBUTE (omit.ts), such as the clapboard, are left out.
//   What only a script draws, such as the particle background's canvas, is left out with them.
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
        .replace(
            /(?<![\w-])text-decoration\s*:\s*((?:none|underline|overline|line-through)(?:\s+(?:underline|overline|line-through))*)\s*!important/g,
            "text-decoration-line: $1 !important",
        )
        .replace(/(?<![\w-])(border(?:-(?:top|right|bottom|left))?)\s*:\s*([^;{}!]+?)\s*!important/g, (_, property: string, value: string) =>
            splitBorder(property, value),
        );
}

/**
 * The page at `path` of the site at `origin`, laid out in a viewport `scale` times smaller than
 * `size` and drawn at `scale` times, as a screen of that pixel density shows it, as `size`'s RGBA.
 */
export async function pageImage(origin: string, path: string, size: { width: number; height: number }, scale: number): Promise<Buffer> {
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

    const pixels = await render(DomUtils.getOuterHTML(root), {
        ...size,
        devicePixelRatio: scale,
        css,
        format: "raw",
        // Its fonts and images, fetched with the protection bypass, and from the page's origin only.
        images: { fetch: fetchOk, allowUrl: (url) => new URL(url).origin === pageUrl.origin },
    });
    // Over white, as a browser's canvas is where nothing on the page has a background.
    const out = Buffer.alloc(pixels.length);
    for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3] / 255;
        for (let channel = 0; channel < 3; channel++) out[i + channel] = Math.round(pixels[i + channel] * alpha + 255 * (1 - alpha));
        out[i + 3] = 255;
    }
    return out;
}
