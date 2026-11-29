import type { NextRequest } from "next/server";
import { requestOrigin, type ColorScheme } from "@/lib/og/pageImage";
import { cardResponse, portalCard } from "@/lib/og/portalCard";

// /_github: /'s card (src/lib/og/portalCard.ts) at a fixed address, for regulad/landing's
// README.md. The folder's %5F is an underscore: a folder whose name starts with one is private to
// the App Router and never routed. Like the cards, it's drawn when first asked for, from the
// deployment answering, which its reading the request's headers tells Next.js.
//
// ?mode=light or ?mode=dark draws the pages as a browser preferring that scheme shows them, light
// without one, so a README can offer each through <picture>'s prefers-color-scheme sources. Vercel's
// CDN keeps each URL, query and all, on its own.

/** The schemes `mode` takes. */
const MODES: readonly ColorScheme[] = ["light", "dark"];

export async function GET(request: NextRequest) {
    const mode = request.nextUrl.searchParams.get("mode") ?? "light";
    if (!MODES.includes(mode as ColorScheme)) {
        return new Response(`mode must be ${MODES.join(" or ")}`, { status: 400 });
    }
    return cardResponse(await portalCard(await requestOrigin(), "/", "/play", mode as ColorScheme));
}
