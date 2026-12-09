// The pages the clapboard switches between, each a work-side page and its play-side counterpart
// (AGENTS.md, "The tile transition"). The clapboard shows on these and hides on any other page
// (src/components/ui/vtwrapper/vtwrapper.tsx), the sitemap lists them (src/app/sitemap.ts), and each
// has a card (src/app/card/[...path]/route.ts). A module of its own, without "use client", so that a
// server module reads the pairs themselves rather than a client reference to them.
export const PAIRS: readonly (readonly [work: string, play: string])[] = [
    ["/", "/play"],
    ["/contact", "/play/connect"],
];

/** Each paired page's counterpart on the other side (PAIRS), by its path. On any other page the clapboard hides. */
export const COUNTERPARTS: ReadonlyMap<string, string> = new Map(PAIRS.flatMap(([work, play]) => [[work, play], [play, work]] as const));
