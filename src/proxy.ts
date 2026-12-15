import { type NextRequest, NextResponse } from "next/server";
import { cardAt, cardFileUrl } from "@/lib/og/cards";
import { acceptedFormat, CARD_FORMATS } from "@/lib/og/formats";

// Sends a request for an OpenGraph card to the file the build drew it into (src/lib/og/buildCards.ts), in the format
// the request's Accept takes, as the cards' routes chose one when they drew it on request. The file is in Next.js's
// /_next/static/, a hack, which src/lib/searchAdapter.ts's header explains. A request the cards' routes would turn away, a 400, a
// 404 or a 406, goes on to them, as does every request under `next dev`, which has no build, where they draw the card
// on request.
export function proxy(request: NextRequest): NextResponse | undefined {
    if (process.env.NODE_ENV === "development") return undefined;
    const card = cardAt(request.nextUrl);
    const format = card && acceptedFormat(request.headers.get("accept"), CARD_FORMATS);
    if (!card || !format) return undefined;
    const response = NextResponse.rewrite(new URL(cardFileUrl(card, format), request.url));
    // As the routes say it of a card they draw, since the same URL is another file for another Accept.
    response.headers.set("Vary", "Accept");
    // As Vercel sends any static file but Next.js's hashed ones, which are marked immutable (the `onMatch` routes in
    // next/dist/build/adapter/build-complete.js), since a card's file changes with each deployment. `next start` marks
    // every file under /_next/static/ immutable where a response has no Cache-Control yet (router-server.js).
    response.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return response;
}

export const config = {
    // The cards' routes: src/app/card/[...path]/ and src/app/%5Fgithub/.
    matcher: ["/card/:path*", "/_github"],
};
