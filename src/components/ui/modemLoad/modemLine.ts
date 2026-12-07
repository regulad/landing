// The modem's line: how a page loads over a 56k modem, for the play side's navigations
// (modemLoad.tsx). It works on the page's DOM, and leaves to its caller showing what arrives and
// finding where a node lies (ModemHooks), which the browser's layout knows.
//
// The page starts blank until its head has arrived (HEAD_BYTES). Its nodes then appear in document
// order, each once its bytes would have arrived at MODEM_BITS_PER_SECOND: an element once its start
// tag has, its text once all of the text has, as a browser of the time drew a page while its HTML
// streamed in. End tags take their bytes too, and show nothing. A node's bytes are the HTML it
// serializes to, in UTF-8.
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
// themselves.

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
 * How long the head takes to arrive, in milliseconds: the most of a load's real time, before its
 * first frame, that counts toward the line (modemLoad.tsx), so the body streams from its start
 * however long the real load took.
 */
export const HEAD_MS = (HEAD_BYTES * 8 * 1000) / MODEM_BITS_PER_SECOND;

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

/**
 * Set on <html> while a page loads this way, which gives the site the busy cursor (BUSY_CURSOR in
 * tileTransition.tsx). It's here rather than in modemLoad.tsx, which imports from tileTransition.tsx,
 * so the two don't import each other.
 */
export const MODEM_ATTRIBUTE = "data-modem";
/** Set on each element yet to arrive, which modemLoad.css hides it by. */
export const PENDING_ATTRIBUTE = "data-modem-pending";
/**
 * Set on the play side's body as the server sends it, until React has hydrated it, which
 * modemLoad.css hides it by, so that the page doesn't show whole before the document's own load
 * over the modem starts (modemLoad.tsx).
 */
export const WAITING_ATTRIBUTE = "data-modem-waiting";
/**
 * Set on the play side's body while a page holds its load until what it shows is in
 * (useModemHold, modemLoad.tsx), which modemLoad.css hides it by.
 */
export const HELD_ATTRIBUTE = "data-modem-held";
/** Set on each image downloading, numbering its crop to what's drawn of it. */
export const IMAGE_ATTRIBUTE = "data-modem-image";

/** HTML's void elements, which have no end tag. */
const VOID_ELEMENTS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

/** A node's arrival: when its bytes have arrived, counting from the stream's start. */
export type Arrival = { node: Element | Text; byte: number };

/** An image's download. */
export type Download = {
    element: Element;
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
export function arrivals(root: Element): { queue: Arrival[]; bytes: number } {
    // TextEncoder has no other way in.
    const encoder = new TextEncoder();
    const bytes = (html: string) => encoder.encode(html).length;
    const queue: Arrival[] = [];
    let byte = HEAD_BYTES;
    const visit = (node: Node) => {
        if (node.nodeType === node.TEXT_NODE) {
            const text = node as Text;
            byte += bytes(escapeHtml(text.data, false));
            queue.push({ node: text, byte });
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
 * The downloads of the images among `queue`: each of the pixels its attributes give it (a static
 * import's always do), or the file has once it's loaded. An image of neither appears whole with its
 * tag.
 */
export function downloads(queue: readonly Arrival[]): Download[] {
    const found: Download[] = [];
    for (const { node } of queue) {
        if (node.nodeType !== node.ELEMENT_NODE || (node as Element).localName !== "img") continue;
        const image = node as HTMLImageElement;
        const width = Number(image.getAttribute("width")) || image.naturalWidth;
        const height = Number(image.getAttribute("height")) || image.naturalHeight;
        if (!width || !height) continue;
        found.push({ element: image, height, bytes: jpegBytes(width, height), received: 0, lines: 0 });
    }
    return found;
}

/** The clip-path that crops `download`'s image to the lines of it drawn. */
export function clipToDrawn(download: Download): string {
    return `inset(0 0 ${100 - (100 * download.lines) / download.height}% 0)`;
}

/** What a load needs of the page it shows, which depends on where it's shown. */
export interface ModemHooks {
    /** Shows a node that has arrived. */
    arrive(arrival: Arrival): void;
    /** Crops an image to its lines drawn (clipToDrawn), which have changed. */
    draw(download: Download): void;
    /** Whether a node lies wholly below the viewport. */
    belowViewport(arrival: Arrival): boolean;
    /** Whether an element lies at least partly within the viewport. */
    inViewport(element: Element): boolean;
}

/** A page's load over the modem, stepped by its caller. */
export class ModemLine {
    readonly #queue: readonly Arrival[];
    readonly #bytes: number;
    readonly #downloads: Map<Element, Download>;
    readonly #hooks: ModemHooks;
    /** The next node to arrive. */
    #next = 0;
    /** The HTML's bytes arrived so far. */
    #html = 0;
    readonly #downloading = new Set<Download>();

    /**
     * The load of the page whose nodes arrive as `queue` has them, `bytes` in all, with its images'
     * `downloads`, before any of it has arrived.
     */
    constructor(queue: readonly Arrival[], bytes: number, downloads: readonly Download[], hooks: ModemHooks) {
        this.#queue = queue;
        this.#bytes = bytes;
        this.#downloads = new Map(downloads.map((download) => [download.element, download]));
        this.#hooks = hooks;
    }

    /** Whether the whole page has arrived, every image in it included. */
    get done(): boolean {
        return this.#html >= this.#bytes && this.#downloading.size === 0;
    }

    /**
     * Carries the load `ms` further; once the node arriving next is below the viewport, has the
     * rest in at once and only the images in view go on; and crops the images to what's drawn.
     */
    step(ms: number) {
        this.#advance(ms);
        if (this.#next < this.#queue.length && this.#hooks.belowViewport(this.#queue[this.#next])) {
            while (this.#next < this.#queue.length) this.#arrive(this.#queue[this.#next++]);
            this.#html = this.#bytes;
            for (const download of this.#downloading) {
                if (this.#hooks.inViewport(download.element)) continue;
                download.received = download.bytes;
                this.#downloading.delete(download);
            }
        }
        for (const download of this.#downloads.values()) this.#draw(download);
    }

    /** Has every node yet to arrive in at once. */
    finish() {
        for (; this.#next < this.#queue.length; this.#next++) this.#arrive(this.#queue[this.#next]);
    }

    #arrive(arrival: Arrival) {
        this.#hooks.arrive(arrival);
        const download = arrival.node.nodeType === arrival.node.ELEMENT_NODE ? this.#downloads.get(arrival.node as Element) : undefined;
        if (download) this.#downloading.add(download);
    }

    /** Crops a download to the bands of it drawn, which start once its header is in. */
    #draw(download: Download) {
        const scanned = (download.received - JPEG_HEADER_BYTES) / (download.bytes - JPEG_HEADER_BYTES);
        const lines =
            download.received >= download.bytes
                ? download.height
                : Math.max(0, Math.floor((scanned * download.height) / JPEG_BAND_LINES) * JPEG_BAND_LINES);
        if (lines === download.lines) return;
        download.lines = lines;
        this.#hooks.draw(download);
    }

    /** Carries the line `ms` further, shared evenly by the HTML, while it's coming, and every image downloading. */
    #advance(ms: number) {
        for (; ms > 0 && (this.#html < this.#bytes || this.#downloading.size > 0); ms -= STEP_MS) {
            const streams = (this.#html < this.#bytes ? 1 : 0) + this.#downloading.size;
            const share = ((MODEM_BITS_PER_SECOND / 8) * (Math.min(ms, STEP_MS) / 1000)) / streams;
            for (const download of this.#downloading) {
                download.received = Math.min(download.bytes, download.received + share);
                if (download.received >= download.bytes) this.#downloading.delete(download);
            }
            if (this.#html < this.#bytes) {
                this.#html = Math.min(this.#bytes, this.#html + share);
                while (this.#next < this.#queue.length && this.#queue[this.#next].byte <= this.#html) this.#arrive(this.#queue[this.#next++]);
            }
        }
    }
}
