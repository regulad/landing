import type { MDXComponents } from "mdx/types";
import Image, { type StaticImageData } from "next/image";
import { Children, isValidElement, type ComponentProps, type CSSProperties, type ReactElement, type ReactNode } from "react";
import defaultTheme from "tailwindcss/defaultTheme";
import { FLink } from "@/components/ui/fLink/fLink";
import { readSidecar, tooltip } from "@/lib/photoStore";

// The components @next/mdx draws content/'s MDX with, which Next.js requires of the App Router
// (its "mdx-components.tsx" convention). Everything is plain HTML, which each side styles, but
// links, images, and paragraphs of nothing but images, which are photo grids.

/**
 * How tall a photo in a photo grid is drawn, in CSS pixels: its width follows from its aspect
 * ratio, so landscapes and portraits sit in a row without being cropped. Parker tunes it.
 */
const PHOTO_HEIGHT = 180;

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

/**
 * The classes an image in content may be given, each by a tag in its alt text, such as
 * `![class:gridSize The installer's first step](@/assets/...)`, which is lifted out of it (Parker,
 * 2026-12-06): `gridSize` draws a photo alone in its paragraph at a photo grid's size, PHOTO_HEIGHT
 * tall, rather than across the column, as for a screenshot.
 */
const IMAGE_CLASSES: ReadonlySet<string> = new Set(["gridSize"]);

/** A `class:` tag in alt text, and the whitespace around it, which goes with it. */
const CLASS_TAG = /\s*(?<!\S)class:(\S*)\s*/g;

/**
 * `written`, an image's alt text, without its classes' tags and trimmed, and the classes. A class
 * that isn't one of IMAGE_CLASSES, likelier a typo than not, throws, which fails the build.
 */
function liftClasses(written: string): { alt: string, classes: ReadonlySet<string> } {
    const classes = new Set<string>();
    const alt = written.replace(CLASS_TAG, (_tag, name: string) => {
        if (!IMAGE_CLASSES.has(name)) {
            throw new Error(`The alt text "${written}" gives the image a class there isn't, "${name}": ${[...IMAGE_CLASSES].join(", ")} are`);
        }
        classes.add(name);
        return " ";
    });
    return { alt: alt.trim(), classes };
}

/** What an image in content is given: an <img>'s props, and what the MDX plugins and ContentParagraph add. */
type ContentImageProps = Omit<ComponentProps<"img">, "src"> & {
    src?: string | StaticImageData,
    photo?: string,
    diagram?: string,
    alone?: boolean,
};

/**
 * An image in content. A Markdown image of a photo in the store (src/lib/photoStore.ts), by the `@/`
 * alias, such as `![alt](@/assets/3f/3f….jpg)`, arrives as a static import of it
 * (rehype-mdx-import-media, in next.config.ts), and is drawn through next/image at its own aspect
 * ratio, blurred until its file loads but for a GIF or an animated picture, as a plain <img> with a
 * srcset, which needs no script. In a photo grid it's PHOTO_HEIGHT tall; alone in its paragraph,
 * `alone`, it's drawn across the column, as wide as the column is at its widest or as the photo is,
 * whichever is less, and narrower with the column, but never taller than the window (Parker,
 * 2026-12-06), unless its alt text gives it the class `gridSize` (IMAGE_CLASSES). Its width and height attributes are the size it's drawn at, at most, which the play
 * side's load over the modem counts its bytes for (downloads() in modemLine.ts). An image at a URL,
 * with no size to give next/image, is a plain <img>, and so is a Mermaid diagram, a data URL that
 * comes with its size (src/lib/rehypeMermaid.ts), which the modem counts its bytes for too; either
 * is drawn at its own size, alone or not, and a diagram, like prose, can be taller than the window
 * (Parker, 2026-12-06).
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
function ContentImage({ src, alt: written = "", title, photo, diagram, alone: inParagraph = false, width, height }: ContentImageProps) {
    const { alt, classes } = liftClasses(written);
    const alone = inParagraph && !classes.has("gridSize");
    const tip = title ?? (photo === undefined ? undefined : tooltip(readSidecar(photo)));
    // Never wider than the column, as a wide diagram or a photo alone may be.
    const className = `h-auto max-w-full ${tip ? "tooltip-span" : ""}`.trim();
    let image: ReactNode;
    // For a photo alone, how wide its link may be, and the photo with it.
    let box: CSSProperties | undefined;
    if (isStaticImport(src)) {
        const drawnWidth = alone ? Math.min(src.width, COLUMN_WIDTH) : Math.round((src.width * PHOTO_HEIGHT) / src.height);
        const drawnHeight = alone ? Math.round((src.height * drawnWidth) / src.width) : PHOTO_HEIGHT;
        // A photo alone is never taller than the window (Parker, 2026-12-06), so it's no wider than the window's height
        // at its aspect ratio either. Its link takes that width, so as not to be wider than the photo, which fills it.
        const widthForWindowHeight = `100vh * ${src.width} / ${src.height}`;
        if (alone) box = { maxWidth: `min(100%, ${widthForWindowHeight})` };
        // It's as wide as the column, which grows with the window up to COLUMN_WIDTH, or as the window's height lets it
        // be, whichever is less, so the browser chooses from next/image's widths for that.
        const sizes = alone ? `min(${COLUMN_WIDTH}px, 100vw, ${widthForWindowHeight})` : undefined;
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

/**
 * The images among `children`, a paragraph's, if they're images and nothing else but the whitespace
 * between them, or else undefined.
 */
function onlyImages(children: ReactNode): ReactElement<ContentImageProps>[] | undefined {
    const nodes = Children.toArray(children);
    const isImage = (node: ReactNode): node is ReactElement<ContentImageProps> => isValidElement(node) && node.type === ContentImage;
    const images = nodes.filter(isImage);
    return images.length && nodes.every((node) => isImage(node) || (typeof node === "string" && !node.trim())) ? images : undefined;
}

/**
 * A paragraph in content, or, if it's nothing but images, a photo grid: the images in a row that
 * wraps, with a paragraph's space around it. Images on consecutive lines are one paragraph, and
 * share a row; an image between blank lines is a paragraph of its own, and it's drawn alone, across
 * the column (ContentImage).
 */
function ContentParagraph({ children, ...props }: ComponentProps<"p">) {
    const images = onlyImages(children);
    if (!images) return <p {...props}>{children}</p>;
    return (
        <div className="my-[1em] flex flex-wrap gap-2">
            {images.length === 1 ? <ContentImage {...images[0].props} alone /> : children}
        </div>
    );
}

const components: MDXComponents = {
    a: ContentLink,
    img: ContentImage,
    p: ContentParagraph,
};

export function useMDXComponents(): MDXComponents {
    return components;
}
