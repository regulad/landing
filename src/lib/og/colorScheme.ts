// The colour schemes the OpenGraph images draw pages in. It imports nothing, so that Node.js can
// run scripts/ogTimes.ts, which measures /_github in each, on its own.

/** A colour scheme a page is drawn in, as `prefers-color-scheme` names it. */
export type ColorScheme = "light" | "dark";

/** Every ColorScheme: the modes /_github and /og/ take. */
export const COLOR_SCHEMES: readonly ColorScheme[] = ["light", "dark"];

/** Whether `mode`, such as a request's ?mode, is a ColorScheme. */
export function isColorScheme(mode: string): mode is ColorScheme {
    return (COLOR_SCHEMES as readonly string[]).includes(mode);
}
