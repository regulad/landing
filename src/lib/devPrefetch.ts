"use client";

// `next dev` prefetches nothing. Next.js's router turns off both router.prefetch() and <Link>'s
// prefetching of links in view in development, since a prefetch makes the dev server compile the
// page (createPrefetchURL in next/dist/client/components/app-router-utils.js, and
// onLinkVisibilityChanged in links.js, in Next.js 16.4.6), and no option turns them back on. So in
// development a navigation waits on that compile, which a production build never does, and the tile
// transition holds its capture over the page meanwhile. In development only, this requests the
// pages production would prefetch, so that the dev server compiles and renders them ahead: the
// clapboard's destination, and this site's pages that links in view point to. It then requests
// the scripts and stylesheets each page's HTML loads, which Turbopack builds on their first
// request, and which a navigation waits on too: React holds its commit until the new route's
// stylesheets have loaded. It can't fill the router's cache as a real prefetch does, so a click
// still makes its request, to a server that's ready for it. Every export is a no-op unless
// process.env.NODE_ENV is "development", and a production build drops the rest.

import { useEffect, type RefObject } from "react";

/** Pages and files already requested, each once per page load. */
const requested = new Set<string>();

/** The files a page's HTML loads: its scripts and stylesheets, and the scripts it preloads. */
const PAGE_FILES = "script[src], link[rel=stylesheet][href], link[rel=preload][as=script][href], link[rel=modulepreload][href]";

/** The URL of a <script> or <link> that `PAGE_FILES` selects, resolved against `base`. */
function fileUrl(element: Element, base: string): URL {
    return new URL(element.getAttribute(element.localName === "script" ? "src" : "href")!, base);
}

/** Requests `url`, once and at low priority; a request that fails may be made again. */
function request(url: string): Promise<Response> {
    requested.add(url);
    const response = fetch(url, { priority: "low" });
    response.catch(() => requested.delete(url));
    return response;
}

/**
 * In development, has the dev server compile and render `path`, and build the files its page
 * loads, as production would prefetch it. `document` is the page in view, whose own files are
 * built already.
 */
export function devPrefetch(path: string, document: Document): void {
    if (process.env.NODE_ENV !== "development") return;
    // The page in view, the dev server compiled to serve it.
    if (requested.has(path) || path === document.location.pathname) return;

    // The whole page, so it's rendered through, not only compiled.
    void request(path)
        .then(async (response) => {
            // A file rather than a page, such as a photo's original, which a photo in content links
            // to (src/mdx-components.tsx): it loads nothing, so it isn't read any further.
            if (!response.headers.get("Content-Type")?.startsWith("text/html")) {
                await response.body?.cancel();
                return;
            }
            const html = await response.text();
            // Parsing runs none of the page's scripts.
            const page = new DOMParser().parseFromString(html, "text/html");
            const loaded = new Set([...document.querySelectorAll(PAGE_FILES)].map((e) => fileUrl(e, document.baseURI).href));
            for (const element of page.querySelectorAll(PAGE_FILES)) {
                const url = fileUrl(element, document.baseURI);
                if (url.origin !== document.location.origin || !url.pathname.startsWith("/_next/")) continue;
                if (loaded.has(url.href) || requested.has(url.href)) continue;
                // Read through, so it's built whole; then discarded.
                void request(url.href).then((response) => response.arrayBuffer()).catch(() => {});
            }
        })
        .catch(() => {});
}

/**
 * In development, prefetches (devPrefetch) the pages of this site that links and forms in `root`
 * go to, each as it first comes into view, as <Link> and next/form's <Form> do in production.
 */
export function useDevPrefetchLinksInView(root: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        if (process.env.NODE_ENV !== "development") return;
        const element = root.current;
        if (!element) return;
        const { ownerDocument } = element;

        const visibility = new IntersectionObserver((entries) => {
            for (const { isIntersecting, target } of entries) {
                if (!isIntersecting) continue;
                visibility.unobserve(target);
                // A link, or a form's action, both resolved against the page.
                const url = target.localName === "form" ? new URL((target as HTMLFormElement).action) : (target as HTMLAnchorElement);
                if (url.origin === ownerDocument.location.origin) devPrefetch(url.pathname, ownerDocument);
            }
        });
        const observeLinks = () => {
            for (const link of element.querySelectorAll("a[href], form[action]")) visibility.observe(link);
        };
        // Links that mount later, as a page's do on a client navigation.
        const mutations = new MutationObserver(observeLinks);

        observeLinks();
        mutations.observe(element, { childList: true, subtree: true });
        return () => {
            visibility.disconnect();
            mutations.disconnect();
        };
    }, [root]);
}
