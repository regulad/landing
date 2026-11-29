import { performance } from "node:perf_hooks";
import { headers } from "next/headers";
import Negotiator from "negotiator";
import { minecraftPortal, PORTAL_FRAME_SIZE, PORTAL_FRAMES } from "@/lib/minecraftPortal";
import { AnimationWriter, CARD_TYPES, type CardFormat } from "./animation";
import type { Bordering } from "./obsidianBorder";
import { loadPage, requestOrigin, type ColorScheme, type Page } from "./pageImage";

// The OpenGraph card of a page paired with one on the other side (the clapboard's pairs,
// vtwrapper.tsx): an animation that holds on the page, fades into Minecraft's nether portal
// (src/lib/minecraftPortal.ts) in motion, tiled over the card, fades out of it into the page's
// counterpart, holds there, and comes back the same way, so its loop has no seam. The first frame
// is the whole page, for the sites that show only an animation's first frame. Each page is the top
// of the real page, as the site serves it (pageImage.ts), laid out in a viewport PAGE_SCALE times
// smaller than the card and drawn at PAGE_SCALE times, as a screen of that pixel density shows it.
//
// Every frame is drawn at a tick, but the fades and the portal show only every PASSAGE_STEP-th, to
// keep the card under CARD_BYTE_LIMIT. It comes as an animated WebP, or in another format for a
// request that takes no WebP (animation.ts, portalCardResponse).
//
// A play-side counterpart arrives over the modem, as the site loads a play-side page the visitor
// navigates to (modemPage.ts): blank as it starts to fade in, its nodes coming in through the fade
// and the hold, which waits for it to be in. The page the card starts on never does, since the
// card starts and ends on it whole.
//
// The pages are drawn dark (CARD_COLOR_SCHEME), as a browser preferring dark shows them; only
// /_github takes another scheme, by its ?mode. /_github's card alone has a border too, drawn around
// it (obsidianBorder.ts), which makes the image bigger than OG_SIZE: the card inside is drawn as
// every card is.
//
// It's drawn when it's first asked for, from the deployment answering, since the pages it shows
// only exist once that deployment is serving them, and Vercel's CDN keeps it for the rest of the
// deployment (cardResponse). The scraper that first asks for it waits while it's drawn, so as well
// as weighing under CARD_BYTE_LIMIT, it has to be drawn quickly enough that the whole fetch takes
// less than FETCH_TIME_LIMIT_MS.

/** OpenGraph's usual card. */
export const OG_SIZE = { width: 1200, height: 630 } as const;
/**
 * How many times its size each page is drawn, as on a screen of that pixel density: each is laid
 * out in a viewport this many times smaller than the card, which fills it. Any value of 1 or more
 * works. Up to 1.5625 the viewport is 768 pixels wide or more, Tailwind's md breakpoint, and the
 * work side lays out wide; above it, narrow.
 */
export const PAGE_SCALE = 1.5;

/** The colour scheme the cards draw the pages in, unless /_github is asked for another. */
export const CARD_COLOR_SCHEME: ColorScheme = "dark";

/** The portal texture's magnification: screen pixels to a side of each of its pixels. */
const TEXEL_PIXELS = 16;
/** A tile of the portal on the card, in screen pixels to a side. */
const TILE_PIXELS = PORTAL_FRAME_SIZE * TEXEL_PIXELS;
/**
 * Where the tiling starts: a tile is centred on the card, and with it one of the texture's two
 * spirals, whose centre is the tile's.
 */
const TILE_ORIGIN = { x: (OG_SIZE.width - TILE_PIXELS) / 2, y: (OG_SIZE.height - TILE_PIXELS) / 2 };
/**
 * How long each frame of the portal shows: a game tick, 1/20 s, which Minecraft advances an
 * animated texture by once a frame, as 1.5's portal does (its portal.txt is empty).
 */
const TICK_MS = 50;
/**
 * How long the card holds on each page, once it's in: as one frame for a still page, and a frame a
 * tick for a moving one, such as / with its particles.
 */
const HOLD_MS = 2000;
/** Ticks each fade takes, between a page and the portal. */
const FADE_TICKS = 10;
/** Ticks the portal shows alone between the fades: one loop of its animation. */
const PORTAL_TICKS = PORTAL_FRAMES;
/**
 * Each stretch of a passage, its fades and its portal, shows every PASSAGE_STEP-th of the frames
 * drawn for it, each for that many ticks: half its frame rate, chosen by Parker over a smaller card
 * at every frame, which keeps a card under CARD_BYTE_LIMIT (AGENTS.md). The holds and a counterpart's
 * load past its fade keep every frame.
 */
const PASSAGE_STEP = 2;

/** The bytes of one frame of the card, as RGBA. */
const FRAME_BYTES = OG_SIZE.width * OG_SIZE.height * 4;

/** The texel of the portal's tile that screen coordinate `at` falls in, along an axis whose tiling starts at `origin`. */
function texelAt(at: number, origin: number): number {
    const inTile = (((at - origin) % TILE_PIXELS) + TILE_PIXELS) % TILE_PIXELS;
    return Math.floor(inTile / TEXEL_PIXELS);
}

/**
 * A function that draws frame `tick` of the portal into a frame, tiled over the card from
 * TILE_ORIGIN, each texel TEXEL_PIXELS square, over black. Each frame is drawn where it's needed
 * rather than kept, so the card holds no more than its own frames.
 */
function portalPainter(): (tick: number, out: Buffer) => void {
    // Premultiplied over black once, and each column's and row's texel worked out once.
    const strip = new Uint8Array(minecraftPortal());
    for (let i = 0; i < strip.length; i += 4) {
        const alpha = strip[i + 3] / 255;
        for (let channel = 0; channel < 3; channel++) strip[i + channel] = Math.round(strip[i + channel] * alpha);
        strip[i + 3] = 255;
    }
    // A pixel's four bytes copied as one.
    const texels = new Uint32Array(strip.buffer);
    const columns = Array.from({ length: OG_SIZE.width }, (_, x) => texelAt(x, TILE_ORIGIN.x));
    const rows = Array.from({ length: OG_SIZE.height }, (_, y) => texelAt(y, TILE_ORIGIN.y));
    return (tick, out) => {
        const pixels = new Uint32Array(out.buffer, out.byteOffset, out.length / 4);
        const frame = tick % PORTAL_FRAMES;
        for (let y = 0; y < OG_SIZE.height; y++) {
            const row = (frame * PORTAL_FRAME_SIZE + rows[y]) * PORTAL_FRAME_SIZE;
            const line = y * OG_SIZE.width;
            for (let x = 0; x < OG_SIZE.width; x++) pixels[line + x] = texels[row + columns[x]];
        }
    };
}

/** `out`, holding the portal, mixed with `page`: `amount` of the way from the page to the portal. */
function mix(out: Buffer, page: Buffer, amount: number) {
    for (let i = 0; i < FRAME_BYTES; i++) out[i] = Math.round(page[i] + (out[i] - page[i]) * amount);
}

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

/**
 * A round trip between a scraper and Vercel, assumed rather than measured: Discord doesn't say where
 * its fetches come from (its docs, "Link previews"), and GitHub publishes nothing on camo, the proxy
 * its READMEs' images come through. Parker tunes it.
 */
const ROUND_TRIP_MS = 100;
/**
 * Round trips before a request can go out on a new connection: a DNS lookup, TCP's handshake, and
 * TLS 1.3's, which takes one (RFC 8446, section 2).
 */
const SETUP_ROUND_TRIPS = 3;
/**
 * The bytes TCP sends in a connection's first round trip: its initial window of 10 segments
 * (RFC 6928), each 1440 bytes, an Ethernet frame's 1500 less IPv6's 40-byte header and TCP's 20.
 */
const INITIAL_WINDOW_BYTES = 10 * 1440;

/**
 * The time the network adds to a fetch of a response of `bytes`, by ROUND_TRIP_MS: the round trips
 * to set up a connection, one for the request and the response's first window, and one more each
 * time slow start doubles the window (RFC 5681, section 3.1) until the whole response has been
 * sent. It takes the line to be fast enough never to hold the response back.
 */
export function networkMs(bytes: number): number {
    return ROUND_TRIP_MS * (SETUP_ROUND_TRIPS + Math.ceil(Math.log2(bytes / INITIAL_WINDOW_BYTES + 1)));
}

/** `ms` in seconds, to two places, for a warning. */
const seconds = (ms: number) => (ms / 1000).toFixed(2);

/**
 * `card`, in `format`, as an HTTP response, which Vercel's CDN keeps for the rest of the
 * deployment: its cache starts afresh with each deployment, and Vercel-CDN-Cache-Control wins over
 * the Cache-Control Next.js gives a route rendered on request (Vercel's docs, "Cache-Control
 * headers"). It varies by Accept, which Vercel's CDN keys its cache on anyway, so caches downstream
 * do too.
 *
 * It warns in the server's console when the card weighs over CARD_BYTE_LIMIT, and when a fetch of
 * it would take FETCH_TIME_LIMIT_MS or more: the time since `startedMs` (performance.now()), when the
 * handler started drawing it, and networkMs's estimate for its size. The time before the handler
 * runs, a cold start's included, isn't counted. `what` names the card in the warnings.
 */
export function cardResponse(card: Buffer, what: string, format: CardFormat, startedMs: number): Response {
    if (card.length > CARD_BYTE_LIMIT) {
        console.warn(`${what} is ${(card.length / 1e6).toFixed(2)} MB, over the ${CARD_BYTE_LIMIT / 1e6} MB a card may weigh (CARD_BYTE_LIMIT in portalCard.ts)`);
    }
    const drawnMs = performance.now() - startedMs;
    const network = networkMs(card.length);
    if (drawnMs + network >= FETCH_TIME_LIMIT_MS) {
        console.warn(
            `${what} would take an estimated ${seconds(drawnMs + network)} s to fetch, at or over the ${seconds(FETCH_TIME_LIMIT_MS)} s a fetch may take (FETCH_TIME_LIMIT_MS in portalCard.ts): ` +
                `${seconds(drawnMs)} s to draw and ${seconds(network)} s on the network (networkMs), so it has to be drawn in under ${seconds(FETCH_TIME_LIMIT_MS - network)} s`,
        );
    }
    return new Response(new Uint8Array(card), {
        headers: { "Content-Type": CARD_TYPES[format], Vary: "Accept", "Vercel-CDN-Cache-Control": "max-age=31536000" },
    });
}

/**
 * Of `formats`, in the order given, the first this request's Accept takes, as negotiator reads it,
 * q-values and wildcards included; the first of them without an Accept. Undefined when it takes
 * none: an image is only ever sent in a format the request accepts.
 */
export async function acceptedFormat(formats: readonly CardFormat[]): Promise<CardFormat | undefined> {
    const accept = (await headers()).get("accept") ?? undefined;
    const acceptable = new Negotiator({ headers: { accept } }).mediaTypes(formats.map((format) => CARD_TYPES[format]));
    return formats.find((format) => acceptable.includes(CARD_TYPES[format]));
}

/** The answer to a request that takes none of `formats`. */
export function notAcceptable(formats: readonly CardFormat[]): Response {
    return new Response(`this image comes as ${formats.map((format) => CARD_TYPES[format]).join(", ")}`, { status: 406, headers: { Vary: "Accept" } });
}

/**
 * The formats a card comes in, by preference: the animation as WebP; as a smaller GIF, for a request
 * that takes no WebP; and its first frame still, as PNG or else JPEG, for one that takes neither
 * (animation.ts).
 */
const CARD_FORMATS: readonly CardFormat[] = ["webp", "gif", "png", "jpeg"];

/** How a card is drawn, besides which pages it's between. */
export interface CardOptions {
    /** The pages are drawn as a browser preferring this scheme shows them: CARD_COLOR_SCHEME unless given. */
    readonly colorScheme?: ColorScheme;
    /** A border to draw around the card, outside OG_SIZE: /_github's obsidianBorder. */
    readonly border?: Bordering;
}

/**
 * The card from the page at path `from` to the page at path `to` (portalCard), drawn as `options`
 * say, as a response in the format this request takes best of CARD_FORMATS. `what` names it in a
 * warning.
 */
export async function portalCardResponse(from: string, to: string, what: string, options?: CardOptions): Promise<Response> {
    const startedMs = performance.now();
    const format = await acceptedFormat(CARD_FORMATS);
    if (!format) return notAcceptable(CARD_FORMATS);
    return cardResponse(await portalCard(await requestOrigin(), from, to, format, options), `${what} (${format})`, format, startedMs);
}

/**
 * The card from the page at path `from` through the portal to the page at path `to` and back, as
 * a looping animation in `format`, both pages drawn as the site at `origin` serves them to a
 * browser preferring `colorScheme`, in `border` if it's given.
 */
export async function portalCard(origin: string, from: string, to: string, format: CardFormat, { colorScheme = CARD_COLOR_SCHEME, border }: CardOptions = {}): Promise<Buffer> {
    // The border first, so that if it fails, no pages have been loaded that would need closing.
    const bordered = await border?.(OG_SIZE);
    const [start, end] = await Promise.all([
        loadPage(origin, from, OG_SIZE, PAGE_SCALE, TICK_MS, { colorScheme }),
        loadPage(origin, to, OG_SIZE, PAGE_SCALE, TICK_MS, { overModem: true, colorScheme }),
    ]);
    try {
        const paintPortal = portalPainter();
        // Each frame is drawn into this one buffer, and the writer keeps a compressed copy (animation.ts).
        const writer = new AnimationWriter(bordered?.width ?? OG_SIZE.width, bordered?.height ?? OG_SIZE.height);
        const frame = Buffer.alloc(FRAME_BYTES);
        /** Adds `card`, a frame of the card, in the border if it has one, shown for `delayMs`. */
        const add = (card: Buffer, delayMs: number) => writer.add(bordered ? bordered.around(card) : card, delayMs);
        // The portal keeps turning from one passage to the next, as one portal would.
        let tick = 0;

        /**
         * How long step `step` of a stretch of `steps` shows: PASSAGE_STEP ticks for every
         * PASSAGE_STEP-th, fewer at the stretch's end, and 0, not shown, for the rest.
         */
        const shownMs = (step: number, steps: number) => (step % PASSAGE_STEP === 0 ? TICK_MS * Math.min(PASSAGE_STEP, steps - step) : 0);
        /** The portal's next frame with `page` mixed in, `amount` of the way from the page to the portal, shown for `delayMs`. */
        const through = async (page: Buffer, amount: number, delayMs: number) => {
            paintPortal(tick++, frame);
            if (!delayMs) return;
            mix(frame, page, amount);
            await add(frame, delayMs);
        };
        /** `page` alone until it's in, a frame a tick, then for HOLD_MS. */
        const hold = async (page: Page) => {
            while (page.loading) await add(await page.next(), TICK_MS);
            if (!page.animated) return add(await page.next(), HOLD_MS);
            for (let step = 0; step < HOLD_MS / TICK_MS; step++) await add(await page.next(), TICK_MS);
        };
        /**
         * From page `here` into the portal, and out of it into the page whose frames `arriving`
         * gives. Every step draws its frame, so the pages' and the portal's clocks run a tick a step,
         * whether or not it shows.
         */
        const passage = async (here: Page, arriving: () => Promise<Buffer>) => {
            for (let step = 0; step < FADE_TICKS; step++) await through(await here.next(), (step + 1) / (FADE_TICKS + 1), shownMs(step, FADE_TICKS));
            for (let step = 0; step < PORTAL_TICKS; step++) {
                paintPortal(tick++, frame);
                const delayMs = shownMs(step, PORTAL_TICKS);
                if (delayMs) await add(frame, delayMs);
            }
            for (let step = 0; step < FADE_TICKS; step++) await through(await arriving(), (FADE_TICKS - step) / (FADE_TICKS + 1), shownMs(step, FADE_TICKS));
        };

        // The first page's frames as it comes back at the end of the loop come just before the
        // animation's first frame, so they're drawn first and kept for the end: a moving page then
        // runs on into frame 0 without a jump.
        const returning: Buffer[] = [];
        for (let step = 0; step < FADE_TICKS; step++) returning.push(Buffer.from(await start.next()));
        await hold(start);
        await passage(start, () => end.next());
        await hold(end);
        // Back to the first frame, which the animation loops to.
        await passage(end, async () => returning.shift()!);
        return await writer.finish(format);
    } finally {
        start.close();
        end.close();
    }
}
