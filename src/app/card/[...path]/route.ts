import type { NextRequest } from "next/server";
import { CARD_FILE, pairCardResponse } from "@/lib/og/pairCard";
import { COUNTERPARTS } from "@/lib/pairs";

// /card/<path>/card.webp: the card of the paired page at /<path> (src/lib/og/pairCard.ts), its tiles turning away onto
// its counterpart (src/lib/pairs.ts), and /card/card.webp /'s, which the page names in its metadata (cardImage). It
// comes in the format the request takes, an animated WebP first (pairCardResponse), which og:image:type names, from a
// URL ending in .webp (CARD_FILE). Like the stills at /og/, it's drawn when first asked for, from the deployment
// answering, and Vercel's CDN keeps it. It's a route of its own, outside /play, since everything under /play is a page
// (src/app/play/@footer/[...path]/page.tsx).

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
    // Each URL is drawn once and kept, so a query, which only makes another URL, is refused, as /og/ refuses one.
    if (request.nextUrl.search) return new Response("a card takes no query", { status: 400 });
    const segments = (await params).path;
    const from = `/${segments.slice(0, -1).join("/")}`;
    const to = COUNTERPARTS.get(from);
    if (segments.at(-1) !== CARD_FILE || to === undefined) return new Response(null, { status: 404 });
    return pairCardResponse(from, to, `${from}'s OpenGraph card`);
}
