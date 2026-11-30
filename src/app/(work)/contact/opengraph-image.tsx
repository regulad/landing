import { cardImageMetadata, portalCardResponse } from "@/lib/og/portalCard";

// /contact's card: the page, through the portal to /connect (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata("Parker Wahle's contact page, turning through a nether portal into its classic counterpart");
}

export default async function Image() {
    return portalCardResponse("/contact", "/connect", "/contact's OpenGraph card");
}
