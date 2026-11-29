import type { Linter } from "eslint";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

// ESLint loads this TypeScript file through jiti, a dev dependency for that alone.
const config: Linter.Config[] = [
  {
    ignores: [".next/**", "node_modules/**", "next-env.d.ts"],
  },
  ...nextCoreWebVitals,
  {
    // The OpenGraph cards' pages are drawn by Satori (next/og), not served: it takes plain <img>,
    // and next/image's <Image> means nothing to it.
    files: ["src/lib/og/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
];

export default config;
