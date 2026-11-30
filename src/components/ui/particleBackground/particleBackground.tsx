"use client";

import Particles, {ParticlesProvider} from "@tsparticles/react";
import {loadSlim} from "@tsparticles/slim";
import type {Container, Engine} from "@tsparticles/engine";
import {clsx} from "clsx";
import {type ReactNode, useCallback, useRef} from "react";
import styles from "./particleBackground.module.css";
import {particleOptions} from "./particleOptions";
import {type TileBackdrop, useTileBackdrop} from "../tileTransition/tileTransition";
import {PARTICLES_ATTRIBUTE} from "@/lib/og/markers";

// ParticlesProvider runs this once per application lifetime, and needs the same function on every render
async function initEngine(engine: Engine): Promise<void> {
  await loadSlim(engine);
}

/** Particles behind `children`, which paint over them from a z-index above 0. */
export default function ParticleBackground({children}: Readonly<{ children: ReactNode }>) {
  // The tile transition freezes the particles while it captures the page, and draws their canvas
  // beneath its capture (tileTransition.tsx).
  const backdrop = useRef<TileBackdrop | null>(null);
  useTileBackdrop(backdrop);
  const particlesLoaded = useCallback((container?: Container) => {
    const canvas = container?.canvas.domElement;
    backdrop.current = container && canvas
      ? {canvas, freeze: () => container.pause(), thaw: () => container.play()}
      : null;
  }, []);

  return (
    // The particles fill the box of what they're behind, from its top, for at most 140vh, so their gradient
    // reaches the page's background before that box ends, whatever the viewport's size. They were 140% of the
    // initial containing block's height from below the header, which on a tall viewport ran past the footer,
    // lengthening the page, and never faded out. vh rather than svh or dvh: Takumi 2.22.1, which draws the
    // OpenGraph cards, knows only vh, and vh doesn't change as a phone's toolbars hide, which would resize
    // the canvas.
    <div className="relative">
      {/* Where the particles are, server-rendered, so the OpenGraph cards find it and draw them in it
          (PARTICLES_ATTRIBUTE, src/lib/og/particles.ts): its size, its opacity and the gradient over it. The
          canvas mounts inside it once the engine has loaded, fading in. It clips what's inside it, so nothing of
          the particles' can widen or lengthen the page. Negative z value here breaks rendering of the mt_grid
          effect. */}
      <div
        {...{[PARTICLES_ATTRIBUTE]: ""}}
        className={clsx("absolute inset-0 z-0 max-h-[140vh] overflow-clip opacity-80", styles.opacityGradient)}
      >
        {/* renders its children once the engine has loaded */}
        <ParticlesProvider init={initEngine}>
          <Particles
            id="tsparticles"
            options={particleOptions}
            particlesLoaded={particlesLoaded}
            // The canvas is a block, so no line box adds a descender's height under it.
            className={clsx("size-full [&>canvas]:block", styles.fadeIn)}
          />
        </ParticlesProvider>
      </div>
      {children}
    </div>
  );
}
