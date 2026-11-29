import sharp from "sharp";

// A card's animation, built a frame at a time (portalCard.ts), and encoded in the format a request
// takes (CardFormat). Each frame is kept as a PNG as it comes, since a card's frames raw would be
// hundreds of megabytes, and sharp joins them into the animation (join: { animated: true }), which
// libvips encodes a frame at a time.
//
// The formats, by how a card fits under CARD_BYTE_LIMIT and still animates where it's shared
// (AGENTS.md, "The OpenGraph cards"):
// - webp: an animated WebP, lossless, at the card's full size. Discord and iMessage both animate
//   it, and it looked the best of the formats tried there.
// - gif: an animated GIF at half the card's size (GIF_DIVISOR), for a request that takes no WebP.
//   Nearest-neighbour halving keeps each of the portal's texels whole and its colours exact, where
//   any smoothing adds colours that GIF's LZW compresses badly.
// - png, or jpeg: the first frame, still, for a request that takes neither animation, as PNG, or
//   as JPEG for one that takes no PNG either (encodeStill).

/** A still format: PNG, lossless, or JPEG, for a request that takes no PNG. */
export type StillFormat = "png" | "jpeg";
/** A format a card comes in. */
export type CardFormat = "webp" | "gif" | StillFormat;

/** Each CardFormat's MIME type. */
export const CARD_TYPES: Record<CardFormat, string> = { webp: "image/webp", gif: "image/gif", png: "image/png", jpeg: "image/jpeg" };

/**
 * A still JPEG's quality: high, since it's a page of text and a photograph drawn small, and only the
 * size, which a still never comes near the limit with, would argue for less. Parker tunes it by eye.
 */
const JPEG_QUALITY = 90;

/** `image`, a still, in `format`: PNG at zlib's most compression, or JPEG at JPEG_QUALITY. */
export function encodeStill(image: ReturnType<typeof sharp>, format: StillFormat): Promise<Buffer> {
    return format === "png" ? image.png({ compressionLevel: 9 }).toBuffer() : image.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer();
}

/**
 * How many times smaller the GIF is than the card, each way: half, which keeps it under
 * CARD_BYTE_LIMIT, and keeps the portal's 16-pixel texels whole.
 */
const GIF_DIVISOR = 2;

/** A frame's RGBA as a PNG, fast to write and to read back, since it's only kept until the end. */
const pngOf = (rgba: Buffer, width: number, height: number) => sharp(rgba, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();

/**
 * Frames compressed at once: as many as sharp works on in parallel, which libuv's thread pool caps,
 * four threads unless UV_THREADPOOL_SIZE says otherwise (sharp's `concurrency`, in its index.d.ts).
 */
const CONCURRENCY = 4;

/** A looping animation, built a frame at a time. */
export class AnimationWriter {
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

    /** The finished animation in `format`, looping forever, or its first frame for a still format. */
    async finish(format: CardFormat): Promise<Buffer> {
        const frames = await Promise.all(this.#frames);
        if (format === "png" || format === "jpeg") return encodeStill(sharp(frames[0]), format);
        if (format === "webp") {
            // Effort 6, libwebp's most, chosen when only a card's size counted, before its time did too (AGENTS.md).
            return sharp(frames, { join: { animated: true } }).webp({ lossless: true, effort: 6, delay: this.#delays, loop: 0 }).toBuffer();
        }
        const size = { width: this.width / GIF_DIVISOR, height: this.height / GIF_DIVISOR };
        const halved = await Promise.all(frames.map((frame) => sharp(frame).resize({ ...size, kernel: "nearest" }).png({ compressionLevel: 1 }).toBuffer()));
        return sharp(halved, { join: { animated: true } }).gif({ delay: this.#delays, loop: 0, dither: 0 }).toBuffer();
    }
}
