"use client";

import React, { ViewTransition, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useVisitedLinks } from "@/lib/visitedLinks";
import { Clapboard } from "../clapboard/clapboard";
import { TILE_TRANSITION_TYPE, useTileTransition, useTileTransitionRunning } from "../tileTransition/tileTransition";

// The pages the clapboard switches between, each a work-side page and its play-side counterpart.
// On any other page it hides.
const PAIRS: readonly (readonly [work: string, play: string])[] = [
    ["/", "/play"],
    ["/contact", "/connect"],
];

/** Each paired page's counterpart on the other side. */
const COUNTERPARTS = new Map(PAIRS.flatMap(([work, play]) => [[work, play], [play, work]] as const));

export function VTClapboardWrapper({ children, classic = false }: Readonly<{ children: React.ReactNode, classic?: boolean }>) {
    const router = useRouter();
    const destination = COUNTERPARTS.get(usePathname());
    const tiles = useTileTransition();
    const transitioning = useTileTransitionRunning();
    const page = useRef<HTMLDivElement>(null);
    useVisitedLinks(page);
    // From the click, the clapboard shows the side it's going to, as the new page's clapboard will.
    const [leaving, setLeaving] = useState(false);

    // The clapboard isn't a <Link>, so nothing else prefetches where it goes.
    useEffect(() => {
        if (destination) router.prefetch(destination);
    }, [router, destination]);

    return (
        <>
            {destination && (
                <Clapboard
                    playing={leaving ? !classic : classic}
                    busy={transitioning}
                    onIntent={tiles.prepare}
                    doTransition={() => {
                        if (!page.current || tiles.isRunning()) return;
                        setLeaving(true);
                        // This clapboard is still mounted afterwards only if the transition was aborted
                        // before it navigated, and then it's back on this side.
                        void tiles.navigate(destination, page.current).then(() => setLeaving(false));
                    }}
                />
            )}
            <ViewTransition
                name="main"
                // The tile transition draws itself (tileTransition.tsx), so it sits that type out.
                // Other navigations crossfade on the modern side and cut on the classic side.
                default={{ [TILE_TRANSITION_TYPE]: "none", default: classic ? "none" : "auto" }}
            >
                <div ref={page}>
                    {children}
                </div>
            </ViewTransition>
        </>
    );
}
