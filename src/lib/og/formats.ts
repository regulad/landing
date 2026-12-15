import Negotiator from "negotiator";

// The formats the OpenGraph images come in (animation.ts encodes them), and which of them a request
// takes. It imports nothing but negotiator, which Node.js loads by itself, so that Node.js can run
// scripts/ogTimes.ts, which asks for each, on its own, and the site's adapter, which draws every
// card in each at build (buildCards.ts), and so that the proxy (src/proxy.ts) doesn't bring in the
// renderer.

/** A still format: PNG, lossless, or JPEG, for a request that takes no PNG. */
export type StillFormat = "png" | "jpeg";
/** An animated format: WebP, or GIF, for a request that takes no WebP. */
export type AnimatedFormat = "webp" | "gif";
/** A format a card comes in. */
export type CardFormat = AnimatedFormat | StillFormat;

/** Whether `format` is a still one. */
export function isStill(format: CardFormat): format is StillFormat {
    return format === "png" || format === "jpeg";
}

/** Each CardFormat's MIME type. */
export const CARD_TYPES: Record<CardFormat, string> = { webp: "image/webp", gif: "image/gif", png: "image/png", jpeg: "image/jpeg" };

/** Each CardFormat's file extension, which the file a card is built into ends in (cards.ts), and its Content-Type is served by. */
export const CARD_EXTENSIONS: Record<CardFormat, string> = { webp: "webp", gif: "gif", png: "png", jpeg: "jpg" };

/**
 * The formats a card comes in, by preference: the animation as WebP; as a smaller GIF, for a request
 * that takes no WebP; and its first frame still, as PNG or else JPEG, for one that takes neither
 * (animation.ts).
 */
export const CARD_FORMATS: readonly CardFormat[] = ["webp", "gif", "png", "jpeg"];

/**
 * Of `formats`, in the order given, the first that a request whose Accept header is `accept` takes,
 * as negotiator reads it, q-values and wildcards included; the first of them without an Accept.
 * Undefined when it takes none: an image is only ever sent in a format the request accepts.
 */
export function acceptedFormat<Format extends CardFormat>(accept: string | null | undefined, formats: readonly Format[]): Format | undefined {
    const acceptable = new Negotiator({ headers: { accept: accept ?? undefined } }).mediaTypes(formats.map((format) => CARD_TYPES[format]));
    return formats.find((format) => acceptable.includes(CARD_TYPES[format]));
}
