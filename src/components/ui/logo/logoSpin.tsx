"use client";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { type CSSProperties, type PointerEvent, useEffect, useRef } from "react";

// The play side's logo, which spins around its vertical axis when the pointer crosses it fast enough
// (Parker, 2026-12-08), as a sign on a post does when it's flicked, and slows to a stop under drag. Once
// it has been still for STILL_MS, it turns back to face the page by the shorter way.
//
// The pointer's speed is measured from its horizontal positions over the last SAMPLE_MS, which include
// the samples a browser coalesces into one `pointermove` (`getCoalescedEvents`, which Safari took last,
// in 18.2) where it has them, and the position it leaves from (`pointerleave`): crossing a logo 39 px
// wide at a flick's speed takes about 20 ms, which is a frame or two of events. Moving the pointer to the
// right spins the logo's front to the right, as it would a drum's.
//
// The spin takes the pointer's speed, times DEGREES_PER_PIXEL, as a spinner brushed by a finger is
// spun as fast as the finger moves and no faster: a pass slower than the spin leaves it as it is, and
// a pass the other way reverses it. Its drag is framer-motion's `inertia`, which the work side's
// loading bar brings in: a speed that falls exponentially, to 1/e of itself every DRAG_SECONDS, ending
// once less than its `restDelta`, half a degree, is left to turn.
//
// The box the logo is laid out in takes the pointer's events, and the span inside it turns: a turned
// box is hit only where it's drawn, so edge on, the logo itself would be all but impossible to hit.
// It's seen from PERSPECTIVE logo heights away, so that its near edge is drawn larger than its far one,
// which shows which way it's turning: without perspective, a turn either way squashes it alike. At rest
// its transform is `none`, so the server's HTML, which the OpenGraph cards draw, is the logo as before.
//
// A visitor who prefers reduced motion gets no spin, and nor does a touch, which has no hover: a
// pointer that moves over the logo while touching the screen is scrolling or tapping the link.

/** The pointer's least horizontal speed over the logo that spins it, in CSS pixels a second. Parker tunes it by eye. */
const MIN_SPEED = 1000;

/** How fast the pointer spins the logo: degrees a second for each CSS pixel a second it moves at. Parker tunes it by eye. */
const DEGREES_PER_PIXEL = 0.75;

/** The drag: the time, in seconds, in which the spin slows to 1/e, about 37%, of its speed. Parker tunes it by eye. */
const DRAG_SECONDS = 0.5;

/** How long the logo stays still, in milliseconds, before it turns back to face the page (Parker, 2026-12-08). */
const STILL_MS = 2200;

/** How long the turn back takes, in seconds. Parker tunes it by eye. */
const RETURN_SECONDS = 0.5;

/** The turn back's easing. Parker tunes it by eye. */
const RETURN_EASING = "easeInOut";

/** How far away the logo is seen from, in its own heights. Parker tunes it by eye. */
const PERSPECTIVE = 4;

/** How far back the pointer's speed is measured over, in milliseconds. */
const SAMPLE_MS = 50;

/** A horizontal position of the pointer, in CSS pixels, at `t`, an event's `timeStamp`. */
type Sample = { x: number; t: number };

/**
 * The logo's `markup`, in a box of `className` and `style`, which spins when the pointer crosses it fast
 * enough. `height` is the logo's, in em.
 */
export function LogoSpin({
    className,
    style,
    height,
    markup,
}: Readonly<{ className: string; style: CSSProperties; height: number; markup: string }>) {
    // How far the logo has turned, in degrees, from facing the page.
    const angle = useMotionValue(0);
    const transform = useTransform(angle, (degrees) =>
        degrees % 360 === 0 ? "none" : `perspective(${PERSPECTIVE * height}em) rotateY(${degrees}deg)`,
    );
    // The pointer's positions over the logo, the oldest first, none older than SAMPLE_MS before the newest.
    const samples = useRef<Sample[]>([]);
    // The wait, once the spin has stopped, before the logo turns back.
    const still = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(
        () => () => {
            clearTimeout(still.current);
            angle.stop();
        },
        [angle],
    );

    /** Spins the logo at the pointer's `speed`, in CSS pixels a second, rightward positive, if it's fast enough. */
    const flick = (speed: number, element: Element) => {
        if (Math.abs(speed) < MIN_SPEED) return;
        if (element.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const velocity = speed * DEGREES_PER_PIXEL;
        const spinning = angle.getVelocity();
        if (Math.sign(spinning) === Math.sign(velocity) && Math.abs(spinning) >= Math.abs(velocity)) return;
        clearTimeout(still.current);
        // Where the drag stops it, which `inertia` works out for itself from `velocity`, but which has to be
        // given: framer-motion 14.14.0 skips an animation to the value it's at, whatever its velocity,
        // unless its type is "spring" (`canAnimate` in motion-dom's can-animate.mjs).
        animate(angle, angle.get() + velocity * DRAG_SECONDS, {
            type: "inertia",
            velocity,
            // `inertia` goes `power` times `velocity` in all, with e^(-t / timeConstant) of it left at t ms,
            // so it starts at `power` * 1000 / `timeConstant` times `velocity`, which these make 1.
            power: DRAG_SECONDS,
            timeConstant: DRAG_SECONDS * 1000,
            onComplete: () => {
                still.current = setTimeout(() => {
                    animate(angle, Math.round(angle.get() / 360) * 360, {
                        duration: RETURN_SECONDS,
                        ease: RETURN_EASING,
                        onComplete: () => angle.jump(0),
                    });
                }, STILL_MS);
            },
        });
    };

    /** Takes the pointer's positions from `event`, and spins the logo if they're moving fast enough. */
    const sample = (event: PointerEvent<HTMLSpanElement>) => {
        if (event.pointerType === "touch") return;
        const native = event.nativeEvent;
        // Empty for an event that isn't a `pointermove`, or that a script dispatched.
        const coalesced = "getCoalescedEvents" in native ? native.getCoalescedEvents() : [];
        const list = samples.current;
        for (const { clientX, timeStamp } of coalesced.length > 0 ? coalesced : [native]) {
            list.push({ x: clientX, t: timeStamp });
        }
        const newest = list[list.length - 1];
        while (newest.t - list[0].t > SAMPLE_MS) list.shift();
        const oldest = list[0];
        if (newest.t > oldest.t) flick(((newest.x - oldest.x) / (newest.t - oldest.t)) * 1000, event.currentTarget);
    };

    return (
        <span
            aria-hidden="true"
            className={className}
            style={style}
            onPointerMove={sample}
            onPointerLeave={(event) => {
                sample(event);
                samples.current = [];
            }}
        >
            {/* The SVG from Parker's own repository (logo.tsx), which turns inside the box. */}
            <motion.span className="block size-full" style={{ transform }} dangerouslySetInnerHTML={{ __html: markup }} />
        </span>
    );
}
