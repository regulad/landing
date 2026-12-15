// The color schemes the OpenGraph images draw pages in. It imports nothing, so that Node.js can
// run scripts/ogTimes.ts, which measures /_github in each, on its own, and the site's adapter, which
// draws /_github's card in each at build (buildCards.ts), and so that the proxy (src/proxy.ts)
// doesn't bring in the renderer.

/** A color scheme a page is drawn in, as `prefers-color-scheme` names it. */
export type ColorScheme = "light" | "dark";

/** Every ColorScheme: the modes /_github and /og/ take. */
export const COLOR_SCHEMES: readonly ColorScheme[] = ["light", "dark"];

/** Whether `mode`, such as a request's ?mode, is a ColorScheme. */
export function isColorScheme(mode: string): mode is ColorScheme {
    return (COLOR_SCHEMES as readonly string[]).includes(mode);
}

/** The color scheme the cards draw the pages in, unless /_github, or a still, is asked for another (requestedScheme). */
export const CARD_COLOR_SCHEME: ColorScheme = "dark";

/** The scheme that `mode`, a request's ?mode, asks for: CARD_COLOR_SCHEME without one, or undefined for a mode that isn't a ColorScheme. */
export function schemeOf(mode: string | null): ColorScheme | undefined {
    const scheme = mode ?? CARD_COLOR_SCHEME;
    return isColorScheme(scheme) ? scheme : undefined;
}

/**
 * The scheme a request for /_github or a still asks for by its ?mode (schemeOf), or a 400 for a mode
 * that isn't a ColorScheme.
 */
export function requestedScheme(query: URLSearchParams): ColorScheme | Response {
    return schemeOf(query.get("mode")) ?? new Response(`mode must be ${COLOR_SCHEMES.join(" or ")}`, { status: 400 });
}
