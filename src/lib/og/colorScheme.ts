// The colour schemes the OpenGraph images draw pages in. It imports nothing, so that Node.js can
// run scripts/ogTimes.ts, which measures /_github in each, on its own.

/** A colour scheme a page is drawn in, as `prefers-color-scheme` names it. */
export type ColorScheme = "light" | "dark";

/** Every ColorScheme: the modes /_github takes. */
export const COLOR_SCHEMES: readonly ColorScheme[] = ["light", "dark"];
