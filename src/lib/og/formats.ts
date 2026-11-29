// The formats the OpenGraph images come in (animation.ts encodes them). It imports nothing, so that
// Node.js can run scripts/ogTimes.ts, which asks for each, on its own.

/** A still format: PNG, lossless, or JPEG, for a request that takes no PNG. */
export type StillFormat = "png" | "jpeg";
/** A format a card comes in. */
export type CardFormat = "webp" | "gif" | StillFormat;

/** Each CardFormat's MIME type. */
export const CARD_TYPES: Record<CardFormat, string> = { webp: "image/webp", gif: "image/gif", png: "image/png", jpeg: "image/jpeg" };
