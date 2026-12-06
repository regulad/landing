import { cardImageMetadata, pairCardResponse } from "@/lib/og/pairCard";
import { webzoneName } from "@/constants";

// /connect's card: the page, its tiles turning away onto /contact (src/lib/og/pairCard.ts). It comes in the
// format the request takes, an animated WebP first (pairCardResponse), which og:image:type names,
// from a URL ending in .webp (cardImageMetadata).

export function generateImageMetadata() {
    return cardImageMetadata(`${webzoneName}'s Connect page, its tiles turning away onto its modern counterpart`);
}

export default async function Image() {
    return pairCardResponse("/connect", "/contact", "/connect's OpenGraph card");
}
