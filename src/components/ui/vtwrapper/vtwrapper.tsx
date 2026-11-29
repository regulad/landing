"use client";

import React, { ViewTransition, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { devPrefetch, useDevPrefetchLinksInView } from "@/lib/devPrefetch";
import { useVisitedLinks } from "@/lib/visitedLinks";
import { Clapboard } from "../clapboard/clapboard";
import { TILE_TRANSITION_TYPE, useTileTransition, useTileTransitionBusy } from "../tileTransition/tileTransition";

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
    const busy = useTileTransitionBusy();
    const page = useRef<HTMLDivElement>(null);
    useVisitedLinks(page);
    // From the start, the clapboard shows the side it's going to, as the new page's clapboard will.
    const [leaving, setLeaving] = useState(false);

    // The clapboard isn't a <Link>, so nothing else prefetches where it goes. Under next dev,
    // router.prefetch() does nothing, so devPrefetch stands in for it, and for <Link>'s own.
    useEffect(() => {
        if (!destination) return;
        router.prefetch(destination);
        if (page.current) devPrefetch(destination, page.current.ownerDocument);
    }, [router, destination]);
    useDevPrefetchLinksInView(page);

    // The transition starts this clapboard's transition, on its click or when one queued during the
    // last transition is due.
    useEffect(() => {
        if (!destination) return;
        return tiles.registerClapboard(() => {
            if (!page.current) return;
            setLeaving(true);
            // This clapboard is still mounted afterwards only if the transition was aborted before it
            // navigated, and then it's back on this side.
            void tiles.navigate(destination, page.current).then(() => setLeaving(false));
        });
    }, [tiles, destination]);

    return (
        <>
            {destination && (
                <Clapboard
                    playing={leaving ? !classic : classic}
                    busy={busy}
                    onIntent={tiles.prepare}
                    doTransition={tiles.click}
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
