// Minecraft's nether portal texture, as RGBA. Minecraft, by Mojang, generated this animation in
// code until Java Edition 1.5, which shipped it pre-rendered in its resource pack as
// textures/blocks/portal.png. This is ported from the Minecraft Wiki's recreation of the game's
// generator, "Procedural animated texture generation/Nether portals"
// (https://minecraft.wiki/w/Procedural_animated_texture_generation/Nether_portals), with two
// corrections that make it match 1.5.2's portal.png byte for byte, every channel of every frame
// (checked 2026-11-29 against the PNG in Mojang's 1.5.2 client jar, SHA-1
// 465378c9dc2f779ae1d6e8046ebc46fb53a57968):
// - One Random(100) draws the shimmer for the whole strip, frame after frame. The wiki's code makes
//   a new one for each frame, which gets about 7,500 of the 8,192 pixels wrong.
// - Sine is looked up, from 65,536 steps a turn, rather than computed. Computing it gets 15 to 20
//   pixels wrong by one.
//
// Arithmetic is Java's float: each operation is rounded to 32 bits with Math.fround. Doubles happen
// to give the same strip, but this keeps to what the game computed. Math.atan2 and Math.sin may
// differ between JavaScript engines in a double's last bit; each result is rounded to a float at
// once, as the game's was, which hides such a difference unless it straddles a float's rounding
// point.

const f = Math.fround;

/** The width and height of a frame, in pixels. */
export const PORTAL_FRAME_SIZE = 16;
/** The frames in the animation, which loops. */
export const PORTAL_FRAMES = 32;

/** java.util.Random's multiplier and the mask to its 48-bit seed, as its Javadoc gives them. */
const RANDOM_MULTIPLIER = 0x5deece66dn;
const RANDOM_MASK = (1n << 48n) - 1n;

/**
 * java.util.Random's nextFloat, from a Random seeded with `seed`, as its Javadoc specifies setSeed,
 * next and nextFloat (https://docs.oracle.com/javase/8/docs/api/java/util/Random.html). No
 * maintained port is on npm: java-random was last published in 2018, and java-util-random in 2023.
 */
export function javaRandomFloats(seed: bigint): () => number {
    // setSeed.
    let state = (seed ^ RANDOM_MULTIPLIER) & RANDOM_MASK;
    return () => {
        // next(24): the seed steps on, and its high 24 bits are returned.
        state = (state * RANDOM_MULTIPLIER + 0xbn) & RANDOM_MASK;
        // nextFloat: next(24) / 2^24, which a float holds exactly.
        return Number(state >> 24n) / 2 ** 24;
    };
}

/** The steps a turn the game's sine is looked up in. */
const SINE_STEPS = 65536;
const SINE_SCALE = f(SINE_STEPS / (Math.PI * 2));

/** Sine as the game looks it up: the angle truncated, toward zero, to a step of SINE_STEPS a turn. */
function sine(angle: number): number {
    const step = Math.trunc(f(angle * SINE_SCALE)) & (SINE_STEPS - 1);
    return f(Math.sin((step * Math.PI * 2) / SINE_STEPS));
}

/**
 * The portal's animation: PORTAL_FRAMES frames of PORTAL_FRAME_SIZE×PORTAL_FRAME_SIZE pixels, one
 * below another, as RGBA, row by row, as an ImageData PORTAL_FRAME_SIZE wide lays it out. Alpha is
 * the same as blue, as in the game. Every channel lies within 0 to 255, so the game's (byte) casts
 * and this array's clamping never come into it.
 */
export function minecraftPortal(): Uint8ClampedArray<ArrayBuffer> {
    const size = PORTAL_FRAME_SIZE;
    const pi = f(Math.PI);
    const tenth = f(0.1);
    const nextFloat = javaRandomFloats(100n);
    const rgba = new Uint8ClampedArray(size * size * PORTAL_FRAMES * 4);
    for (let frame = 0; frame < PORTAL_FRAMES; frame++) {
        const time = f(frame / PORTAL_FRAMES);
        // Column by column: the order the shimmer's random numbers are drawn in.
        for (let x = 0; x < size; x++) {
            for (let y = 0; y < size; y++) {
                let n = 0;
                // Two spirals, the second centred half a frame down and to the right, turning the other way.
                for (let dir = 0; dir < 2; dir++) {
                    // From -1 to 1 across the frame, wrapped at the edges so the spiral tiles.
                    let sx = f(f(f(x - dir * (size / 2)) / size) * 2);
                    let sy = f(f(f(y - dir * (size / 2)) / size) * 2);
                    if (sx < -1) sx = f(sx + 2);
                    else if (sx >= 1) sx = f(sx - 2);
                    if (sy < -1) sy = f(sy + 2);
                    else if (sy >= 1) sy = f(sy - 2);
                    const mag = f(f(sx * sx) + f(sy * sy));
                    // The arms tighten with distance from the centre, and turn with time.
                    const turn = f(f(f(f(f(time * pi) * 2) - f(mag * 10)) + dir * 2) * (dir * 2 - 1));
                    let spiral = f(f(Math.atan2(sy, sx)) + turn);
                    spiral = f(f(sine(spiral) * 0.5) + 0.5);
                    // Fading with distance from the centre.
                    spiral = f(spiral / f(mag + 1));
                    n = f(n + f(spiral / 2));
                }
                // The shimmer.
                n = f(n + f(f(nextFloat()) * tenth));
                const at = ((frame * size + y) * size + x) * 4;
                const blue = Math.trunc(f(f(n * 100) + 155));
                rgba[at] = Math.trunc(f(f(f(n * n) * 200) + 55));
                rgba[at + 1] = Math.trunc(f(f(f(f(n * n) * n) * n) * 255));
                rgba[at + 2] = blue;
                rgba[at + 3] = blue;
            }
        }
    }
    return rgba;
}
