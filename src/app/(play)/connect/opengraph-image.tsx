import { requestOrigin } from "@/lib/og/pageImage";
import { CARD_TYPE, cardResponse, OG_SIZE, portalCard } from "@/lib/og/portalCard";

// /connect's card: the page, through the portal to /contact (src/lib/og/portalCard.ts).

export const alt = "Parker's Webzone's Connect page, turning through a nether portal into its modern counterpart";
export const size = OG_SIZE;
export const contentType = CARD_TYPE;

export default async function Image() {
    return cardResponse(await portalCard(await requestOrigin(), "/connect", "/contact"), "/connect's OpenGraph card");
}
