import { createCanvas, loadImage } from "@napi-rs/canvas";
import { JSDOM, VirtualConsole } from "jsdom";
import { cache } from "react";
import { fetchOk } from "@/lib/og/cachingFetch";

// An FLink's icon (src/components/ui/fLink/): the icon a browser would show for the page it links
// to, found and drawn on the server as the page with the link renders, which for every page it's on
// is at build.
//
// It's found as the HTML standard has a browser find a page's icon ("Link type "icon"",
// https://html.spec.whatwg.org/multipage/links.html#rel-icon): the page's <link>s whose rel has the
// `icon` keyword, which `shortcut icon` and `alternate icon` have too, or, without one,
// /favicon.ico, which the standard lets a browser fetch in their place. Choosing among them is left
// to the browser, as long as it takes the last declared of those equally appropriate; this takes
// the biggest by `sizes`, since it's drawn smaller, with `any` and an SVG biggest of all, and the
// last declared of those as big. A link for the dark scheme alone (its `media` asks for
// `prefers-color-scheme: dark`) is passed over while there's another, since a page is light unless
// its browser asks for dark. jsdom parses the page, as it does for the OpenGraph cards, and gives
// each link's href resolved against the page's URL after redirects.
//
// Libraries that find icons were turned down (2026-12-05): metascraper-logo-favicon 5.58.13 ranks
// them much as this does, but its @metascraper/helpers brings re2, a native addon, and a jsdom of
// its own, 30 to the site's 31; open-graph-scraper 6.14.0 takes the first icon link without
// resolving its href, and doesn't fall back to /favicon.ico.
//
// The icon goes into the page as a data URL, rather than linked where it is: a visitor's browser
// then asks no other site for anything, the icon is the one the page was built with, and snapdom
// can read it for the tile transition's capture, which it can't from an origin that doesn't allow
// CORS. It's drawn ICON_PIXELS square, as a PNG, but for a small SVG, which stays as it is: it
// scales, and it keeps any dark variant of its own, a prefers-color-scheme query inside it, which a
// browser evaluates in the page's scheme, as this site's icon has. An SVG in an <img> runs no
// script and loads nothing. An icon that a page's scripts swap for a dark one, as GitHub's do,
// stays light, as a browser running no scripts shows it. @napi-rs/canvas decodes an icon, since its Skia reads ICO, which sharp's
// libvips doesn't, besides PNG, JPEG, GIF, WebP and SVG; of an ICO's images it takes the biggest.

/**
 * How many pixels square an icon is drawn into: 1em of the play side's 16 px text on a screen of 3
 * device pixels to the CSS pixel. Parker tunes it. Each pixel costs the page's HTML bytes twice,
 * since React's payload carries the data URL again.
 */
const ICON_PIXELS = 48;

/**
 * The most bytes an SVG icon may have and stay an SVG: about what the biggest icons drawn as PNGs
 * come to (1 to 4 KB, 2026-12-05). A bigger one is drawn as a PNG too.
 */
const SVG_BYTE_LIMIT = 4_000;

/** How long each fetch may take before the icon is given up on, so a site that hangs can't stall the build. */
const FETCH_TIMEOUT_MS = 10_000;

/** A media query that only a browser preferring the dark scheme matches. */
const DARK_ONLY = /prefers-color-scheme\s*:\s*dark/i;

/** /favicon.ico on the origin of `page`, which a browser may fetch for a page that declares no icon. */
function defaultIcon(page: string): string {
    return new URL("/favicon.ico", page).href;
}

/** `url` fetched through the server's caching client, within FETCH_TIMEOUT_MS. */
function fetchWithin(url: string): Promise<Response> {
    return fetchOk(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
}

/** How big `link`'s icon says it is: its biggest `sizes`, `any`'s and an SVG's as big as can be, or 0 for none. */
function declaredSize(link: Element): number {
    const sizes = (link.getAttribute("sizes") ?? "").toLowerCase().split(/\s+/);
    const href = link.getAttribute("href") ?? "";
    if (sizes.includes("any") || link.getAttribute("type") === "image/svg+xml" || /\.svg$/i.test(href.split(/[?#]/)[0])) {
        return Infinity;
    }
    return Math.max(0, ...sizes.map((size) => Number(/^(\d+)x\d+$/.exec(size)?.[1] ?? 0)));
}

/** The URL of the icon its page declares that a browser would show, or /favicon.ico's on its origin if it declares none. */
async function iconUrl(page: string): Promise<string> {
    const response = await fetchWithin(page);
    if (!response.headers.get("content-type")?.includes("html")) return defaultIcon(page);
    // A console of its own, which goes nowhere: jsdom reports what it can't parse in another site's
    // stylesheets and markup to Node.js's console otherwise.
    const { window } = new JSDOM(await response.text(), { url: response.url, virtualConsole: new VirtualConsole() });
    try {
        // HTMLLinkElements: @types/jsdom's window gives them as any.
        const links: HTMLLinkElement[] = Array.from(window.document.querySelectorAll("link[rel][href]"));
        const icons = links.filter((link) => link.relList.contains("icon"));
        const light = icons.filter((link) => !DARK_ONLY.test(link.getAttribute("media") ?? ""));
        const chosen = (light.length > 0 ? light : icons).reduce<HTMLLinkElement | undefined>(
            (best, link) => (best === undefined || declaredSize(link) >= declaredSize(best) ? link : best),
            undefined,
        );
        return chosen?.href ?? defaultIcon(page);
    } finally {
        window.close();
    }
}

/**
 * `bytes`, an image in any format Skia reads, of media type `type`, as a data URL: an SVG of at most
 * SVG_BYTE_LIMIT as it is, once Skia has read it, and anything else drawn centered into ICON_PIXELS
 * square, as a PNG.
 */
async function iconData(bytes: Buffer, type: string | null): Promise<string> {
    const image = await loadImage(bytes);
    if (!image.width || !image.height) throw new Error("the icon has no size");
    if (type?.split(";")[0].trim().toLowerCase() === "image/svg+xml" && bytes.length <= SVG_BYTE_LIMIT) {
        return `data:image/svg+xml,${encodeURIComponent(bytes.toString("utf8"))}`;
    }
    const scale = ICON_PIXELS / Math.max(image.width, image.height);
    const [width, height] = [image.width * scale, image.height * scale];
    const canvas = createCanvas(ICON_PIXELS, ICON_PIXELS);
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (ICON_PIXELS - width) / 2, (ICON_PIXELS - height) / 2, width, height);
    return `data:image/png;base64,${(await canvas.encode("png")).toString("base64")}`;
}

/**
 * The icon of the page at `page`, an absolute http(s) URL, as a data URL (iconData), or undefined
 * if it has none that can be fetched and decoded, which the server's console is told of. Once for
 * each page in a render.
 */
export const faviconFor = cache(async (page: string): Promise<string | undefined> => {
    // The page's own icon, or /favicon.ico if fetching the page, or the icon it names, fails.
    const tried = new Set<string>();
    const failures: string[] = [];
    for (const find of [() => iconUrl(page), () => Promise.resolve(defaultIcon(page))]) {
        try {
            const icon = await find();
            if (tried.has(icon)) continue;
            tried.add(icon);
            const response = await fetchWithin(icon);
            return await iconData(Buffer.from(await response.arrayBuffer()), response.headers.get("content-type"));
        } catch (error) {
            // undici's fetch fails with "fetch failed", and gives the reason, such as a name that
            // didn't resolve, as its cause.
            failures.push(String((error instanceof Error && error.cause) || error));
        }
    }
    console.warn(`FLink: no icon for ${page}: ${failures.join("; ")}`);
    return undefined;
});
