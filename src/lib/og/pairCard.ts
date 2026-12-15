import { performance } from "node:perf_hooks";
import sharp from "sharp";
import { AnimationWriter, encodeStill } from "./animation.ts";
import { cardUrl, type Card } from "./cards.ts";
import { CardTiles } from "./cardTiles.ts";
import type { ColorScheme } from "./colorScheme.ts";
import { CARD_TYPES, isStill, type AnimatedFormat, type CardFormat } from "./formats.ts";
import { CARD_BYTE_LIMIT, FETCH_TIME_LIMIT_MS, networkMs } from "./limits.ts";
import { loadPage, type Page, type Site } from "./pageImage.ts";
import { OG_SIZE, PAGE_SCALE } from "./viewport.ts";

// The OpenGraph card of a page paired with one on the other side (the clapboard's pairs,
// src/lib/pairs.ts): an animation that holds on the page, goes to its counterpart by the clapboard's
// tile transition (cardTiles.ts), holds there, and comes back the same way, so its loop has no
// seam. The first frame is the whole page, for the sites that show only an animation's first
// frame. Each page is the top of the real page, as the site serves it (pageImage.ts), laid out in a
// viewport PAGE_SCALE times smaller than OG_SIZE and drawn at PAGE_SCALE times, as a screen of that
// pixel density shows it, but RENDER_DIVISOR times smaller, as the whole card is (CARD_SIZE). The
// transition is the site's in a window of that viewport.
//
// The pages are drawn a frame every FRAME_MS, and the transition a frame every TILE_FRAME_MS, and
// every frame drawn is shown. What moves in it is placed by time, not by counting frames: the
// tiles by the transition's clock, and each page by its own (Page.at). It comes as an animated
// WebP, or in another format for a request that takes no WebP (CARD_FORMATS, animation.ts).
//
// The pages are drawn dark (CARD_COLOR_SCHEME), as a browser preferring dark shows them; only
// /_github, and a still (pageStill.ts), take another scheme, by their ?mode (requestedScheme).
// /_github's card alone has an outline too, drawn
// around it (OUTLINE_PIXELS), which makes the image bigger than CARD_SIZE: the card inside is drawn
// as every card is.
//
// Every card is drawn at build, in every format, by the site's adapter, from the build's own files
// (buildCards.ts), and the proxy sends a request for one to its file (src/proxy.ts), so no scraper
// waits while one is drawn: under `next dev` alone, which has no build, the cards' routes draw one
// on request (request.ts). It still has to weigh under CARD_BYTE_LIMIT. It imports nothing Node.js
// can't load by itself, for the adapter.

/**
 * How many times smaller than OG_SIZE a card is drawn, each way: half, by Parker's choice
 * (2026-11-29), so a card has a quarter of the pixels to draw and encode. Its pages are laid out in
 * the same viewport as at OG_SIZE, at a lower pixel density, so a card looks as it would at
 * OG_SIZE, only less sharp. Parker tunes it. Above 2, a card is under the 600 × 315 Facebook needs
 * "to display link page posts with larger images"; smaller, "the size will be much smaller" (its
 * sharing docs, "Images"). So 2 is its most, by Parker's decision: the smallest a card may be
 * drawn, as FRAME_MS is its lowest frame rate.
 */
const RENDER_DIVISOR = 2;
/** A card's size in pixels: OG_SIZE, RENDER_DIVISOR times smaller. */
export const CARD_SIZE = { width: Math.round(OG_SIZE.width / RENDER_DIVISOR), height: Math.round(OG_SIZE.height / RENDER_DIVISOR) } as const;
/** The pixels of a card to a CSS pixel of its pages: PAGE_SCALE, RENDER_DIVISOR times smaller. */
const PAGE_DENSITY = PAGE_SCALE / RENDER_DIVISOR;

/**
 * How long each frame of a page shows, outside the tile transition: 150 ms, about 6.7 a second.
 * Parker chose it (2026-11-29), as three of Minecraft's 1/20 s ticks while the cards went through
 * its nether portal, over drawing a frame a tick and keeping every second one: in a card, a third
 * of the rate looked no different from half, with a third as many frames to draw. It's the lowest
 * frame rate a card may have, by Parker's decision: noticeably low, but still fine to look at.
 */
const FRAME_MS = 150;
/**
 * How long each frame of the tile transition shows: 50 ms, 20 a second, by Parker's decision
 * (2026-11-29). At FRAME_MS, a tile's turn (FLIP_MS in tileGrid.ts) would take two frames, too few
 * to read as one. The page beneath the tiles is drawn a frame every FRAME_MS all the same, so the
 * faster tiles cost no more of Takumi's renders.
 */
const TILE_FRAME_MS = 50;
/**
 * How long the card holds on each page: as one frame for a still page, and a frame every FRAME_MS
 * for a moving one, such as / with its particles. 2,100 ms, by Parker's decision (2026-11-29): about
 * the longest the cards that hold on / stay under the limit on time with, since each of /'s frames
 * is a render of the page, once /play had its photos. As WebP, their fetches came to an estimated
 * 3.5 to 3.8 s at 2,100 ms, /play's 4.05 s at 2,400 ms, and /'s 5.3 s at 4,500 ms, before the
 * photos (scripts/ogTimes.ts's estimate).
 */
const HOLD_MS = 2_100;

/**
 * The width of /_github's outline, in pixels: 1pt, as its pages measure it (CSS's 1pt is 4/3 px),
 * at the density a card draws them at, by Parker's choice (2026-11-29): one pixel.
 */
const OUTLINE_PIXELS = Math.max(1, Math.round((4 / 3) * PAGE_DENSITY));
/** The outline's colour in each scheme, the opposite of the pages': white around the dark ones, and black around the light. */
const OUTLINE_COLORS: Record<ColorScheme, readonly [number, number, number]> = {
    light: [0x00, 0x00, 0x00],
    dark: [0xff, 0xff, 0xff],
};

/** The bytes of one frame of the card, as RGBA. */
const FRAME_BYTES = CARD_SIZE.width * CARD_SIZE.height * 4;

/** A frame of the card in an outline. */
interface Outline {
    readonly width: number;
    readonly height: number;
    /** `card`, a frame of the card as RGBA, in the outline, as RGBA of its size. Every call returns the same buffer, which it draws over. */
    around(card: Buffer): Buffer;
}

/** The outline in `colorScheme`'s OUTLINE_COLORS, OUTLINE_PIXELS wide, around a card. */
function outline(colorScheme: ColorScheme): Outline {
    const width = CARD_SIZE.width + 2 * OUTLINE_PIXELS;
    const height = CARD_SIZE.height + 2 * OUTLINE_PIXELS;
    const pixels = Buffer.alloc(width * height * 4);
    const [red, green, blue] = OUTLINE_COLORS[colorScheme];
    for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = red;
        pixels[i + 1] = green;
        pixels[i + 2] = blue;
        pixels[i + 3] = 0xff;
    }
    const rowBytes = CARD_SIZE.width * 4;
    return {
        width,
        height,
        around(card) {
            for (let y = 0; y < CARD_SIZE.height; y++) card.copy(pixels, ((y + OUTLINE_PIXELS) * width + OUTLINE_PIXELS) * 4, y * rowBytes, (y + 1) * rowBytes);
            return pixels;
        },
    };
}

/**
 * The frames of a stretch of the card `durationMs` long: one every `stepMs`, each with when it
 * starts in the stretch and how long it shows, the last showing until the stretch ends, so that no
 * stretch ends on a sliver of a frame.
 */
function framesOf(durationMs: number, stepMs: number): { atMs: number; shownMs: number }[] {
    const count = Math.max(1, Math.round(durationMs / stepMs));
    return Array.from({ length: count }, (_, index) => ({ atMs: index * stepMs, shownMs: index < count - 1 ? stepMs : durationMs - index * stepMs }));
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
 * It warns in the server's console when the card weighs over CARD_BYTE_LIMIT (checkWeight), and when
 * a fetch of it would take FETCH_TIME_LIMIT_MS or more: the time since `startedMs`
 * (performance.now()), when the handler started drawing it, and networkMs's estimate for its size.
 * The time before the handler runs, a cold start's included, isn't counted. `what` names the card in
 * the warnings.
 */
export function cardResponse(card: Buffer, what: string, format: CardFormat, startedMs: number): Response {
    checkWeight(card, what);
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

/** Warns in the console when `image`, which `what` names, weighs over CARD_BYTE_LIMIT. */
export function checkWeight(image: Buffer, what: string): void {
    if (image.length > CARD_BYTE_LIMIT) {
        console.warn(`${what} is ${(image.length / 1e6).toFixed(2)} MB, over the ${CARD_BYTE_LIMIT / 1e6} MB a card may weigh (CARD_BYTE_LIMIT in limits.ts)`);
    }
}

/** The answer to a request that takes none of `formats`. */
export function notAcceptable(formats: readonly CardFormat[]): Response {
    return new Response(`this image comes as ${formats.map((format) => CARD_TYPES[format]).join(", ")}`, { status: 406, headers: { Vary: "Accept" } });
}

/**
 * The OpenGraph image of the paired page at `path` (src/lib/pairs.ts), its card, described by `alt`,
 * for its metadata's `openGraph.images`, at its URL (cardUrl). Its size and type are given, as a
 * still's are (stillImage), so a scraper such as Discord's needn't fetch it to measure it.
 */
export function cardImage(path: string, alt: string) {
    return {
        url: cardUrl(path),
        width: CARD_SIZE.width,
        height: CARD_SIZE.height,
        type: CARD_TYPES.webp,
        alt,
    };
}

/**
 * `page`, which draws nothing again when it's asked for the time it last drew: a still format is
 * the animation's first frame (pairCard), which the first hold asks for again.
 */
function remembering(page: Page): Page {
    let last: { ms: number; frame: Promise<Buffer> } | undefined;
    return { ...page, at: (ms) => (last?.ms === ms ? last : (last = { ms, frame: page.at(ms) })).frame };
}

/**
 * `card`: the card from the page at its path `from` by the tile transition to the page at its path
 * `to` and back, as a looping animation, both pages drawn as `site` serves them to a browser
 * preferring its `colorScheme`, in its outline if it has one, in each of `formats`, drawn once for
 * them all. In a still format, it's the animation's first frame, which is drawn alone for still
 * formats alone.
 */
export async function pairCard(site: Site, card: Card, formats: readonly CardFormat[]): Promise<Map<CardFormat, Buffer>> {
    const { from, to, colorScheme } = card;
    const framing = card.outline ? outline(colorScheme) : undefined;
    const size = { width: framing?.width ?? CARD_SIZE.width, height: framing?.height ?? CARD_SIZE.height };
    /** `frame`, a frame of the card, in the outline if it has one. */
    const framed = (frame: Buffer) => (framing ? framing.around(frame) : frame);
    const animations = formats.filter((format): format is AnimatedFormat => !isStill(format));
    // In the viewport they'd have at OG_SIZE, drawn RENDER_DIVISOR times smaller. A still shows the
    // page the card starts on alone, so the page it goes to isn't loaded for stills alone.
    const [startPage, endPage] = await Promise.all([
        loadPage(site, from, CARD_SIZE, PAGE_DENSITY, { colorScheme }),
        animations.length > 0 ? loadPage(site, to, CARD_SIZE, PAGE_DENSITY, { colorScheme }) : undefined,
    ]);
    try {
        /** A page, and where its clock stands: when its next stretch starts. */
        type Clocked = { readonly page: Page; ms: number };
        const tiles = new CardTiles(CARD_SIZE, PAGE_DENSITY);
        const start: Clocked = { page: remembering(startPage), ms: 0 };
        const encoded = new Map<CardFormat, Buffer>();

        // The first page's frames beneath the tiles as they turn away onto it at the end of the
        // loop come just before the animation's first frame on its clock, so they're drawn first,
        // a frame every FRAME_MS, and kept for the end: a moving page then runs on into frame 0
        // without a jump. A still draws them too, so that a moving page stands as the animation's
        // first frame shows it.
        const returning: Buffer[] = [];
        for (let ms = 0; ms < tiles.revealMs; ms += FRAME_MS) returning.push(Buffer.from(await start.page.at(ms)));
        start.ms = tiles.revealMs;
        for (const format of formats.filter(isStill)) {
            encoded.set(format, await encodeStill(sharp(framed(await start.page.at(start.ms)), { raw: { ...size, channels: 4 } }), format));
        }
        if (animations.length === 0) return encoded;

        // Each frame is drawn into this one buffer, and the writer keeps a copy (animation.ts).
        const writer = new AnimationWriter(size.width, size.height);
        const frame = Buffer.alloc(FRAME_BYTES);
        /** Adds `drawn`, a frame of the card, in the outline if it has one, shown for `delayMs`. */
        const add = (drawn: Buffer, delayMs: number) => writer.add(framed(drawn), delayMs);
        const end: Clocked = { page: endPage!, ms: 0 };

        /** `clocked`'s page alone, for HOLD_MS. */
        const hold = async (clocked: Clocked) => {
            if (!clocked.page.animated) add(await clocked.page.at(clocked.ms), HOLD_MS);
            else for (const { atMs, shownMs } of framesOf(HOLD_MS, FRAME_MS)) add(await clocked.page.at(clocked.ms + atMs), shownMs);
            clocked.ms += HOLD_MS;
        };
        /**
         * From `here`'s page by the tile transition onto the page whose frame `beneath` gives at a
         * time into the reveal: the borders fade in over `here`'s page as it stands at the click,
         * which holds still from then on, as the site freezes it, and its tiles turn away onto the
         * page beneath. A frame every TILE_FRAME_MS, each showing the transition as it stands
         * halfway through the time it shows.
         */
        const passage = async (here: Clocked, beneath: (atMs: number) => Promise<Buffer>) => {
            const passing = tiles.from(await here.page.at(here.ms));
            for (const { atMs, shownMs } of framesOf(tiles.fadeMs, TILE_FRAME_MS)) {
                passing.borders(atMs + shownMs / 2, frame);
                add(frame, shownMs);
            }
            for (const { atMs, shownMs } of framesOf(tiles.revealMs, TILE_FRAME_MS)) {
                passing.reveal(await beneath(atMs), atMs + shownMs / 2, frame);
                add(frame, shownMs);
            }
        };

        await hold(start);
        // The counterpart beneath the tiles, from the reveal's start on its clock: a frame every
        // FRAME_MS, as in a hold, however often the tiles are drawn.
        let step = -1;
        let arriving: Promise<Buffer> | undefined;
        await passage(start, (atMs) => {
            const at = Math.floor(atMs / FRAME_MS);
            if (at !== step) {
                step = at;
                arriving = end.page.at(end.ms + at * FRAME_MS);
            }
            return arriving!;
        });
        end.ms += tiles.revealMs;
        await hold(end);
        // Back onto the first page, whose next frame is the animation's first.
        await passage(end, async (atMs) => returning[Math.floor(atMs / FRAME_MS)]);
        for (const format of animations) encoded.set(format, await writer.finish(format));
        return encoded;
    } finally {
        startPage.close();
        endPage?.close();
    }
}
