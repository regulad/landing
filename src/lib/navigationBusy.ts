// Every navigation shows the busy cursor until it's over, not only the clapboard's tile transition
// (BUSY_CURSOR in tileTransition.tsx). Next.js tells instrumentation-client.ts when a navigation
// starts (onRouterTransitionStart), which marks <html> with the path it's headed for. Next.js has no
// hook for its end, so the tile transition's provider, which sees each path commit, clears the
// mark once that path has, after the view transition showing it (the work side crossfades).
//
// A navigation to the page already in view changes no path, so nothing would clear a mark for it.
// It clears the mark instead: as the latest navigation, it supersedes any other still under way.
// That covers the back and forward buttons too, which have changed the address by the time
// Next.js starts on them.

/** Set on <html> to the path a navigation is headed for, until it has arrived. */
export const NAVIGATING_ATTRIBUTE = "data-navigating";

/** Marks <html> as navigating to `url`, as a navigation starts (onRouterTransitionStart). */
export function markNavigationStart(url: string, document: Document): void {
    const root = document.documentElement;
    const { pathname } = new URL(url, document.baseURI);
    if (pathname === document.location.pathname) root.removeAttribute(NAVIGATING_ATTRIBUTE);
    else root.setAttribute(NAVIGATING_ATTRIBUTE, pathname);
}

/** Clears the mark once `pathname`, the path that has committed, is the one marked, after its view transition. */
export function markNavigationEnd(pathname: string, document: Document): void {
    const root = document.documentElement;
    if (root.getAttribute(NAVIGATING_ATTRIBUTE) !== pathname) return;
    const clear = () => {
        // Unless another navigation has marked its own path since
        if (root.getAttribute(NAVIGATING_ATTRIBUTE) === pathname) root.removeAttribute(NAVIGATING_ATTRIBUTE);
    };
    const viewTransition = document.activeViewTransition;
    if (viewTransition) viewTransition.finished.then(clear, clear);
    else clear();
}
