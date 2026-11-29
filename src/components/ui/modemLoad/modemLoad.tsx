"use client";

// Navigating between the play side's pages loads like a page over a 56k modem did. The new page
// starts blank until its head has arrived (HEAD_BYTES), counting from the click, so the time the
// navigation really takes is spent within the head rather than added to it: the head is a minimum.
// The page's nodes then appear in document order, each once its bytes would have arrived at
// MODEM_BITS_PER_SECOND: an element once its start tag has, its text once all of the text has, as
// a browser of the time drew a page while its HTML streamed in. End tags take their bytes too, and
// show nothing. A node's bytes are the HTML it serializes to, in UTF-8. Once the next node to
// arrive is below the viewport, the rest of the page appears at once, and a resize or a scroll by
// the visitor ends it there and then.
//
// It hides nothing React renders by changing it. Elements yet to arrive carry an attribute React
// doesn't manage, which modemLoad.css hides them by, and text yet to arrive is a CSS Custom
// Highlight (`modem-pending`) whose text is transparent: text nodes can't carry attributes, and
// wrapping them in elements would take them from React.
//
// It runs only for a navigation between pages under this layout, never as the page first loads
// nor on arriving through the clapboard, whose tile transition reveals the page its own way, and
// not at all for a visitor who prefers reduced motion.

import { usePathname } from "next/navigation";
import React, { useLayoutEffect, useRef, type ReactNode } from "react";
import "./modemLoad.css";

/**
 * The modem's speed. 56 kbit/s is V.90's downstream rate at its best; US lines carried at most
 * 53.3 kbit/s under the FCC's power limits, and real connections often less.
 */
const MODEM_BITS_PER_SECOND = 46_000;

/**
 * The bytes before the body: a page's <head>, which arrives before anything in the body can show.
 * An estimate for a page of about 2000, not a measurement: a doctype and a title, meta tags for the
 * charset, keywords and description, a stylesheet, and a short script for image rollovers.
 */
const HEAD_BYTES = 2_000;

/** Set on <html> while a page loads this way, which gives the site the busy cursor (BUSY_CURSOR in tileTransition.tsx). */
export const MODEM_ATTRIBUTE = "data-modem";
/** Set on each element yet to arrive. */
const PENDING_ATTRIBUTE = "data-modem-pending";
/** The highlight holding the text yet to arrive, as modemLoad.css names it. */
const PENDING_HIGHLIGHT = "modem-pending";

/** HTML's void elements, which have no end tag. */
const VOID_ELEMENTS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** A node's arrival: when its bytes have arrived, counting from the stream's start. */
type Arrival = { node: Element; byte: number } | { node: Text; byte: number; range: Range };

/** U+00A0 NO-BREAK SPACE, which HTML's serialization writes as &nbsp;. */
const NBSP = String.fromCharCode(0xa0);

/** `text` as HTML's serialization escapes it, in an attribute's value or between tags. */
function escapeHtml(text: string, inAttribute: boolean): string {
    const html = text.replaceAll("&", "&amp;").replaceAll(NBSP, "&nbsp;");
    return inAttribute ? html.replaceAll('"', "&quot;") : html.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** The nodes under `root` in the order they arrive, and the byte each has arrived by, after the head. */
function arrivals(root: Element, encoder: TextEncoder): Arrival[] {
    const bytes = (html: string) => encoder.encode(html).length;
    const out: Arrival[] = [];
    let byte = HEAD_BYTES;
    const visit = (node: Node) => {
        if (node.nodeType === node.TEXT_NODE) {
            const text = node as Text;
            byte += bytes(escapeHtml(text.data, false));
            const range = root.ownerDocument.createRange();
            range.selectNodeContents(text);
            out.push({ node: text, byte, range });
        } else if (node.nodeType === node.ELEMENT_NODE) {
            const element = node as Element;
            let start = `<${element.localName}`;
            for (const { name, value } of element.attributes) start += ` ${name}="${escapeHtml(value, true)}"`;
            byte += bytes(`${start}>`);
            out.push({ node: element, byte });
            for (const child of element.childNodes) visit(child);
            if (!VOID_ELEMENTS.has(element.localName)) byte += bytes(`</${element.localName}>`);
        } else if (node.nodeType === node.COMMENT_NODE) {
            byte += bytes(`<!--${(node as Comment).data}-->`);
        }
    };
    for (const child of root.childNodes) visit(child);
    return out;
}

/**
 * Loads the page in `root` over the modem, returning a function that ends the load at once. The
 * stream starts at `since`, the click that began the navigation, on the same clock as animation
 * frames, so the time the navigation really took counts toward the head; without one, at the
 * first frame.
 */
function load(root: HTMLElement, since?: number): () => void {
    const document = root.ownerDocument;
    const view = document.defaultView!;
    // TextEncoder, Highlight and CSS.highlights have no other way in.
    const queue = arrivals(root, new TextEncoder());
    const pendingText = new Highlight();

    // Blank, before the first frame of the new page is painted.
    for (const arrival of queue) {
        if ("range" in arrival) pendingText.add(arrival.range);
        else arrival.node.setAttribute(PENDING_ATTRIBUTE, "");
    }
    CSS.highlights.set(PENDING_HIGHLIGHT, pendingText);
    document.documentElement.setAttribute(MODEM_ATTRIBUTE, "");

    const arrive = (arrival: Arrival) => {
        if ("range" in arrival) pendingText.delete(arrival.range);
        else arrival.node.removeAttribute(PENDING_ATTRIBUTE);
    };
    /** Whether the node arriving next lies wholly below the viewport, past which the load snaps in. */
    const belowViewport = (arrival: Arrival) => {
        const rect = "range" in arrival ? arrival.range.getBoundingClientRect() : arrival.node.getBoundingClientRect();
        return (rect.width > 0 || rect.height > 0) && rect.top >= document.documentElement.clientHeight;
    };

    let next = 0;
    let frame = 0;
    let start: number | null = since ?? null;
    // A scroll the visitor makes, not the one the router makes to the new page's top before this starts.
    const startScroll = view.scrollY;
    const onScroll = () => {
        if (view.scrollY !== startScroll) end();
    };

    function end() {
        view.cancelAnimationFrame(frame);
        view.removeEventListener("resize", end);
        view.removeEventListener("scroll", onScroll);
        for (; next < queue.length; next++) arrive(queue[next]);
        CSS.highlights.delete(PENDING_HIGHLIGHT);
        document.documentElement.removeAttribute(MODEM_ATTRIBUTE);
    }

    const step = (now: number) => {
        start ??= now;
        const arrived = ((now - start) / 1000) * (MODEM_BITS_PER_SECOND / 8);
        while (next < queue.length && queue[next].byte <= arrived) arrive(queue[next++]);
        if (next >= queue.length || belowViewport(queue[next])) end();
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
        return load(element, click?.at);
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
        <div id={id} ref={root} onClickCapture={onClickCapture}>
            {children}
        </div>
    );
}
