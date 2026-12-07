"use client";

import "./clapboard.css"
import { cn } from "@/lib/utils"
import { OMIT_ATTRIBUTE } from "@/lib/og/markers"
import { League_Spartan } from "next/font/google"
import { PAUSE, PLAY } from "./glyphs"

const leagueSpartan = League_Spartan({
    subsets: ["latin"],
});

// The clapboard lifts while the pointer is over it, except while it rests (`busy`,
// tileTransition.tsx): it sets down at the click, and lifts again once the transition accepts
// another click at once, if the pointer is still there, as the new page's clapboard does if the
// pointer is over it.
export function Clapboard({ doTransition, onIntent, playing, busy }: Readonly<{ doTransition: () => void, onIntent?: () => void, playing: boolean, busy: boolean }>) {
    const glyph = playing ? PAUSE : PLAY;

    return (
        <div
            className={cn(
                "z-50 fixed bottom-5 left-5 bg-gray-800 w-28 h-20 text-white border-l-4 border-r-4 border-b-4 border-gray-900 immune opacity-30 grid grid-cols-1 content-center justify-items-center gap-1 pt-4.5 transition-all duration-100 rounded-sm text-3xl cursor-[var(--xp-cursor-pointer,pointer)]",
                !busy && "hover:bottom-7 hover:-rotate-6 hover:opacity-100",
                leagueSpartan.className,
            )}
            onClick={doTransition}
            onPointerEnter={onIntent}
            onPointerDown={onIntent}
            // Page chrome, left out of the OpenGraph cards' pages, and of the search index, which takes a
            // page's own text (src/lib/searchAdapter.ts).
            {...{ [OMIT_ATTRIBUTE]: "" }}
            data-pagefind-ignore
        >
            <div className="w-32 h-5 -top-2 bg-gray-800 absolute z-50 rounded-[2px] overflow-hidden">
                <div className="seg-stripes-top" />
                <div className="seg-stripes-bottom" />
            </div>
            <div className="size-4.5 overflow-clip flex justify-center align-center p-0">
                <svg viewBox={glyph.viewBox} aria-hidden="true" className="block size-full fill-current">
                    <path d={glyph.d} />
                </svg>
            </div>
            <div className="p-0">
                {playing ? "Work" : "Play"}
            </div>
        </div>
    )
}
