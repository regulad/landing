import { CARD_TYPES } from "@/lib/og/formats";
import { CARD_SIZE, portalCardResponse } from "@/lib/og/portalCard";

// /contact's card: the page, through the portal to /connect (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names.

export const alt = "Parker Wahle's contact page, turning through a nether portal into its classic counterpart";
export const size = CARD_SIZE;
export const contentType = CARD_TYPES.webp;

export default async function Image() {
    return portalCardResponse("/contact", "/connect", "/contact's OpenGraph card");
}
