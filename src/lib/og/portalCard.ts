import { minecraftPortal, PORTAL_FRAME_SIZE, PORTAL_FRAMES } from "@/lib/minecraftPortal";
import { GifWriter } from "./gif";
import { loadPage, type ColorScheme, type Page } from "./pageImage";

// The OpenGraph card of a page paired with one on the other side (the clapboard's pairs,
// vtwrapper.tsx): an animated GIF that holds on the page, fades into Minecraft's nether portal
// (src/lib/minecraftPortal.ts) in motion, tiled over the card, fades out of it into the page's
// counterpart, holds there, and comes back the same way, so its loop has no seam. The first frame
// is the whole page, for the sites that show only a GIF's first frame. Each page is the top of the
// real page, as the site serves it (pageImage.ts), laid out in a viewport PAGE_SCALE times smaller
// than the card and drawn at PAGE_SCALE times, as a screen of that pixel density shows it.
//
// A play-side counterpart arrives over the modem, as the site loads a play-side page the visitor
// navigates to (modemPage.ts): blank as it starts to fade in, its nodes coming in through the fade
// and the hold, which waits for it to be in. The page the card starts on never does, since the
// card starts and ends on it whole.
//
// The pages are drawn dark (CARD_COLOR_SCHEME), as a browser preferring dark shows them; only
// /_github takes another scheme, by its ?mode.
//
// It's drawn when it's first asked for, from the deployment answering, since the pages it shows
// only exist once that deployment is serving them, and Vercel's CDN keeps it for the rest of the
// deployment (cardResponse).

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

/** The MIME type of the card. */
export const CARD_TYPE = "image/gif";

/**
 * The most a card may weigh, in bytes: under Vercel's limit on a function's response body that
 * isn't streamed, "4.5 MB" (its docs, "Vercel Functions Limits", "Request body size"), which covers
 * the whole body. Read as 4,500,000 bytes, the smaller of what MB can mean, it leaves 100,000 for
 * whatever else the response carries. AGENTS.md ("The OpenGraph cards") gives what the scrapers
 * take.
 */
export const CARD_BYTE_LIMIT = 4_400_000;

/**
 * `card` as an HTTP response, which Vercel's CDN keeps for the rest of the deployment: its cache
 * starts afresh with each deployment, and Vercel-CDN-Cache-Control wins over the Cache-Control
 * Next.js gives a route rendered on request (Vercel's docs, "Cache-Control headers"). `what` names
 * the card in the warning a card over CARD_BYTE_LIMIT gets; `type` is its MIME type, a GIF's unless
 * it's another image, such as a still page (pageStill.ts).
 */
export function cardResponse(card: Buffer, what: string, type: string = CARD_TYPE): Response {
    if (card.length > CARD_BYTE_LIMIT) {
        console.warn(`${what} is ${(card.length / 1e6).toFixed(2)} MB, over the ${CARD_BYTE_LIMIT / 1e6} MB a card may weigh (CARD_BYTE_LIMIT in portalCard.ts)`);
    }
    return new Response(new Uint8Array(card), {
        headers: { "Content-Type": type, "Vercel-CDN-Cache-Control": "max-age=31536000" },
    });
}

/**
 * The card from the page at path `from` through the portal to the page at path `to` and back, as
 * a looping GIF, both pages drawn as the site at `origin` serves them to a browser preferring
 * `colorScheme`.
 */
export async function portalCard(origin: string, from: string, to: string, colorScheme: ColorScheme = CARD_COLOR_SCHEME): Promise<Buffer> {
    const [start, end] = await Promise.all([
        loadPage(origin, from, OG_SIZE, PAGE_SCALE, TICK_MS, { colorScheme }),
        loadPage(origin, to, OG_SIZE, PAGE_SCALE, TICK_MS, { overModem: true, colorScheme }),
    ]);
    try {
        const paintPortal = portalPainter();
        // Each frame is drawn into this one buffer, and the writer keeps a compressed copy (gif.ts).
        const gif = new GifWriter(OG_SIZE.width, OG_SIZE.height);
        const frame = Buffer.alloc(FRAME_BYTES);
        // The portal keeps turning from one passage to the next, as one portal would.
        let tick = 0;

        /** The portal's next frame with `page` mixed in, `amount` of the way from the page to the portal. */
        const through = async (page: Buffer, amount: number) => {
            paintPortal(tick++, frame);
            mix(frame, page, amount);
            await gif.add(frame, TICK_MS);
        };
        /** `page` alone until it's in, a frame a tick, then for HOLD_MS. */
        const hold = async (page: Page) => {
            while (page.loading) await gif.add(await page.next(), TICK_MS);
            if (!page.animated) return gif.add(await page.next(), HOLD_MS);
            for (let step = 0; step < HOLD_MS / TICK_MS; step++) await gif.add(await page.next(), TICK_MS);
        };
        /** From page `here` into the portal, and out of it into page `there`, whose frames `arriving` gives. */
        const passage = async (here: Page, arriving: () => Promise<Buffer>) => {
            for (let step = 1; step <= FADE_TICKS; step++) await through(await here.next(), step / (FADE_TICKS + 1));
            for (let step = 0; step < PORTAL_TICKS; step++) {
                paintPortal(tick++, frame);
                await gif.add(frame, TICK_MS);
            }
            for (let step = FADE_TICKS; step >= 1; step--) await through(await arriving(), step / (FADE_TICKS + 1));
        };

        // The first page's frames as it comes back at the end of the loop come just before the GIF's
        // first frame, so they're drawn first and kept for the end: a moving page then runs on into
        // frame 0 without a jump.
        const returning: Buffer[] = [];
        for (let step = 0; step < FADE_TICKS; step++) returning.push(Buffer.from(await start.next()));
        await hold(start);
        await passage(start, () => end.next());
        await hold(end);
        // Back to the first frame, which the GIF loops to.
        await passage(end, async () => returning.shift()!);
        return await gif.finish();
    } finally {
        start.close();
        end.close();
    }
}
