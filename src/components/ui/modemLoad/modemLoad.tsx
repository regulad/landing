"use client";

// A play-side page loads like a page over a 56k modem did, as modemLine.ts models it, however it
// loads but through the clapboard, whose tile transition reveals the page its own way: navigating
// between the play side's pages, and the document's own load, a first visit or a reload. The
// clapboard is the only way between the two sides. Its head counts from the click that began a
// navigation, or from the start of the document's request as the document loads, so the time the
// load really takes is spent within the head rather than added to it: the head is a minimum. A
// load that takes longer than the head starts on the body at once, from its start. A resize or a
// scroll by the visitor ends the load there and then, and so does its having played for
// LONGEST_LOAD_MS, and the clapboard's tile transition as it starts, so that it captures the whole
// page.
//
// It hides nothing React renders by changing it. Elements yet to arrive carry an attribute React
// doesn't manage, which modemLoad.css hides them by. Text yet to arrive is a CSS Custom Highlight
// (`modem-pending`) whose text is transparent: text nodes can't carry attributes, and wrapping them
// in elements would take them from React. An image is cropped to what's drawn of it by a rule in a
// stylesheet of the load's own, which matches it by another such attribute. The body as the server
// sends it is hidden too, while React hydrates it (WAITING_ATTRIBUTE), which React renders until
// then: the browser paints the server's page before any script runs, and the load starts as it
// hydrates.
//
// It doesn't run at all for a visitor who prefers reduced motion.
//
// A page whose content comes in after it mounts, as /search's results do from Pagefind's worker,
// holds its load until it's in (useModemHold), so that it arrives over the modem with the rest, as
// a page the server had to work out did in 2000.

import { usePathname } from "next/navigation";
import React, { createContext, useCallback, useContext, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
    arrivals,
    clipToDrawn,
    downloads as downloadsOf,
    HEAD_MS,
    HELD_ATTRIBUTE,
    IMAGE_ATTRIBUTE,
    MODEM_ATTRIBUTE,
    ModemLine,
    PENDING_ATTRIBUTE,
    WAITING_ATTRIBUTE,
    type Download,
} from "./modemLine";
import { useTileTransitionStart } from "../tileTransition/tileTransition";
import "./modemLoad.css";

/** Subscribes to nothing: what it's given for never changes once the page runs. */
const subscribeToNothing = () => () => {};

/** The highlight holding the text yet to arrive, as modemLoad.css names it. */
const PENDING_HIGHLIGHT = "modem-pending";

/**
 * How long a load plays at most, from its first frame, in milliseconds: then it ends at once, as a
 * scroll or a resize ends it. Parker's choice (2026-11-29). A page holds its load for at most as
 * long (useModemHold).
 */
const LONGEST_LOAD_MS = 4000;

/** Holds the load of the page it's in, returning a function that lets it go (useModemHold). */
const ModemHoldContext = createContext<() => () => void>(() => () => {});

/**
 * Holds the load over the modem of the page it's in while `holding`, from its layout effect, so
 * the load starts once what the page shows is in place rather than without it. The time it's held
 * is spent within the head, which counts from the click or the submission all the same. The body
 * stays hidden meanwhile (HELD_ATTRIBUTE), and a page held for LONGEST_LOAD_MS starts its load
 * anyway, so a request that never answers doesn't leave it blank. It holds only a load that hasn't
 * started: a load under way plays on, and a page with none, such as one the clapboard arrives at,
 * shows as it is.
 */
export function useModemHold(holding: boolean): void {
    const hold = useContext(ModemHoldContext);
    useLayoutEffect(() => (holding ? hold() : undefined), [hold, holding]);
}

/**
 * Loads the page in `root` over the modem, returning a function that ends the load at once. The
 * stream starts at `since`, the click that began the navigation or the document's request, on the
 * same clock as animation frames, so the time the load really took counts toward the head, though
 * no further back than the head takes (HEAD_MS), so the body streams from its start; without one,
 * at the first frame.
 */
function load(root: HTMLElement, since?: number): () => void {
    const document = root.ownerDocument;
    const view = document.defaultView!;
    const { queue, bytes } = arrivals(root);
    const downloads = downloadsOf(queue);
    // Highlight, CSS.highlights and CSSStyleSheet have no other way in.
    const pendingText = new Highlight();
    const ranges = new Map<Node, Range>();
    const sheet = new CSSStyleSheet();
    const rules = new Map<Download, CSSStyleRule>();

    // Blank, before the first frame of the new page is painted.
    for (const { node } of queue) {
        if (node.nodeType === node.TEXT_NODE) {
            const range = document.createRange();
            range.selectNodeContents(node);
            pendingText.add(range);
            ranges.set(node, range);
        } else {
            (node as Element).setAttribute(PENDING_ATTRIBUTE, "");
        }
    }
    downloads.forEach((download, index) => {
        download.element.setAttribute(IMAGE_ATTRIBUTE, String(index));
        sheet.insertRule(`[${IMAGE_ATTRIBUTE}="${index}"] { clip-path: ${clipToDrawn(download)}; }`, index);
        rules.set(download, sheet.cssRules[index] as CSSStyleRule);
    });
    CSS.highlights.set(PENDING_HIGHLIGHT, pendingText);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    document.documentElement.setAttribute(MODEM_ATTRIBUTE, "");

    const line = new ModemLine(queue, bytes, downloads, {
        arrive: ({ node }) => {
            const range = ranges.get(node);
            if (range) pendingText.delete(range);
            else (node as Element).removeAttribute(PENDING_ATTRIBUTE);
        },
        draw: (download) => {
            rules.get(download)!.style.clipPath = clipToDrawn(download);
        },
        belowViewport: ({ node }) => {
            const rect = (ranges.get(node) ?? (node as Element)).getBoundingClientRect();
            return (rect.width > 0 || rect.height > 0) && rect.top >= document.documentElement.clientHeight;
        },
        inViewport: (element) => {
            const rect = element.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < document.documentElement.clientHeight;
        },
    });

    let frame = 0;
    /** When the line's clock last stood, from the first frame: `since`, if it's no further back than the head takes. */
    let last: number | null = null;
    /** When the load's first frame was. */
    let first: number | null = null;
    // A scroll the visitor makes, not the one the router makes to the new page's top before this starts.
    const startScroll = view.scrollY;
    const onScroll = () => {
        if (view.scrollY !== startScroll) end();
    };

    let ended = false;
    function end() {
        if (ended) return;
        ended = true;
        view.cancelAnimationFrame(frame);
        view.removeEventListener("resize", end);
        view.removeEventListener("scroll", onScroll);
        line.finish();
        for (const { element } of downloads) element.removeAttribute(IMAGE_ATTRIBUTE);
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
        CSS.highlights.delete(PENDING_HIGHLIGHT);
        document.documentElement.removeAttribute(MODEM_ATTRIBUTE);
    }

    const step = (now: number) => {
        first ??= now;
        last ??= since === undefined ? now : Math.max(since, now - HEAD_MS);
        line.step(now - last);
        last = now;
        if (line.done || now - first >= LONGEST_LOAD_MS) end();
        else frame = view.requestAnimationFrame(step);
    };

    view.addEventListener("resize", end);
    view.addEventListener("scroll", onScroll, { passive: true });
    frame = view.requestAnimationFrame(step);
    return end;
}

/**
 * The play side's page body, `#bodySurrogate` (classic.css), whose pages load over the modem but
 * through the clapboard.
 */
export function ModemLoad({ id, children }: Readonly<{ id?: string; children: ReactNode }>) {
    const root = useRef<HTMLDivElement>(null);
    const pathname = usePathname();
    // React gives the server's snapshot only as it hydrates the server's page, as the document
    // loads, then renders again with the client's, which it gives at once when this mounts in a
    // page already running. While it's the server's, the body stays hidden (WAITING_ATTRIBUTE).
    const hydrating = useSyncExternalStore(
        subscribeToNothing,
        () => false,
        () => true,
    );
    /** Whether it mounted as the document loaded, so its first load counts from the document's request. */
    const withDocument = useRef(hydrating);
    /**
     * The path it mounted on, and whether it has navigated since: until it has, the effect's run is
     * its mount's, however often it runs. StrictMode runs a mount's effects twice, cleaning up
     * between, so the second run has to start the load the cleanup ended.
     */
    const mountedOn = useRef(pathname);
    const navigated = useRef(false);
    /**
     * The last plain click on one of this site's links in the page, or submission of a form to one of
     * its pages: where to, and when.
     */
    const clicked = useRef<{ path: string; at: number } | null>(null);
    /** Ends the load under way at once, as a scroll does, or shows a held page as it is; null while there's neither. */
    const ending = useRef<(() => void) | null>(null);
    // The clapboard's tile transition captures the page as it starts, so a load under way snaps in first.
    useTileTransitionStart(ending);

    /** How many holds the page has (useModemHold). */
    const holds = useRef(0);
    /** Starts the load the page's holds are holding; null while they hold none. */
    const held = useRef<(() => void) | null>(null);
    const hold = useCallback(() => {
        holds.current += 1;
        let released = false;
        return () => {
            if (released) return;
            released = true;
            holds.current -= 1;
            if (holds.current === 0) held.current?.();
        };
    }, []);

    // A layout effect, so the new page is blanked before it's painted. It runs as it mounts, and
    // after that only when the path changes.
    useLayoutEffect(() => {
        if (pathname !== mountedOn.current) navigated.current = true;
        const mounting = !navigated.current;
        // The click counts only for the navigation it began, once.
        const click = clicked.current?.path === pathname ? clicked.current : null;
        clicked.current = null;
        const element = root.current;
        if (!element) return;
        // Mounting in a page already running: arriving from the work side, which only the
        // clapboard goes from, whose tile transition reveals the page its own way.
        if (mounting && !withDocument.current) return;
        if (element.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        // The document's request starts at 0 on animation frames' clock (performance.now()'s), and
        // a navigation within the play side at its click.
        const since = mounting ? 0 : click?.at;
        const document = element.ownerDocument;
        const view = document.defaultView!;
        let end: (() => void) | null = null;
        let cap = 0;
        const letGo = () => {
            held.current = null;
            view.clearTimeout(cap);
            element.removeAttribute(HELD_ATTRIBUTE);
        };
        const start = () => {
            // Blanked before it's shown.
            end = load(element, since);
            letGo();
            ending.current = end;
        };
        // A hold the page took in its own layout effects, which run before this one, its parent's.
        if (holds.current > 0) {
            element.setAttribute(HELD_ATTRIBUTE, "");
            // The busy cursor, as for the load it's holding.
            document.documentElement.setAttribute(MODEM_ATTRIBUTE, "");
            held.current = start;
            cap = view.setTimeout(start, LONGEST_LOAD_MS);
            ending.current = () => {
                letGo();
                document.documentElement.removeAttribute(MODEM_ATTRIBUTE);
            };
        } else {
            start();
        }
        return () => {
            ending.current = null;
            if (end) {
                end();
            } else {
                letGo();
                document.documentElement.removeAttribute(MODEM_ATTRIBUTE);
            }
        };
    }, [pathname]);

    // The head counts from the click, so it's a minimum: the time the router takes to bring the new
    // page in is spent within it, and a navigation that takes longer starts on the body at once.
    // Capturing, so it's seen before <Link>'s own handler starts the navigation.
    const onClickCapture = (event: React.MouseEvent) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = (event.target as Element).closest("a[href]") as HTMLAnchorElement | null;
        if (!link || link.origin !== link.ownerDocument.location.origin) return;
        clicked.current = { path: link.pathname, at: event.timeStamp };
    };
    // A form's submission begins a navigation to its action, as the search box's does (SearchBox).
    const onSubmitCapture = (event: React.FormEvent) => {
        const form = event.target as HTMLFormElement;
        const action = new URL(form.action);
        if (action.origin !== form.ownerDocument.location.origin) return;
        clicked.current = { path: action.pathname, at: event.timeStamp };
    };

    return (
        <ModemHoldContext value={hold}>
            <div
                id={id}
                ref={root}
                onClickCapture={onClickCapture}
                onSubmitCapture={onSubmitCapture}
                {...(hydrating ? { [WAITING_ATTRIBUTE]: "" } : {})}
            >
                {children}
            </div>
        </ModemHoldContext>
    );
}
