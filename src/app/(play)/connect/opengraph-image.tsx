import { CARD_TYPES } from "@/lib/og/formats";
import { CARD_SIZE, portalCardResponse } from "@/lib/og/portalCard";

// /connect's card: the page, through the portal to /contact (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names.

export const alt = "Parker's Webzone's Connect page, turning through a nether portal into its modern counterpart";
export const size = CARD_SIZE;
export const contentType = CARD_TYPES.webp;

export default async function Image() {
    return portalCardResponse("/connect", "/contact", "/connect's OpenGraph card");
}
