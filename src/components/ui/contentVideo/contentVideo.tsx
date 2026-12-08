"use client";

import { type ComponentProps, useEffect, useRef } from "react";

/** What ContentVideo sets itself, which it isn't given. */
type OwnProps = "autoPlay" | "muted" | "loop" | "playsInline" | "preload" | "poster";

/**
 * A video in content (src/mdx-components.tsx), which plays as a GIF does: muted, looping, inline on a phone, and
 * without controls, so that every browser draws it alike. A click on it opens it whole in a new tab, where the
 * browser's own player has them. It plays only once a script has checked that the visitor doesn't prefer reduced
 * motion, which turns motion off, and it stops or plays again as that preference changes, so it has no `autoplay`,
 * which would play it before the check. Without a script, it shows the frame `preload` loads, its first.
 *
 * `poster`, the URL of the video's poster, its first frame blurred (photoStore.ts), is its background, which shows
 * until a frame is decoded, and which the frame then covers, since the box has the video's own aspect ratio. It isn't
 * the `poster` attribute, which a browser shows over the first frame until the video first plays (the HTML Standard's
 * "show poster flag," which only playing or seeking clears), so it would stay, blurred, for a visitor who prefers
 * reduced motion or has no script.
 */
export function ContentVideo({ poster, style, ...props }: Omit<ComponentProps<"video">, OwnProps> & { poster?: string }) {
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const video = ref.current;
        const reducedMotion = video?.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)");
        if (!video || !reducedMotion) return;
        const follow = () => {
            if (reducedMotion.matches) {
                video.pause();
            } else {
                // A browser may refuse to play it, or a pause may cut the play short; either way the frame it shows stays.
                video.play().catch(() => undefined);
            }
        };
        follow();
        reducedMotion.addEventListener("change", follow);
        return () => reducedMotion.removeEventListener("change", follow);
    }, []);
    const background = poster ? { backgroundImage: `url(${JSON.stringify(poster)})`, backgroundSize: "100% 100%" } : {};
    return <video ref={ref} muted loop playsInline preload="auto" style={{ ...style, ...background }} {...props} />;
}
