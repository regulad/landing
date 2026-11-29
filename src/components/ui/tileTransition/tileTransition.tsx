"use client";

// The tile transition between the site's two halves, from a page to its counterpart on the other
// side (the pairs are in vtwrapper.tsx). On the clapboard's click:
//
// 1. The layers beneath the page that animate (useTileBackdrop) freeze, and so does scrolling.
// 2. The sleight overlay (sleightOverlay.ts) covers the page at once and fades the tile grid's
//    borders in (BORDER_FADE_MS in tileGrid.ts), which hides what happens next.
// 3. Meanwhile the page is captured (snapdom, yielding to the page between chunks) and the final
//    overlay (finalOverlay.ts) prepares its tiles, hidden. Once the fade and both of those are
//    done, the final overlay replaces the sleight overlay in one frame: the same page, borders and
//    pixels.
// 4. The router navigates beneath it. Once the new route has committed, the sleight overlay hides
//    and the final overlay's tiles turn away onto the new page.
//
// Resizing the window at any point aborts the transition, leaving whichever page is beneath.
//
// The provider sits in the root layout, which stays mounted when the route group changes, so the
// overlays outlive the layout that started the transition.

import * as Sentry from "@sentry/nextjs";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { FinalOverlay } from "./finalOverlay";
import { drawSleight, fadeIn } from "./sleightOverlay";
import type { Viewport } from "./tileGrid";

/** The type the tile navigation's transition carries, so that <ViewTransition>s can sit it out. */
export const TILE_TRANSITION_TYPE = "tiles";

// React starts a view transition for the tile navigation even so: the new route group's layout
// mounts a <ViewTransition>, and React counts any mounting one as entering, whatever class it
// resolves to (trackEnterViewTransitions in react-dom-client). The overlay covers the page by then,
// so that view transition shows the new state at once rather than crossfading the root under the
// tiles.
const SILENCE_VIEW_TRANSITION = `
:root:active-view-transition-type(${TILE_TRANSITION_TYPE})::view-transition-group(*),
:root:active-view-transition-type(${TILE_TRANSITION_TYPE})::view-transition-image-pair(*),
:root:active-view-transition-type(${TILE_TRANSITION_TYPE})::view-transition-new(*) {
  animation: none;
}
:root:active-view-transition-type(${TILE_TRANSITION_TYPE})::view-transition-old(*) {
  display: none;
}
`;

/** How long the capture waits for the navigation to commit before it gives way. */
const COMMIT_TIMEOUT_MS = 10_000;
/** How long capturing and preparing the page may take before the click navigates without them. */
const CAPTURE_TIMEOUT_MS = 5_000;

/**
 * A layer that paints beneath everything else on the page, as the particle background does. The
 * transition freezes it while the page is captured, so that the capture and the page agree, and
 * draws its canvas's pixels under snapdom's capture rather than having snapdom serialize it, with
 * its ancestors' opacity and nothing else of their styling.
 *
 * snapdom serializes a canvas into its SVG as a PNG, which a full-viewport canvas makes cost
 * hundreds of milliseconds at 2560×1440 (encoding, re-inlining and decoding it), where copying the
 * canvas's bitmap costs nothing. snapdom 3.8.3 also draws a canvas whose control went to an
 * OffscreenCanvas, as tsParticles' does, blank: it calls getContext() on it first, which throws.
 */
export interface TileBackdrop {
  canvas: HTMLCanvasElement;
  /** Stops the layer's animation. */
  freeze(): void;
  /** Resumes it, after a transition that didn't leave the page. */
  thaw(): void;
}

interface TileTransition {
  /** Loads what a transition needs, on a sign that one is about to start. */
  prepare(): void;
  /**
   * Navigates to `destination`, turning away a capture of the part of `page` in view. Settles, and
   * never rejects, once the transition is over, whether it navigated or was aborted.
   */
  navigate(destination: string, page: HTMLElement): Promise<void>;
  /** Whether a transition is under way: from the click until its tiles are gone. */
  isRunning(): boolean;
  /** Calls `onChange` whenever isRunning() changes, until the function it returns is called. */
  subscribe(onChange: () => void): () => void;
  /** Adds a layer beneath the page, until the function it returns is called. */
  register(backdrop: RefObject<TileBackdrop | null>): () => void;
}

const TileTransitionContext = createContext<TileTransition | null>(null);

export function useTileTransition(): TileTransition {
  const transition = useContext(TileTransitionContext);
  if (!transition) throw new Error("useTileTransition needs a TileTransitionProvider");
  return transition;
}

/** Whether a transition is under way, re-rendering the caller when that changes. */
export function useTileTransitionRunning(): boolean {
  const transition = useTileTransition();
  return useSyncExternalStore(transition.subscribe, transition.isRunning, () => false);
}

/** Registers a layer beneath the page with the transition for as long as the caller is mounted. */
export function useTileBackdrop(backdrop: RefObject<TileBackdrop | null>): void {
  const transition = useTileTransition();
  useEffect(() => transition.register(backdrop), [transition, backdrop]);
}

/** Why a transition stopped without anything having gone wrong. */
class TransitionAborted extends Error {}

/** Rejects if `promise` hasn't settled within `ms`. */
function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`${what} took over ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

/** Rejects with the signal's reason once it aborts, whatever `promise` is still doing. */
function unlessAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/**
 * The whole window, scrollbars' strips included: the overlays cover exactly this, so a new page
 * without the old one's scrollbars can't show around them or stretch them.
 */
function currentViewport(): Viewport {
  return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio };
}

/** Keys that scroll the page. */
const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

/**
 * Holds the page still: wheel, touch and keys don't scroll it, and a scrollbar drag is undone.
 * `letGo()` stops undoing scrolls, which the router's own scroll to the new page's top needs;
 * `release()` lets everything go.
 */
function freezeScroll(): { letGo(): void; release(): void } {
  const x = scrollX, y = scrollY;
  let holding = true;
  const block = (event: Event) => event.preventDefault();
  const blockKeys = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key)) event.preventDefault();
  };
  const undo = () => {
    if (holding && (scrollX !== x || scrollY !== y)) scrollTo(x, y);
  };
  addEventListener("wheel", block, { passive: false });
  addEventListener("touchmove", block, { passive: false });
  addEventListener("keydown", blockKeys);
  addEventListener("scroll", undo);
  return {
    letGo() {
      holding = false;
    },
    release() {
      removeEventListener("wheel", block);
      removeEventListener("touchmove", block);
      removeEventListener("keydown", blockKeys);
      removeEventListener("scroll", undo);
    },
  };
}

let snapdomModule: Promise<typeof import("@zumer/snapdom")> | null = null;

/** Fetches snapdom, the capture library, which only visitors heading for the clapboard need. */
function loadSnapdom() {
  snapdomModule ??= import("@zumer/snapdom");
  return snapdomModule;
}

/** The opacity `element` paints with, its ancestors' up to `root` included. */
function opacityWithin(element: Element, root: Element): number {
  let opacity = 1;
  for (let node: Element | null = element; node; node = node === root ? null : node.parentElement) {
    opacity *= Number(getComputedStyle(node).opacity);
  }
  return opacity;
}

/** The page's own background, which shows wherever nothing else paints. */
function pageBackground(): string {
  for (const element of [document.body, document.documentElement]) {
    const colour = getComputedStyle(element).backgroundColor;
    if (colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent") return colour;
  }
  return "#ffffff";
}

/** Captures the part of `page` in `viewport`, with `backdrops` drawn beneath it. */
async function capture(
  page: HTMLElement,
  { width, height, dpr }: Viewport,
  maxTextureSize: number,
  backdrops: readonly TileBackdrop[],
): Promise<ImageBitmap> {
  const { snapdom } = await loadSnapdom();
  // A backdrop drawn through an OffscreenCanvas, as tsParticles' is, reaches its <canvas> only
  // after the frame it was drawn in, so a frame drawn just before the freeze can still be on its
  // way. Measured on the particle background: right after the click its <canvas> went on to change
  // in 5 of 6 tries, one frame later in 4 of 6, and two frames later in none.
  await nextFrame();
  await nextFrame();
  const backdropCanvases = new Set<Element>(backdrops.map(({ canvas }) => canvas));
  const layers = await Promise.all(
    backdrops.map(async ({ canvas }) => ({
      bitmap: await createImageBitmap(canvas),
      rect: canvas.getBoundingClientRect(),
      opacity: opacityWithin(canvas, page),
    })),
  );
  const content = await snapdom.toCanvas(page, {
    // In page coordinates
    clip: { x: scrollX, y: scrollY, width, height },
    // A page zoomed far out can have more device pixels than the GPU takes in one texture.
    dpr: Math.min(dpr, maxTextureSize / Math.max(width, height)),
    exclude: (element) => backdropCanvases.has(element),
    // Yields to the page after each 16 ms or so of work rather than cloning in one long task, at
    // nearly the same total time. The page runs at about 60 Hz while it captures, short of the
    // 240 Hz target, which the transition accepts (AGENTS.md, "The tile transition").
    fast: false,
  });

  const frame = new OffscreenCanvas(content.width, content.height);
  const context = frame.getContext("2d")!;
  const scale = content.width / width;
  // Opaque, so the new page can't show through before it's revealed
  context.fillStyle = pageBackground();
  context.fillRect(0, 0, frame.width, frame.height);
  for (const { bitmap, rect, opacity } of layers) {
    context.globalAlpha = opacity;
    context.drawImage(bitmap, rect.x * scale, rect.y * scale, rect.width * scale, rect.height * scale);
    bitmap.close();
  }
  context.globalAlpha = 1;
  context.drawImage(content, 0, 0);
  return frame.transferToImageBitmap();
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function TileTransitionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  const pathname = usePathname();
  const container = useRef<HTMLDivElement>(null);
  const sleightOverlay = useRef<HTMLCanvasElement>(null);
  const finalOverlay = useRef<FinalOverlay | null>(null);
  const backdrops = useRef(new Set<RefObject<TileBackdrop | null>>());
  const running = useRef(false);
  const runningListeners = useRef(new Set<() => void>());
  /** Told each committed pathname while a transition waits for its navigation. */
  const onCommit = useRef<((pathname: string) => void) | null>(null);

  useEffect(() => {
    onCommit.current?.(pathname);
  }, [pathname]);

  useEffect(
    () => () => {
      finalOverlay.current?.dispose();
      finalOverlay.current = null;
    },
    [],
  );

  const transition = useMemo<TileTransition>(() => {
    /** The final overlay, made on first use and remade after a failure; null where it can't run. */
    const getFinalOverlay = (): FinalOverlay | null => {
      if (finalOverlay.current?.failed) {
        finalOverlay.current.dispose();
        finalOverlay.current = null;
      }
      if (!finalOverlay.current && container.current && FinalOverlay.supported()) {
        try {
          finalOverlay.current = new FinalOverlay(container.current);
        } catch (error) {
          // The clapboard still navigates, without the tiles.
          Sentry.captureException(error);
          return null;
        }
      }
      return finalOverlay.current;
    };

    const setRunning = (value: boolean) => {
      running.current = value;
      for (const onChange of runningListeners.current) onChange();
    };

    return {
      prepare() {
        void loadSnapdom();
        getFinalOverlay();
      },

      register(backdrop) {
        backdrops.current.add(backdrop);
        return () => {
          backdrops.current.delete(backdrop);
        };
      },

      isRunning() {
        return running.current;
      },

      subscribe(onChange) {
        runningListeners.current.add(onChange);
        return () => {
          runningListeners.current.delete(onChange);
        };
      },

      navigate(destination, page) {
        if (running.current) return Promise.resolve();
        const tiles = matchMedia("(prefers-reduced-motion: reduce)").matches ? null : getFinalOverlay();
        const sleight = sleightOverlay.current;
        if (!tiles || !sleight) {
          router.push(destination);
          return Promise.resolve();
        }

        setRunning(true);
        const origin = location.pathname;
        const viewport = currentViewport();
        let pushed = false;

        const abort = new AbortController();
        const onResize = () => abort.abort(new TransitionAborted("the window was resized"));
        addEventListener("resize", onResize);

        const frozen = [...backdrops.current].flatMap((backdrop) => (backdrop.current ? [backdrop.current] : []));
        for (const backdrop of frozen) backdrop.freeze();
        const scroll = freezeScroll();

        // DOM work only, so it's on screen at once; the capture happens beneath it.
        drawSleight(sleight, viewport);
        sleight.style.pointerEvents = "auto";
        sleight.hidden = false;
        const sleightFade = fadeIn(sleight);
        const hideSleight = () => {
          sleightFade.cancel();
          sleight.hidden = true;
          sleight.style.pointerEvents = "none";
        };

        return (async () => {
          try {
            const prepared = within(
              (async () => tiles.prepare(await capture(page, viewport, await tiles.ready, frozen), viewport))(),
              CAPTURE_TIMEOUT_MS,
              "capturing the page",
            );
            await unlessAborted(Promise.all([prepared, sleightFade.finished]), abort.signal);
            tiles.uncover();
            // Two frames for the final overlay to reach the screen before the page beneath it changes
            await unlessAborted(nextFrame().then(nextFrame), abort.signal);

            scroll.letGo();
            await unlessAborted(
              new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(
                  () => reject(new TransitionAborted("the navigation didn't commit")),
                  COMMIT_TIMEOUT_MS,
                );
                onCommit.current = (committed) => {
                  if (committed === origin) return;
                  clearTimeout(timeout);
                  resolve();
                };
                pushed = true;
                router.push(destination, { transitionTypes: [TILE_TRANSITION_TYPE] });
              }),
              abort.signal,
            );
            // The final overlay covers the new page until its tiles start turning, so the sleight
            // overlay beneath it goes now, and the tiles turn straight onto the new page.
            hideSleight();
            await unlessAborted(tiles.play(), abort.signal);
          } catch (error) {
            if (error instanceof TransitionAborted) {
              tiles.hide();
            } else {
              Sentry.captureException(error);
              // Whatever failed may still finish later, so this overlay goes, and the next click
              // makes a new one.
              tiles.dispose();
              if (finalOverlay.current === tiles) finalOverlay.current = null;
              // The click still navigates, without the tiles.
              if (!pushed) {
                pushed = true;
                router.push(destination);
              }
            }
            if (!pushed) for (const backdrop of frozen) backdrop.thaw();
          } finally {
            removeEventListener("resize", onResize);
            scroll.release();
            hideSleight();
            onCommit.current = null;
            setRunning(false);
          }
        })();
      },
    };
  }, [router]);

  return (
    <TileTransitionContext value={transition}>
      <style href="tile-transition" precedence="default">
        {SILENCE_VIEW_TRANSITION}
      </style>
      {children}
      {/* Above the page and below the clapboard (z-50): the sleight overlay, then the final
          overlay's canvas, which FinalOverlay adds after it. */}
      <div ref={container} className="pointer-events-none fixed left-0 top-0 z-40">
        <canvas ref={sleightOverlay} hidden aria-hidden="true" className="absolute left-0 top-0 block" />
      </div>
    </TileTransitionContext>
  );
}
