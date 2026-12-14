"use client";

import { sendGAEvent } from "@next/third-parties/google";
import { useEffect } from "react";

/**
 * Google Analytics' event for a blog entry that's been read, with its `slug`, which regulad/homelab's tofu/ga4 marks a
 * key event of the landing property, and whose `slug` it registers as a custom dimension.
 */
export const READ_EVENT = "read_blog_post";

/** How fast a visitor is taken to read, in words a minute, which sets how long an entry takes to read (Parker). */
export const WORDS_PER_MINUTE = 200;

/** The longest an entry is taken to read, however many words it has, in milliseconds: 5 minutes (Parker). */
export const MAX_READING_MS = 5 * 60_000;

/**
 * Sends READ_EVENT for the blog entry whose path under content/ is `slug`, such as `blog/dl30rock`, once the visitor
 * has had it open for as long as its body's `words` take to read at WORDS_PER_MINUTE, or for MAX_READING_MS if
 * that's sooner (Parker), and draws nothing. The
 * time counts only while the page is visible, by the Page Visibility API, so an entry left in a tab in the background,
 * or behind another window that covers it wholly, isn't read meanwhile; the reading time is spent on it in
 * however many stretches. It's sent once for each time the entry is shown: a navigation to another entry starts the
 * count afresh, and one away from it stops it. Without a script, nothing is sent.
 *
 * `sendGAEvent` (@next/third-parties 16.4.6) pushes its arguments to the data layer that the root layout's
 * `GoogleAnalytics` set up, as gtag() does, so it's `gtag("event", READ_EVENT, { slug })`.
 */
export function BlogReadEvent({ slug, words }: Readonly<{ slug: string; words: number }>) {
    useEffect(() => {
        const readingMs = Math.min((words / WORDS_PER_MINUTE) * 60_000, MAX_READING_MS);
        /** How long the entry has been visible before the stretch it's visible in now. */
        let visibleMs = 0;
        /** When the stretch it's visible in now started (performance.now()), or undefined while it's hidden. */
        let since: number | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const pause = () => {
            clearTimeout(timer);
            if (since === undefined) return;
            visibleMs += performance.now() - since;
            since = undefined;
        };
        // The document's visibility, which a component that draws nothing has no element to reach it through.
        const follow = () => {
            if (document.visibilityState !== "visible") {
                pause();
            } else if (since === undefined) {
                since = performance.now();
                timer = setTimeout(read, readingMs - visibleMs);
            }
        };
        const stop = () => {
            pause();
            document.removeEventListener("visibilitychange", follow);
        };
        const read = () => {
            stop();
            sendGAEvent("event", READ_EVENT, { slug });
        };
        follow();
        document.addEventListener("visibilitychange", follow);
        return stop;
    }, [slug, words]);
    return null;
}
