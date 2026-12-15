import type { NextRequest } from "next/server";
import { FetchError } from "@/lib/og/cachingFetch";
import { requestedScheme } from "@/lib/og/colorScheme";
import { stillResponse } from "@/lib/og/pageStill";

// /og/<path>: the page at /<path>, still, as its OpenGraph image (src/lib/og/pageStill.ts), for a
// page with no counterpart's card, which points to it in its metadata (stillImage). Unlike the cards,
// which are drawn at build (src/lib/og/buildCards.ts), it's drawn when first asked for, from the
// deployment answering, and Vercel's CDN keeps it.
//
// ?mode=light or ?mode=dark draws the page as a browser preferring that scheme shows it, as
// /_github's does, and without one, as the cards are drawn (CARD_COLOR_SCHEME): /play/blog's thumbnails
// ask for the scheme the visitor's browser prefers (BlogBrowser).

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
    // Each URL is drawn once and kept, so any other query, which only makes another URL, is refused.
    const query = request.nextUrl.searchParams;
    if ([...query.keys()].some((key) => key !== "mode") || query.getAll("mode").length > 1) {
        return new Response("an OpenGraph image takes no query but ?mode", { status: 400 });
    }
    const colorScheme = requestedScheme(query);
    if (colorScheme instanceof Response) return colorScheme;
    const path = `/${(await params).path.join("/")}`;
    try {
        return await stillResponse(path, colorScheme);
    } catch (error) {
        // A path that isn't a page of the site has no image. The path is compared as the fetch's URL has it,
        // percent-encoded, whether or not Next.js handed its segments over so.
        if (error instanceof FetchError && error.status === 404 && new URL(error.url).pathname === new URL(path, error.url).pathname) {
            return new Response(null, { status: 404 });
        }
        throw error;
    }
}
