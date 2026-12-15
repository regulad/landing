import type { NextRequest } from "next/server";
import { githubCard } from "@/lib/og/cards";
import { requestedScheme } from "@/lib/og/colorScheme";
import { pairCardResponse } from "@/lib/og/request";

// /_github: /'s card (src/lib/og/pairCard.ts) at a fixed address, for regulad/regulad's README.md,
// Parker's GitHub profile, in an outline of the color opposite its scheme's (OUTLINE_PIXELS).
// The folder's %5F is an underscore: a folder whose name starts with one is private to the App
// Router and never routed. Like the cards, it's drawn at build, in every format and scheme
// (src/lib/og/buildCards.ts), and the proxy sends a request for it to its file (src/proxy.ts), so
// this draws it on request only under `next dev`, which has no build.
//
// It's the one card whose scheme can be chosen: ?mode=light or ?mode=dark draws the pages as a
// browser preferring that scheme shows them, and without one, as every card is drawn
// (CARD_COLOR_SCHEME), so a README can offer each through <picture>'s prefers-color-scheme sources.

export async function GET(request: NextRequest) {
    const colorScheme = requestedScheme(request.nextUrl.searchParams);
    if (colorScheme instanceof Response) return colorScheme;
    return pairCardResponse(githubCard(colorScheme));
}
