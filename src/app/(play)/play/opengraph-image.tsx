import { cardImageMetadata, pairCardResponse } from "@/lib/og/pairCard";
import { webzoneName } from "@/constants";

// /play's card: the page, its tiles turning away onto / (src/lib/og/pairCard.ts). It comes in the
// format the request takes, an animated WebP first (pairCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata(`${webzoneName}, its tiles turning away onto its modern counterpart`);
}

export default async function Image() {
    return pairCardResponse("/play", "/", "/play's OpenGraph card");
}
