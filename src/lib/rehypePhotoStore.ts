// A rehype plugin, which next.config.ts runs on content/'s MDX before rehype-mdx-import-media turns each image's path
// into an import: it marks an image of a photo in the store (photoStore.ts) with the photo's hash, as a `photo` prop,
// which src/mdx-components.tsx reads its sidecar by, since the path is gone by then. rehype-mdx-import-media passes it
// on as it is. @next/mdx loads this with Node.js's own import(), not through the bundler, so it imports nothing Node.js
// can't load by itself.

import { storeEntry } from "./photoStore.ts";

/** What this reads of a hast node; hast's own types aren't one of the site's dependencies. */
type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] };

function markPhotos(node: HastNode): void {
    const src = node.properties?.src;
    if (node.type === "element" && node.tagName === "img" && node.properties && typeof src === "string") {
        const entry = storeEntry(src);
        if (entry?.kind === "photo") node.properties.photo = entry.hash;
    }
    node.children?.forEach(markPhotos);
}

export default function rehypePhotoStore() {
    return markPhotos;
}
