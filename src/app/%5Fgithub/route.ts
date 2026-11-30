import type { NextRequest } from "next/server";
import { COLOR_SCHEMES, type ColorScheme } from "@/lib/og/colorScheme";
import { obsidianBorder } from "@/lib/og/obsidianBorder";
import { CARD_COLOR_SCHEME, portalCardResponse } from "@/lib/og/portalCard";

// /_github: /'s card (src/lib/og/portalCard.ts) at a fixed address, for regulad/regulad's
// README.md, Parker's GitHub profile, in a border of obsidian blocks (src/lib/og/obsidianBorder.ts).
// The folder's %5F is an underscore: a folder whose name starts with one is private to the App
// Router and never routed. Like the cards, it's drawn when first asked for, from the deployment
// answering, which its reading the request's headers tells Next.js.
//
// It's the one card whose scheme can be chosen: ?mode=light or ?mode=dark draws the pages as a
// browser preferring that scheme shows them, and without one, as every card is drawn
// (CARD_COLOR_SCHEME), so a README can offer each through <picture>'s prefers-color-scheme sources.
// Vercel's CDN keeps each URL, query and all, on its own.

export async function GET(request: NextRequest) {
    // Every scheme (COLOR_SCHEMES), which scripts/ogTimes.ts measures it in.
    const mode = request.nextUrl.searchParams.get("mode") ?? CARD_COLOR_SCHEME;
    if (!COLOR_SCHEMES.includes(mode as ColorScheme)) {
        return new Response(`mode must be ${COLOR_SCHEMES.join(" or ")}`, { status: 400 });
    }
    // It opens as the card comes back from the portal to /, rather than on / (startInFade).
    return portalCardResponse("/", "/play", `/_github's ${mode} card`, { colorScheme: mode as ColorScheme, border: obsidianBorder, startInFade: true });
}
