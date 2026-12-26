// The blog's morph (Parker, 2026-12-08). A click on a link from /play/blog to an entry with a thumbnail of
// its own (opengraphThumbnail, src/lib/content.ts), while the thumbnail is in the window, morphs the
// entry into its page, in place of the zoom (blogTransition.tsx), since such a thumbnail isn't a still
// of the page for the zoom to grow into it. Each part of the entry's details (MorphPart) moves and
// resizes into the same part of the page's metadata block (src/components/ui/metadataBlock/), as a
// view transition moves an element that has the same view-transition-name before and after: its
// title, its tags, the `deadlock` pill among them on its own, its days, and its thumbnail into its
// title background. The rest of /play/blog fades out, and the rest of the page fades in. Back, like every
// other way to /play/blog, goes through the mosaic.
//
// Each part is marked by an attribute (morphPart), in its details' scope (MORPH_SCOPE): on /play/blog, an
// entry that morphs, and on a content page, its metadata block. The parts are named (nameParts) only
// for the view transition: an entry's as its click is taken, and its page's as the page commits
// (blogTransition.tsx's MorphArrival). Each <ViewTransition> that React mounts has React start a view
// transition, whatever its class (trackEnterViewTransitions, react-dom 19.3.1), so a <ViewTransition>
// around each part would start one for every navigation to /play/blog or a content page, and for every
// swipe of /play/blog's pager.

/** The type the blog's morph carries (Next.js's transitionTypes), by which its view transition is told. */
export const BLOG_MORPH_TYPE = "blog-morph";

/** The parts that are text, whose snapshots are drawn at their own size and scaled by their font sizes. */
export const TEXT_PARTS = ["title", "tags", "pill", "published", "updated"] as const;

/**
 * The parts of a page's details: its text, and its picture, a thumbnail on /play/blog and the title background on its
 * page.
 */
const PARTS = [...TEXT_PARTS, "picture"] as const;

export type MorphPart = (typeof PARTS)[number];

const PART_ATTRIBUTE = "data-blog-morph";
const SCOPE_ATTRIBUTE = "data-blog-morph-scope";

/** The props that mark an element as `part` of the details in the scope it's in. */
export const morphPart = (part: MorphPart) => ({ [PART_ATTRIBUTE]: part });

/** The props that mark an element as the scope of a page's details, whose parts morph. */
export const MORPH_SCOPE = { [SCOPE_ATTRIBUTE]: true } as const;

/** Selects the scope of a page's details. */
export const MORPH_SCOPE_SELECTOR = `[${SCOPE_ATTRIBUTE}]`;

/** The view-transition-name of `part`, which only one entry, or its page, has at a time. */
export const morphName = (part: MorphPart) => `blog-morph-${part}`;

/** The parts of the details in a scope, named for the view transition. */
export interface NamedParts {
    /** Each part's font size, in CSS pixels, or NaN where the document has no window to compute it in. */
    fontSizes: ReadonlyMap<MorphPart, number>;
    /** Takes their names away again. */
    restore(): void;
}

/** Names the parts of the details in `scope`, each the first of its kind there. */
export function nameParts(scope: Element): NamedParts {
    const view = scope.ownerDocument.defaultView;
    const fontSizes = new Map<MorphPart, number>();
    const named: [HTMLElement, string][] = [];
    for (const element of scope.querySelectorAll<HTMLElement>(`[${PART_ATTRIBUTE}]`)) {
        const part = PARTS.find((candidate) => candidate === element.getAttribute(PART_ATTRIBUTE));
        if (part === undefined || fontSizes.has(part)) continue;
        fontSizes.set(part, view ? Number.parseFloat(view.getComputedStyle(element).fontSize) : Number.NaN);
        named.push([element, element.style.viewTransitionName]);
        element.style.viewTransitionName = morphName(part);
    }
    return {
        fontSizes,
        restore: () => {
            for (const [element, name] of named.splice(0)) element.style.viewTransitionName = name;
        },
    };
}
