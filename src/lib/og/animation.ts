import { availableParallelism } from "node:os";
import sharp from "sharp";
import type { AnimatedFormat, StillFormat } from "./formats";

// A card's animation, built a frame at a time (portalCard.ts), and encoded in the format a request
// takes. Its frames are kept raw and handed to sharp as one image, a frame to each page of its height
// (raw's pageHeight), which libvips encodes in this process, as WebP with libwebp or as GIF with
// cgif. Memory isn't a cost yet, by Parker's decision (2026-11-29): a card's frames raw come to tens
// of megabytes, 39 MB for /'s. While cards were 1200 × 630 at 20 frames a second, each frame was kept
// as a PNG, which sharp decoded again to encode the animation.
//
// libvips encodes an animation's frames one after another. Encoding them in parallel and putting the
// animation together ourselves was faster for the GIF, but makes a bigger file, and a Vercel function
// may have few processors to run it on; Parker left it aside (AGENTS.md, "The OpenGraph cards").
//
// The formats, by how a card fits under CARD_BYTE_LIMIT and still animates where it's shared
// (AGENTS.md, "The OpenGraph cards"):
// - webp: an animated WebP, lossless, at the card's size. Discord and iMessage both animate it, and
//   it looked the best of the formats tried there.
// - gif: an animated GIF at the card's size too, for a request that takes no WebP. It was half the
//   card's size, nearest-neighbour, while cards were drawn at OG_SIZE, which kept it under
//   CARD_BYTE_LIMIT; a card drawn at half that (RENDER_DIVISOR in portalCard.ts) is the size it was.
// - png, or jpeg: the first frame, still, for a request that takes neither animation, as PNG, or
//   as JPEG for one that takes no PNG either (encodeStill). portalCard.ts draws that frame alone.

/**
 * A still JPEG's quality: high, since it's a page of text and a photograph drawn small, and only the
 * size, which a still never comes near the limit with, would argue for less. Parker tunes it by eye.
 */
const JPEG_QUALITY = 90;

/**
 * libwebp's effort for a lossless WebP, from 0 to 6: its least, by Parker's decision (2026-11-29),
 * for the limit on time. On /'s card, 52 frames of 600 × 315, effort 0 took 130 ms for 0.965 MB, 4
 * took 720 ms for 0.717 MB, and 6, which the cards had while only their size counted, 2,137 ms for
 * 0.716 MB.
 */
const WEBP_EFFORT = 0;
/**
 * The GIF encoder's effort, from 1 to 10 (sharp's `effort`, how hard it works on each frame's
 * palette): its least, by Parker's decision (2026-11-29), for the limit on time. On /'s card, effort 1
 * took 505 ms for 1.627 MB, and 7, sharp's default, which the cards had, 2,229 ms for 1.671 MB.
 */
const GIF_EFFORT = 1;

/**
 * The threads libvips runs for each image sharp works on, for each processor this process may run on
 * (os.availableParallelism, which counts what a container is given): one, by Parker's decision
 * (2026-11-29), which he tunes. sharp's own default is one a processor too, except on glibc-based
 * Linux without jemalloc, where it's one in all, to keep glibc's allocator from fragmenting memory
 * (sharp's `concurrency`), which isn't a cost here yet. The encoders hardly use them: on /'s card
 * here, the lossless WebP took 157 ms with one thread and 132 ms with 32, and the GIF and a still's
 * PNG as long either way, since libwebp, cgif and zlib each encode on one.
 */
const SHARP_THREADS_PER_CPU = 1;
sharp.concurrency(availableParallelism() * SHARP_THREADS_PER_CPU);

/** `image`, a still, in `format`: PNG at zlib's most compression, or JPEG at JPEG_QUALITY. */
export function encodeStill(image: ReturnType<typeof sharp>, format: StillFormat): Promise<Buffer> {
    return format === "png" ? image.png({ compressionLevel: 9 }).toBuffer() : image.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
}

/** A looping animation, built a frame at a time. */
export class AnimationWriter {
    readonly #frames: Buffer[] = [];
    readonly #delays: number[] = [];

    constructor(
        readonly width: number,
        readonly height: number,
    ) {}

    /** Adds `rgba`, a frame of the writer's size, shown for `delayMs`. It's copied, so the caller may reuse it at once. */
    add(rgba: Buffer, delayMs: number): void {
        this.#frames.push(Buffer.from(rgba));
        this.#delays.push(delayMs);
    }

    /** How many frames it has so far. */
    get length(): number {
        return this.#frames.length;
    }

    /**
     * The finished animation in `format`, looping forever, starting on frame `first`, an index into
     * the frames as they were added, and going on from there round the loop.
     */
    finish(format: AnimatedFormat, first = 0): Promise<Buffer> {
        const rotate = <T>(items: T[]) => [...items.slice(first), ...items.slice(0, first)];
        const raw = { width: this.width, height: this.height * this.#frames.length, channels: 4, pageHeight: this.height } as const;
        const frames = sharp(Buffer.concat(rotate(this.#frames)), { raw });
        const timing = { delay: rotate(this.#delays), loop: 0 };
        return format === "webp"
            ? frames.webp({ ...timing, lossless: true, effort: WEBP_EFFORT }).toBuffer()
            : frames.gif({ ...timing, dither: 0, effort: GIF_EFFORT }).toBuffer();
    }
}
