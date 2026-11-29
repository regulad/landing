import { CARD_TYPE, cardResponse, OG_SIZE, portalCard } from "@/lib/og/portalCard";
import { playHome } from "@/lib/og/playHome";
import { workHome } from "@/lib/og/workHome";

// /play's card: the page, through the portal to / (src/lib/og/portalCard.ts).

export const alt = "Parker's Webzone, turning through a nether portal into its modern counterpart";
export const size = OG_SIZE;
export const contentType = CARD_TYPE;

export default async function Image() {
    return cardResponse(await portalCard(await playHome(), await workHome()));
}
