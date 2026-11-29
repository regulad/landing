import { CARD_TYPES } from "@/lib/og/animation";
import { OG_SIZE, portalCardResponse } from "@/lib/og/portalCard";

// /play's card: the page, through the portal to / (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names.

export const alt = "Parker's Webzone, turning through a nether portal into its modern counterpart";
export const size = OG_SIZE;
export const contentType = CARD_TYPES.webp;

export default async function Image() {
    return portalCardResponse("/play", "/", "/play's OpenGraph card");
}
