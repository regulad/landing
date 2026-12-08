// A rehype plugin, which next.config.ts runs on content/'s MDX before rehype-mdx-import-media turns each image's path
// into an import: it marks an image of a photo in the store (photoStore.ts) with the photo's hash, as a `photo` prop,
// and one of a video with the video's, as a `video` prop, which src/mdx-components.tsx reads its sidecar by and draws a
// video by, since the path is gone by then. rehype-mdx-import-media passes them on as they are. A video's image also
// gets its poster's path, as a `poster` prop, which rehype-mdx-import-media makes an import, as it does `src`
// (next.config.ts), so the bundler emits the poster and compiles the page again when it changes; checkPhotoStore.ts
// makes sure every video has one. @next/mdx loads this with Node.js's own import(), not through the bundler, so it
// imports nothing Node.js can't load by itself.

import { contentPath, POSTER_EXTENSION, storeEntry } from "./photoStore.ts";

/** What this reads of a hast node; hast's own types aren't one of the site's dependencies. */
type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] };

function markPhotos(node: HastNode): void {
    const src = node.properties?.src;
    if (node.type === "element" && node.tagName === "img" && node.properties && typeof src === "string") {
        const entry = storeEntry(src);
        if (entry?.kind === "photo") node.properties.photo = entry.hash;
        if (entry?.kind === "video") {
            node.properties.video = entry.hash;
            node.properties.poster = contentPath(entry.hash, POSTER_EXTENSION);
        }
    }
    node.children?.forEach(markPhotos);
}

export default function rehypePhotoStore() {
    return markPhotos;
}
