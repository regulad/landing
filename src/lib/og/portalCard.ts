import { ImageResponse } from "next/og";
import { createElement, type ReactElement } from "react";
import sharp from "sharp";
import { minecraftPortal, PORTAL_FRAME_SIZE, PORTAL_FRAMES } from "@/lib/minecraftPortal";
import { OG_FONTS } from "./fonts";

// The OpenGraph card of a page paired with one on the other side (the clapboard's pairs,
// vtwrapper.tsx): an animated GIF that holds on the page, fades into Minecraft's nether portal
// (src/lib/minecraftPortal.ts) in motion, tiled over the card, fades out of it into the page's
// counterpart, holds there, and comes back the same way, so its loop has no seam. The first frame
// is the whole page, for the sites that show only a GIF's first frame. Each page is the top of it
// in a viewport PAGE_SCALE times smaller than the card, drawn by Satori through next/og
// (workHome.tsx, playHome.tsx) at PAGE_SCALE times, as a screen of that pixel density shows it.
// It's built once, at build: it reads nothing from the request.

/** OpenGraph's usual card. */
export const OG_SIZE = { width: 1200, height: 630 } as const;
/**
 * How many times its size each page is drawn, as on a screen of that pixel density: each is laid
 * out in a viewport this many times smaller than the card (PAGE_VIEWPORT), which fills it. Any
 * value of 1 or more works. Up to 1.5625 the viewport is 768 pixels wide or more, Tailwind's md
 * breakpoint, and the work side lays out wide; above it, narrow.
 */
export const PAGE_SCALE = 1.5;
/** The viewport each page is laid out in, which fills the card at PAGE_SCALE. */
export const PAGE_VIEWPORT = { width: OG_SIZE.width / PAGE_SCALE, height: OG_SIZE.height / PAGE_SCALE } as const;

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
/** How long the card holds on each page. */
const HOLD_MS = 2000;
/** Ticks each fade takes, between a page and the portal. */
const FADE_TICKS = 10;
/** Ticks the portal shows alone between the fades: one loop of its animation. */
const PORTAL_TICKS = PORTAL_FRAMES;

const PIXELS = OG_SIZE.width * OG_SIZE.height;
type Frame = Buffer;

/** `page`, laid out in PAGE_VIEWPORT, drawn by Satori at PAGE_SCALE over the card, as RGBA. */
async function rasterize(page: ReactElement): Promise<Frame> {
    // Satori has no pixel density of its own, so the viewport is scaled up from its top left, and
    // the card's edges crop it: clipping the scaled box itself loses its images and SVGs in Satori
    // 0.29.
    const viewport = createElement(
        "div",
        { style: { display: "flex", ...PAGE_VIEWPORT, flexShrink: 0, transform: `scale(${PAGE_SCALE})`, transformOrigin: "top left" } },
        page,
    );
    const card = createElement("div", { style: { display: "flex", ...OG_SIZE } }, viewport);
    const png = await new ImageResponse(card, { ...OG_SIZE, fonts: await OG_FONTS }).arrayBuffer();
    return sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer();
}

/** The texel of the portal's tile that screen coordinate `at` falls in, along an axis whose tiling starts at `origin`. */
function texelAt(at: number, origin: number): number {
    const inTile = (((at - origin) % TILE_PIXELS) + TILE_PIXELS) % TILE_PIXELS;
    return Math.floor(inTile / TEXEL_PIXELS);
}

/** The portal's frames tiled over the card from TILE_ORIGIN, each texel TEXEL_PIXELS square, over black. */
function portalFrames(): Frame[] {
    const strip = minecraftPortal();
    return Array.from({ length: PORTAL_FRAMES }, (_, frame) => {
        const out = Buffer.alloc(PIXELS * 4);
        for (let y = 0; y < OG_SIZE.height; y++) {
            const row = frame * PORTAL_FRAME_SIZE + texelAt(y, TILE_ORIGIN.y);
            for (let x = 0; x < OG_SIZE.width; x++) {
                const texel = (row * PORTAL_FRAME_SIZE + texelAt(x, TILE_ORIGIN.x)) * 4;
                const alpha = strip[texel + 3] / 255;
                const pixel = (y * OG_SIZE.width + x) * 4;
                out[pixel] = Math.round(strip[texel] * alpha);
                out[pixel + 1] = Math.round(strip[texel + 1] * alpha);
                out[pixel + 2] = Math.round(strip[texel + 2] * alpha);
                out[pixel + 3] = 255;
            }
        }
        return out;
    });
}

/** `from` faded `amount` of the way to `to`. */
function blend(from: Frame, to: Frame, amount: number): Frame {
    const out = Buffer.alloc(from.length);
    for (let i = 0; i < out.length; i++) out[i] = Math.round(from[i] + (to[i] - from[i]) * amount);
    return out;
}

/** The MIME type of the card. */
export const CARD_TYPE = "image/gif";

/** `card` as an HTTP response. */
export function cardResponse(card: Buffer): Response {
    return new Response(new Uint8Array(card), { headers: { "Content-Type": CARD_TYPE } });
}

/** The card from page `from` through the portal to page `to` and back, as a looping GIF. */
export async function portalCard(from: ReactElement, to: ReactElement): Promise<Buffer> {
    const [start, end] = await Promise.all([rasterize(from), rasterize(to)]);
    const portal = portalFrames();
    const frames: Frame[] = [];
    const delays: number[] = [];
    const show = (frame: Frame, ms: number) => {
        frames.push(frame);
        delays.push(ms);
    };

    // The portal keeps turning from one passage to the next, as one portal would.
    let tick = 0;
    const turning = () => portal[tick++ % PORTAL_FRAMES];
    /** From page `here` into the portal, and out of it into page `there`. */
    const passage = (here: Frame, there: Frame) => {
        for (let step = 1; step <= FADE_TICKS; step++) show(blend(here, turning(), step / (FADE_TICKS + 1)), TICK_MS);
        for (let step = 0; step < PORTAL_TICKS; step++) show(turning(), TICK_MS);
        for (let step = 1; step <= FADE_TICKS; step++) show(blend(turning(), there, step / (FADE_TICKS + 1)), TICK_MS);
    };
    show(start, HOLD_MS);
    passage(start, end);
    show(end, HOLD_MS);
    // Back to the first frame, which the GIF loops to.
    passage(end, start);

    return sharp(Buffer.concat(frames), {
        raw: { width: OG_SIZE.width, height: OG_SIZE.height * frames.length, channels: 4, pageHeight: OG_SIZE.height },
    })
        .gif({ delay: delays, loop: 0 })
        .toBuffer();
}
