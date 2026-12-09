import { headers } from "next/headers";
import { JSDOM } from "jsdom";
import { measure, render } from "takumi-js";
import { fetchOk } from "./cachingFetch";
import type { ColorScheme } from "./colorScheme";
import { OMIT_ATTRIBUTE, PARTICLES_ATTRIBUTE } from "./markers";
import { particleFrames } from "./particles";

/** A node of Takumi's measurement of a page's layout. */
type MeasuredNode = Awaited<ReturnType<typeof measure>>;

// A page of the site as an image, for the OpenGraph cards (pairCard.ts): the page itself, as the
// site serves it, drawn by Takumi (takumi-js) from its own HTML and the stylesheets it links,
// without a browser. Takumi lays out block, inline, flex and grid, applies the stylesheets'
// cascade, @media at the image's viewport included, and reads the fonts their @font-face rules
// name, variable fonts at the weights the page asks for. The HTML is parsed into a jsdom document,
// the DOM a browser would build from it, which the card changes before Takumi draws it.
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
// - Comments are left out, which draw nothing anyway. Takumi 2.22.1 parses HTML with ultrahtml
//   1.7.0's parse, which @takumi-rs/helpers bundles, and which drops the text just before a comment
//   (https://github.com/natemoo-re/ultrahtml/issues/104): its branch for a comment doesn't commit
//   the text before it, as its branch for a tag does (commitTextNode, in natemoo-re/ultrahtml's
//   src/index.ts). React's server rendering writes <!-- --> between text nodes that sit together,
//   as a content page's tags are, so only the last tag was drawn (2026-12-08). Without the
//   comments, those text nodes are written out as one. Once a Takumi release parses them
//   (https://github.com/kane50613/takumi/issues/2948), this patch can go.
// - A closed <details> keeps only its <summary>, and a drop-down <select> only its selected <option>,
//   which is what a browser draws of them. Takumi 2.22.1 draws every child of both, so /play/blog's still
//   had its filter's box open over its first entry, and its sort's options side by side (2026-12-08;
//   https://github.com/kane50613/takumi/issues/2958, https://github.com/kane50613/takumi/issues/2959).
//   Once a Takumi release fixes one, its half of this patch can go.
// - A <video> becomes an <img> of its poster, its first frame blurred, which ContentVideo draws as
//   its background, as a browser draws it before its first frame, or of an empty SVG of the size
//   it's drawn at without one. Either is laid out by the rules for both, such as Preflight's
//   display: block. Takumi 2.22.1 draws no video: it drew the element's fallback, the alt text, as a
//   line of the link it's in, so the still was laid out shorter than the page (2026-12-08).
// - URLs become absolute, so Takumi fetches fonts and images from the page's own origin, and an
//   image takes the candidate from its srcset that a browser would at the density it's drawn at,
//   the smallest on a card (candidateFor).
// - For the dark page, the stylesheets' prefers-color-scheme queries swap light and dark. Takumi's
//   core matches the scheme its viewport asks for (Viewport::with_color_scheme, the CLI's
//   --color-scheme), but takumi-js 2.22.1's render options can't ask, so it always matches light
//   (https://github.com/kane50613/takumi/issues/2798). The site's CSS keeps everything that changes
//   with the scheme in those queries, with no light-dark() and no system colours, so swapping them
//   draws the dark page whole. Once Takumi takes the scheme, this patch can go.
// - Where nothing on the page has a background, the canvas is a browser's own, light or dark
//   (overCanvas). A browser fills it with the body's background, which Takumi leaves transparent
//   where the body's first child's margin collapses through it; on this site that's the
//   browser's own colour anyway, since the play side's canvas is (classic.css), and the work side
//   covers the whole viewport.
// - @font-face rules whose unicode-range covers nothing the page can draw are left out
//   (pruneFontFaces). next/font gives every page every face's slices, 209 in all, of which a page
//   needs about 23, and with them all Takumi took a quarter longer over each frame of / and /play
//   (2026-11-29). What's drawn is the same.

/** Elements whose content never draws, or that only work in a browser. */
const OMITTED = ["script", "noscript", "template", "link", "meta", "title"];

/**
 * Headers that let a fetch through Vercel's Deployment Protection, which guards preview deployments:
 * the secret of the project's Protection Bypass for Automation, which Vercel provides as
 * VERCEL_AUTOMATION_BYPASS_SECRET when it has one.
 */
function protectionBypass(): Record<string, string> {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    return secret ? { "x-vercel-protection-bypass": secret } : {};
}

/**
 * `url`, from the site's own origin, fetched through the cards' cache (cachingFetch.ts) with the
 * protection bypass, failing with a FetchError on an error status.
 */
function fetchSite(url: string, init?: RequestInit): Promise<Response> {
    return fetchOk(url, { ...init, headers: { ...init?.headers, ...protectionBypass() } });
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

/**
 * A browser's canvas in each scheme, where nothing on the page has a background, as RGB: white, and
 * Chrome's dark Canvas, Blink's LayoutTheme::DefaultSystemColor, which classic.css cites for the play
 * side's dark canvas too.
 */
const CANVAS: Record<ColorScheme, readonly [number, number, number]> = {
    light: [0xff, 0xff, 0xff],
    dark: [0x12, 0x12, 0x12],
};

/** A stylesheet's text, from `url`, patched for Takumi (see above), for a page in `colorScheme`. */
function patchCss(text: string, url: URL, colorScheme: ColorScheme): string {
    return text
        // For the dark page, light and dark swap, since Takumi matches only light.
        .replace(/(prefers-color-scheme\s*:\s*)(light|dark)\b/g, (match, feature: string, scheme: string) =>
            colorScheme === "dark" ? feature + (scheme === "dark" ? "light" : "dark") : match,
        )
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

/**
 * What a renderer may draw that's in no page's text: a space and a no-break space, list markers (a
 * disc, a circle, a square, and an ordered list's digits and full stop), text-overflow's ellipsis,
 * and quotation marks and hyphens.
 */
const RENDERER_TEXT = "\u0020\u00a0•◦▪0123456789.…“”‘’\u2010-";

/**
 * Every code point `document` can draw with `css`: its text, and the attribute values a renderer may
 * draw in an element's place, each in upper and lower case as text-transform may draw it; the text
 * `css` generates (content), its escapes read; and RENDERER_TEXT. More than it draws is harmless: it
 * only keeps a font face it doesn't need.
 */
function drawableCodePoints(document: Document, css: string[]): Set<number> {
    const attributes = Array.from(document.querySelectorAll("[alt], [value], [placeholder]"), (element) =>
        ["alt", "value", "placeholder"].map((name) => element.getAttribute(name) ?? "").join(" "),
    );
    const generated = css.flatMap((sheet) =>
        Array.from(sheet.matchAll(/(?<![\w-])content\s*:\s*([^;}]+)/g), ([, value]) =>
            value.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex: string) => {
                const point = parseInt(hex, 16);
                return point <= 0x10ffff ? String.fromCodePoint(point) : "";
            }),
        ),
    );
    const text = [document.documentElement.textContent ?? "", ...attributes, ...generated, RENDERER_TEXT].join("");
    const points = new Set<number>();
    for (const character of text + text.toUpperCase() + text.toLowerCase()) points.add(character.codePointAt(0)!);
    return points;
}

/** Whether `ranges`, a unicode-range's value, covers any of `points`, or can't be read. */
function coversAny(ranges: string, points: Set<number>): boolean {
    return ranges.split(",").some((range) => {
        const [, start, end] = /^\s*u\+([0-9a-f?]+)(?:-([0-9a-f]+))?\s*$/i.exec(range) ?? [];
        if (!start) return true;
        const low = parseInt(start.replaceAll("?", "0"), 16);
        const high = parseInt(end ?? start.replaceAll("?", "f"), 16);
        for (const point of points) if (point >= low && point <= high) return true;
        return false;
    });
}

/**
 * `css` without the @font-face rules whose unicode-range covers none of `points`, which Takumi would
 * otherwise take in on every frame. A face without a unicode-range stays, as does one that can't be
 * read.
 */
function pruneFontFaces(css: string, points: Set<number>): string {
    return css.replace(/@font-face\s*\{[^}]*\}/g, (face) => {
        const ranges = /unicode-range\s*:\s*([^;}]+)/i.exec(face)?.[1];
        return ranges && !coversAny(ranges, points) ? "" : face;
    });
}

/**
 * The URL of the candidate in `srcset` that a page drawn at `density` pixels to a CSS pixel, `width`
 * pixels wide, takes, or undefined for no srcset or one it can't read: of density descriptors
 * (`1x, 2x`), the smallest that covers `density`, or else the largest, as a browser chooses; of
 * width descriptors (`640w, 750w`), the smallest that covers `width`, or else the largest. No image
 * on the site's pages is wider than the page, so that's at least as wide as a browser would choose
 * from the image's `sizes`, without reading them: a photo drawn across the column is the column's
 * width (mdx-components.tsx). A card draws its pages at under one pixel to a CSS pixel (PAGE_DENSITY
 * in pairCard.ts), so it takes the smallest image either way, which is less for Takumi to fetch and
 * decode on each frame. The site's srcsets are next/image's, whose candidates are a URL without
 * commas or spaces and one descriptor, so that's all this reads: a candidate any other way, or
 * descriptors of both kinds, and it reads none of them.
 */
function candidateFor(srcset: string | null, density: number, width: number): string | undefined {
    if (!srcset) return undefined;
    const candidates = srcset.split(",").map((candidate) => {
        const [url, descriptor = "1x", ...rest] = candidate.trim().split(/\s+/);
        const [, size, kind] = /^(\d+(?:\.\d+)?)([wx])$/.exec(descriptor) ?? [];
        return rest.length || !url || !size ? undefined : { url, size: Number(size), kind };
    });
    if (candidates.some((candidate) => !candidate)) return undefined;
    const read = candidates as { url: string; size: number; kind: string }[];
    if (new Set(read.map(({ kind }) => kind)).size !== 1) return undefined;
    const ascending = read.toSorted((a, b) => a.size - b.size);
    const needed = ascending[0].kind === "w" ? width : density;
    return (ascending.find(({ size }) => size >= needed) ?? ascending.at(-1)!).url;
}

/** `pixels`, RGBA, over `canvas`, as a browser's canvas is where nothing on the page has a background. */
function overCanvas(pixels: Uint8Array, canvas: readonly [number, number, number]): Buffer {
    const out = Buffer.alloc(pixels.length);
    for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3] / 255;
        for (let channel = 0; channel < 3; channel++) out[i + channel] = Math.round(pixels[i + channel] * alpha + canvas[channel] * (1 - alpha));
        out[i + 3] = 255;
    }
    return out;
}

/** A page, as a card shows it, a frame at a time. */
export interface Page {
    /** Whether it moves, so that each frame differs from the last. */
    readonly animated: boolean;
    /**
     * Its frame at `ms` on its own clock, which is the last frame's or later, as opaque RGBA: the same
     * each time for a still page. What moves on it moves by the time since the last frame.
     */
    at(ms: number): Promise<Buffer>;
    /** Frees what draws it. */
    close(): void;
}

/** A text no page contains, which finds the particle area's box in Takumi's measurement. */
const MEASURE_MARKER = "og-particles-area-measure-marker";

/**
 * The page at `path` of the site at `origin`, laid out in a viewport `scale` times smaller than
 * `size` and drawn at `scale` times, as a screen of that pixel density shows it, as `size`'s RGBA,
 * at times on its own clock. Where it has a particle background (PARTICLES_ATTRIBUTE), tsParticles
 * draws it (particles.ts), a frame of its own a frame of the page's. It's drawn as a browser
 * preferring `colorScheme` draws it.
 */
export async function loadPage(
    origin: string,
    path: string,
    size: { width: number; height: number },
    scale: number,
    { colorScheme }: { colorScheme: ColorScheme },
): Promise<Page> {
    const pageUrl = new URL(path, origin);
    const { window } = new JSDOM(await (await fetchSite(pageUrl.href)).text(), { url: pageUrl.href });
    // A DOM Document: @types/jsdom's window gives it as any.
    const document: Document = window.document;
    const closers = [() => window.close()];
    const close = () => closers.forEach((closer) => closer());
    try {
        const linked = await Promise.all(
            Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map(async (link) => {
                const url = new URL(link.getAttribute("href") ?? "", pageUrl);
                return patchCss(await (await fetchSite(url.href)).text(), url, colorScheme);
            }),
        );
        for (const element of document.querySelectorAll([...OMITTED, `[${OMIT_ATTRIBUTE}]`].join(", "))) element.remove();
        // Every comment, which Takumi's parser drops the text before (the header).
        const comments = document.createTreeWalker(document, window.NodeFilter.SHOW_COMMENT);
        const found: Comment[] = [];
        while (comments.nextNode()) found.push(comments.currentNode as Comment);
        for (const comment of found) comment.remove();
        // What a browser draws of a closed <details> and a drop-down <select> (the header).
        for (const details of document.querySelectorAll("details:not([open])")) {
            details.replaceChildren(...details.querySelectorAll(":scope > summary:first-of-type"));
        }
        for (const select of document.querySelectorAll("select")) {
            if (!select.multiple && select.size <= 1) select.replaceChildren(...Array.from(select.selectedOptions).slice(0, 1));
        }
        // A <video> as its poster, or an empty picture of its size (the header).
        for (const video of document.querySelectorAll("video")) {
            const image = document.createElement("img");
            for (const name of ["width", "height", "class", "style"]) {
                const value = video.getAttribute(name);
                if (value !== null) image.setAttribute(name, value);
            }
            const poster = /^url\(["']?(.+?)["']?\)$/.exec(video.style.backgroundImage)?.[1];
            image.style.removeProperty("background-image");
            image.style.removeProperty("background-size");
            const [width, height] = [video.getAttribute("width") ?? "0", video.getAttribute("height") ?? "0"];
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`;
            image.setAttribute("src", poster ? new URL(poster, pageUrl).href : `data:image/svg+xml,${encodeURIComponent(svg)}`);
            image.setAttribute("alt", "");
            video.replaceWith(image);
        }
        for (const image of document.querySelectorAll("img")) {
            // The candidate a browser would take at this density, alone: Takumi doesn't choose from
            // a srcset (candidateFor).
            const src = candidateFor(image.getAttribute("srcset"), scale, size.width) ?? image.getAttribute("src");
            if (src) image.setAttribute("src", new URL(src, pageUrl).href);
            image.removeAttribute("srcset");
            image.removeAttribute("sizes");
        }
        const root = document.documentElement;
        // Only the font faces it can draw with, from what's left of it to draw.
        const drawable = drawableCodePoints(document, linked);
        const css = linked.map((sheet) => pruneFontFaces(sheet, drawable));

        // Its fonts and images, fetched with the protection bypass, and from the page's origin only, or from a data URL,
        // which fetches nothing: a Mermaid diagram's SVG carries its faces as data URLs (src/lib/rehypeMermaid.ts), and
        // Takumi draws its text in a face of its own without them.
        const fetching = {
            fetch: fetchSite,
            allowUrl: (url: string) => /^data:/i.test(url) || new URL(url).origin === pageUrl.origin,
        };
        /** The page as it stands, with `sources` for its images. */
        const draw = async (sources: { src: string; data: Uint8Array }[]) =>
            overCanvas(
                await render(root.outerHTML, { ...size, devicePixelRatio: scale, css, format: "raw", images: { ...fetching, sources } }),
                CANVAS[colorScheme],
            );

        const particles = await particleArea(document, root, size, scale, css, fetching);
        if (!particles) {
            const still = await draw([]);
            return { animated: false, at: async () => still, close };
        }
        closers.push(particles.close);
        return { animated: true, at: (ms) => draw([particles.at(ms)]), close };
    } catch (error) {
        close();
        throw error;
    }
}

/**
 * Where `document`'s particle background draws (PARTICLES_ATTRIBUTE), filled with an image whose
 * source at a time is tsParticles' frame at that time, or undefined for a page without one.
 */
async function particleArea(
    document: Document,
    root: Element,
    size: { width: number; height: number },
    scale: number,
    css: string[],
    fetching: { fetch: typeof fetchSite; allowUrl: (url: string) => boolean },
): Promise<{ at(ms: number): { src: string; data: Uint8Array }; close(): void } | undefined> {
    const area = document.querySelector(`[${PARTICLES_ATTRIBUTE}]`);
    if (!area) return undefined;

    // The particle area's CSS size, which only layout knows: Takumi measures the page with a block
    // filling the area, as the frames' image will, holding a marker text that finds its node. The
    // text sits in a block of its own, not loose in the area, which has a ::before, so Takumi would
    // wrap loose text in an anonymous line box of its own.
    const marker = document.createElement("div");
    marker.setAttribute("style", "display:block;width:100%;height:100%");
    marker.textContent = MEASURE_MARKER;
    area.append(marker);
    const viewport = { width: size.width / scale, height: size.height / scale };
    const measured = await measure(root.outerHTML, { ...viewport, css, images: fetching });
    marker.remove();
    const find = (node: MeasuredNode): MeasuredNode | undefined =>
        node.runs.some((run) => run.text.includes(MEASURE_MARKER)) ? node : node.children.map(find).find(Boolean);
    const box = find(measured);
    if (!box) throw new Error(`Takumi's measurement of ${document.URL} has no particle area`);

    // The area shows each frame as the canvas does, filling it.
    const frames = await particleFrames({ width: box.width, height: box.height }, scale);
    const image = document.createElement("img");
    image.setAttribute("alt", "");
    image.setAttribute("style", "display:block;width:100%;height:100%");
    area.append(image);
    let count = 0;
    return {
        at: (ms) => {
            // A URL of its own a frame, so Takumi never reuses the last frame's image.
            const src = new URL(`/__og-particles/${count++}.png`, document.URL).href;
            image.setAttribute("src", src);
            return { src, data: frames.at(ms) };
        },
        close: () => frames.close(),
    };
}
