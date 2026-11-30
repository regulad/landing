import { cardImageMetadata, pairCardResponse } from "@/lib/og/pairCard";

// /'s card: the page, its tiles turning away onto /play (src/lib/og/pairCard.ts). It comes in the
// format the request takes, an animated WebP first (pairCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata("Parker Wahle's homepage, its tiles turning away onto its classic counterpart");
}

export default async function Image() {
    return pairCardResponse("/", "/play", "/'s OpenGraph card");
}
