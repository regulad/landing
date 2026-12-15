import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Canvas, PngFilter } from "@napi-rs/canvas";
import { JSDOM } from "jsdom";
import type { Container, Engine, ISourceOptions } from "@tsparticles/engine";
// By relative path, with its extension, so that Node.js can load it for the site's adapter, which
// draws the cards at build (buildCards.ts): it doesn't read tsconfig.json's @/ alias.
import { particleOptions } from "../../components/ui/particleBackground/particleOptions.ts";

// The particle background for the OpenGraph cards (pageImage.ts), drawn by tsParticles itself, with
// the page's own options (particleOptions.ts), since only a script draws it in the page.
// tsParticles draws only in a browser, and a headless browser was ruled out for its memory, so its
// browser bundle runs inside a jsdom window instead: its window and document are that window's, not
// the server's, and it draws through @napi-rs/canvas, with Skia, as Chrome does. That stands in for
// the OffscreenCanvas tsParticles 4 draws into: jsdom 31 backs its own <canvas> with @napi-rs/canvas,
// but has no OffscreenCanvas. What jsdom lacks is stood in for:
// - layout: the <canvas> reports the particle area's size, which the card measures, as a laid-out
//   page's would;
// - the display: the pixel ratio is the card's PAGE_SCALE, and no media query matches, so colours
//   are sRGB;
// - time: tsParticles draws only when the window gives it an animation frame, which the card does
//   once a frame, timed at the frame's time on the page's clock. tsParticles moves the particles by
//   the time between frames, so they move as fast however often they're drawn;
// - chance: Math.random is a seeded Random, so every build draws the same particles.

/** tsParticles' slim build as one script for a browser, its engine and plugins included. */
const BUNDLE = join(process.cwd(), "node_modules", "@tsparticles", "slim", "tsparticles.slim.bundle.min.js");
/** The seed of the particles' Random. Any number does; this one draws an even field. */
const SEED = 1n;

/** java.util.Random's multiplier and the mask to its 48-bit seed, as its Javadoc gives them. */
const RANDOM_MULTIPLIER = 0x5deece66dn;
const RANDOM_MASK = (1n << 48n) - 1n;

/**
 * java.util.Random's nextFloat, from a Random seeded with `seed`, as its Javadoc specifies setSeed,
 * next and nextFloat (https://docs.oracle.com/javase/8/docs/api/java/util/Random.html). It was the
 * nether portal's generator's, while the cards went through Minecraft's portal, and stays so that
 * SEED draws the same particles. No maintained port is on npm: java-random was last published in
 * 2018, and java-util-random in 2023.
 */
function javaRandomFloats(seed: bigint): () => number {
    // setSeed.
    let state = (seed ^ RANDOM_MULTIPLIER) & RANDOM_MASK;
    return () => {
        // next(24): the seed steps on, and its high 24 bits are returned.
        state = (state * RANDOM_MULTIPLIER + 0xbn) & RANDOM_MASK;
        // nextFloat: next(24) / 2^24, which a float holds exactly.
        return Number(state >> 24n) / 2 ** 24;
    };
}

/** The particles, drawn a frame at a time. */
export interface ParticleFrames {
    /** The frame at `ms` on their clock, which is the last frame's or later, as PNG. */
    at(ms: number): Buffer;
    /** Frees the window. */
    close(): void;
}

/** What the bundle adds to the window. */
interface TsParticlesWindow {
    tsParticles: Engine;
    loadSlim(engine: Engine): Promise<void>;
}

/** The particle background drawn by tsParticles over an area `size` CSS pixels, at `scale` times. */
export async function particleFrames(size: { width: number; height: number }, scale: number): Promise<ParticleFrames> {
    const { window } = new JSDOM("<!doctype html><html><body></body></html>", { runScripts: "outside-only" });
    // Stand-ins, set before the bundle runs, which reads some of them as it loads.
    const frames: ((time: number) => void)[] = [];
    const random = javaRandomFloats(SEED);
    Object.assign(window, {
        requestAnimationFrame: (callback: (time: number) => void) => frames.push(callback),
        cancelAnimationFrame: () => {},
        matchMedia: (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
        ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
        // Its callback is a field set in the constructor rather than a parameter property, which
        // Node.js's type stripping can't take.
        IntersectionObserver: class {
            readonly callback: (entries: { isIntersecting: boolean; target: unknown }[]) => void;
            constructor(callback: (entries: { isIntersecting: boolean; target: unknown }[]) => void) {
                this.callback = callback;
            }
            observe(target: unknown) { this.callback([{ isIntersecting: true, target }]); }
            unobserve() {}
            disconnect() {}
        },
        OffscreenCanvas: Canvas,
    });
    Object.defineProperty(window, "devicePixelRatio", { value: scale, configurable: true });
    window.Math.random = random;

    // The page's <canvas>, of the particle area's size, handing tsParticles an @napi-rs/canvas
    // canvas to draw into, which it sizes by the pixel ratio.
    const drawn = new Canvas(1, 1);
    const element = window.document.createElement("canvas");
    window.document.body.append(element);
    for (const [name, value] of Object.entries({ offsetWidth: size.width, offsetHeight: size.height, clientWidth: size.width, clientHeight: size.height })) {
        Object.defineProperty(element, name, { value, configurable: true });
    }
    Object.assign(element, { transferControlToOffscreen: () => drawn });

    window.eval(await readFile(BUNDLE, "utf8"));
    const { tsParticles, loadSlim } = window as unknown as TsParticlesWindow;
    await loadSlim(tsParticles);
    const container: Container | undefined = await tsParticles.load({ id: "particles", element, options: particleOptions as ISourceOptions });
    if (!container || drawn.width !== Math.round(size.width * scale)) {
        throw new Error(`tsParticles didn't draw at ${size.width}×${size.height} at ${scale}x in jsdom (canvas ${drawn.width}×${drawn.height})`);
    }

    return {
        at(ms) {
            // The first frame draws the particles where they start: tsParticles' first play forces a
            // draw, which times the first animation frame from itself.
            for (const frame of frames.splice(0)) frame(ms);
            // Uncompressed: it's only handed to Takumi, and compressing took most of a frame's time.
            return drawn.toBuffer("image/png", { compressionLevel: 0, filters: PngFilter.None });
        },
        close() {
            container.destroy();
            window.close();
        },
    };
}
