import type { NextRequest } from "next/server";
import { FetchError } from "@/lib/og/cachingFetch";
import { stillResponse } from "@/lib/og/pageStill";

// /og/<path>: the page at /<path>, still, as its OpenGraph image (src/lib/og/pageStill.ts), for a
// page with no counterpart's card, which points to it in its metadata (stillImage). Like the cards, it's
// drawn when first asked for, from the deployment answering, and Vercel's CDN keeps it.

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
    // Each URL is drawn once and kept, so a query, which only makes another URL, is refused.
    if (request.nextUrl.search) return new Response("an OpenGraph image takes no query", { status: 400 });
    const path = `/${(await params).path.join("/")}`;
    try {
        return await stillResponse(path);
    } catch (error) {
        // A path that isn't a page of the site has no image.
        if (error instanceof FetchError && error.status === 404 && new URL(error.url).pathname === path) {
            return new Response(null, { status: 404 });
        }
        throw error;
    }
}
