import { performance } from "node:perf_hooks";
import type { StaticImageData } from "next/image";
import sharp from "sharp";
import { webzoneName } from "@/constants";
import { encodeStill } from "./animation";
import { CARD_TYPES, type StillFormat } from "./formats";
import { CARD_COLOR_SCHEME, type ColorScheme } from "./colorScheme";
import { loadPage, type Site } from "./pageImage";
import { cardResponse, notAcceptable } from "./pairCard";
import { requestedFormat, requestSite } from "./request";
import { OG_SIZE, PAGE_SCALE } from "./viewport";

// The OpenGraph image of a page with no counterpart on the other side, so no card between the two
// (pairCard.ts): the page itself, still, as PNG, as next/og draws its images, or as JPEG for a
// request that takes no PNG. It's drawn as the cards draw their pages (pageImage.ts), at their size
// and scale, in their scheme, or in another that its URL's ?mode asks for, as /play/blog's thumbnails do
// (BlogBrowser).
//
// /og/<path> serves it for the page at <path> (src/app/og/[...path]/route.ts), and a page points to
// it in its metadata (stillImage). It can't be an opengraph-image.tsx beside such a page: Next.js
// gives a metadata image no way to know the page it's for, so one at the root couldn't draw each
// page, and none can sit under a catch-all segment such as /play/[...path], since its URL would follow
// the catch-all.

/** The page at `path` of `site`, still, in `format`, drawn as a browser preferring `colorScheme` shows it. */
export async function pageStill(site: Site, path: string, format: StillFormat, colorScheme: ColorScheme = CARD_COLOR_SCHEME): Promise<Buffer> {
    // The page at the start of its clock, so its particles, if it had any, would be where they start.
    const page = await loadPage(site, path, OG_SIZE, PAGE_SCALE, { colorScheme });
    try {
        return await encodeStill(sharp(await page.at(0), { raw: { ...OG_SIZE, channels: 4 } }), format);
    } finally {
        page.close();
    }
}

/** The formats a still comes in, by preference: PNG, lossless, then JPEG. */
const STILL_FORMATS: readonly StillFormat[] = ["png", "jpeg"];

/**
 * The page at `path` of the site answering this request, still, drawn as a browser preferring
 * `colorScheme` shows it, as an HTTP response (cardResponse) in the format the request takes best
 * of STILL_FORMATS, or a 406 for one that takes neither.
 */
export async function stillResponse(path: string, colorScheme: ColorScheme = CARD_COLOR_SCHEME): Promise<Response> {
    const startedMs = performance.now();
    const format = await requestedFormat(STILL_FORMATS);
    if (!format) return notAcceptable(STILL_FORMATS);
    const still = await pageStill(await requestSite(), path, format, colorScheme);
    return cardResponse(still, `${path}'s ${colorScheme} OpenGraph image`, format, startedMs);
}

/**
 * The OpenGraph image of the play side's page at `path`, titled `title`, a still of it, for its
 * metadata's `openGraph.images`, which draws it as the cards are drawn. Its size and type are
 * given, so a scraper such as Discord's needn't fetch it to measure it. In another `colorScheme`,
 * its URL asks for that by its ?mode (src/app/og/[...path]/route.ts).
 */
export function stillImage(path: string, title: string, colorScheme: ColorScheme = CARD_COLOR_SCHEME) {
    return {
        url: colorScheme === CARD_COLOR_SCHEME ? `/og${path}` : `/og${path}?mode=${colorScheme}`,
        width: OG_SIZE.width,
        height: OG_SIZE.height,
        type: CARD_TYPES.png,
        alt: `${title}, a page of ${webzoneName}`,
    };
}

/**
 * The OpenGraph image of the play side's page at `path`, titled `title`, which /play/blog shows as its thumbnail too:
 * `thumbnail`, an image of its own, if it has one (a content page's opengraphThumbnail, src/lib/content.ts), or else a
 * still of it (stillImage).
 */
export function pageImage(path: string, title: string, thumbnail?: StaticImageData) {
    return thumbnail ? { url: thumbnail.src, width: thumbnail.width, height: thumbnail.height, alt: title } : stillImage(path, title);
}
