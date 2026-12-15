import { performance } from "node:perf_hooks";
import { headers } from "next/headers";
import { fetchOk } from "./cachingFetch";
import type { Card } from "./cards";
import { acceptedFormat, CARD_FORMATS, type CardFormat } from "./formats";
import type { Site } from "./pageImage";
import { cardResponse, notAcceptable, pairCard } from "./pairCard";

// The OpenGraph images drawn on request, from the deployment answering it, over HTTP: the stills
// (pageStill.ts), and a card under `next dev` (src/app/card/[...path]/route.ts, src/app/%5Fgithub/route.ts),
// which has no build to draw them at (buildCards.ts). Reading the request's headers is what makes
// Next.js render each on request.

/**
 * Headers that let a fetch through Vercel's Deployment Protection, which guards preview deployments:
 * the secret of the project's Protection Bypass for Automation, which Vercel provides as
 * VERCEL_AUTOMATION_BYPASS_SECRET when it has one.
 */
function protectionBypass(): Record<string, string> {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    return secret ? { "x-vercel-protection-bypass": secret } : {};
}

/**
 * The deployment answering this request, which serves the pages an image shows: its origin, and its
 * files fetched through the images' cache (cachingFetch.ts) with the protection bypass, failing with
 * a FetchError on an error status.
 */
export async function requestSite(): Promise<Site> {
    const requestHeaders = await headers();
    const host = requestHeaders.get("host");
    if (!host) throw new Error("The request has no Host header, so there's no site to draw the image's pages from");
    const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() ?? "http";
    return {
        origin: `${protocol}://${host}`,
        fetch: (url, init) => fetchOk(url, { ...init, headers: { ...init?.headers, ...protectionBypass() } }),
    };
}

/** Of `formats`, in the order given, the first this request's Accept takes (acceptedFormat), or undefined for none. */
export async function requestedFormat<Format extends CardFormat>(formats: readonly Format[]): Promise<Format | undefined> {
    return acceptedFormat((await headers()).get("accept"), formats);
}

/** `card`, drawn for this request, as a response in the format it takes best of CARD_FORMATS (cardResponse). */
export async function pairCardResponse(card: Card): Promise<Response> {
    const startedMs = performance.now();
    const format = await requestedFormat(CARD_FORMATS);
    if (!format) return notAcceptable(CARD_FORMATS);
    const drawn = await pairCard(await requestSite(), card, [format]);
    return cardResponse(drawn.get(format)!, `${card.what} (${format})`, format, startedMs);
}
