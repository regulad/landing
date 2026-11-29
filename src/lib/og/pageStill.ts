import sharp from "sharp";
import { loadPage, requestOrigin, type ColorScheme } from "./pageImage";
import { CARD_COLOR_SCHEME, cardResponse, OG_SIZE, PAGE_SCALE } from "./portalCard";

// The OpenGraph image of a page with no counterpart on the other side, so no portal card
// (portalCard.ts): the page itself, still, as PNG, as next/og draws its images. It's drawn as the
// cards draw their pages (pageImage.ts), at their size and scale, in their colour scheme.
//
// /og/<path> serves it for the page at <path> (src/app/og/[...path]/route.ts), and a page points to
// it in its metadata (stillImage). It can't be an opengraph-image.tsx beside such a page: Next.js
// gives a metadata image no way to know the page it's for, so one at the root couldn't draw each
// page, and none can sit under a catch-all segment such as /c/[...path], since its URL would follow
// the catch-all.

/** The MIME type of a still page. */
export const STILL_TYPE = "image/png";

/** The page at `path` of the site at `origin`, still, as PNG, drawn as a browser preferring `colorScheme` shows it. */
export async function pageStill(origin: string, path: string, colorScheme: ColorScheme = CARD_COLOR_SCHEME): Promise<Buffer> {
    // A still has no steps, so its particles, if it had any, would stay where they start.
    const page = await loadPage(origin, path, OG_SIZE, PAGE_SCALE, 0, { colorScheme });
    try {
        return await sharp(await page.next(), { raw: { ...OG_SIZE, channels: 4 } })
            .png({ compressionLevel: 9 })
            .toBuffer();
    } finally {
        page.close();
    }
}

/** The page at `path` of the site answering this request, still, as an HTTP response (cardResponse). */
export async function stillResponse(path: string): Promise<Response> {
    return cardResponse(await pageStill(await requestOrigin(), path), `${path}'s OpenGraph image`, STILL_TYPE);
}

/**
 * The OpenGraph image of the page at `path`, a still of it, for its metadata's `openGraph.images`.
 * Its size and type are given, so a scraper such as Discord's needn't fetch it to measure it.
 */
export function stillImage(path: string) {
    return { url: `/og${path}`, width: OG_SIZE.width, height: OG_SIZE.height, type: STILL_TYPE };
}
