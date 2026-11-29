import { CARD_TYPE, cardResponse, OG_SIZE, portalCard } from "@/lib/og/portalCard";
import { playHome } from "@/lib/og/playHome";
import { workHome } from "@/lib/og/workHome";

// /'s card: the page, through the portal to /play (src/lib/og/portalCard.ts).

export const alt = "Parker Wahle's homepage, turning through a nether portal into its classic counterpart";
export const size = OG_SIZE;
export const contentType = CARD_TYPE;

export default async function Image() {
    return cardResponse(await portalCard(await workHome(), await playHome()));
}
