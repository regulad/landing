"use client";

// Navigating between the play side's pages loads like a page over a 56k modem did. The new page
// starts blank until its head has arrived (HEAD_BYTES), counting from the click, so the time the
// navigation really takes is spent within the head rather than added to it: the head is a minimum.
// The page's nodes then appear in document order, each once its bytes would have arrived at
// MODEM_BITS_PER_SECOND: an element once its start tag has, its text once all of the text has, as
// a browser of the time drew a page while its HTML streamed in. End tags take their bytes too, and
// show nothing. A node's bytes are the HTML it serializes to, in UTF-8.
//
// Images download as Netscape's did, each from the moment its tag arrives, while the HTML keeps
// coming: "They get the first few bits of each image which contain the size information" (Jeff
// Mogul, https://lists.w3.org/Archives/Public/ietf-http-wg/1994OctDec/0201.html). The HTML and
// every image downloading share the line evenly, so text slows while images come in. Netscape
// opened at most 4 connections by default; this has no limit. Whatever an image's real format, its
// bytes are a baseline JPEG's of its size (jpegBytes), and it's drawn from the top down a band at a
// time as they arrive, once a header that draws nothing has. Its box is there from the start, as
// WIDTH and HEIGHT let Netscape lay out the page around an image yet to arrive.
//
// Once the next node to arrive is below the viewport, the rest of the page appears at once, the
// images below the viewport whole, while those in view go on downloading with the line to
// themselves. A resize or a scroll by the visitor ends it all there and then.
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

/**
 * An image's bytes, whatever its real format, are a baseline JPEG's: JPEG_HEADER_BYTES, then
 * JPEG_BITS_PER_PIXEL for each pixel. Both are measured, by their markers, from three public-domain
 * photographs from Wikimedia Commons, each made a baseline JPEG with sharp 0.35.5 as
 * sharp(original).resize({ width }).jpeg({ quality: 80 }):
 * - File:Adams_The_Tetons_and_the_Snake_River.jpg, at 640×512;
 * - File:NASA-Apollo8-Dec24-Earthrise.jpg, at 480×480;
 * - File:The_Earth_seen_from_Apollo_17.jpg, at 400×400.
 * Their headers, from SOI through the SOS segment, are 317, 338 and 340 bytes, and their scans
 * 101,222 bytes in all over 718,080 pixels.
 */
const JPEG_HEADER_BYTES = 332;
/** See JPEG_HEADER_BYTES. */
const JPEG_BITS_PER_PIXEL = 1.128;
/**
 * The lines a baseline JPEG is drawn down in: a row of its minimum coded units, which a decoder
 * finishes whole. 16 at 4:2:0 chroma subsampling, which those three photographs have (their SOF0
 * samples luma 2×2).
 */
const JPEG_BAND_LINES = 16;

/**
 * How often the line's share between the HTML and the images downloading is worked out afresh,
 * in milliseconds: about 6 bytes at MODEM_BITS_PER_SECOND, so a download that starts or ends
 * between steps shifts the others by less than that.
 */
const STEP_MS = 1;

/** Set on <html> while a page loads this way, which gives the site the busy cursor (BUSY_CURSOR in tileTransition.tsx). */
export const MODEM_ATTRIBUTE = "data-modem";
/** Set on each element yet to arrive. */
const PENDING_ATTRIBUTE = "data-modem-pending";
/** Set on each image downloading, numbering its rule in the load's stylesheet. */
const IMAGE_ATTRIBUTE = "data-modem-image";
/** The highlight holding the text yet to arrive, as modemLoad.css names it. */
const PENDING_HIGHLIGHT = "modem-pending";

/** HTML's void elements, which have no end tag. */
const VOID_ELEMENTS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** A node's arrival: when its bytes have arrived, counting from the stream's start. */
type Arrival = { node: Element; byte: number } | { node: Text; byte: number; range: Range };

/** An image's download. */
type Download = {
    element: Element;
    /** Its crop to what's drawn of it, in the load's stylesheet. */
    rule: CSSStyleRule;
    /** Its height in pixels. */
    height: number;
    /** Its bytes, as jpegBytes estimates them. */
    bytes: number;
    /** Its bytes arrived so far. */
    received: number;
    /** Its lines drawn so far. */
    lines: number;
};

/** U+00A0 NO-BREAK SPACE, which HTML's serialization writes as &nbsp;. */
const NBSP = String.fromCharCode(0xa0);

/** `text` as HTML's serialization escapes it, in an attribute's value or between tags. */
function escapeHtml(text: string, inAttribute: boolean): string {
    const html = text.replaceAll("&", "&amp;").replaceAll(NBSP, "&nbsp;");
    return inAttribute ? html.replaceAll('"', "&quot;") : html.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * The nodes under `root` in the order they arrive and the byte each has arrived by, after the head,
 * and the bytes of the whole.
 */
function arrivals(root: Element, encoder: TextEncoder): { queue: Arrival[]; bytes: number } {
    const bytes = (html: string) => encoder.encode(html).length;
    const queue: Arrival[] = [];
    let byte = HEAD_BYTES;
    const visit = (node: Node) => {
        if (node.nodeType === node.TEXT_NODE) {
            const text = node as Text;
            byte += bytes(escapeHtml(text.data, false));
            const range = root.ownerDocument.createRange();
            range.selectNodeContents(text);
            queue.push({ node: text, byte, range });
        } else if (node.nodeType === node.ELEMENT_NODE) {
            const element = node as Element;
            let start = `<${element.localName}`;
            for (const { name, value } of element.attributes) start += ` ${name}="${escapeHtml(value, true)}"`;
            byte += bytes(`${start}>`);
            queue.push({ node: element, byte });
            for (const child of element.childNodes) visit(child);
            if (!VOID_ELEMENTS.has(element.localName)) byte += bytes(`</${element.localName}>`);
        } else if (node.nodeType === node.COMMENT_NODE) {
            byte += bytes(`<!--${(node as Comment).data}-->`);
        }
    };
    for (const child of root.childNodes) visit(child);
    return { queue, bytes: byte };
}

/** The bytes of a baseline JPEG `width` by `height` pixels: its header, then its scan. */
function jpegBytes(width: number, height: number): number {
    return JPEG_HEADER_BYTES + Math.ceil((width * height * JPEG_BITS_PER_PIXEL) / 8);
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
    // TextEncoder, Highlight, CSS.highlights and CSSStyleSheet have no other way in.
    const { queue, bytes: htmlBytes } = arrivals(root, new TextEncoder());
    const pendingText = new Highlight();
    const sheet = new CSSStyleSheet();
    const downloads = new Map<Element, Download>();

    // Blank, before the first frame of the new page is painted.
    for (const arrival of queue) {
        if ("range" in arrival) {
            pendingText.add(arrival.range);
            continue;
        }
        const element = arrival.node;
        element.setAttribute(PENDING_ATTRIBUTE, "");
        if (element.localName !== "img") continue;
        // Its pixels, as its attributes give them (a static import's always do), or as the file has
        // them once it's loaded. An image of neither appears whole with its tag.
        const image = element as HTMLImageElement;
        const width = Number(image.getAttribute("width")) || image.naturalWidth;
        const height = Number(image.getAttribute("height")) || image.naturalHeight;
        if (!width || !height) continue;
        const index = downloads.size;
        image.setAttribute(IMAGE_ATTRIBUTE, String(index));
        sheet.insertRule(`[${IMAGE_ATTRIBUTE}="${index}"] { clip-path: inset(0 0 100% 0); }`, index);
        const rule = sheet.cssRules[index] as CSSStyleRule;
        downloads.set(image, { element: image, rule, height, bytes: jpegBytes(width, height), received: 0, lines: 0 });
    }
    CSS.highlights.set(PENDING_HIGHLIGHT, pendingText);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    document.documentElement.setAttribute(MODEM_ATTRIBUTE, "");

    let next = 0;
    /** The HTML's bytes arrived so far. */
    let html = 0;
    const downloading = new Set<Download>();

    const arrive = (arrival: Arrival) => {
        if ("range" in arrival) {
            pendingText.delete(arrival.range);
            return;
        }
        arrival.node.removeAttribute(PENDING_ATTRIBUTE);
        const download = downloads.get(arrival.node);
        if (download) downloading.add(download);
    };
    /** Crops a download to the bands of it drawn, which start once its header is in. */
    const draw = (download: Download) => {
        const scanned = (download.received - JPEG_HEADER_BYTES) / (download.bytes - JPEG_HEADER_BYTES);
        const lines =
            download.received >= download.bytes
                ? download.height
                : Math.max(0, Math.floor((scanned * download.height) / JPEG_BAND_LINES) * JPEG_BAND_LINES);
        if (lines === download.lines) return;
        download.lines = lines;
        download.rule.style.clipPath = `inset(0 0 ${100 - (100 * lines) / download.height}% 0)`;
    };
    /** Carries the line `ms` further, shared evenly by the HTML, while it's coming, and every image downloading. */
    const advance = (ms: number) => {
        for (; ms > 0 && (html < htmlBytes || downloading.size > 0); ms -= STEP_MS) {
            const streams = (html < htmlBytes ? 1 : 0) + downloading.size;
            const share = ((MODEM_BITS_PER_SECOND / 8) * (Math.min(ms, STEP_MS) / 1000)) / streams;
            for (const download of downloading) {
                download.received = Math.min(download.bytes, download.received + share);
                if (download.received >= download.bytes) downloading.delete(download);
            }
            if (html < htmlBytes) {
                html = Math.min(htmlBytes, html + share);
                while (next < queue.length && queue[next].byte <= html) arrive(queue[next++]);
            }
        }
    };
    /** Whether the node arriving next lies wholly below the viewport, past which the load snaps in. */
    const belowViewport = (arrival: Arrival) => {
        const rect = "range" in arrival ? arrival.range.getBoundingClientRect() : arrival.node.getBoundingClientRect();
        return (rect.width > 0 || rect.height > 0) && rect.top >= document.documentElement.clientHeight;
    };
    /** Whether an element lies at least partly within the viewport. */
    const inViewport = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < document.documentElement.clientHeight;
    };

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
        for (; next < queue.length; next++) arrive(queue[next]);
        for (const element of downloads.keys()) element.removeAttribute(IMAGE_ATTRIBUTE);
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
        CSS.highlights.delete(PENDING_HIGHLIGHT);
        document.documentElement.removeAttribute(MODEM_ATTRIBUTE);
    }

    const step = (now: number) => {
        advance(now - (last ?? now));
        last = now;
        // Past the viewport, the rest of the HTML is in at once, and only the images in view go on.
        if (next < queue.length && belowViewport(queue[next])) {
            while (next < queue.length) arrive(queue[next++]);
            html = htmlBytes;
            for (const download of downloading) {
                if (inViewport(download.element)) continue;
                download.received = download.bytes;
                downloading.delete(download);
            }
        }
        for (const download of downloads.values()) draw(download);
        if (html >= htmlBytes && downloading.size === 0) end();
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
