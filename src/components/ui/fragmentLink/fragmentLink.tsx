"use client";

import { animate } from "framer-motion";
import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";

// A link to a fragment of the page it's on (`#pain-points`), as a table of contents has (remark-toc,
// next.config.ts), which a click scrolls to in a fast animation rather than a jump (Parker,
// 2026-12-06). The browser's own smooth scrolling (`scroll-behavior: smooth`) takes as long as each
// browser chooses, and the site looks the same in every browser (AGENTS.md's goals), so it's
// animated here, by framer-motion, which the work side's loading bar already brings in, for
// SCROLL_SECONDS in all of them. It still navigates through Next.js's <Link>, so the address takes
// the fragment, but with `scroll={false}`, or Next.js would jump there itself first. A visitor who
// prefers reduced motion gets the jump, and a scroll ends the modem load (modemLoad.tsx), so a page
// still loading snaps in before the heading is reached.

/** How long the scroll takes, in seconds, as framer-motion counts. Parker tunes it by eye. */
const SCROLL_SECONDS = 0.3;

/** The scroll under way, if any, which a click on another fragment link stops for its own. */
let scrolling: { stop(): void } | undefined;

/** A link to `href`, a fragment of the page it's on, that scrolls to it in an animation. */
export function FragmentLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
    const scroll = (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        // A click that opens the link elsewhere, such as in a new tab, is the browser's.
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const document = event.currentTarget.ownerDocument;
        const viewport = document.scrollingElement;
        const target = document.getElementById(decodeURIComponent(href.slice(1)));
        if (!viewport || !target) return;
        const top = Math.min(viewport.scrollTop + target.getBoundingClientRect().top, viewport.scrollHeight - viewport.clientHeight);
        scrolling?.stop();
        scrolling = undefined;
        if (document.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            viewport.scrollTop = top;
            return;
        }
        scrolling = animate(viewport.scrollTop, top, {
            duration: SCROLL_SECONDS,
            ease: "easeInOut",
            onUpdate: (y) => {
                viewport.scrollTop = y;
            },
        });
    };
    return <Link {...props} href={href} scroll={false} onClick={scroll} />;
}
