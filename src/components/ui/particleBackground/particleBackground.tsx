"use client";

import Particles, {ParticlesProvider} from "@tsparticles/react";
import {loadSlim} from "@tsparticles/slim";
import type {Container, Engine, ISourceOptions} from "@tsparticles/engine";
import {clsx} from "clsx";
import {useCallback, useRef} from "react";
import styles from "./particleBackground.module.css";
import {type TileBackdrop, useTileBackdrop} from "../tileTransition/tileTransition";

// ParticlesProvider runs this once per application lifetime, and needs the same function on every render
async function initEngine(engine: Engine): Promise<void> {
  await loadSlim(engine);
}

// Particles reloads whenever its options change identity, so they're defined once
const options: ISourceOptions = {
  fullScreen: {
    enable: false,
    zIndex: -1,
  },
  background: {
    color: {
      value: "#ffffff",
    },
    opacity: 0,
  },
  fpsLimit: 240,
  interactivity: {
    events: {
      onClick: {
        enable: true,
        mode: "push",
      },
      onHover: {
        enable: true,
        mode: "repulse",
      },
    },
    modes: {
      push: {
        quantity: 4,
      },
      repulse: {
        distance: 100,
        duration: 4,
      },
    },
  },
  particles: {
    paint: {
      color: {
        value: "#3C8CC6",
      },
    },
    links: {
      color: "#808080",
      distance: 40,
      enable: true,
      opacity: 0.5,
      width: 1,
    },
    move: {
      direction: "none",
      enable: true,
      outModes: {
        default: "bounce",
      },
      random: false,
      speed: 1,
      straight: false,
    },
    number: {
      density: {
        enable: true,
      },
      value: 200,
    },
    opacity: {
      value: 0.7,
    },
    shape: {
      type: "circle",
    },
    size: {
      value: {min: 2, max: 4},
    },
  },
  detectRetina: true,
};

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
    // renders its children once the engine has loaded
    <ParticlesProvider init={initEngine}>
      {/* negative z value here breaks rendering of the mt_grid effect */}
      {/* w-full of the initial containing block, the viewport less its scrollbar: w-screen (100vw) counts the
          scrollbar, so it overflowed the page sideways whenever the page scrolled. */}
      <div className={clsx("absolute z-0 w-full h-full", styles.fadeIn)}>
        <Particles
          id="tsparticles"
          options={options}
          particlesLoaded={particlesLoaded}
          className={clsx("opacity-80 w-full h-[140%]", styles.opacityGradient)}
        />
      </div>
    </ParticlesProvider>
  );
}
