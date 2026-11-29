import { requestOrigin } from "@/lib/og/pageImage";
import { cardResponse, portalCard } from "@/lib/og/portalCard";

// /_github: /'s card (src/lib/og/portalCard.ts) at a fixed address, for regulad/landing's
// README.md. The folder's %5F is an underscore: a folder whose name starts with one is private to
// the App Router and never routed. Like the cards, it's drawn when first asked for, from the
// deployment answering, which its reading the request's headers tells Next.js.

export async function GET() {
    return cardResponse(await portalCard(await requestOrigin(), "/", "/play"));
}
