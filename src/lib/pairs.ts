// The pages the clapboard switches between, each a work-side page and its play-side counterpart
// (AGENTS.md, "The tile transition"). The clapboard shows on these and hides on any other page
// (src/components/ui/vtwrapper/vtwrapper.tsx), and the sitemap lists them (src/app/sitemap.ts). A
// module of its own, without "use client", so that a server module reads the pairs themselves rather
// than a client reference to them.
export const PAIRS: readonly (readonly [work: string, play: string])[] = [
    ["/", "/play"],
    ["/contact", "/connect"],
];
