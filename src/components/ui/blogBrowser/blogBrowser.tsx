import Link from "next/link";
import type { ReactNode } from "react";
import { tags } from "@/constants";
import { BlogThumbnail } from "@/components/ui/blogTransition/blogTransition";
import { MORPH_SCOPE, morphPart } from "@/components/ui/blogTransition/morph";
import { ContentDetails } from "@/components/ui/contentDetails/contentDetails";
import { BLOG_PATH, blogEntries, parseDay } from "@/lib/content";
import { COLOR_SCHEMES } from "@/lib/og/colorScheme";
import { CARD_COLOR_SCHEME } from "@/lib/og/pairCard";
import { pageImage, stillImage } from "@/lib/og/pageStill";
import { BlogList, BlogListControls } from "./blogList";

// /play/blog's browser of the blog's entries, the pages tagged `blog` (blogEntries, src/lib/content.ts),
// found at build, since the page is prerendered (Parker, 2026-12-07). Each is its title, a link to
// its page, over its tags and days (ContentDetails) and its description, beside its thumbnail, drawn
// here, on the server; BlogList orders them, filters them, and pages them, as the URL's query asks,
// between rules, which span the column rather than the page (classicAddendum.css): a bar above the
// entries and below them, and one between each and the next. Its controls, the filter and the sort
// (BlogListControls), sit at the right of the heading's line, level with it (Parker, 2026-12-08). It's
// plain HTML, which classic.css draws as IE9 would.

/** How much of an entry's width its thumbnail takes. */
const THUMBNAIL_SHARE = 1 / 3;

/** The tag every entry has, which the filter doesn't offer. */
const BLOG_TAG = "blog";

/** /play/blog's browser, under `heading`, the page's own, which its controls go beside. */
export async function BlogBrowser({ heading }: Readonly<{ heading: ReactNode }>) {
    const entries = await blogEntries();
    // The tags the filter offers: those an entry has, in `tags`' order (src/constants.ts), so that a tag no entry
    // carries, such as `bogey`, isn't offered.
    const offered = tags.filter((tag) => tag !== BLOG_TAG && entries.some((entry) => entry.tags?.includes(tag)));
    return (
        <>
            {/* The heading at the left and the controls at the right, on its first line's baseline. A window too
                narrow for both puts the controls on the next line, still at the right. A flex container holds its
                items' margins, so the heading's no longer collapse with the rules' above and below it: the row takes
                the rules' back (--classic-rule-margin, classic.css), as a content page's metadata block does
                (metadataBlock.tsx), which leaves the heading as far from them as its own margin. */}
            <div className="-my-(--classic-rule-margin) flex flex-wrap items-baseline justify-between gap-x-4">
                {/* A paragraph's margin around the heading in place of an h1's, so that the row is thinner, since the
                    heading names a list rather than a page (Parker, 2026-12-08): on a box at the body text's size, where
                    the paragraph's em is, rather than on the h1, whose em is twice that, and whose own margin it takes
                    away. */}
                <div className="my-(--classic-paragraph-margin) *:my-0!">
                    {heading}
                </div>
                {/* At the right, as the play layout's search box is in its header (src/app/play/layout.tsx), on the
                    heading's line or under it, and under it as far above the rule below as the search box is above the
                    header's, by the rule's margin, which the row took back (Parker, 2026-12-08). On the heading's line,
                    the heading's margin is deeper. */}
                <div className="ml-auto mb-(--classic-rule-margin)">
                    <BlogListControls path={BLOG_PATH} offered={offered} />
                </div>
            </div>
            {/* Left out of the search index (src/lib/searchAdapter.ts): its text is the entries', from their
                frontmatter, rather than /play/blog's own. */}
            <div data-pagefind-ignore>
                <BlogList path={BLOG_PATH} offered={offered} items={entries.map((entry) => {
                    // Its page's OpenGraph image (src/app/play/[...path]/page.tsx): its own (opengraphThumbnail), or
                    // else a still of the page, at an OpenGraph image's aspect ratio, the fallback for an entry without a
                    // thumbnail of its own (Parker, 2026-12-07).
                    const thumbnail = pageImage(entry.href, entry.title, entry.opengraphThumbnail);
                    // A still is drawn in the scheme the visitor's browser prefers, as the page will be (Parker,
                    // 2026-12-07), so that it grows into the page without the page's colors turning: the still in each
                    // other scheme is a source for a browser preferring it, and the OpenGraph image, in the cards' scheme,
                    // is the rest's. A thumbnail of its own is in one scheme.
                    const sources = entry.opengraphThumbnail ? [] : COLOR_SCHEMES.filter((scheme) => scheme !== CARD_COLOR_SCHEME).map((scheme) => ({
                        media: `(prefers-color-scheme: ${scheme})`,
                        srcSet: stillImage(entry.href, entry.title, scheme).url,
                    }));
                    return {
                        href: entry.href,
                        title: entry.title,
                        written: parseDay(entry["written-date"])?.getTime() ?? null,
                        tags: entry.tags ?? [],
                        entry: (
                            // classic.css makes an <article> a block, so the row is inside it. An entry with a thumbnail of
                            // its own is the scope of its details in the blog's morph (morph.ts), which a link to it goes
                            // through rather than the zoom, since the thumbnail isn't a still of its page.
                            <article {...(entry.opengraphThumbnail && MORPH_SCOPE)}>
                                <div className="flex items-start gap-4">
                                    <div className="min-w-0 flex-1">
                                        <h2 {...morphPart("title")}>
                                            <Link href={entry.href}>{entry.title}</Link>
                                        </h2>
                                        <ContentDetails metadata={entry} />
                                        {/* The description its frontmatter gives, and nothing else: never prose of the entry's
                                            own, and never a summary of it (Parker, 2026-12-07). */}
                                        {entry.description !== undefined && <p>{entry.description}</p>}
                                    </div>
                                    {/* An <h2>'s margin above it and a <p>'s below it, 0.75em of the title's 1.5em and 1em
                                        (classic.css), at the row's bottom (Parker, 2026-12-08): level with the description's
                                        last line where the text is the taller, and with the title's top where it's the
                                        shorter. */}
                                    <Link href={entry.href} className="sunkenBorder mt-[1.125em] mb-[1em] shrink-0 self-end" style={{ width: `${THUMBNAIL_SHARE * 100}%` }}>
                                        {/* The still as it's drawn, unoptimized: next/image's optimizer fetches a local image
                                            through a request with no headers (image-optimizer.js, Next.js 16.4.6), without the
                                            Host that /og/ draws the page from (requestOrigin, src/lib/og/pageImage.ts). A
                                            thumbnail of its own is drawn the same way. A link to the entry grows a still into
                                            the entry's page while it's in view (blogTransition.tsx), and morphs a thumbnail of
                                            its own into the page's title background (morph.ts). */}
                                        <BlogThumbnail
                                            href={entry.href}
                                            sources={sources}
                                            src={thumbnail.url}
                                            alt={thumbnail.alt}
                                            width={thumbnail.width}
                                            height={thumbnail.height}
                                            blurDataURL={entry.opengraphThumbnail?.blurDataURL}
                                            unoptimized
                                            className="block h-auto w-full"
                                        />
                                    </Link>
                                </div>
                            </article>
                        ),
                    };
                })} />
            </div>
        </>
    );
}
