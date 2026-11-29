import sharp from "sharp";

// An animated GIF built a frame at a time, for the OpenGraph cards (portalCard.ts), by sharp: it joins
// the frames into an animation (join: { animated: true }) and libvips encodes it, each frame with a
// palette of its own where the last one's doesn't fit (interPaletteMaxError). A card's frames raw
// would be hundreds of megabytes, so each is kept as a PNG as it comes, and libvips reads them back
// a frame at a time as it encodes.

/** A frame's RGBA as a PNG, fast to write and to read back, since it's only kept until the end. */
const pngOf = (rgba: Buffer, width: number, height: number) => sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();

/**
 * Frames compressed at once: as many as sharp works on in parallel, which libuv's thread pool caps,
 * four threads unless UV_THREADPOOL_SIZE says otherwise (sharp's `concurrency`, in its index.d.ts).
 */
const CONCURRENCY = 4;

/** A looping animated GIF, built a frame at a time. */
export class GifWriter {
    readonly #frames: Promise<Buffer>[] = [];
    readonly #delays: number[] = [];

    constructor(
        readonly width: number,
        readonly height: number,
    ) {}

    /**
     * Adds `rgba`, a frame of the writer's size, shown for `delayMs`. It's copied, so the caller may
     * reuse it at once. Up to CONCURRENCY frames are compressed at a time.
     */
    async add(rgba: Buffer, delayMs: number): Promise<void> {
        if (this.#frames.length >= CONCURRENCY) await this.#frames[this.#frames.length - CONCURRENCY];
        this.#frames.push(pngOf(Buffer.from(rgba), this.width, this.height));
        this.#delays.push(delayMs);
    }

    /** The finished GIF, looping forever. */
    async finish(): Promise<Buffer> {
        return sharp(await Promise.all(this.#frames), { join: { animated: true } })
            .gif({ delay: this.#delays, loop: 0 })
            .toBuffer();
    }
}
