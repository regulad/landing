import { arrivals, clipToDrawn, downloads as downloadsOf, IMAGE_ATTRIBUTE, ModemLine, PENDING_ATTRIBUTE, type Arrival, type Download } from "@/components/ui/modemLoad/modemLine";
import { BUSY_ATTRIBUTE, MODEM_ROOT_ATTRIBUTE } from "./markers";

// A play-side page arriving over the modem in an OpenGraph card (portalCard.ts), as the site loads
// it when the visitor navigates to it (modemLoad.tsx): the same line (modemLine.ts), stepped a frame
// at a time, on the page's DOM in jsdom (pageImage.ts), which Takumi draws. What the browser does its
// own way is done in the markup instead:
// - an element yet to arrive carries the attribute the page's own stylesheet hides it by, but inside
//   an <svg>, which Takumi draws as an image that no stylesheet reaches, where it takes SVG's own
//   visibility="hidden";
// - text yet to arrive, which the browser hides with a highlight, sits in an element of its own
//   (TEXT_WRAPPER) carrying that attribute, which lays out the same (checked as the load starts),
//   unless it's only whitespace, which draws nothing, or within an <svg>, where it shows with its
//   element;
// - an image's crop to what's drawn of it is a rule in a stylesheet of the load's own, as in the
//   browser.
// What the site marks for a card's load alone (BUSY_ATTRIBUTE), such as the play side's hourglass,
// shows from the load's first frame, even within what's yet to arrive, until the load is in.
// Takumi doesn't say where a node lies, so where the load snaps in is found from what's drawn: it's
// the first node from which nothing left to arrive draws in the viewport, which the card's frame is.
// An image is in view where cropping it away changes the frame.

/** The SVG namespace, which an <svg>'s descendants are in. */
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
/**
 * The element text yet to arrive is wrapped in: a custom element, inline, as an unknown element is,
 * and named by no stylesheet. A <span> wasn't: classic.css sets every span on the play side in Tinos,
 * which turned a <code>'s Cousine into it.
 */
const TEXT_WRAPPER = "og-modem-text";
/**
 * What shows only while a load runs (BUSY_ATTRIBUTE), which the site hides: shown, and visible within
 * an element yet to arrive, which hides what's in it.
 */
const BUSY_SHOWN = `[${BUSY_ATTRIBUTE}] { display: block !important; visibility: visible !important; }`;
/** Elements whose text isn't drawn, or isn't text: wrapping it would break them. */
const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);

/** The part of a page that loads over the modem, and its nodes' arrivals, as the site has them. */
export interface ModemPlan {
    readonly queue: Arrival[];
    readonly bytes: number;
}

/**
 * The plan of the load of the part of `document` that loads over the modem (MODEM_ROOT_ATTRIBUTE),
 * or undefined for a page without one. It's made before the card changes the page for its
 * renderer, since the site counts the bytes of the page as the browser has it.
 */
export function planModemLoad(document: Document): ModemPlan | undefined {
    const root = document.querySelector(`[${MODEM_ROOT_ATTRIBUTE}]`);
    return root ? arrivals(root) : undefined;
}

/** A page's load over the modem, as a card draws it. */
export interface ModemPage {
    /** Whether it's still loading. */
    readonly loading: boolean;
    /** The stylesheet cropping its images to what's drawn of them, for the next frame. */
    readonly css: string;
    /** Carries the load `ms` further, to the next frame. */
    step(ms: number): void;
}

/**
 * Starts the load that `plan` plans, nothing of it arrived yet. `draw` draws the page as it stands,
 * with a stylesheet of the load's own added.
 */
export async function startModemLoad(plan: ModemPlan, draw: (css: string) => Promise<Buffer>): Promise<ModemPage> {
    const { queue, bytes } = plan;
    const downloads = downloadsOf(queue);
    const crops = (lines: (download: Download) => number) =>
        downloads.map((download, index) => `[${IMAGE_ATTRIBUTE}="${index}"] { clip-path: ${clipToDrawn({ ...download, lines: lines(download) })}; }`).join("\n");
    const whole = await draw("");

    /** How each node yet to arrive is hidden, and shown once it has. */
    const pending = new Map<Node, (hidden: boolean) => void>();
    const wrappers: { wrapper: Element; text: Text }[] = [];
    for (const { node } of queue) {
        if (node.nodeType === node.TEXT_NODE) {
            const text = node as Text;
            const parent = text.parentElement;
            if (!parent || !text.data.trim() || RAW_TEXT.has(parent.localName) || parent.closest("svg")) continue;
            const wrapper = text.ownerDocument.createElement(TEXT_WRAPPER);
            text.replaceWith(wrapper);
            wrapper.append(text);
            wrappers.push({ wrapper, text });
            pending.set(text, (hidden) => (hidden ? wrapper.setAttribute(PENDING_ATTRIBUTE, "") : wrapper.removeAttribute(PENDING_ATTRIBUTE)));
            continue;
        }
        const element = node as Element;
        if (element.namespaceURI === SVG_NAMESPACE && element.parentElement?.closest("svg")) {
            const visibility = element.getAttribute("visibility");
            pending.set(element, (hidden) =>
                hidden ? element.setAttribute("visibility", "hidden") : visibility === null ? element.removeAttribute("visibility") : element.setAttribute("visibility", visibility),
            );
        } else {
            pending.set(element, (hidden) => (hidden ? element.setAttribute(PENDING_ATTRIBUTE, "") : element.removeAttribute(PENDING_ATTRIBUTE)));
        }
    }
    downloads.forEach((download, index) => download.element.setAttribute(IMAGE_ATTRIBUTE, String(index)));
    /** Hides the nodes from `first` on, and shows those before it. */
    const arrivedUpTo = (first: number) => queue.forEach(({ node }, index) => pending.get(node)?.(index >= first));

    // Everything shown, its images whole: the page as it was, if the wrappers lay out the same.
    arrivedUpTo(queue.length);
    const shown = await draw(crops((download) => download.height));
    if (!shown.equals(whole)) console.warn(`modemPage: wrapping the text in <${TEXT_WRAPPER}> changed how the page draws, so the load will jump as it ends`);

    // Where it snaps in: the first node from which nothing left to arrive draws in view, found by
    // halving, since showing fewer nodes only ever draws less.
    let low = 0;
    let high = queue.length;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        arrivedUpTo(middle);
        if ((await draw(crops((download) => download.height))).equals(shown)) high = middle;
        else low = middle + 1;
    }
    const below = new Set(queue.slice(low).map(({ node }) => node));
    // The images in view: those whose crop changes the frame, with everything else shown.
    arrivedUpTo(queue.length);
    const inView = new Set<Element>();
    for (const download of downloads) {
        if (!(await draw(crops((other) => (other === download ? 0 : other.height)))).equals(shown)) inView.add(download.element);
    }

    arrivedUpTo(0);
    const line = new ModemLine(queue, bytes, downloads, {
        arrive: ({ node }) => pending.get(node)?.(false),
        // Each frame's stylesheet crops the images afresh.
        draw: () => {},
        belowViewport: ({ node }) => below.has(node),
        inViewport: (element) => inView.has(element),
    });
    let loading = true;
    return {
        get loading() {
            return loading;
        },
        get css() {
            return loading ? `${crops((download) => download.lines)}\n${BUSY_SHOWN}` : "";
        },
        step(ms) {
            if (!loading) return;
            line.step(ms);
            if (!line.done) return;
            // In: the page as it was, without the load's wrappers and attributes.
            line.finish();
            for (const { wrapper, text } of wrappers) wrapper.replaceWith(text);
            for (const { element } of downloads) element.removeAttribute(IMAGE_ATTRIBUTE);
            loading = false;
        },
    };
}
