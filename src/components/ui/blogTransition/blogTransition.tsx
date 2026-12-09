"use client";

import { getImageProps, type ImageProps } from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
    createContext,
    type ReactNode,
    type RefObject,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    ViewTransition,
} from "react";
import { createPortal } from "react-dom";
import { OG_VIEWPORT } from "@/lib/og/viewport";
import { useMosaic } from "../mosaic/mosaic";
import { BLOG_MORPH_TYPE, MORPH_SCOPE_SELECTOR, morphName, morphPart, nameParts, type NamedParts, TEXT_PARTS } from "./morph";
import { StillPlaceholder } from "./thumbnailPlaceholder";

// The blog's transition (Parker, 2026-12-07). A click on a link from /play/blog to one of its entries,
// while the entry's thumbnail (BlogThumbnail) is in the window, grows the thumbnail to the window's
// size, stretched to the window's shape, while the entry's page loads. Once the page commits, it
// fades in over FADE_IN_SECONDS where the thumbnail is, at the size the thumbnail had grown to, and
// grows on from there, however far that was. It's in place of the mosaic, which it claims the
// navigation from (useMosaic). A visitor who prefers reduced motion, about whose clicks the mosaic
// asks no claimer, goes to the page at once.
//
// What's left to tell the page from the thumbnail, it's made to agree with or hidden:
// - Its layout: the page is laid out in a viewport that's its OpenGraph still's (OG_VIEWPORT), which
//   the thumbnail is, when it takes over, and grows to the window's by the growth's end
//   (alongViewport), so that it's laid out as the thumbnail shows it at the swap, however late.
// - Its colors: the thumbnail is drawn in the scheme the visitor's browser prefers (BlogBrowser),
//   as the page is.
// - Its fine detail: the fade blurs the thumbnail as it goes, and the page from the same blur to
//   none, as Apple's "blur replace" does (SwiftUI's .blurReplace). A fade's tell is its edges, the
//   text and rules of two renderings, Takumi's still and Chrome's page, that miss each other by a
//   pixel and show doubled, and the blur takes out the detail they're in.
// - The swap itself: the growth is fastest at its start (GROW_EASING), when a prefetched page
//   commits, and a change to what moves fast is hard to see.
//
// The thumbnail grows as an image of its own in the body, over the page (GrowingThumbnail). The page
// takes over in a view transition. The navigation carries BLOG_TRANSITION_TYPE, and a
// <ViewTransition> that enters as the entry's page commits (Arrival) has React start one, as React
// does for any that enters, whatever its class (trackEnterViewTransitions in react-dom-client). The
// root's old snapshot, /play/blog, stays as it is. The thumbnail, named THUMBNAIL_NAME, has a group of
// its own above the root's, which grows on by the thumbnail's keyframes, from its start on the
// document's timeline, and fades out over the page, which is under it in the same place: the page
// fading in. The root's new snapshot, the page, is live. GROWTH_PROPERTY, animated on <html> from
// the same start with the same timing, is how far the growth has come, and SWAP_PROPERTY how far it
// had come at the swap, by which VIEW_TRANSITION_STYLE lays the page out in its viewport and draws
// that viewport where the thumbnail is. FADE_PROPERTY, animated on the view transition's root
// pseudo-element from its start, is how far the fade has come.
//
// React cancels the root's snapshot in a view transition that changes nothing outside a
// <ViewTransition>, unless <html> has a view-transition-name in its own style
// (commitAfterMutationEffectsOnFiber, react-dom 19.3.1). Arrival gives it `root`, which the UA's
// stylesheet gives it anyway, in its layout effect, which React runs in the view transition's update
// before that check, and takes it away once the view transition is finished.
//
// An entry with a thumbnail of its own, which isn't a still of its page, morphs into its page
// instead (morph.ts, Parker, 2026-12-08), in a view transition that MorphArrival has React start in
// the same way.

/** The type the blog's navigation carries (Next.js's transitionTypes), by which its view transition is told. */
export const BLOG_TRANSITION_TYPE = "blog";

/** How long the thumbnail, and then the page, take to grow to the window's size, in seconds. Parker tunes it. */
const GROW_SECONDS = 0.5;

/**
 * How the growth eases: fastest at its start (Parker, 2026-12-07), when a page that was prefetched
 * commits, so that the page takes over from the thumbnail while it moves its fastest. A change to
 * something moving fast is much harder to see than to something still (Suchow and Alvarez, "Motion
 * silences awareness of visual change," Current Biology, 2011). Parker tunes it.
 */
const GROW_EASING = "ease-out";

/** How long the page takes to fade in over the thumbnail once it commits, in seconds. Parker tunes it. */
const FADE_IN_SECONDS = 0.15;

/**
 * How blurred the thumbnail is at the fade's end, and the page at its start, in CSS pixels of the
 * window, a Gaussian's standard deviation, as blur() takes it, and each of the morph's parts of text
 * as it fades. Parker tunes it.
 */
const FADE_BLUR_PIXELS = 3;

const GROWTH_TIMING: KeyframeAnimationOptions = { duration: GROW_SECONDS * 1000, easing: GROW_EASING, fill: "both" };

/** The growing thumbnail's view-transition-name, which gives it a group of its own. */
const THUMBNAIL_NAME = "blog-thumbnail";

/** How far the growth has come, from 0 to 1, as the thumbnail's easing has it: a custom property of <html>. */
const GROWTH_PROPERTY = "--blog-growth";

/** How far the fade has come, from 0 to 1: a custom property of the view transition's pseudo-elements. */
const FADE_PROPERTY = "--blog-fade";

/**
 * How far the growth had come when the page took over from the thumbnail, from which the page's
 * viewport grows: a custom property of <html>.
 */
const SWAP_PROPERTY = "--blog-swap";

/** The custom properties of <html> that tell VIEW_TRANSITION_STYLE where the thumbnail was and the window's size, in CSS pixels. */
const FLIGHT_PROPERTIES = {
    thumbnailX: "--blog-thumbnail-x",
    thumbnailY: "--blog-thumbnail-y",
    thumbnailWidth: "--blog-thumbnail-width",
    thumbnailHeight: "--blog-thumbnail-height",
    windowWidth: "--blog-window-width",
    windowHeight: "--blog-window-height",
} as const;

/** The viewport the page is laid out in, as the growth has it, which VIEW_TRANSITION_STYLE gives <html>. */
const PAGE_PROPERTIES = { width: "--blog-page-width", height: "--blog-page-height" } as const;

/**
 * The play page's viewport, which classicAddendum.css's column and a photo's height in content
 * (src/mdx-components.tsx) take the window's size from, falling back to 100vw and 100vh.
 */
const PLAY_VIEWPORT_PROPERTIES = { width: "--play-viewport-width", height: "--play-viewport-height" } as const;

/** `from`, a length, as far toward `to` as the growth has come. */
const alongGrowth = (from: string, to: string) => `calc(${from} + (${to} - ${from}) * var(${GROWTH_PROPERTY}))`;

/**
 * `from`, a length, as far toward `to` as the growth has come since the page took over
 * (SWAP_PROPERTY), as a share of what was left of it then: `from` at the swap, and `to` at the
 * growth's end, so that the page's viewport is the thumbnail's at the swap, however late it is.
 */
const alongViewport = (from: string, to: string) =>
    `calc(${from} + (${to} - ${from}) * (var(${GROWTH_PROPERTY}) - var(${SWAP_PROPERTY})) / (1 - var(${SWAP_PROPERTY})))`;

const during = `:root:active-view-transition-type(${BLOG_TRANSITION_TYPE})`;
const { thumbnailX, thumbnailY, thumbnailWidth, thumbnailHeight, windowWidth, windowHeight } = FLIGHT_PROPERTIES;

/** How wide the thumbnail is in the window, as far as the growth has come. */
const thumbnailExtent = alongGrowth(`var(${thumbnailWidth})`, `var(${windowWidth})`);

/**
 * A blur of `share` of FADE_BLUR_PIXELS in the window, for a box `width` wide, drawn
 * thumbnailExtent wide: what the box's transform scales to the window's blur, which is the same for
 * the thumbnail's group and the page, which are scaled differently. The lengths divide each other,
 * as CSS's typed arithmetic allows (classicAddendum.css); a browser without it draws neither blurred.
 */
const fadeBlur = (share: string, width: string) => `blur(calc(${FADE_BLUR_PIXELS}px * ${share} * ${width} / ${thumbnailExtent}))`;

// None of the UA's crossfade: Arrival animates the thumbnail's group, and the page follows the
// growth. The page's viewport, and the play page's, are invalid until Arrival gives <html> the
// window's size and SWAP_PROPERTY, which leaves #htmlSurrogate its own width, and the play page's
// viewport the window's, so neither changes /play/blog's old snapshot.
const VIEW_TRANSITION_STYLE = `
@property ${GROWTH_PROPERTY} {
  syntax: "<number>";
  inherits: true;
  initial-value: 1;
}
@property ${FADE_PROPERTY} {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}
${during}::view-transition-group(*),
${during}::view-transition-image-pair(*),
${during}::view-transition-old(*),
${during}::view-transition-new(*) {
  animation: none;
}
${during} {
  ${PAGE_PROPERTIES.width}: ${alongViewport(`${OG_VIEWPORT.width}px`, `var(${windowWidth})`)};
  ${PAGE_PROPERTIES.height}: ${alongViewport(`${OG_VIEWPORT.height}px`, `var(${windowHeight})`)};
  ${PLAY_VIEWPORT_PROPERTIES.width}: ${alongViewport(`${OG_VIEWPORT.width}px`, "100vw")};
  ${PLAY_VIEWPORT_PROPERTIES.height}: ${alongViewport(`${OG_VIEWPORT.height}px`, "100vh")};
}
${during} #htmlSurrogate {
  width: var(${PAGE_PROPERTIES.width});
}
${during}::view-transition-new(root) {
  transform-origin: 0 0;
  transform:
    translate(${alongGrowth(`var(${thumbnailX})`, "0px")}, ${alongGrowth(`var(${thumbnailY})`, "0px")})
    scale(
      calc(${thumbnailExtent} / var(${PAGE_PROPERTIES.width})),
      calc(${alongGrowth(`var(${thumbnailHeight})`, `var(${windowHeight})`)} / var(${PAGE_PROPERTIES.height}))
    );
  clip-path: inset(0 calc(100% - var(${PAGE_PROPERTIES.width})) calc(100% - var(${PAGE_PROPERTIES.height})) 0);
  filter: ${fadeBlur(`(1 - var(${FADE_PROPERTY}))`, `var(${PAGE_PROPERTIES.width})`)};
}
${during}::view-transition-old(${THUMBNAIL_NAME}) {
  opacity: calc(1 - var(${FADE_PROPERTY}));
  filter: ${fadeBlur(`var(${FADE_PROPERTY})`, `var(${windowWidth})`)};
}
`;

/** How long the blog's morph takes, in seconds. Parker tunes it. */
const MORPH_SECONDS = 0.5;

/** How the blog's morph eases. Parker tunes it. */
const MORPH_EASING = "ease-in-out";

const MORPH_TIMING: KeyframeAnimationOptions = { duration: MORPH_SECONDS * 1000, easing: MORPH_EASING, fill: "both" };

const morphing = `:root:active-view-transition-type(${BLOG_MORPH_TYPE})`;

/**
 * Selects the pseudo-element `pseudo` of each part of text: for `old`, ::view-transition-old(blog-morph-title), and so
 * on.
 */
const ofText = (pseudo: string) => TEXT_PARTS.map((part) => `${morphing}::view-transition-${pseudo}(${morphName(part)})`).join(",\n");

// Every part, the root among them, takes MORPH_SECONDS by MORPH_EASING. A part of text's snapshots are drawn at their
// own size, from the top left of its box, rather than stretched to the box, which is a block as wide as its column on
// /play/blog and as the measure on the page, and MorphArrival scales them by the ratio of their font sizes. They cross-fade
// in a pair that's blended as the UA's cross-fade is, and blur as they go, as the zoom's fade does. The picture, a
// thumbnail on /play/blog and a title background on the page, is drawn at its box's width and from its top, as the UA draws
// it, and clipped to the box as the box takes the title background's shape, so that a thumbnail of the same picture
// lines up with it.
const MORPH_STYLE = `
@keyframes blog-morph-out {
  to { opacity: 0; filter: blur(${FADE_BLUR_PIXELS}px); }
}
@keyframes blog-morph-in {
  from { opacity: 0; filter: blur(${FADE_BLUR_PIXELS}px); }
}
${morphing}::view-transition-group(*),
${morphing}::view-transition-image-pair(*),
${morphing}::view-transition-old(*),
${morphing}::view-transition-new(*) {
  animation-duration: ${MORPH_SECONDS}s;
  animation-timing-function: ${MORPH_EASING};
}
${ofText("image-pair")} {
  isolation: isolate;
}
${ofText("old")},
${ofText("new")} {
  inline-size: auto;
  block-size: auto;
  transform-origin: 0 0;
  mix-blend-mode: plus-lighter;
}
${ofText("old")} {
  animation-name: blog-morph-out;
}
${ofText("new")} {
  animation-name: blog-morph-in;
}
${morphing}::view-transition-group(${morphName("picture")}) {
  overflow: clip;
}
`;

/** A blog transition under way, from the click until the entry's page has taken over. */
type Flight = ZoomFlight | MorphFlight;

/** The zoom, from the click until the entry's page has grown to the window's size. */
interface ZoomFlight {
    kind: "zoom";
    /** The path it leaves, /play/blog's. */
    from: string;
    /** The path of the entry's page, which it goes to. */
    to: string;
    /** The thumbnail's image's source. */
    src: string;
    /** Where the thumbnail's image was in the window at the click. */
    rect: DOMRectReadOnly;
    /** The body the growing thumbnail is put in. */
    body: HTMLElement;
}

/** The morph (morph.ts), from the click until the entry's page has taken over. */
interface MorphFlight {
    kind: "morph";
    /** The path it leaves, /play/blog's. */
    from: string;
    /** The path of the entry's page, which it goes to. */
    to: string;
    /** The parts of the entry's details on /play/blog, named from the click. */
    parts: NamedParts;
    /** The document it's in. */
    document: Document;
}

/** The growth the thumbnail goes through, which the page follows. */
interface Growth {
    keyframes: Keyframe[];
    /** When it started, on the document's timeline. */
    startTime: CSSNumberish | null;
    /** Where the thumbnail was. */
    thumbnail: DOMRectReadOnly;
    /** The window's layout viewport, without its scrollbar, which it grows to. */
    viewport: DOMRectReadOnly;
    /** The document it's in. */
    document: Document;
}

/**
 * Keyframes that grow a box the window's size, `viewport`, from `thumbnail`'s place in it to the
 * whole of it. The place is in shares of the box's own size, as a translate()'s percentages are, so
 * that the same keyframes grow the thumbnail's group in the view transition, which is the box's size.
 */
function growthFrom(thumbnail: DOMRectReadOnly, viewport: DOMRectReadOnly): Keyframe[] {
    const share = (part: number, whole: number) => `${(part / whole) * 100}%`;
    const x = share(thumbnail.left - viewport.left, viewport.width);
    const y = share(thumbnail.top - viewport.top, viewport.height);
    const scale = `${thumbnail.width / viewport.width}, ${thumbnail.height / viewport.height}`;
    return [
        { transformOrigin: "0 0", transform: `translate(${x}, ${y}) scale(${scale})` },
        { transformOrigin: "0 0", transform: "none" },
    ];
}

interface BlogThumbnails {
    /** Registers `image` as the thumbnail of the entry at the path `href`, until the function it returns is called. */
    register(href: string, image: HTMLImageElement): () => void;
}

const BlogTransitionContext = createContext<BlogThumbnails | null>(null);

/** The play page, `children`, from which a link to a blog entry may go through the blog's transition. */
export function BlogTransition({ children }: Readonly<{ children: ReactNode }>) {
    const router = useRouter();
    const pathname = usePathname();
    const mosaic = useMosaic();
    const [thumbnails] = useState(() => new Map<string, HTMLImageElement>());
    const registry = useMemo<BlogThumbnails>(() => ({
        register: (href, image) => {
            thumbnails.set(href, image);
            return () => {
                if (thumbnails.get(href) === image) thumbnails.delete(href);
            };
        },
    }), [thumbnails]);
    const [flight, setFlight] = useState<Flight | null>(null);
    const land = useCallback(() => setFlight(null), []);
    // The flight at the last commit, for the claimer.
    const flying = useRef<Flight | null>(null);
    useLayoutEffect(() => {
        flying.current = flight;
    });
    // The thumbnail's growth, which GrowingThumbnail starts and Arrival carries on.
    const growth = useRef<Growth | null>(null);

    // A navigation elsewhere while it's under way, such as Back, ends it.
    if (flight && pathname !== flight.from && pathname !== flight.to) setFlight(null);

    // The names of the entry's parts in a morph go once it's over, or once a navigation elsewhere ends it.
    useEffect(() => {
        if (flight?.kind === "morph") return flight.parts.restore;
    }, [flight]);

    useEffect(() => mosaic.claim(({ url, trigger }) => {
        // A click on an entry's link, rather than a form's submission, or Back or Forward.
        const image = trigger instanceof HTMLAnchorElement && thumbnails.get(url.pathname);
        if (!image) return false;
        // A click on an entry's link while one is under way is dropped, rather than starting it again.
        if (flying.current) return true;
        const document = image.ownerDocument;
        const rect = image.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= clientHeight || rect.left >= clientWidth) return false;
        const from = document.location.pathname;
        const href = url.pathname + url.search + url.hash;
        // An entry whose details are a scope of the morph's, one with a thumbnail of its own (BlogBrowser), morphs.
        const scope = image.closest(MORPH_SCOPE_SELECTOR);
        if (scope) {
            // A browser that can't tell the morph's view transition from another (MorphArrival) goes through the mosaic,
            // rather than leaving the entry's named parts to fade out over its page.
            if (!("activeViewTransition" in document)) return false;
            setFlight({ kind: "morph", from, to: url.pathname, parts: nameParts(scope), document });
            router.push(href, { transitionTypes: [BLOG_MORPH_TYPE] });
            return true;
        }
        // The source it's drawn from, or, while it's still loading, the one it's loading.
        const src = image.currentSrc || image.src;
        setFlight({ kind: "zoom", from, to: url.pathname, src, rect, body: document.body });
        router.push(href, { transitionTypes: [BLOG_TRANSITION_TYPE] });
        return true;
    }), [mosaic, thumbnails, router]);

    const arrived = flight !== null && pathname === flight.to;
    return (
        <BlogTransitionContext value={registry}>
            <style href="blog-transition" precedence="default">
                {VIEW_TRANSITION_STYLE + MORPH_STYLE}
            </style>
            {children}
            {flight?.kind === "zoom" && !arrived && createPortal(<GrowingThumbnail flight={flight} growthRef={growth} />, flight.body)}
            {flight && arrived && (
                <ViewTransition default="none">
                    {flight.kind === "zoom"
                        ? <Arrival growthRef={growth} onLanded={land} />
                        : <MorphArrival flight={flight} onLanded={land} />}
                </ViewTransition>
            )}
        </BlogTransitionContext>
    );
}

/** The thumbnail, growing from its place to the window's size, while the entry's page loads. */
function GrowingThumbnail({ flight, growthRef }: Readonly<{ flight: ZoomFlight, growthRef: RefObject<Growth | null> }>) {
    const box = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const element = box.current;
        if (!element) return;
        const document = element.ownerDocument;
        const viewport = element.getBoundingClientRect();
        const keyframes = growthFrom(flight.rect, viewport);
        const animation = element.animate(keyframes, GROWTH_TIMING);
        animation.startTime = document.timeline.currentTime;
        growthRef.current = { keyframes, startTime: animation.startTime, thumbnail: flight.rect, viewport, document };
        return () => animation.cancel();
    }, [flight, growthRef]);
    return (
        // Over the page, as the tile transition's overlay is, and the size of the window without its scrollbar, which
        // the page's viewport grows to.
        <div
            ref={box}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-40"
            style={{ viewTransitionName: THUMBNAIL_NAME }}
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- the thumbnail's image, drawn already */}
            <img src={flight.src} alt="" decoding="sync" className="block size-full" />
        </div>
    );
}

/**
 * The entry's page taking the thumbnail's place, as it commits, in the view transition React starts
 * for the <ViewTransition> this enters in: the thumbnail grows on and fades out over the page, which
 * follows the growth. Without one, as in a browser without view transitions or their types, the
 * page shows at once.
 */
function Arrival({ growthRef, onLanded }: Readonly<{ growthRef: RefObject<Growth | null>, onLanded: () => void }>) {
    useLayoutEffect(() => {
        const grown = growthRef.current;
        const transition = grown?.document.activeViewTransition;
        if (!grown || !transition?.types?.has(BLOG_TRANSITION_TYPE)) {
            onLanded();
            return;
        }
        const root = grown.document.documentElement;
        const name = root.style.viewTransitionName;
        // Keeps React from cancelling the root's snapshot (above).
        root.style.viewTransitionName = "root";
        const { thumbnail, viewport } = grown;
        const flight: Record<string, number> = {
            [FLIGHT_PROPERTIES.thumbnailX]: thumbnail.left - viewport.left,
            [FLIGHT_PROPERTIES.thumbnailY]: thumbnail.top - viewport.top,
            [FLIGHT_PROPERTIES.thumbnailWidth]: thumbnail.width,
            [FLIGHT_PROPERTIES.thumbnailHeight]: thumbnail.height,
            [FLIGHT_PROPERTIES.windowWidth]: viewport.width,
            [FLIGHT_PROPERTIES.windowHeight]: viewport.height,
        };
        for (const [property, pixels] of Object.entries(flight)) root.style.setProperty(property, `${pixels}px`);
        const animations: Animation[] = [];
        /** Grows on by `keyframes`, from the thumbnail's start. */
        const follow = (keyframes: Keyframe[], pseudoElement: string | null) => {
            const animation = root.animate(keyframes, { ...GROWTH_TIMING, pseudoElement });
            animation.startTime = grown.startTime;
            animations.push(animation);
            return animation;
        };
        // The page's growth, from its commit, so that it's laid out as far as the growth has come from the first: an
        // animation of <html> itself, which needs none of the view transition's pseudo-elements.
        const growth = follow([{ [GROWTH_PROPERTY]: 0 }, { [GROWTH_PROPERTY]: 1 }], null);
        /**
         * Lays the page out in the thumbnail's viewport as the growth stands, from which it grows to the window's by
         * the growth's end (alongViewport). Past the end, the page's viewport is the window's from the first.
         */
        const swap = () => {
            const swapped = growth.effect?.getComputedTiming().progress ?? 0;
            root.style.setProperty(SWAP_PROPERTY, String(swapped < 1 ? swapped : 0));
        };
        // As the page commits, so that it's laid out about as it will be shown from the first.
        swap();
        let current = true;
        transition.ready.then(() => {
            if (!current) return;
            // Again as the view transition's first frame is drawn, which is when the page takes over.
            swap();
            // The thumbnail's, whose group is there once the view transition is ready.
            follow(grown.keyframes, `::view-transition-group(${THUMBNAIL_NAME})`);
            // The fade, from the view transition's first frame, on its root pseudo-element, whose descendants inherit
            // it: a view transition lasts as long as an animation of one of its pseudo-elements runs, so it lasts the
            // fade, though the page commits too near the growth's end, or after it, for the growth to last it.
            animations.push(root.animate([{ [FADE_PROPERTY]: 0 }, { [FADE_PROPERTY]: 1 }], {
                duration: FADE_IN_SECONDS * 1000,
                fill: "both",
                pseudoElement: "::view-transition",
            }));
        }, () => {});
        const restore = () => {
            for (const animation of animations.splice(0)) animation.cancel();
            for (const property of [...Object.keys(flight), SWAP_PROPERTY]) root.style.removeProperty(property);
            root.style.viewTransitionName = name;
        };
        const finish = () => {
            if (!current) return;
            restore();
            onLanded();
        };
        transition.finished.then(finish, finish);
        return () => {
            current = false;
            restore();
        };
    }, [growthRef, onLanded]);
    return null;
}

/**
 * The entry's page taking /play/blog's place as it commits, in the view transition React starts for the <ViewTransition>
 * this enters in: the page's parts are named as the entry's are, so that each of the entry's moves into its own, and
 * those of text grow or shrink by the ratio of their font sizes, as the title does from an <h2>'s to an <h1>'s. Without
 * one, as in a browser without view transitions or their types, the page shows at once.
 */
function MorphArrival({ flight, onLanded }: Readonly<{ flight: MorphFlight, onLanded: () => void }>) {
    useLayoutEffect(() => {
        const { document, parts: entry } = flight;
        const transition = document.activeViewTransition;
        if (!transition?.types?.has(BLOG_MORPH_TYPE)) {
            onLanded();
            return;
        }
        const root = document.documentElement;
        const name = root.style.viewTransitionName;
        // Keeps React from cancelling the root's snapshot (above), in which the rest of /play/blog fades out and the rest of
        // the page fades in.
        root.style.setProperty("view-transition-name", "root");
        const scope = document.querySelector(MORPH_SCOPE_SELECTOR);
        const page = scope && nameParts(scope);
        const animations: Animation[] = [];
        let current = true;
        transition.ready.then(() => {
            if (!current || !page) return;
            for (const part of TEXT_PARTS) {
                const ratio = (page.fontSizes.get(part) ?? Number.NaN) / (entry.fontSizes.get(part) ?? Number.NaN);
                if (!(ratio > 0) || ratio === 1 || !Number.isFinite(ratio)) continue;
                const on = (side: "old" | "new") => ({ ...MORPH_TIMING, pseudoElement: `::view-transition-${side}(${morphName(part)})` });
                animations.push(
                    root.animate([{ transform: "none" }, { transform: `scale(${ratio})` }], on("old")),
                    root.animate([{ transform: `scale(${1 / ratio})` }, { transform: "none" }], on("new")),
                );
            }
        }, () => {});
        const restore = () => {
            for (const animation of animations.splice(0)) animation.cancel();
            page?.restore();
            root.style.setProperty("view-transition-name", name);
        };
        const finish = () => {
            if (!current) return;
            restore();
            onLanded();
        };
        transition.finished.then(finish, finish);
        return () => {
            current = false;
            restore();
        };
    }, [flight, onLanded]);
    return null;
}

/** One of a BlogThumbnail's <source>s: the image at `srcSet` for a browser that `media` matches. */
export interface ThumbnailSource {
    media: string;
    srcSet: string;
}

/** The properties of an <img>'s style that next/image's placeholder sets (get-img-props.js, Next.js 16.4.6). */
const PLACEHOLDER_STYLE = ["backgroundImage", "backgroundSize", "backgroundPosition", "backgroundRepeat"] as const;

/**
 * A blog entry's thumbnail on /play/blog (BlogBrowser), which a link to the entry's page, at the path
 * `href`, grows from while it's in the window, or which morphs into the page's title background, for
 * an entry that morphs (morph.ts). It's a <picture>, whose `sources` the browser
 * chooses from by their media, and whose <img> takes next/image's props, as the "Art direction" of
 * next/image's docs has it (getImageProps), the image for a browser no source matches. The growth
 * takes the one the browser chose, the <img>'s currentSrc.
 *
 * Until its image has loaded, it shows a placeholder (Parker, 2026-12-08): its `blurDataURL`, as
 * next/image's `placeholder="blur"` draws one, for a thumbnail of the entry's own, or else a fake
 * for a still (StillPlaceholder). getImageProps leaves taking the placeholder away to its caller,
 * which it does once the image has loaded, as next/image does, so that it doesn't show through an
 * image with transparency; an image that doesn't load keeps it.
 */
export function BlogThumbnail({ href, sources, alt, blurDataURL, ...props }: Readonly<ImageProps & { href: string, sources: readonly ThumbnailSource[] }>) {
    const thumbnails = useContext(BlogTransitionContext);
    if (!thumbnails) throw new Error("BlogThumbnail needs a BlogTransition");
    const image = useRef<HTMLImageElement>(null);
    const [loaded, setLoaded] = useState(false);
    useEffect(() => {
        if (!image.current) return;
        // An image that loaded before the page was hydrated, which React fires no onLoad for.
        if (image.current.complete && image.current.naturalWidth > 0) setLoaded(true);
        return thumbnails.register(href, image.current);
    }, [thumbnails, href]);
    const { props: { style, ...imageProps } } = getImageProps({
        alt, ...props, ...(blurDataURL !== undefined && { placeholder: "blur", blurDataURL }),
    });
    const imageStyle = { ...style };
    if (loaded) for (const property of PLACEHOLDER_STYLE) delete imageStyle[property];
    return (
        <div className="relative">
            {!loaded && blurDataURL === undefined && <StillPlaceholder />}
            <picture className="relative block" {...morphPart("picture")}>
                {sources.map(({ media, srcSet }) => <source key={media} media={media} srcSet={srcSet} />)}
                <img ref={image} {...imageProps} style={imageStyle} alt={alt} onLoad={() => setLoaded(true)} />
            </picture>
        </div>
    );
}
