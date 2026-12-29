import { join } from "node:path";
import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import { defaultAttributes as importedMediaAttributes } from "rehype-mdx-import-media";

/** The local remark and rehype plugins that withMDX (below) runs, by absolute path, and that webpack's cache depends on. */
const localPlugin = (name: string) => join(process.cwd(), "src", "lib", `${name}.ts`);
const REMARK_PLUGINS = {
  frontmatterImages: localPlugin("remarkFrontmatterImages"),
  wordCount: localPlugin("remarkWordCount"),
};
const REHYPE_PLUGINS = {
  photoStore: localPlugin("rehypePhotoStore"),
  mermaid: localPlugin("rehypeMermaid"),
  highlight: localPlugin("rehypeHighlight"),
};

const nextConfig: NextConfig = {
  // Off, so next dev doesn't add its generic agent instructions to
  // AGENTS.md, which holds only this project's own notes.
  agentRules: false,
  experimental: {
    // Off for the same reason: next dev otherwise adds a block of upgrade reminders there, which agentRules doesn't
    // cover. Dependabot proposes the upgrades.
    agentUpgrade: false,
  },

  // The site's deployment adapter, which builds the search index from the pages the build prerendered and then runs
  // the platform's own, which NEXT_ADAPTER_PATH names, such as Vercel's (src/lib/searchAdapter.ts).
  adapterPath: join(process.cwd(), "src", "lib", "searchAdapter.ts"),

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

  // Files read at run time rather than imported, which tracing doesn't find by itself, for every route ("/*", as
  // Next.js's docs give it):
  // - tsParticles' browser bundle, which src/lib/og/particles.ts runs in jsdom. Only the cards and the stills need it
  //   (/card/, /_github and /og/), but it's 166 KB.
  // - regulad/brand's exports, which the logo and the icon read, and the photo store's sidecars, which content reads
  //   (src/lib/photoStore.ts), as a page renders. The pages are prerendered, but Vercel renders one on request for some
  //   requests, such as a scraper's POST, which fails without them.
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/@tsparticles/slim/tsparticles.slim.bundle.min.js",
      "./regulad/brand/data/**/*.svg",
      "./src/assets/**/*.json5",
    ],
  },

  // Placeholders, until the site has a gallery and a portfolio of its own: Parker's Instagram and GitHub, as in
  // socials (src/constants.ts). Temporary, so browsers and search engines don't keep them once they're replaced.
  redirects: async () => [
    { source: "/gallery", destination: "https://www.instagram.com/anirregularlad", permanent: false },
    { source: "/portfolio", destination: "https://github.com/regulad", permanent: false },
    // The play side's pages moved under /play (Parker, 2026-12-09), from /connect, /blog, /search and /c/, where a
    // link from elsewhere may still point. Permanent, as the move is. A query, such as /search's, goes along.
    { source: "/connect", destination: "/play/connect", permanent: true },
    { source: "/blog", destination: "/play/blog", permanent: true },
    { source: "/search", destination: "/play/search", permanent: true },
    { source: "/c/:path*", destination: "/play/:path*", permanent: true },
    // The privacy policy (content/privacy.mdx), at the address one would try first, by Parker (2026-12-14).
    { source: "/privacy", destination: "/play/privacy", permanent: true },
  ],

  // A video in the photo store (src/lib/photoStore.ts), a .webm, imports as its URL, which neither bundler does by
  // itself, and next/image takes no video. Under Turbopack (`next dev`) it's an `asset` module, which emits the file
  // and gives its URL (Next.js's turbopack.rules docs, "Module types"). Under webpack, below, it's the same.
  turbopack: {
    rules: {
      "*.webm": { type: "asset" },
    },
  },

  webpack: (config, { dev, isServer, nextRuntime }) => {
    // Under webpack (`next build`), a .webm is an asset module that's always a file, never a data URL, which Next.js
    // names static/media/[name].[hash:8][ext] (its module.generator.asset) and gives a URL under /_next/ (its
    // output.publicPath). Content's pages render in the server's compilation, whose output is .next/server/chunks/ in
    // a build for Node.js, and .next/server/ otherwise, so a video it imports goes up to .next/static/, which is
    // served, as next-image-loader sends a photo up (Next.js 16.4.6's webpack-config.js and next-image-loader).
    config.module.rules.push({
      test: /\.webm$/i,
      type: "asset",
      parser: { dataUrlCondition: () => false },
      generator: isServer ? { outputPath: dev || nextRuntime === "edge" ? "../" : "../../" } : {},
    });

    // webpack's cache (.next/cache/webpack), which Vercel restores between builds, keeps an MDX file's compilation
    // until the file changes: it can't follow @next/mdx's import() of the remark and rehype plugins, which its log
    // warns of, so it doesn't know the compilation depends on them. A change to a local plugin, to a module of src/
    // one imports (webpack can't follow a TypeScript file's imports either), or to the lockfile, for a package, so
    // starts the cache afresh, as a change to this file does.
    if (config.cache?.type === "filesystem") {
      config.cache.buildDependencies.mdxPlugins = [
        ...Object.values(REMARK_PLUGINS),
        ...Object.values(REHYPE_PLUGINS),
        localPlugin("photoStore"),
        localPlugin("colorSchemeSwitch"),
        localPlugin("mermaidPacketPaint"),
        localPlugin("mermaidGanttPaint"),
        localPlugin("smpteBars"),
        join(process.cwd(), "pnpm-lock.yaml"),
      ];
    }
    return config;
  },
};

// Compiles the MDX in content/ (src/lib/content.ts), under webpack and Turbopack alike. A file's YAML frontmatter
// (remark-frontmatter) becomes its `metadata` export (remark-mdx-frontmatter), which src/lib/content.ts reads; a file
// that also exports a `metadata` of its own fails to compile, by the plugin's default. An image the frontmatter names
// by its path, its opengraphThumbnail or titleBackground, becomes an import of it (src/lib/remarkFrontmatterImages.ts). It's GitHub Flavored Markdown
// (remark-gfm), so a bare URL is a link, as on GitHub, which MDX alone doesn't make; strikethrough takes two tildes
// only, since prose writes one for "about" (`~5 ms`). The file exports how many words its body has, as `wordCount`
// (src/lib/remarkWordCount.ts), counted before the table of contents is. A heading such as "Table of Contents" is filled with a numbered
// list of links to the headings after it (remark-toc), and rehype-slug gives every heading the id they point to, by the
// same slugs. rehype-autolink-headings then makes each heading's text a link to itself (`wrap`), classed `heading-link`
// for classicAddendum.css, which draws it in the heading's color. A Markdown image's path becomes an import of the file (rehype-mdx-import-media), which
// src/mdx-components.tsx draws with next/image. The path is imported as written (`resolve: false`), so content names a
// photo in the store (src/lib/photoStore.ts) by the `@/` alias, `@/assets/3f/3f….jpg`, rather than the plugin putting
// `./` before it. Before that, src/lib/rehypePhotoStore.ts marks each photo with its hash, which its tooltip is found
// by, and gives a video's image its poster's path, as `poster`, which the plugin imports too, as well as the attributes
// it imports by default (its defaultAttributes, whose `video` has `poster`, where an `img` has none). After it, src/lib/rehypeMermaid.ts draws each Mermaid block as a picture, a data URL that rehype-mdx-import-media
// would otherwise make an import, and then src/lib/rehypeHighlight.ts highlights the other code blocks as GitHub does.
// Plugins are named by string, since Turbopack can't take a function from JavaScript (Next.js's MDX guide), and a local
// one by its absolute path, since @next/mdx resolves a name from the folder of the file it's compiling.
const withMDX = createMDX({
  options: {
    remarkPlugins: [
      "remark-frontmatter",
      ["remark-mdx-frontmatter", { name: "metadata" }],
      [REMARK_PLUGINS.frontmatterImages, { name: "metadata" }],
      ["remark-gfm", { singleTilde: false }],
      REMARK_PLUGINS.wordCount,
      ["remark-toc", { ordered: true }],
    ],
    rehypePlugins: [
      "rehype-slug",
      ["rehype-autolink-headings", { behavior: "wrap", properties: { className: ["heading-link"] } }],
      REHYPE_PLUGINS.photoStore,
      [
        "rehype-mdx-import-media",
        {
          resolve: false,
          attributes: { ...importedMediaAttributes, img: [...(importedMediaAttributes.img ?? []), "poster"] },
        },
      ],
      REHYPE_PLUGINS.mermaid,
      REHYPE_PLUGINS.highlight,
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
