import { cardResponse, portalCard } from "@/lib/og/portalCard";
import { playHome } from "@/lib/og/playHome";
import { workHome } from "@/lib/og/workHome";

// /_github: /'s card (src/lib/og/portalCard.ts) at a fixed address, for regulad/landing's
// README.md. The folder's %5F is an underscore: a folder whose name starts with one is private to
// the App Router and never routed.

// Built once, at build, like the cards themselves: route handlers are otherwise built per request.
export const dynamic = "force-static";

export async function GET() {
    return cardResponse(await portalCard(await workHome(), await playHome()));
}
