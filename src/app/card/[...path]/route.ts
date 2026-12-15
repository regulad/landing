import type { NextRequest } from "next/server";
import { cardAt } from "@/lib/og/cards";
import { pairCardResponse } from "@/lib/og/request";

// /card/<path>/card.webp: the card of the paired page at /<path> (src/lib/og/pairCard.ts), its tiles turning away onto
// its counterpart (src/lib/pairs.ts), and /card/card.webp /'s, which the page names in its metadata (cardImage). It
// comes in the format the request takes, an animated WebP first (CARD_FORMATS), which og:image:type names, from a URL
// ending in .webp (CARD_FILE in src/lib/og/cards.ts). It's drawn at build, in every format (src/lib/og/buildCards.ts),
// and the proxy sends a request for it to its file (src/proxy.ts), so this draws it on request only under `next dev`,
// which has no build. It's a route of its own, outside /play, since everything under /play is a page
// (src/app/play/@footer/[...path]/page.tsx).

export async function GET(request: NextRequest) {
    // Each URL names one card, so a query, which only makes another URL of it, is refused, as /og/ refuses one.
    if (request.nextUrl.search) return new Response("a card takes no query", { status: 400 });
    const card = cardAt(request.nextUrl);
    if (!card) return new Response(null, { status: 404 });
    return pairCardResponse(card);
}
