import type { MDXComponents } from "mdx/types";
import Image, { type StaticImageData } from "next/image";
import { Children, isValidElement, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import defaultTheme from "tailwindcss/defaultTheme";
import { FLink } from "@/components/ui/fLink/fLink";
import { readSidecar, tooltip } from "@/lib/photoStore";

// The components @next/mdx draws content/'s MDX with, which Next.js requires of the App Router
// (its "mdx-components.tsx" convention). Everything is plain HTML, which each side styles, but
// links, images, and paragraphs of nothing but images, which are photo grids.

/**
 * The sizes a photo in content may be given, by a tag in its alt text (liftClasses), and how tall
 * each draws it, in CSS pixels: its width follows from its aspect ratio, so landscapes and portraits
 * sit in a row without being cropped. A photo given none is drawn across the column (ContentImage).
 * Parker tunes them.
 */
const SIZE_HEIGHTS = { sizeSmall: 180, sizeMedium: 360 } as const;

/** A class an image in content may be given: each is one of SIZE_HEIGHTS's sizes. */
type ImageClass = keyof typeof SIZE_HEIGHTS;

/**
 * How wide the play side's column is at its widest, in CSS pixels: Tailwind's lg breakpoint
 * (classicAddendum.css), which the site's theme (globals.css) leaves at Tailwind's default, a length
 * in rem, of a browser's default 16 px.
 */
const COLUMN_WIDTH = Number.parseFloat(defaultTheme.screens.lg) * 16;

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

/** Whether `name` is an ImageClass. */
function isImageClass(name: string): name is ImageClass {
    return Object.hasOwn(SIZE_HEIGHTS, name);
}

/** A `class:` tag in alt text, and the whitespace around it, which goes with it. */
const CLASS_TAG = /\s*(?<!\S)class:(\S*)\s*/g;

/**
 * `written`, an image's alt text, without its classes' tags and trimmed, and the classes, in the
 * order they're written. A tag such as `![`class:sizeSmall` The installer's first step](@/...)` gives
 * the image a class (Parker, 2026-12-06); its backticks, which LTeX+ skips, leave only its text in
 * `written`. A class that isn't an ImageClass, likelier a typo than not, throws, which fails the
 * build.
 */
function liftClasses(written: string): { alt: string, classes: ImageClass[] } {
    const classes: ImageClass[] = [];
    const alt = written.replace(CLASS_TAG, (_tag, name: string) => {
        if (!isImageClass(name)) {
            throw new Error(`The alt text "${written}" gives the image a class there isn't, "${name}": ${Object.keys(SIZE_HEIGHTS).join(", ")} are`);
        }
        classes.push(name);
        return " ";
    });
    return { alt: alt.trim(), classes };
}

/** What an image in content is given: an <img>'s props, and what the MDX plugins add. */
type ContentImageProps = Omit<ComponentProps<"img">, "src"> & {
    src?: string | StaticImageData,
    photo?: string,
    diagram?: string,
};

/**
 * An image in content. A Markdown image of a photo in the store (src/lib/photoStore.ts), by the `@/`
 * alias, such as `![alt](@/assets/3f/3f….jpg)`, arrives as a static import of it
 * (rehype-mdx-import-media, in next.config.ts), and is drawn through next/image at its own aspect
 * ratio, blurred until its file loads but for a GIF or an animated picture, as a plain <img> with a
 * srcset, which needs no script. It's drawn across the column, as wide as the column is at its
 * widest or as the photo is, whichever is less, and narrower with the column, but never taller than
 * the window, unless its alt text gives it a size, which sets its height (SIZE_HEIGHTS, Parker,
 * 2026-12-06). Its width and height attributes are the size it's drawn at, at most. An image at a
 * URL, with no size to give next/image, is a plain <img>, and so is a Mermaid diagram, a data URL
 * that comes with its size (src/lib/rehypeMermaid.ts); either is drawn at its own size, which a size in its alt text doesn't change, and a diagram, like prose,
 * can be taller than the window (Parker, 2026-12-06).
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
function ContentImage({ src, alt: written = "", title, photo, diagram, width, height }: ContentImageProps) {
    const { alt, classes } = liftClasses(written);
    if (classes.length > 1) throw new Error(`The alt text "${written}" gives the image more than one size: ${classes.join(", ")}`);
    // The height its size draws it at, or undefined for none, which draws it across the column.
    const sizeHeight = classes.length ? SIZE_HEIGHTS[classes[0]] : undefined;
    const across = sizeHeight === undefined;
    const tip = title ?? (photo === undefined ? undefined : tooltip(readSidecar(photo)));
    // Never wider than the column, as a wide diagram or a photo across it may be.
    const className = `h-auto max-w-full ${tip ? "tooltip-span" : ""}`.trim();
    let image: ReactNode;
    // For a photo across the column, how wide its link may be, and the photo with it.
    let box: CSSProperties | undefined;
    if (isStaticImport(src)) {
        const drawnWidth = across ? Math.min(src.width, COLUMN_WIDTH) : Math.round((src.width * sizeHeight) / src.height);
        const drawnHeight = sizeHeight ?? Math.round((src.height * drawnWidth) / src.width);
        // A photo across the column is never taller than the window (Parker, 2026-12-06), so it's no wider than the
        // window's height at its aspect ratio either. Its link takes that width, so as not to be wider than the photo,
        // which fills it. The window's height is --play-viewport-height's, the play page's viewport, which is the
        // window's, 100vh, but while the blog's transition grows a page from the OpenGraph image's
        // (blogTransition.tsx).
        const widthForHeight = (height: string) => `${height} * ${src.width} / ${src.height}`;
        if (across) box = { maxWidth: `min(100%, ${widthForHeight("var(--play-viewport-height, 100vh)")})` };
        // It's as wide as the column, which grows with the window up to COLUMN_WIDTH, or as the window's height lets it
        // be, whichever is less, so the browser chooses from next/image's widths for that. A size takes no var().
        const sizes = across ? `min(${COLUMN_WIDTH}px, 100vw, ${widthForHeight("100vh")})` : undefined;
        // next/image blurs no GIF and no animated picture, whose import has no blurDataURL, and throws if asked to.
        const placeholder = src.blurDataURL ? "blur" : "empty";
        image = <Image src={src} alt={alt} title={tip} width={drawnWidth} height={drawnHeight} sizes={sizes} placeholder={placeholder} className={className} />;
    } else {
        // eslint-disable-next-line @next/next/no-img-element -- a URL, whose size next/image can't know, or a diagram, which needs none of its work
        image = <img src={src} alt={alt} title={tip} width={width} height={height} className={className} />;
    }
    const href = diagram ?? (isStaticImport(src) ? src.src : src);
    // As wide as the column at most too, in a photo grid, where it's the flex item. A static import always has a link.
    return href ? <a href={href} target="_blank" className="max-w-full" style={box}>{image}</a> : image;
}

/** Whether `children`, a paragraph's, are images and nothing else but the whitespace between them. */
function onlyImages(children: ReactNode): boolean {
    const nodes = Children.toArray(children);
    const isImage = (node: ReactNode) => isValidElement(node) && node.type === ContentImage;
    return nodes.some(isImage) && nodes.every((node) => isImage(node) || (typeof node === "string" && !node.trim()));
}

/**
 * A paragraph in content, or, if it's nothing but images, a photo grid: the images in a row that
 * wraps, with a paragraph's space around it. How big each is drawn is its own (ContentImage), so
 * photos share a row when their sizes leave room for each other.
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
