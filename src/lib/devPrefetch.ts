"use client";

// `next dev` prefetches nothing. Next.js's router turns off both router.prefetch() and <Link>'s
// prefetching of links in view in development, since a prefetch makes the dev server compile the
// page (createPrefetchURL in next/dist/client/components/app-router-utils.js, and
// onLinkVisibilityChanged in links.js, in Next.js 16.4.6), and no option turns them back on. So in
// development a navigation waits on that compile, which a production build never does, and the tile
// transition holds its capture over the page meanwhile. In development only, this requests the
// pages production would prefetch, so that the dev server compiles and renders them ahead: the
// clapboard's destination, and this site's pages that links in view point to. Every export is a
// no-op unless process.env.NODE_ENV is "development", and a production build drops the rest.

import { useEffect, type RefObject } from "react";

/** Paths already requested, each once per page load. */
const requested = new Set<string>();

/** In development, has the dev server compile and render `path`, as production would prefetch it. */
export function devPrefetch(path: string): void {
    // The page in view, the dev server compiled to serve it.
    if (process.env.NODE_ENV !== "development" || requested.has(path) || path === location.pathname) return;
    requested.add(path);
    // The whole response, so the page is rendered through, not only compiled; it's discarded.
    void fetch(path, { priority: "low" })
        .then((response) => response.arrayBuffer())
        .catch(() => requested.delete(path));
}

/**
 * In development, prefetches (devPrefetch) the pages of this site that links in `root` point to,
 * each as it first comes into view, as <Link> does in production.
 */
export function useDevPrefetchLinksInView(root: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        if (process.env.NODE_ENV !== "development") return;
        const element = root.current;
        if (!element) return;

        const visibility = new IntersectionObserver((entries) => {
            for (const { isIntersecting, target } of entries) {
                if (!isIntersecting) continue;
                visibility.unobserve(target);
                const link = target as HTMLAnchorElement;
                if (link.origin === location.origin) devPrefetch(link.pathname);
            }
        });
        const observeLinks = () => {
            for (const link of element.querySelectorAll<HTMLAnchorElement>("a[href]")) visibility.observe(link);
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
