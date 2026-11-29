// The limits an OpenGraph image has to meet, on its size and on the time a fetch of it takes
// (AGENTS.md, "The OpenGraph cards"), which cardResponse (portalCard.ts) warns of and
// scripts/ogTimes.ts measures against. It imports nothing, so that Node.js can run that script on
// its own.

/**
 * The most a card may weigh, in bytes: under Vercel's limit on a function's response body that
 * isn't streamed, "4.5 MB" (its docs, "Vercel Functions Limits", "Request body size"), which covers
 * the whole body. Read as 4,500,000 bytes, the smaller of what MB can mean, it leaves 100,000 for
 * whatever else the response carries. AGENTS.md ("The OpenGraph cards") gives what the scrapers
 * take.
 */
export const CARD_BYTE_LIMIT = 4_400_000;

/**
 * How long each place a card is shown waits for a fetch of it, from the request to the response's
 * last byte (AGENTS.md, "The OpenGraph cards"). A new place adds its own.
 */
const FETCH_TIME_LIMITS_MS = {
    /**
     * Discord: "The whole fetch, including measuring your images and video, must finish within 10
     * seconds" (its docs, "Link previews").
     */
    discord: 10_000,
    /**
     * GitHub's camo, the proxy its READMEs' images come through, which /_github's card is shown by.
     * GitHub publishes no limit. Measured 2026-11-29 through camo URLs that GitHub's Markdown API
     * gave links to a test server: one that waited 3.7 s to answer was served, and one that waited
     * 3.8 s or more got camo's 504 about 4 s after camo was asked, as did one that sent its headers
     * at once and the rest late, so it's on the whole response.
     */
    camo: 4_000,
} as const;

/**
 * The longest a fetch of a card may take: the lowest of FETCH_TIME_LIMITS_MS, by Parker's decision,
 * so that it's shown in every place (AGENTS.md, "The OpenGraph cards").
 */
export const FETCH_TIME_LIMIT_MS = Math.min(...Object.values(FETCH_TIME_LIMITS_MS));

// The network between a scraper and Vercel, assumed rather than measured: Discord doesn't say where
// its fetches come from (its docs, "Link previews"), and GitHub publishes nothing on camo, the proxy
// its READMEs' images come through. Parker set both figures (2026-11-29).
/** A round trip between a scraper and Vercel. */
const ROUND_TRIP_MS = 100;
/** The speed of the link between a scraper and Vercel: 100 Mbit/s. */
const LINK_BITS_PER_SECOND = 100_000_000;

/**
 * The network's share of a fetch of a response of `bytes`: a round trip, and the response's
 * transfer over the link. It makes Parker's budget for drawing a card (2026-11-29): the limit on a
 * fetch, less a round trip, less the card's size at the link's speed, FETCH_TIME_LIMIT_MS −
 * ROUND_TRIP_MS − size ÷ LINK_BITS_PER_SECOND, which is 4 s − 100 ms − size ÷ 100 Mbit/s. A
 * 2.93 MB card has 4 s − 0.1 s − 0.23 s = 3.67 s.
 */
export function networkMs(bytes: number): number {
    return ROUND_TRIP_MS + (bytes * 8 * 1000) / LINK_BITS_PER_SECOND;
}
