import { Canvas, ImageData } from "@napi-rs/canvas";
import { cubicBezier } from "framer-motion/dom";
// By relative path, with its extension, so that Node.js can load them for the site's adapter, which
// draws the cards at build (buildCards.ts): it doesn't read tsconfig.json's @/ alias.
import { drawBorders } from "../../components/ui/tileTransition/sleightOverlay.ts";
import {
    BORDER_FADE_BEZIER,
    BORDER_FADE_MS,
    FLIP_BEZIER,
    FLIP_MS,
    TURN_AXIS,
    TURN_DEGREES,
    devicePixels,
    edge,
    gridFor,
    revealDuration,
    tileStart,
    type Grid,
    type Viewport,
} from "../../components/ui/tileTransition/tileGrid.ts";

// The clapboard's tile transition (src/components/ui/tileTransition/) in an OpenGraph card
// (pairCard.ts), as the site plays it in a window the size of the viewport the card's pages are
// laid out in, from the same grid, timing and borders (tileGrid.ts): the borders fade in over the
// page as the click freezes it, drawn as the sleight overlay draws them (drawBorders), then the
// page's tiles, borders and all, turn away onto the page beneath, as the final overlay turns them.
//
// The site's tiles are drawn with WebGL2 (finalOverlay.worker.ts), which a Vercel function can't
// run: headless-gl (`gl` 8.1.6) implements WebGL2 now, but on Linux it needs an X server and an
// OpenGL driver, Xvfb and Mesa (its README, "How can headless-gl be used on a headless Linux
// machine?"). So they're drawn with @napi-rs/canvas, which the cards draw the particles with too
// (particles.ts): its 2D context is Skia, which smooths an image it transforms and antialiases its
// edges, but takes only an affine transform, as the canvas spec's does. Each tile's turn is drawn
// as it looks without perspective: a tile turning about TURN_AXIS, in the page, is the tile squashed
// across it, by the cosine of the angle it has turned. perspective(PERSPECTIVE) moves a turning
// tile's corners from there by at most half a tile's width squared over PERSPECTIVE, at 45°: about
// 0.7 CSS pixels for a card's tiles, half a pixel of the card. canvaskit-wasm, Skia's WebAssembly
// build, would draw the perspective too.

/** CSS's easing curves, as framer-motion's motion-utils solves them. */
const fadeEasing = cubicBezier(...BORDER_FADE_BEZIER);
const flipEasing = cubicBezier(...FLIP_BEZIER);

/**
 * The direction a turning tile is squashed in, as an angle from the x axis, clockwise, as canvas's
 * rotate() takes it: across TURN_AXIS, which lies in the page (its z is 0).
 */
const ACROSS = Math.atan2(TURN_AXIS[1], TURN_AXIS[0]) - Math.PI / 2;
/** TURN_DEGREES in radians. */
const TURN_RADIANS = (TURN_DEGREES * Math.PI) / 180;

/** `x` clamped between 0 and 1. */
const unit = (x: number) => Math.min(1, Math.max(0, x));

/** A card's size in pixels. */
interface Size {
    readonly width: number;
    readonly height: number;
}

/** The transition from one page as the click freezes it, a frame at a time. */
export interface TilePassage {
    /** The page under the borders, `atMs` into their fade, as RGBA into `out`. */
    borders(atMs: number, out: Buffer): void;
    /** The page's tiles, borders and all, `atMs` into the reveal, turning away onto `beneath`, as RGBA into `out`. */
    reveal(beneath: Buffer, atMs: number, out: Buffer): void;
}

/** The tile transition over a card's pages, of `size` in pixels, drawn `density` pixels to their CSS pixel. */
export class CardTiles {
    /** How long the borders take to fade in, from the click. */
    readonly fadeMs = BORDER_FADE_MS;
    /** How long the tiles take to turn away: the site's reveal on this grid. */
    readonly revealMs: number;
    readonly #size: Size;
    /** The window the site would play the transition in: the pages' viewport. */
    readonly #viewport: Viewport;
    readonly #grid: Grid;
    /** What each frame is drawn on. */
    readonly #canvas: Canvas;

    constructor(size: Size, density: number) {
        this.#size = size;
        this.#viewport = { width: size.width / density, height: size.height / density, dpr: density };
        const pixels = devicePixels(this.#viewport);
        if (pixels.width !== size.width || pixels.height !== size.height) {
            throw new Error(`A ${size.width} × ${size.height} card at ${density} pixels to a CSS pixel has a viewport of ${pixels.width} × ${pixels.height} device pixels`);
        }
        this.#grid = gridFor(this.#viewport);
        this.revealMs = revealDuration(this.#grid);
        this.#canvas = new Canvas(size.width, size.height);
    }

    /** `pixels`, a frame of the card as opaque RGBA, onto `canvas`, whatever it held. */
    #put(canvas: Canvas, pixels: Buffer) {
        const { width, height } = this.#size;
        canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.length), width, height), 0, 0);
    }

    /** The frame on the canvas, into `out`: opaque, so its premultiplied pixels are its RGBA. */
    #read(out: Buffer) {
        this.#canvas.data().copy(out);
    }

    /** The transition from `page`, a frame of the card as opaque RGBA, as the click freezes it. */
    from(page: Buffer): TilePassage {
        const context = this.#canvas.getContext("2d");
        // The page the tiles are cut from: with the borders in, as the final overlay shows it at rest.
        const tiles = new Canvas(this.#size.width, this.#size.height);
        this.#put(tiles, page);
        drawBorders(tiles.getContext("2d"), this.#viewport);
        return {
            borders: (atMs, out) => {
                this.#put(this.#canvas, page);
                // As the sleight overlay's opacity fades it in: its bands are painted once each, so
                // the overlay's opacity is their alpha's.
                context.globalAlpha = fadeEasing(unit(atMs / this.fadeMs));
                drawBorders(context, this.#viewport);
                context.globalAlpha = 1;
                this.#read(out);
            },
            reveal: (beneath, atMs, out) => {
                this.#put(this.#canvas, beneath);
                const { columns, rows } = this.#grid;
                const { width, height } = this.#size;
                // Column by column, as the final overlay draws them, so a later tile covers an
                // earlier one where a turning tile overlaps its neighbour.
                for (let column = 0; column < columns; column++) {
                    const left = edge(column, columns, width);
                    const across = edge(column + 1, columns, width) - left;
                    for (let row = 0; row < rows; row++) {
                        const turned = flipEasing(unit((atMs - tileStart(column, row)) / FLIP_MS));
                        // Edge-on: nothing of it shows.
                        if (turned === 1) continue;
                        const top = edge(row, rows, height);
                        const down = edge(row + 1, rows, height) - top;
                        if (turned === 0) {
                            context.setTransform(1, 0, 0, 1, 0, 0);
                            context.drawImage(tiles, left, top, across, down, left, top, across, down);
                            continue;
                        }
                        // About the tile's centre: turned to ACROSS, squashed along it, turned back.
                        context.setTransform(1, 0, 0, 1, left + across / 2, top + down / 2);
                        context.rotate(ACROSS);
                        context.scale(Math.cos(TURN_RADIANS * turned), 1);
                        context.rotate(-ACROSS);
                        context.drawImage(tiles, left, top, across, down, -across / 2, -down / 2, across, down);
                    }
                }
                context.setTransform(1, 0, 0, 1, 0, 0);
                this.#read(out);
            },
        };
    }
}
