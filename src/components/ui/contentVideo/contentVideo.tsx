"use client";

import { type ComponentProps, useEffect, useRef } from "react";
import { OMIT_ATTRIBUTE } from "@/lib/og/markers";
import styles from "./contentVideo.module.css";

/** What ContentVideo sets itself, which it isn't given. */
type OwnProps = "src" | "autoPlay" | "muted" | "loop" | "playsInline" | "preload" | "poster";

/**
 * A video in content (src/mdx-components.tsx), which plays as a GIF does: muted, looping, inline on a phone, and
 * without controls, so that every browser draws it alike. A click on it opens it whole in a new tab, where the
 * browser's own player has them.
 *
 * It's downloaded whole, with `fetch`, and played from memory, so that it never stalls partway: a video here is there to
 * be compared frame by frame, and streamed, it stalled where the connection was slower than its bitrate (Parker). So the
 * video has no `src` until the download is done, and shows its poster till then. A download that fails leaves the
 * poster, rather than streaming. A browser that can't play it from memory is given its own URL, once it's downloaded.
 * The fetch is at low priority, so that the page's images and the next page's prefetches go ahead of it.
 *
 * Until the first frame, a bar over the video's middle shows how much of the file has arrived, of the size its
 * `Content-Length` gives (Parker); a response without one shows none. The link around the video is its containing
 * block (src/mdx-components.tsx). The OpenGraph images leave it out (OMIT_ATTRIBUTE), and without a script it stays
 * hidden.
 *
 * It plays only once the script has checked that the visitor doesn't prefer reduced motion, which turns motion off, and
 * it stops or plays again as that preference changes, so it has no `autoplay`, which would play it before the check.
 * Without a script, the video in its `<noscript>` takes its place, and shows the frame `preload` loads, its first.
 *
 * `poster`, the URL of the video's poster, its first frame blurred (photoStore.ts), is its background, which shows
 * until a frame is decoded, and which the frame then covers, since the box has the video's own aspect ratio. It isn't
 * the `poster` attribute, which a browser shows over the first frame until the video first plays (the HTML Standard's
 * "show poster flag," which only playing or seeking clears), so it would stay, blurred, for a visitor who prefers
 * reduced motion.
 */
export function ContentVideo({
    src,
    poster,
    style,
    className = "",
    ...props
}: Omit<ComponentProps<"video">, OwnProps> & { src: string; poster?: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    const barRef = useRef<HTMLProgressElement>(null);
    useEffect(() => {
        const video = ref.current;
        const bar = barRef.current;
        const reducedMotion = video?.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)");
        if (!video || !bar || !reducedMotion) return;
        const follow = () => {
            if (reducedMotion.matches) {
                video.pause();
            } else {
                // A browser may refuse to play it, or a pause may cut the play short; either way the frame it shows stays.
                video.play().catch(() => undefined);
            }
        };
        const abort = new AbortController();
        let loaded: string | undefined;
        fetch(src, { priority: "low", signal: abort.signal })
            .then((response) => {
                if (!response.ok || !response.body) throw new Error(`${src}: HTTP ${response.status}`);
                const total = Number(response.headers.get("Content-Length"));
                if (total > 0) {
                    bar.max = total;
                    bar.value = 0;
                    bar.hidden = false;
                }
                let received = 0;
                const counted = response.body.pipeThrough(
                    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
                        transform(chunk, controller) {
                            received += chunk.byteLength;
                            bar.value = received;
                            controller.enqueue(chunk);
                        },
                    }),
                );
                return new Response(counted, { headers: response.headers }).blob();
            })
            .then((blob) => {
                if (abort.signal.aborted) return;
                loaded = URL.createObjectURL(blob);
                // The bar goes as the blur does, at the first frame.
                video.addEventListener(
                    "loadeddata",
                    () => {
                        bar.hidden = true;
                    },
                    { once: true, signal: abort.signal },
                );
                // WebKit has failed to play media from a blob URL that plays from its own (WebKit bug 245428). The
                // file is downloaded by now, so its own URL has it from the browser's cache, rather than the video
                // staying blurred for good.
                video.addEventListener(
                    "error",
                    () => {
                        video.src = src;
                        follow();
                    },
                    { once: true, signal: abort.signal },
                );
                video.src = loaded;
                follow();
                reducedMotion.addEventListener("change", follow);
            })
            // Leaving the page aborts it. One that fails otherwise leaves the poster, and the link still opens the video.
            .catch(() => {
                bar.hidden = true;
            });
        return () => {
            abort.abort();
            bar.hidden = true;
            reducedMotion.removeEventListener("change", follow);
            if (loaded) URL.revokeObjectURL(loaded);
        };
    }, [src]);
    const background = poster ? { backgroundImage: `url(${JSON.stringify(poster)})`, backgroundSize: "100% 100%" } : {};
    /** What the video and its stand-in without a script share. */
    const shared = { muted: true, playsInline: true, preload: "auto", style: { ...style, ...background }, ...props };
    return (
        <>
            <video ref={ref} loop className={`${className} noscript:hidden`} {...shared} />
            <progress ref={barRef} hidden aria-label="Loading video" className={styles.bar} {...{ [OMIT_ATTRIBUTE]: "" }} />
            <noscript>
                <video src={src} className={className} {...shared} />
            </noscript>
        </>
    );
}
