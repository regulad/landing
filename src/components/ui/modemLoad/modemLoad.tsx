"use client";

// Navigating between the play side's pages loads like a page over a 56k modem did, as modemLine.ts
// models it. The new page's head counts from the click, so the time the navigation really takes is
// spent within the head rather than added to it: the head is a minimum. A resize or a scroll by the
// visitor ends the load there and then, and so does the clapboard's tile transition as it starts,
// so that it captures the whole page.
//
// It hides nothing React renders by changing it. Elements yet to arrive carry an attribute React
// doesn't manage, which modemLoad.css hides them by. Text yet to arrive is a CSS Custom Highlight
// (`modem-pending`) whose text is transparent: text nodes can't carry attributes, and wrapping them
// in elements would take them from React. An image is cropped to what's drawn of it by a rule in a
// stylesheet of the load's own, which matches it by another such attribute.
//
// It runs only for a navigation between pages under this layout, never as the page first loads
// nor on arriving through the clapboard, whose tile transition reveals the page its own way, and
// not at all for a visitor who prefers reduced motion.

import { usePathname } from "next/navigation";
import React, { useLayoutEffect, useRef, type ReactNode } from "react";
import { MODEM_ROOT_ATTRIBUTE } from "@/lib/og/markers";
import { arrivals, clipToDrawn, downloads as downloadsOf, IMAGE_ATTRIBUTE, MODEM_ATTRIBUTE, ModemLine, PENDING_ATTRIBUTE, type Download } from "./modemLine";
import { useTileTransitionStart } from "../tileTransition/tileTransition";
import "./modemLoad.css";

/** The highlight holding the text yet to arrive, as modemLoad.css names it. */
const PENDING_HIGHLIGHT = "modem-pending";

/**
 * Loads the page in `root` over the modem, returning a function that ends the load at once. The
 * stream starts at `since`, the click that began the navigation, on the same clock as animation
 * frames, so the time the navigation really took counts toward the head; without one, at the
 * first frame.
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
    let last: number | null = since ?? null;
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
        line.step(now - (last ?? now));
        last = now;
        if (line.done) end();
        else frame = view.requestAnimationFrame(step);
    };

    view.addEventListener("resize", end);
    view.addEventListener("scroll", onScroll, { passive: true });
    frame = view.requestAnimationFrame(step);
    return end;
}

/**
 * The play side's page body, `#bodySurrogate` (classic.css), whose pages load over the modem when
 * the visitor navigates between them.
 */
export function ModemLoad({ id, children }: Readonly<{ id?: string; children: ReactNode }>) {
    const root = useRef<HTMLDivElement>(null);
    const pathname = usePathname();
    const shown = useRef<string | null>(null);
    /** The last plain click on one of this site's links in the page: where to, and when. */
    const clicked = useRef<{ path: string; at: number } | null>(null);
    /** Ends the load under way at once, as a scroll does; null while there's none. */
    const ending = useRef<(() => void) | null>(null);
    // The clapboard's tile transition captures the page as it starts, so a load under way snaps in first.
    useTileTransitionStart(ending);

    // A layout effect, so the new page is blanked before it's painted.
    useLayoutEffect(() => {
        const previous = shown.current;
        shown.current = pathname;
        // The click counts only for the navigation it began, once.
        const click = clicked.current?.path === pathname ? clicked.current : null;
        clicked.current = null;
        const element = root.current;
        if (previous === null || previous === pathname || !element) return;
        if (element.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const end = load(element, click?.at);
        ending.current = end;
        return () => {
            ending.current = null;
            end();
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

    return (
        // Marked for the OpenGraph cards, which show the page loading this way (MODEM_ROOT_ATTRIBUTE).
        <div id={id} ref={root} onClickCapture={onClickCapture} {...{ [MODEM_ROOT_ATTRIBUTE]: "" }}>
            {children}
        </div>
    );
}
