import { cardImageMetadata, portalCardResponse } from "@/lib/og/portalCard";

// /play's card: the page, through the portal to / (src/lib/og/portalCard.ts). It comes in the
// format the request takes, an animated WebP first (portalCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata("Parker's Webzone, turning through a nether portal into its modern counterpart");
}

export default async function Image() {
    return portalCardResponse("/play", "/", "/play's OpenGraph card");
}
