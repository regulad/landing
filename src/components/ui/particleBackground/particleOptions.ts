import type { ISourceOptions } from "@tsparticles/engine";

// The particle background's tsParticles options, in a module of their own, outside the client
// component, so that the OpenGraph cards (src/lib/og/particles.ts) run tsParticles with the same
// ones. Particles reloads whenever its options change identity, so they're defined once.
export const particleOptions: ISourceOptions = {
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
