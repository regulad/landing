import { join } from "node:path";
import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  // Off, so next dev doesn't add its generic agent instructions to
  // AGENTS.md, which holds only this project's own notes.
  agentRules: false,

  // Hostnames besides localhost that may use `next dev`'s own endpoints (HMR and the like), which
  // Next.js blocks for other origins: ALLOWED_DEV_ORIGINS, comma-separated, such as the tailnet
  // name `tailscale serve` puts in front of the dev server. Read from the environment so that no
  // machine's name is written here.
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGINS?.split(","),

  // Loaded by Node.js, not bundled: the OpenGraph cards' (src/lib/og/) takumi-js and @napi-rs/canvas, which load native
  // addons (@takumi-rs/core, and @napi-rs/canvas's package for the platform) that neither bundler can put in a chunk.
  // The cards' jsdom is on Next.js's own list of such packages (next/dist/lib/server-external-packages.jsonc), which
  // this adds to.
  serverExternalPackages: ["takumi-js", "@napi-rs/canvas"],

  // A file the cards read at run time rather than import, which tracing doesn't find by itself:
  // tsParticles' browser bundle, which src/lib/og/particles.ts runs in jsdom. For every route ("/*",
  // as Next.js's docs give it), since the cards' routes sit in route groups, and it's 166 KB.
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@tsparticles/slim/tsparticles.slim.bundle.min.js"],
  },

  // Placeholders, until the site has a gallery and a portfolio of its own: Parker's Instagram and GitHub, as in
  // socials (src/constants.ts). Temporary, so browsers and search engines don't keep them once they're replaced.
  redirects: async () => [
    { source: "/gallery", destination: "https://www.instagram.com/anirregularlad", permanent: false },
    { source: "/portfolio", destination: "https://github.com/regulad", permanent: false },
  ],
};

// Compiles the MDX in content/ (src/lib/content.ts), under webpack and Turbopack alike. A Markdown image's path becomes an
// import of the file (rehype-mdx-import-media), which src/mdx-components.tsx draws with next/image. The path is imported
// as written (`resolve: false`), so content names a photo in the store (src/lib/photoStore.ts) by the `@/` alias,
// `@/assets/3f/3f….jpg`, rather than the plugin putting `./` before it. Before that, src/lib/rehypePhotoStore.ts marks
// each photo with its hash, which its tooltip is found by. After it, src/lib/rehypeMermaid.ts draws each Mermaid block
// as a picture, a data URL that rehype-mdx-import-media would otherwise make an import, and then
// src/lib/rehypeHighlight.ts highlights the other code blocks as GitHub does. Plugins are named by string, since
// Turbopack can't take a function from JavaScript (Next.js's MDX guide), and a local one by its absolute path, since
// @next/mdx resolves a name from the folder of the file it's compiling.
const withMDX = createMDX({
  options: {
    rehypePlugins: [
      join(process.cwd(), "src", "lib", "rehypePhotoStore.ts"),
      ["rehype-mdx-import-media", { resolve: false }],
      join(process.cwd(), "src", "lib", "rehypeMermaid.ts"),
      join(process.cwd(), "src", "lib", "rehypeHighlight.ts"),
    ],
  },
});

export default withSentryConfig(withMDX(nextConfig), {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/build/

  org: "regulad",
  project: "landing",

  // Uploads source maps and creates the release. regulad/homelab's tofu/vercel
  // sets it on production builds only; without it the plugin skips both with a
  // warning, so other builds still pass.
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // The bundler plugin sends no telemetry of its own to Sentry
  telemetry: false,

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // Fail the build when creating the release or uploading source maps fails,
  // which would otherwise only be logged (and not at all while silent)
  errorHandler: (err) => {
    throw err;
  },

  // Off, as in regulad/doppelganger: in @sentry/nextjs 11.10 this prepended a
  // marker to each server entry bundle after webpack had written its source
  // map, so every frame on that bundle's first line resolved to the wrong
  // place. It only compiles tracing hooks into bundled server packages, which
  // this site has none of.
  buildTimeInstrumentation: false,

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // The client source maps are hidden (no sourceMappingURL in the bundles)
  // and deleted once uploaded, so the site never serves them
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },

  webpack: {
    // Automatically tree-shake Sentry logger statements to reduce bundle size
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
