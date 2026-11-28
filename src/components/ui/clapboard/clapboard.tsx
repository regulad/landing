"use client";

import "./clapboard.css"
import { cn } from "@/lib/utils"
import { League_Spartan } from "next/font/google"
import { PauseIcon, PlayIcon } from "@radix-ui/react-icons"
import { useState } from "react"

const leagueSpartan = League_Spartan({
    subsets: ["latin"],
});

// The clapboard lifts while the pointer is over it. A click sets it down, inert, for the transition
// it starts, and it lifts again only when the pointer moves once that transition is over (`busy`).
// It also mounts inert, so the clapboard the new page mounts beneath a still pointer stays down too.
export function Clapboard({ doTransition, onIntent, playing, busy }: Readonly<{ doTransition: () => void, onIntent?: () => void, playing: boolean, busy: () => boolean }>) {
    const [inert, setInert] = useState(true);

    return (
        <div
            className={cn(
                "z-50 fixed bottom-5 left-5 bg-gray-800 w-28 h-20 text-white border-l-4 border-r-4 border-b-4 border-gray-900 immune opacity-30 grid grid-cols-1 content-center justify-items-center gap-1 pt-4 transition-all duration-100 rounded-sm text-3xl cursor-pointer",
                !inert && "hover:bottom-7 hover:-rotate-6 hover:opacity-100",
                leagueSpartan.className,
            )}
            onClick={() => {
                setInert(true);
                doTransition();
            }}
            onPointerMove={() => {
                if (inert && !busy()) setInert(false);
            }}
            onPointerEnter={onIntent}
            onPointerDown={onIntent}
        >
            <div className="w-32 h-5 -top-2 bg-gray-800 absolute z-50 rounded-[2px] overflow-hidden">
                <div className="seg-stripes-top" />
                <div className="seg-stripes-bottom" />
            </div>
            <PlayIcon className={
                cn("stroke-white stroke-[4.5] size-5", playing && "opacity-0 aria-hidden")
            } />
            {
                playing ?
                <PauseIcon className="absolute stroke-white top-3 size-8" /> : null
            }
            <div>
                {playing ? "Work" : "Play"}
            </div>
        </div>
    )
}
