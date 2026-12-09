"use client";

import { animate } from "framer-motion";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, type ReactNode, type RefObject, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { OMIT_ATTRIBUTE } from "@/lib/og/markers";

// Navigating between play pages goes through a mosaic, as a Super Nintendo's does between scenes:
// the page below its header breaks into blocks that grow for IN_SECONDS, the navigation happens, and
// the new page's blocks shrink for OUT_SECONDS until it's whole, while the header stays as it is
// (Parker, 2026-12-07). Each block takes the color of its top-left pixel, as the console's mosaic
// does, so thin strokes such as text drop out as the blocks grow.
//
// A link's click or a form's submission that would navigate to a page is held while the blocks grow:
// it's stopped before it reaches Next.js's <Link> or <Form>, and replayed once they're grown, so that
// each navigates as it would have. A link whose `type` names something else, such as the blog's feed,
// is left to the browser, which may download what it goes to rather than leave the page (Firefox 160,
// 2026-12-08). The blocks stay grown until the new page's address commits, so a page
// that's still loading waits behind them. A navigation that isn't held, such as Back, starts at the
// grown blocks and shrinks them. A document's load or reload, an arrival through the clapboard, and
// the 404 mount the play layout afresh and show the page at once, and a visitor who prefers reduced
// motion gets every page at once.
//
// A transition of its own can take a navigation from the mosaic, as the blog's does
// (src/components/ui/blogTransition/), and /play/blog's list (src/components/ui/blogBrowser/blogList.tsx),
// by claiming it (useMosaic): the mosaic asks each claimer about a click or a submission before
// holding it, and about Back or Forward before its page renders, and the page a claimed navigation
// goes to is shown whole, without the blocks. A claimed click or submission is stopped as a held one
// is, and its claimer navigates.
//
// The page is drawn through an SVG filter per block size (`filter: url()`), and each frame switches
// it to the one for its level: changing one filter's attributes each frame took 11 ms. AGENTS.md
// gives what switching them costs. A view transition's snapshots would have held the page without
// holding the navigation, but Chrome 158 doesn't apply an SVG filter to a view transition's
// pseudo-elements.

/** How many sizes the blocks go through, as the console's mosaic has. */
const LEVELS = 16;

/** The largest blocks' side, in CSS pixels. Parker tunes it by eye. */
const MAX_BLOCK = 48;

/** How long the old page's blocks grow, in seconds (Parker, 2026-12-07). */
const IN_SECONDS = 0.1;

/** How long the new page's blocks shrink, in seconds (Parker, 2026-12-07). */
const OUT_SECONDS = 0.25;

/**
 * The side of the dot that picks a block's pixel, in CSS pixels. At a density such as 1.75, a block
 * isn't a whole number of device pixels, and browsers round the filter's sizes differently. A whole
 * CSS pixel covers part of a second device pixel, and its blocks overlapped by a hairline in Chrome 158
 * and Firefox 160. Half of one, which Chrome rounds out to one device pixel, left Firefox's blocks
 * short of each other by one, which the filter fills from the block before (Parker's machine,
 * 2026-12-07).
 */
const DOT = 0.5;

/** Each level's block side, in CSS pixels: odd, so that it's its pixel and as far again either way. */
const BLOCKS = Array.from({ length: LEVELS }, (_, index) => 2 * Math.round(((index + 1) * MAX_BLOCK / LEVELS - 1) / 2) + 1);

const filterId = (level: number) => `mosaic-${level}`;

/** Draws `element` at `level`, from 0, as it is, to LEVELS, the largest blocks. */
function draw(element: HTMLElement, level: number) {
    const whole = Math.ceil(level);
    element.style.filter = whole > 0 ? `url(#${filterId(whole)})` : "";
}

/**
 * A navigation to another play page, at `url`, that the mosaic would draw, by what started it,
 * `trigger`: a click on a link or a form's submission, which it would hold, or, where it's null, a
 * traversal of the session's history, Back or Forward, whose page is about to render.
 */
export interface MosaicNavigation {
    url: URL;
    trigger: HTMLAnchorElement | HTMLFormElement | null;
}

/**
 * A transition of its own that may take a navigation from the mosaic, which it returns whether it
 * takes. It navigates itself to the address of a link or a form it takes, and shows the page any
 * navigation it takes goes to.
 */
export type MosaicClaimer = (navigation: MosaicNavigation) => boolean;

export interface MosaicClaims {
    /** Asks `claimer` about each navigation the mosaic would draw, until the function it returns is called. */
    claim(claimer: MosaicClaimer): () => void;
}

const MosaicContext = createContext<MosaicClaims | null>(null);

/** The mosaic the caller's page is drawn through, which another transition claims a navigation from. */
export function useMosaic(): MosaicClaims {
    const claims = useContext(MosaicContext);
    if (!claims) throw new Error("useMosaic needs a Mosaic");
    return claims;
}

type Phase = "idle" | "growing" | "grown" | "shrinking";

/** Where a mosaic stands, which the effects share. */
interface Run {
    phase: Phase;
    level: number;
    animation?: { stop(): void };
    /** The held click or submission, replayed once the blocks are grown. */
    replay?: () => void;
    /** When the blocks are grown, and `replay` goes. */
    grown?: ReturnType<typeof setTimeout>;
    /** The address a claimer took the last navigation to, whose page is shown whole when it commits. */
    claimed?: string;
}

/** The address of `url`, a page's, as the driver tells one page from another: its path and its query. */
function addressOf(url: URL) {
    const query = url.searchParams.toString();
    return query ? `${url.pathname}?${query}` : url.pathname;
}

/** Stops whatever `state` was doing, and lets go of a held navigation without replaying it. */
function halt(state: Run) {
    state.animation?.stop();
    clearTimeout(state.grown);
    state.grown = undefined;
    state.replay = undefined;
}

/** The play page below its header, `children`, drawn through the mosaic when a navigation leaves or reaches it. */
export function Mosaic({ children }: Readonly<{ children: ReactNode }>) {
    const page = useRef<HTMLDivElement>(null);
    const [claimers] = useState(() => new Set<MosaicClaimer>());
    const claims = useMemo<MosaicClaims>(() => ({
        claim: (claimer) => {
            claimers.add(claimer);
            return () => {
                claimers.delete(claimer);
            };
        },
    }), [claimers]);
    return (
        <MosaicContext value={claims}>
            {/* Page chrome, left out of the OpenGraph cards' pages. */}
            <svg aria-hidden="true" className="absolute size-0" {...{ [OMIT_ATTRIBUTE]: "" }}>
                {BLOCKS.map((block, index) => {
                    const reach = (block - 1) / 2;
                    return (
                        // Past the page's left and top edges by a quarter of it, where a block at the edge
                        // spreads before it's moved into place. No page's part below its header is so small
                        // that a quarter of it is less than MAX_BLOCK: the least, /play/search's without a query in
                        // a window 375 pixels wide, is 263 tall (2026-12-07).
                        <filter
                            key={block}
                            id={filterId(index + 1)}
                            x="-0.25"
                            y="-0.25"
                            width="1.25"
                            height="1.25"
                            primitiveUnits="userSpaceOnUse"
                            colorInterpolationFilters="sRGB"
                        >
                            {/* A dot at each block's top-left corner picks its pixel, which is spread over the block
                                around it, then moved into the block. */}
                            <feFlood x="0" y="0" width={DOT} height={DOT} floodColor="black" result="dot" />
                            <feComposite in="dot" in2="dot" operator="over" x="0" y="0" width={block} height={block} result="cell" />
                            <feTile in="cell" result="grid" />
                            <feComposite in="SourceGraphic" in2="grid" operator="in" result="pixels" />
                            <feMorphology in="pixels" operator="dilate" radius={reach} result="blocks" />
                            <feOffset in="blocks" dx={reach} dy={reach} result="mosaic" />
                            {/* Over itself moved a pixel down and right, which fills a gap between blocks with
                                the color of the block before it (DOT). */}
                            <feOffset in="mosaic" dx="1" dy="1" result="filler" />
                            <feMerge>
                                <feMergeNode in="filler" />
                                <feMergeNode in="mosaic" />
                            </feMerge>
                        </filter>
                    );
                })}
            </svg>
            {/* Its children, rather than it, are the play page's column (classicAddendum.css). */}
            <div ref={page} data-mosaic="">
                {children}
            </div>
            {/* The page's address includes its query, which only a client render reads. */}
            <Suspense fallback={null}>
                <MosaicDriver page={page} claimers={claimers} />
            </Suspense>
        </MosaicContext>
    );
}

function MosaicDriver({ page, claimers }: Readonly<{ page: RefObject<HTMLDivElement | null>, claimers: ReadonlySet<MosaicClaimer> }>) {
    const pathname = usePathname();
    const query = useSearchParams().toString();
    const address = query ? `${pathname}?${query}` : pathname;
    // The address the layout showed at the last render, which starts as the one it mounted on.
    const shown = useRef(address);
    const run = useRef<Run>({ phase: "idle", level: 0 });

    useEffect(() => {
        const element = page.current;
        if (!element) return;
        const document = element.ownerDocument;
        const state = run.current;
        const reducedMotion = () => document.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches ?? false;
        const here = () => addressOf(new URL(document.location.href));
        let replaying = false;

        /** Asks the claimers about `navigation`, and leaves the page it goes to to the one that takes it. */
        const claimed = (navigation: MosaicNavigation) => {
            for (const claimer of claimers) {
                if (!claimer(navigation)) continue;
                // In place of a navigation held before it.
                halt(state);
                Object.assign(state, { phase: "idle", level: 0, claimed: addressOf(navigation.url) });
                draw(element, 0);
                return true;
            }
            return false;
        };

        /** Holds `event`'s navigation while the blocks grow, then `replay`s it. */
        const hold = (event: Event, replay: () => void) => {
            event.preventDefault();
            event.stopPropagation();
            state.replay = () => {
                replaying = true;
                try {
                    replay();
                } finally {
                    replaying = false;
                }
            };
            // Another while they grow goes in place of the first, once they're grown.
            if (state.phase === "growing") return;
            state.animation?.stop();
            state.phase = "growing";
            const seconds = IN_SECONDS * (1 - state.level / LEVELS);
            state.animation = animate(state.level, LEVELS, {
                duration: seconds,
                ease: "linear",
                onUpdate: (level) => {
                    state.level = level;
                    draw(element, level);
                },
            });
            // On a timer rather than at the animation's end, which waits on a frame that a hidden tab
            // never draws: a click and a switch to another tab would leave the navigation held.
            state.grown = setTimeout(() => {
                state.grown = undefined;
                state.phase = "grown";
                const held = state.replay;
                state.replay = undefined;
                held?.();
            }, seconds * 1000);
        };
        // Once a held navigation is under way, another goes as it would.
        const holding = () => !replaying && state.phase !== "grown" && !reducedMotion();

        const click = (event: MouseEvent) => {
            if (!holding() || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
            // A link that opens elsewhere, or goes to another site, or to a fragment of this page, is the
            // browser's or <FragmentLink>'s. So is one whose type names something other than a page, such as
            // /play/blog's to the blog's feed, which a browser may download, leaving the blocks grown over a page
            // that no new address replaces.
            if (!(anchor instanceof HTMLAnchorElement) || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
            if (anchor.type && !/^text\/html\s*(?:;|$)/i.test(anchor.type)) return;
            const url = new URL(anchor.href);
            if (url.origin !== document.location.origin || addressOf(url) === here()) return;
            if (claimed({ url, trigger: anchor })) {
                // Stopped as a held click is, but its claimer navigates.
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            hold(event, () => anchor.click());
        };
        // Back or Forward to another page: a claimer that takes it shows that page, and otherwise it
        // starts at the grown blocks (below). A traversal to a fragment of the page, which keeps its
        // address, is the browser's. It's heard by the Navigation API's `navigate`, which comes before
        // `popstate`: React renders a transition that a `popstate` listener starts as soon as the
        // listener returns (shouldAttemptEagerTransition, react-dom 19.3.1), and Next.js's listener,
        // added before any of the page's, runs first, even against one that captures (Chrome 158,
        // 2026-12-08), so the new page had committed before the claimers were asked. Without the
        // Navigation API, Back and Forward go through the mosaic.
        const traverse = (event: NavigateEvent) => {
            if (event.navigationType !== "traverse" || !event.destination.sameDocument || reducedMotion()) return;
            const url = new URL(event.destination.url);
            if (addressOf(url) === here()) return;
            claimed({ url, trigger: null });
        };
        const submit = (event: SubmitEvent) => {
            const form = event.target;
            if (!holding() || event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method !== "get") return;
            const url = new URL(form.action);
            url.search = "";
            for (const [name, value] of new FormData(form, event.submitter)) {
                if (typeof value === "string") url.searchParams.append(name, value);
            }
            if (url.origin !== document.location.origin || addressOf(url) === here()) return;
            if (claimed({ url, trigger: form })) {
                // Stopped as a held submission is, but its claimer navigates.
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            const submitter = event.submitter;
            hold(event, () => form.requestSubmit(submitter));
        };
        // A page restored from the back/forward cache, as one left through a redirect to another site is,
        // comes back whole.
        const show = (event: PageTransitionEvent) => {
            if (!event.persisted) return;
            halt(state);
            Object.assign(state, { phase: "idle", level: 0 });
            draw(element, 0);
        };

        document.addEventListener("click", click, { capture: true });
        document.addEventListener("submit", submit, { capture: true });
        document.defaultView?.addEventListener("pageshow", show);
        const navigation = document.defaultView && "navigation" in document.defaultView ? document.defaultView.navigation : undefined;
        navigation?.addEventListener("navigate", traverse);
        return () => {
            document.removeEventListener("click", click, { capture: true });
            document.removeEventListener("submit", submit, { capture: true });
            document.defaultView?.removeEventListener("pageshow", show);
            navigation?.removeEventListener("navigate", traverse);
            halt(state);
        };
    }, [page, claimers]);

    // A layout effect, so that the new page's first paint is the grown blocks.
    useLayoutEffect(() => {
        const element = page.current;
        if (shown.current === address || !element) return;
        shown.current = address;
        const state = run.current;
        // A navigation that wasn't held, such as Back, while one was growing goes in its place.
        halt(state);
        // The page a claimer took the navigation to is the claimer's to show.
        const claimed = state.claimed === address;
        state.claimed = undefined;
        if (claimed || element.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            Object.assign(state, { phase: "idle", level: 0 });
            draw(element, 0);
            return;
        }
        state.phase = "shrinking";
        state.level = LEVELS;
        draw(element, LEVELS);
        state.animation = animate(LEVELS, 0, {
            duration: OUT_SECONDS,
            ease: "linear",
            onUpdate: (level) => {
                state.level = level;
                draw(element, level);
            },
            onComplete: () => {
                state.phase = "idle";
            },
        });
    }, [page, address]);

    return null;
}
