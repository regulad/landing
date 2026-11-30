import { cardImageMetadata, portalCardResponse } from "@/lib/og/portalCard";

// /connect's card: the page, through the portal to /contact (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata("Parker's Webzone's Connect page, turning through a nether portal into its modern counterpart");
}

export default async function Image() {
    return portalCardResponse("/connect", "/contact", "/connect's OpenGraph card");
}
