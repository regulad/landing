import Image from "next/image";
import type { CSSProperties } from "react";
import { MORPH_SCOPE, morphPart } from "@/components/ui/blogTransition/morph";
import { ContentDays, ContentTags } from "@/components/ui/contentDetails/contentDetails";
import { COLUMN_WIDTH } from "@/lib/column";
import type { ContentMetadata } from "@/lib/content";

// A content page's metadata block (src/app/play/[...path]/page.tsx): its title, as its first heading, and under it
// its tags (ContentTags), the two no wider than MEASURE, and its days (ContentDays), over its titleBackground, if its
// frontmatter names one (Parker, 2026-12-08).
//
// The image is drawn from BACKGROUND_START of the block's width to its right edge, as wide as that, at its own aspect
// ratio, from the rule above the block, under the play layout's header, down to the rule below it, which the page draws
// after the block, and clipped there. It fades into the page toward the left, from FADE_FROM to FADE_TO of the block's
// width, by a mask, so it shows whatever is behind the block, the page's background in either scheme. It's behind the
// block's text: the block is a stacking context of its own (`isolate`), in which it's at z-index -1.
//
// It fades out toward its own bottom too, from BOTTOM_FADE_FROM of its height to its bottom edge, by a mask of its own,
// where it ends inside the block, as in a narrow window, whose column is narrow and whose title wraps (Parker,
// 2026-12-08). Where it reaches past the rule below, as in a wide window, the rule clips its bottom away, with the fade,
// and it ends there at a hard edge. In between, it fades partway before the rule clips it.
//
// The block's text has an outline in the page's background color, OUTLINE_POINTS wide, so that it reads over the image
// (Parker, 2026-12-08). It's a stroke drawn behind each glyph's fill (`paint-order`), so only its outer half shows, and
// the glyphs keep their own shapes; like any stroke, it moves nothing on the page. A block without an image has none.
//
// The block reaches the rules: it takes back the rule's margin above and below itself (--classic-rule-margin,
// classic.css), which, collapsed with the rules' own, leaves no space between it and either. It contains its own
// children's margins (`flow-root`), so the title's above it and the last line's below it are inside it, and the text is
// where it would be without the block: a margin that collapsed with the rule's was the larger of the two, the text's.

/**
 * Where the title background starts, as a share of the block's width from its left, the start of a line of the play
 * side's text, which is English: it's drawn from there to the block's right edge (Parker, 2026-12-08).
 */
const BACKGROUND_START = 0.25;

/**
 * Where the title background fades into the page, as shares of the block's width from its left: it's transparent at
 * FADE_FROM, whole at FADE_TO, and half at their middle (Parker, 2026-12-08).
 */
const FADE_FROM = 0.25;
const FADE_TO = 0.75;

/**
 * How wide the title and the tags under it may be, as a measure of the page's body text: 70 of its `ch`, 560 px in
 * Tinos at 16 px (Parker, 2026-12-08). They're in a box of that width, rather than each given it, since a `ch` is of
 * the font of the element it's on, and the title's, at twice the size, would be 1,120 px, wider than the column ever
 * is. They stay at the block's left.
 */
const MEASURE = "70ch";

/** A share of the block's width as a CSS percentage. */
const percent = (share: number) => `${share * 100}%`;

/**
 * A share of the block's width as a share of the image's, which is drawn from BACKGROUND_START to the block's right
 * edge.
 */
const ofImage = (share: number) => (share - BACKGROUND_START) / (1 - BACKGROUND_START);

/**
 * The fade, on the box the image is clipped to, which is as wide as the image and starts where it does, rather than on
 * a box as wide as the block: the blog's morph takes a snapshot of the box, which has the box's own mask and clip but
 * none of an ancestor's (CSS View Transitions 1, "Capture rendering characteristics").
 */
const FADE: CSSProperties = {
    maskImage: `linear-gradient(to right, transparent ${percent(ofImage(FADE_FROM))}, black ${percent(ofImage(FADE_TO))})`,
};

/**
 * Where the title background starts to fade out toward its bottom, as a share of its own height from its top: it's
 * whole there and transparent at its bottom edge (Parker, 2026-12-08).
 */
const BOTTOM_FADE_FROM = 0.5;

/** The fade at its bottom, on the image. */
const BOTTOM_FADE: CSSProperties = { maskImage: `linear-gradient(to bottom, black ${percent(BOTTOM_FADE_FROM)}, transparent)` };

/** How wide the outline around the block's text is, in points, over a title background (Parker, 2026-12-08). */
const OUTLINE_POINTS = 1;

/**
 * The outline, in the page's background color (classic.css): a stroke twice its width, drawn behind the fill, which
 * covers its inner half. Both properties are inherited, so they reach all of the block's text.
 */
const OUTLINE: CSSProperties = { WebkitTextStroke: `${2 * OUTLINE_POINTS}pt var(--classic-canvas)`, paintOrder: "stroke fill" };

/** How wide the title background is drawn at most, in CSS pixels: its share of the column at its widest. */
const DRAWN_WIDTH = Math.round((1 - BACKGROUND_START) * COLUMN_WIDTH);

/** The window's width that the title background takes at most, in `vw`: its share of a column as wide as the window. */
const DRAWN_VW = (1 - BACKGROUND_START) * 100;

/**
 * A content page's metadata block, the scope of its details in the blog's morph (morph.ts), whose title, tags, days and
 * title background a /play/blog entry's morph into.
 */
export function MetadataBlock({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    const background = metadata.titleBackground;
    const width = background && Math.min(background.width, DRAWN_WIDTH);
    return (
        <div className="relative isolate flow-root -my-(--classic-rule-margin)" style={background && OUTLINE} {...MORPH_SCOPE}>
            {background && width && (
                // The box the image is clipped to, from BACKGROUND_START to the block's right edge, and from its top to
                // its bottom, which an entry's thumbnail on /play/blog morphs into.
                <div
                    className="absolute inset-y-0 right-0 -z-1 overflow-hidden"
                    style={{ left: percent(BACKGROUND_START), ...FADE }}
                    {...morphPart("picture")}
                >
                    {/* Decorative, so its alt is empty. Above the fold, so it's fetched at once, and first. Its width and
                        height attributes are the size it's drawn at, at most, and its `sizes` that width, which the
                        column's, and so its own, never exceed, for the browser to choose from next/image's widths. */}
                    <Image
                        src={background}
                        alt=""
                        width={width}
                        height={Math.round((background.height * width) / background.width)}
                        sizes={`min(${DRAWN_WIDTH}px, ${DRAWN_VW}vw)`}
                        loading="eager"
                        fetchPriority="high"
                        placeholder={background.blurDataURL ? "blur" : "empty"}
                        className="block h-auto w-full"
                        style={BOTTOM_FADE}
                    />
                </div>
            )}
            {/* At most MEASURE wide, and at the block's left. */}
            <div style={{ maxWidth: MEASURE }}>
                <h1 {...morphPart("title")}>{metadata.title}</h1>
                <ContentTags metadata={metadata} />
            </div>
            <ContentDays metadata={metadata} />
        </div>
    );
}
