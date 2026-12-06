import type { MDXComponents } from "mdx/types";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Children, isValidElement, type ComponentProps, type ReactNode } from "react";
import { FLink } from "@/components/ui/fLink/fLink";
import { readSidecar, tooltip } from "@/lib/photoStore";
import { isSitePath } from "@/lib/utils";

// The components @next/mdx draws content/'s MDX with, which Next.js requires of the App Router
// (its "mdx-components.tsx" convention). Everything is plain HTML, which each side styles, but
// links, images, and paragraphs of nothing but images, which are photo grids. Content may also
// write <FLink href="…">, a link with the icon of the page it goes to (src/components/ui/fLink/),
// without importing it.

/**
 * How tall a photo in content is drawn, in CSS pixels: its width follows from its aspect ratio, so
 * landscapes and portraits sit in a row without being cropped. Parker tunes it.
 */
const PHOTO_HEIGHT = 180;

/**
 * A link in content: to a page of this site through Next.js's <Link>, so it navigates client-side,
 * prefetched and through the sides' view transitions, as the site's own links do; to anywhere else
 * as a plain <a>.
 */
function ContentLink({ href = "", ...props }: ComponentProps<"a">) {
    return isSitePath(href) ? <Link href={href} {...props} /> : <a href={href} {...props} />;
}

/** Whether `src` is a static import of an image, which carries its size and a blurred placeholder. */
function isStaticImport(src: unknown): src is StaticImageData {
    return typeof src === "object" && src !== null && "src" in src && "width" in src && "height" in src;
}

/**
 * An image in content. A Markdown image of a photo in the store (src/lib/photoStore.ts), by the `@/`
 * alias, such as `![alt](@/assets/3f/3f….jpg)`, arrives as a static import of it
 * (rehype-mdx-import-media, in next.config.ts), and is drawn through next/image at PHOTO_HEIGHT and
 * its own aspect ratio, blurred until its file loads, as a plain <img> with a srcset, which needs no
 * script. Its width and height attributes are the size it's drawn at, which the play side's load over
 * the modem counts its bytes for (downloads() in modemLine.ts). An image at a URL, with no size to
 * give next/image, is a plain <img>.
 *
 * A photo's tooltip is its `title`, which the browser draws, from its sidecar, found by the hash that
 * rehypePhotoStore.ts marks it with, as `photo`; a title written in the Markdown,
 * `![alt](path "title")`, takes its place. The sidecar is read as the page renders, not as the MDX
 * compiles, since neither bundler would know to compile it again when the sidecar changes. An image
 * with a tooltip is underlined as text with one is (`.tooltip-span`, in classicAddendum.css).
 */
function ContentImage({ src, alt = "", title, photo }: Omit<ComponentProps<"img">, "src"> & {
    src?: string | StaticImageData,
    photo?: string,
}) {
    const tip = title ?? (photo === undefined ? undefined : tooltip(readSidecar(photo)));
    const tipClass = tip ? "tooltip-span" : undefined;
    if (!isStaticImport(src)) {
        // eslint-disable-next-line @next/next/no-img-element -- a URL, whose size next/image can't know
        return <img src={src} alt={alt} title={tip} className={tipClass} />;
    }
    const width = Math.round((src.width * PHOTO_HEIGHT) / src.height);
    return <Image src={src} alt={alt} title={tip} width={width} height={PHOTO_HEIGHT} placeholder="blur" className={`h-auto max-w-full ${tipClass ?? ""}`.trim()} />;
}

/** Whether `children`, a paragraph's, are images and nothing else but the whitespace between them. */
function onlyImages(children: ReactNode): boolean {
    const nodes = Children.toArray(children);
    const isImage = (node: ReactNode) => isValidElement(node) && node.type === ContentImage;
    return nodes.some(isImage) && nodes.every((node) => isImage(node) || (typeof node === "string" && !node.trim()));
}

/**
 * A paragraph in content, or, if it's nothing but images, a photo grid: the images in a row that
 * wraps, with a paragraph's space around it.
 */
function ContentParagraph({ children, ...props }: ComponentProps<"p">) {
    return onlyImages(children) ? <div className="my-[1em] flex flex-wrap gap-2">{children}</div> : <p {...props}>{children}</p>;
}

const components: MDXComponents = {
    FLink,
    a: ContentLink,
    img: ContentImage,
    p: ContentParagraph,
};

export function useMDXComponents(): MDXComponents {
    return components;
}
