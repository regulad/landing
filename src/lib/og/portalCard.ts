import { performance } from "node:perf_hooks";
import { headers } from "next/headers";
import Negotiator from "negotiator";
import { minecraftPortal, PORTAL_FRAME_SIZE, PORTAL_FRAMES } from "@/lib/minecraftPortal";
import sharp from "sharp";
import { AnimationWriter, encodeStill } from "./animation";
import type { ColorScheme } from "./colorScheme";
import { CARD_TYPES, isStill, type CardFormat } from "./formats";
import { CARD_BYTE_LIMIT, FETCH_TIME_LIMIT_MS, networkMs } from "./limits";
import type { Bordering } from "./obsidianBorder";
import { loadPage, requestOrigin, type Page } from "./pageImage";

// The OpenGraph card of a page paired with one on the other side (the clapboard's pairs,
// vtwrapper.tsx): an animation that holds on the page, fades into Minecraft's nether portal
// (src/lib/minecraftPortal.ts) in motion, tiled over the card, fades out of it into the page's
// counterpart, holds there, and comes back the same way, so its loop has no seam. The first frame
// is the whole page, for the sites that show only an animation's first frame, but for /_github's,
// which starts halfway through the fade from the portal back into the page (startInFade). Each page is the top
// of the real page, as the site serves it (pageImage.ts), laid out in a viewport PAGE_SCALE times
// smaller than OG_SIZE and drawn at PAGE_SCALE times, as a screen of that pixel density shows it,
// but RENDER_DIVISOR times smaller, as the whole card is (CARD_SIZE).
//
// It's drawn a frame every FRAME_MS, and every frame drawn is shown. What moves in it is placed by
// time, not by counting frames: the portal by its own clock, which runs while it shows, and each
// page by its own (Page.at). It comes as an animated WebP, or in another format for a request that
// takes no WebP (animation.ts, portalCardResponse).
//
// A play-side counterpart arrives over the modem, as the site loads a play-side page the visitor
// navigates to (modemPage.ts): blank as it starts to fade in, its nodes coming in through the fade
// and the hold, which waits for it to be in. The page the card starts on never does, since the
// card starts and ends on it whole.
//
// The pages are drawn dark (CARD_COLOR_SCHEME), as a browser preferring dark shows them; only
// /_github takes another scheme, by its ?mode. /_github's card alone has a border too, drawn around
// it (obsidianBorder.ts), which makes the image bigger than CARD_SIZE: the card inside is drawn as
// every card is.
//
// It's drawn when it's first asked for, from the deployment answering, since the pages it shows
// only exist once that deployment is serving them, and Vercel's CDN keeps it for the rest of the
// deployment (cardResponse). The scraper that first asks for it waits while it's drawn, so as well
// as weighing under CARD_BYTE_LIMIT, it has to be drawn quickly enough that the whole fetch takes
// less than FETCH_TIME_LIMIT_MS.

/** OpenGraph's usual card: the size the cards' look is tuned at (PAGE_SCALE, TEXEL_PIXELS). */
export const OG_SIZE = { width: 1200, height: 630 } as const;
/**
 * How many times smaller than OG_SIZE a card is drawn, each way: half, by Parker's choice
 * (2026-11-29), so a card has a quarter of the pixels to draw and encode. Its pages are laid out in
 * the same viewport as at OG_SIZE, at a lower pixel density, and the portal and the border are as
 * many times smaller, so a card looks as it would at OG_SIZE, only less sharp. Parker tunes it.
 * Above 2, a card is under the 600 × 315 Facebook needs "to display link page posts with larger
 * images"; smaller, "the size will be much smaller" (its sharing docs, "Images"). So 2 is its most,
 * by Parker's decision: the smallest a card may be drawn, as FRAME_MS is its lowest frame rate.
 */
const RENDER_DIVISOR = 2;
/** A card's size in pixels: OG_SIZE, RENDER_DIVISOR times smaller. */
export const CARD_SIZE = { width: Math.round(OG_SIZE.width / RENDER_DIVISOR), height: Math.round(OG_SIZE.height / RENDER_DIVISOR) } as const;
/**
 * How many times its size each page is drawn at OG_SIZE, as on a screen of that pixel density: each
 * is laid out in a viewport this many times smaller than OG_SIZE, which fills it. Any value of 1 or
 * more works. Up to 1.5625 the viewport is 768 pixels wide or more, Tailwind's md breakpoint, and the
 * work side lays out wide; above it, narrow. A card draws its pages RENDER_DIVISOR times smaller.
 */
export const PAGE_SCALE = 1.5;

/** The colour scheme the cards draw the pages in, unless /_github is asked for another. */
export const CARD_COLOR_SCHEME: ColorScheme = "dark";

/** The portal texture's magnification at OG_SIZE: pixels to a side of each of its pixels. */
const TEXEL_PIXELS = 16;
/** A texel of the portal on a card, in pixels to a side: TEXEL_PIXELS, RENDER_DIVISOR times smaller. */
const CARD_TEXEL_PIXELS = TEXEL_PIXELS / RENDER_DIVISOR;
/** A tile of the portal on a card, in pixels to a side. */
const TILE_PIXELS = PORTAL_FRAME_SIZE * CARD_TEXEL_PIXELS;
/**
 * Where the tiling starts: a tile is centred on the card, and with it one of the texture's two
 * spirals, whose centre is the tile's.
 */
const TILE_ORIGIN = { x: (CARD_SIZE.width - TILE_PIXELS) / 2, y: (CARD_SIZE.height - TILE_PIXELS) / 2 };
/**
 * How long Minecraft shows each frame of the portal: a game tick, 1/20 s, which Minecraft advances an
 * animated texture by once a frame, as 1.5's portal does (its portal.txt is empty).
 */
const TICK_MS = 50;
/**
 * How long each frame of the card shows: three ticks, a third of Minecraft's rate for the portal.
 * Parker chose it (2026-11-29) over drawing a frame a tick and keeping every second one in the fades
 * and the portal: in a card, a third of the rate looks no different from half, and the card has a
 * third as many frames to draw. What moves is placed by time, so it moves as fast at any rate. It's
 * the lowest frame rate a card may have, by Parker's decision: noticeably low, but still fine to
 * look at.
 */
const FRAME_MS = 3 * TICK_MS;
/**
 * How long the card holds on each page, once it's in: as one frame for a still page, and a frame
 * every FRAME_MS for a moving one, such as / with its particles.
 */
const HOLD_MS = 2000;
/** How long each fade takes, between a page and the portal: ten ticks. */
const FADE_MS = 10 * TICK_MS;
/** How long the portal shows alone between the fades: one loop of its animation. */
const PORTAL_MS = PORTAL_FRAMES * TICK_MS;

/** The bytes of one frame of the card, as RGBA. */
const FRAME_BYTES = CARD_SIZE.width * CARD_SIZE.height * 4;

/** The texel of the portal's tile that the card's pixel `at` falls in, along an axis whose tiling starts at `origin`. */
function texelAt(at: number, origin: number): number {
    const inTile = (((at - origin) % TILE_PIXELS) + TILE_PIXELS) % TILE_PIXELS;
    return Math.floor(inTile / CARD_TEXEL_PIXELS);
}

/**
 * A function that draws the portal `ms` into its animation into a frame, a frame of the texture a
 * tick, tiled over the card from TILE_ORIGIN, each texel CARD_TEXEL_PIXELS square, over black. Each
 * frame is drawn where it's needed rather than kept, so the card holds no more than its own frames.
 */
function portalPainter(): (ms: number, out: Buffer) => void {
    // Premultiplied over black once, and each column's and row's texel worked out once.
    const strip = new Uint8Array(minecraftPortal());
    for (let i = 0; i < strip.length; i += 4) {
        const alpha = strip[i + 3] / 255;
        for (let channel = 0; channel < 3; channel++) strip[i + channel] = Math.round(strip[i + channel] * alpha);
        strip[i + 3] = 255;
    }
    // A pixel's four bytes copied as one.
    const texels = new Uint32Array(strip.buffer);
    const columns = Array.from({ length: CARD_SIZE.width }, (_, x) => texelAt(x, TILE_ORIGIN.x));
    const rows = Array.from({ length: CARD_SIZE.height }, (_, y) => texelAt(y, TILE_ORIGIN.y));
    return (ms, out) => {
        const pixels = new Uint32Array(out.buffer, out.byteOffset, out.length / 4);
        const frame = Math.floor(ms / TICK_MS) % PORTAL_FRAMES;
        for (let y = 0; y < CARD_SIZE.height; y++) {
            const row = (frame * PORTAL_FRAME_SIZE + rows[y]) * PORTAL_FRAME_SIZE;
            const line = y * CARD_SIZE.width;
            for (let x = 0; x < CARD_SIZE.width; x++) pixels[line + x] = texels[row + columns[x]];
        }
    };
}

/** `out`, holding the portal, mixed with `page`: `amount` of the way from the page to the portal. */
function mix(out: Buffer, page: Buffer, amount: number) {
    for (let i = 0; i < FRAME_BYTES; i++) out[i] = Math.round(page[i] + (out[i] - page[i]) * amount);
}

/**
 * The frames of a stretch of the card `durationMs` long: one every FRAME_MS, each with when it starts
 * in the stretch and how long it shows, the last showing until the stretch ends, so that no stretch
 * ends on a sliver of a frame.
 */
function framesOf(durationMs: number): { atMs: number; shownMs: number }[] {
    const count = Math.max(1, Math.round(durationMs / FRAME_MS));
    return Array.from({ length: count }, (_, index) => ({ atMs: index * FRAME_MS, shownMs: index < count - 1 ? FRAME_MS : durationMs - index * FRAME_MS }));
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
        console.warn(`${what} is ${(card.length / 1e6).toFixed(2)} MB, over the ${CARD_BYTE_LIMIT / 1e6} MB a card may weigh (CARD_BYTE_LIMIT in limits.ts)`);
    }
    const drawnMs = performance.now() - startedMs;
    const network = networkMs(card.length);
    if (drawnMs + network >= FETCH_TIME_LIMIT_MS) {
        console.warn(
            `${what} would take an estimated ${seconds(drawnMs + network)} s to fetch, at or over the ${seconds(FETCH_TIME_LIMIT_MS)} s a fetch may take (FETCH_TIME_LIMIT_MS in limits.ts): ` +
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

/**
 * A card's image metadata, with `alt`, for its opengraph-image.tsx's generateImageMetadata: one image,
 * whose id, which Next.js puts in the image's URL (/opengraph-image-…/card.webp?…), ends in .webp.
 * Discord animates a link preview's image only when its URL's path ends in .webp, whatever its
 * Content-Type and og:image:type say (https://github.com/discord/discord-api-docs/issues/8756;
 * AGENTS.md, "The OpenGraph cards"), and Next.js gives a generated image's URL no extension of its
 * own. A request that takes no WebP is still sent the
 * format it takes from that URL (portalCardResponse).
 */
export function cardImageMetadata(alt: string) {
    return [{ id: "card.webp", alt, size: CARD_SIZE, contentType: CARD_TYPES.webp }];
}

/** How a card is drawn, besides which pages it's between. */
export interface CardOptions {
    /** The pages are drawn as a browser preferring this scheme shows them: CARD_COLOR_SCHEME unless given. */
    readonly colorScheme?: ColorScheme;
    /** A border to draw around the card, outside CARD_SIZE: /_github's obsidianBorder. */
    readonly border?: Bordering;
    /**
     * Whether the animation starts halfway through its last fade, from the portal back into the page
     * it starts on, rather than on that page, so that it opens as the card comes back to the page: on
     * the fade's frame that shows its middle. /_github's does, by Parker's decision (2026-11-29), and
     * its still is the page all the same.
     */
    readonly startInFade?: boolean;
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
 * browser preferring `colorScheme`, in `border` if it's given. In a still format, it's the
 * animation's first frame, drawn alone.
 */
export async function portalCard(origin: string, from: string, to: string, format: CardFormat, { colorScheme = CARD_COLOR_SCHEME, border, startInFade = false }: CardOptions = {}): Promise<Buffer> {
    // The border first, so that if it fails, no pages have been loaded that would need closing.
    const bordered = await border?.(CARD_SIZE, 1 / RENDER_DIVISOR);
    const size = { width: bordered?.width ?? CARD_SIZE.width, height: bordered?.height ?? CARD_SIZE.height };
    /** `card`, a frame of the card, in the border if it has one. */
    const framed = (card: Buffer) => (bordered ? bordered.around(card) : card);
    // In the viewport they'd have at OG_SIZE, drawn RENDER_DIVISOR times smaller. A still shows the
    // page the card starts on alone, so the page it goes to isn't loaded for one.
    const [startPage, endPage] = await Promise.all([
        loadPage(origin, from, CARD_SIZE, PAGE_SCALE / RENDER_DIVISOR, { colorScheme }),
        isStill(format) ? undefined : loadPage(origin, to, CARD_SIZE, PAGE_SCALE / RENDER_DIVISOR, { overModem: true, colorScheme }),
    ]);
    try {
        /** A page, and where its clock stands: when its next stretch starts. */
        type Clocked = { readonly page: Page; ms: number };
        const start: Clocked = { page: startPage, ms: 0 };

        // The first page's frames as it comes back at the end of the loop come just before the
        // animation's first frame on its clock, so they're drawn first and kept for the end: a
        // moving page then runs on into frame 0 without a jump. A still draws them too, so that a
        // moving page stands as the animation's first frame shows it.
        const returning: Buffer[] = [];
        for (const { atMs } of framesOf(FADE_MS)) returning.push(Buffer.from(await start.page.at(atMs)));
        start.ms = FADE_MS;
        if (isStill(format)) return await encodeStill(sharp(framed(await start.page.at(start.ms)), { raw: { ...size, channels: 4 } }), format);

        const paintPortal = portalPainter();
        // Each frame is drawn into this one buffer, and the writer keeps a copy (animation.ts).
        const writer = new AnimationWriter(size.width, size.height);
        const frame = Buffer.alloc(FRAME_BYTES);
        /** Adds `card`, a frame of the card, in the border if it has one, shown for `delayMs`. */
        const add = (card: Buffer, delayMs: number) => writer.add(framed(card), delayMs);
        // The portal's clock, which runs while it shows, so it keeps turning from one passage to the
        // next, as one portal would.
        let portalMs = 0;
        const end: Clocked = { page: endPage!, ms: 0 };

        /** `clocked`'s page alone: while it loads, a frame every FRAME_MS until it's in, then for HOLD_MS. */
        const hold = async (clocked: Clocked) => {
            for (; clocked.page.loading; clocked.ms += FRAME_MS) add(await clocked.page.at(clocked.ms), FRAME_MS);
            if (!clocked.page.animated) add(await clocked.page.at(clocked.ms), HOLD_MS);
            else for (const { atMs, shownMs } of framesOf(HOLD_MS)) add(await clocked.page.at(clocked.ms + atMs), shownMs);
            clocked.ms += HOLD_MS;
        };
        /** The frame the animation starts on: its first, unless startInFade has it start in its last fade. */
        let startFrame = 0;
        /**
         * From `here`'s page into the portal over FADE_MS, the portal alone for PORTAL_MS, and out of
         * it over FADE_MS into the page whose frame at a time into the fade `arriving` gives. A fading
         * frame mixes the page and the portal as they stand halfway through the time it shows. With
         * `startsInFade`, the animation starts on the last fade's frame that shows its middle.
         */
        const passage = async (here: Clocked, arriving: (atMs: number) => Promise<Buffer>, startsInFade = false) => {
            for (const { atMs, shownMs } of framesOf(FADE_MS)) {
                const page = await here.page.at(here.ms + atMs);
                paintPortal(portalMs + atMs, frame);
                mix(frame, page, (atMs + shownMs / 2) / FADE_MS);
                add(frame, shownMs);
            }
            here.ms += FADE_MS;
            portalMs += FADE_MS;
            for (const { atMs, shownMs } of framesOf(PORTAL_MS)) {
                paintPortal(portalMs + atMs, frame);
                add(frame, shownMs);
            }
            portalMs += PORTAL_MS;
            for (const { atMs, shownMs } of framesOf(FADE_MS)) {
                const page = await arriving(atMs);
                paintPortal(portalMs + atMs, frame);
                mix(frame, page, 1 - (atMs + shownMs / 2) / FADE_MS);
                if (startsInFade && atMs <= FADE_MS / 2 && FADE_MS / 2 < atMs + shownMs) startFrame = writer.length;
                add(frame, shownMs);
            }
            portalMs += FADE_MS;
        };

        await hold(start);
        await passage(start, (atMs) => end.page.at(end.ms + atMs));
        end.ms += FADE_MS;
        await hold(end);
        // Back to the first frame, which the animation loops to.
        await passage(end, async () => returning.shift()!, startInFade);
        return await writer.finish(format, startFrame);
    } finally {
        startPage.close();
        endPage?.close();
    }
}
