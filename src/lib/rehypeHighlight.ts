// A rehype plugin, which next.config.ts runs on content/'s MDX: rehype-starry-night, which highlights a code block whose
// language is named, ```java, as GitHub does, with every grammar starry-night has rather than its default, `common`.
// starry-night takes its grammars from those GitHub highlights with (Linguist's), and draws classes that its
// stylesheets color as GitHub's do (the play layout imports one). Turbopack takes a plugin's options only as JSON, and a
// grammar is an object of functions, so this hands them over. @next/mdx loads this with Node.js's own import(), not
// through the bundler, so it imports nothing Node.js can't load by itself.

import { all } from "@wooorm/starry-night";
import rehypeStarryNight from "rehype-starry-night";

export default function rehypeHighlight() {
    return rehypeStarryNight({ grammars: all });
}
