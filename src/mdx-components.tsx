import type { MDXComponents } from "mdx/types";
import Image, { type StaticImageData } from "next/image";
import { Children, isValidElement, type ComponentProps, type ReactNode } from "react";
import { FLink } from "@/components/ui/fLink/fLink";
import { readSidecar, tooltip } from "@/lib/photoStore";

// The components @next/mdx draws content/'s MDX with, which Next.js requires of the App Router
// (its "mdx-components.tsx" convention). Everything is plain HTML, which each side styles, but
// links, images, and paragraphs of nothing but images, which are photo grids.

/**
 * How tall a photo in content is drawn, in CSS pixels: its width follows from its aspect ratio, so
 * landscapes and portraits sit in a row without being cropped. Parker tunes it.
 */
const PHOTO_HEIGHT = 180;

/**
 * A link in content: an FLink (src/components/ui/fLink/), with the icon of the page it goes to
 * before its text, if that's on another site (Parker, 2026-12-05 and 2026-12-06). It's Next.js's
 * <Link>, so a link to a page of this site navigates client-side, prefetched and through the sides'
 * view transitions, as the site's own links do; one to anywhere else is a plain <a>.
 */
function ContentLink({ href = "", ...props }: ComponentProps<"a">) {
    return <FLink href={href} {...props} />;
}

/** Whether `src` is a static import of an image, which carries its size and a blurred placeholder. */
function isStaticImport(src: unknown): src is StaticImageData {
    return typeof src === "object" && src !== null && "src" in src && "width" in src && "height" in src;
}

/**
 * An image in content. A Markdown image of a photo in the store (src/lib/photoStore.ts), by the `@/`
 * alias, such as `![alt](@/assets/3f/3f….jpg)`, arrives as a static import of it
 * (rehype-mdx-import-media, in next.config.ts), and is drawn through next/image at PHOTO_HEIGHT and
 * its own aspect ratio, blurred until its file loads but for a GIF or an animated picture, as a plain
 * <img> with a srcset, which needs no script. Its width and height attributes are the size it's drawn at, which the play side's load over
 * the modem counts its bytes for (downloads() in modemLine.ts). An image at a URL, with no size to
 * give next/image, is a plain <img>, and so is a Mermaid diagram, a data URL that comes with its size
 * (src/lib/rehypeMermaid.ts), which the modem counts its bytes for too.
 *
 * A photo's tooltip is its `title`, which the browser draws, from its sidecar, found by the hash that
 * rehypePhotoStore.ts marks it with, as `photo`; a title written in the Markdown,
 * `![alt](path "title")`, takes its place. The sidecar is read as the page renders, not as the MDX
 * compiles, since neither bundler would know to compile it again when the sidecar changes. An image
 * with a tooltip is underlined as text with one is (`.tooltip-span`, in classicAddendum.css).
 *
 * A click on any of them opens the picture whole in a new tab, where it can be zoomed, as a diagram
 * drawn at its size may need on a screen of low density: a photo's original, as committed; an image
 * at a URL at that URL; and a diagram at its own URL, its `diagram` prop (rehypeMermaid.ts), since
 * no browser opens its data URL as a page.
 */
function ContentImage({ src, alt = "", title, photo, diagram, width, height }: Omit<ComponentProps<"img">, "src"> & {
    src?: string | StaticImageData,
    photo?: string,
    diagram?: string,
}) {
    const tip = title ?? (photo === undefined ? undefined : tooltip(readSidecar(photo)));
    // Never wider than the column, as a wide diagram may be.
    const className = `h-auto max-w-full ${tip ? "tooltip-span" : ""}`.trim();
    let image: ReactNode;
    if (isStaticImport(src)) {
        const drawnWidth = Math.round((src.width * PHOTO_HEIGHT) / src.height);
        // next/image blurs no GIF and no animated picture, whose import has no blurDataURL, and throws if asked to.
        const placeholder = src.blurDataURL ? "blur" : "empty";
        image = <Image src={src} alt={alt} title={tip} width={drawnWidth} height={PHOTO_HEIGHT} placeholder={placeholder} className={className} />;
    } else {
        // eslint-disable-next-line @next/next/no-img-element -- a URL, whose size next/image can't know, or a diagram, which needs none of its work
        image = <img src={src} alt={alt} title={tip} width={width} height={height} className={className} />;
    }
    const href = diagram ?? (isStaticImport(src) ? src.src : src);
    // As wide as the column at most too, in a photo grid, where it's the flex item.
    return href ? <a href={href} target="_blank" className="max-w-full">{image}</a> : image;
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
    a: ContentLink,
    img: ContentImage,
    p: ContentParagraph,
};

export function useMDXComponents(): MDXComponents {
    return components;
}
