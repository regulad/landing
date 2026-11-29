"use client";

import Particles, {ParticlesProvider} from "@tsparticles/react";
import {loadSlim} from "@tsparticles/slim";
import type {Container, Engine} from "@tsparticles/engine";
import {clsx} from "clsx";
import {useCallback, useRef} from "react";
import styles from "./particleBackground.module.css";
import {particleOptions} from "./particleOptions";
import {type TileBackdrop, useTileBackdrop} from "../tileTransition/tileTransition";
import {PARTICLES_ATTRIBUTE} from "@/lib/og/markers";

// ParticlesProvider runs this once per application lifetime, and needs the same function on every render
async function initEngine(engine: Engine): Promise<void> {
  await loadSlim(engine);
}

export default function ParticleBackground() {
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
    // negative z value here breaks rendering of the mt_grid effect
    // w-full of the initial containing block, the viewport less its scrollbar: w-screen (100vw) counts the
    // scrollbar, so it overflowed the page sideways whenever the page scrolled.
    <div className="absolute z-0 w-full h-full">
      {/* Where the particles are, server-rendered, so the OpenGraph cards find it and draw them in it
          (PARTICLES_ATTRIBUTE, src/lib/og/particles.ts): its size, its opacity and the gradient over it. The
          canvas mounts inside it once the engine has loaded, fading in. */}
      <div {...{[PARTICLES_ATTRIBUTE]: ""}} className={clsx("opacity-80 w-full h-[140%]", styles.opacityGradient)}>
        {/* renders its children once the engine has loaded */}
        <ParticlesProvider init={initEngine}>
          <Particles
            id="tsparticles"
            options={particleOptions}
            particlesLoaded={particlesLoaded}
            className={clsx("w-full h-full", styles.fadeIn)}
          />
        </ParticlesProvider>
      </div>
    </div>
  );
}
