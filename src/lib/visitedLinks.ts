"use client";

// The pages of this site the visitor has viewed, by path, as the site itself keeps them in
// localStorage. A link to one of them gets `data-visited`, which classic.css styles as it styles
// `:visited`. It supplements the browser's `:visited` rather than replacing it: browsers hide
// `:visited` from scripts, so that pages can't read their visitors' history (getComputedStyle
// reports every link as unvisited), and the tile transition's capture, which snapdom builds from
// computed styles, can only draw a visited link it can see through `data-visited`. Links to other
// sites are never recorded or marked; whether they're visited is the browser's alone.

import { usePathname } from "next/navigation";
import { useEffect, type RefObject } from "react";

const STORAGE_KEY = "visited-links";

function load(): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return new Set(Array.isArray(stored) ? stored.filter((entry): entry is string => typeof entry === "string") : []);
  } catch {
    // Storage can be blocked or unavailable, as in some private windows, and then nothing is visited.
    return new Set();
  }
}

function record(path: string): void {
  const visited = load();
  if (visited.has(path)) return;
  visited.add(path);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...visited]));
  } catch {
    // Without storage the visit isn't remembered.
  }
}

/**
 * Marks an island in the page whose links its own useVisitedLinks marks, rather than the page's: one inside a
 * Suspense boundary, such as /play/blog's entries (BlogList), which React hydrates after the page around it, so that
 * marking its links when the page's effects run would give them an attribute React's hydration doesn't expect.
 */
export const VISITED_ISLAND_ATTRIBUTE = "data-visited-island";

/**
 * Gives each link in `root` to a page of this site the visitor has viewed `data-visited`, and takes it from every
 * other link, but for those in an island inside `root`, which its own useVisitedLinks marks.
 */
function mark(root: HTMLElement): void {
  const visited = load();
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const island = link.closest(`[${VISITED_ISLAND_ATTRIBUTE}]`);
    if (island && island !== root && root.contains(island)) continue;
    link.toggleAttribute("data-visited", link.origin === location.origin && visited.has(link.pathname));
  }
}

/**
 * Records the page in view, and marks the links in `root` to pages of this site the visitor has
 * viewed, as they appear and whenever another tab records a visit.
 */
export function useVisitedLinks(root: RefObject<HTMLElement | null>): void {
  const pathname = usePathname();

  useEffect(() => {
    record(pathname);
    if (root.current) mark(root.current);
  }, [root, pathname]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;

    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) mark(element);
    };
    // Links mounting, or changing where they go. Marking only sets data-visited, which this
    // doesn't watch.
    const observer = new MutationObserver(() => mark(element));

    addEventListener("storage", onStorage);
    observer.observe(element, { childList: true, subtree: true, attributeFilter: ["href"] });
    mark(element);
    return () => {
      removeEventListener("storage", onStorage);
      observer.disconnect();
    };
  }, [root]);
}
