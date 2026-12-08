import Link from "next/link";
import { Fragment } from "react";
import { BlogThumbnail } from "@/components/ui/blogTransition/blogTransition";
import { ContentDetails } from "@/components/ui/contentDetails/contentDetails";
import { blogEntries } from "@/lib/content";
import { COLOR_SCHEMES } from "@/lib/og/colorScheme";
import { CARD_COLOR_SCHEME } from "@/lib/og/pairCard";
import { pageImage, stillImage } from "@/lib/og/pageStill";

// /blog's browser of the blog's entries, the pages tagged `blog` (blogEntries, src/lib/content.ts),
// found at build, since the page is prerendered (Parker, 2026-12-07). They're newest first, each its
// title, a link to its page, over its tags and days (ContentDetails) and its description, beside its
// thumbnail, between rules, which span the column rather than the page (classicAddendum.css): a bar
// above the entries and below them, and one between each and the next. It's plain HTML, which
// classic.css draws as IE9 would.

/** How much of an entry's width its thumbnail takes. */
const THUMBNAIL_SHARE = 1 / 3;

export async function BlogBrowser() {
    const entries = await blogEntries();
    return (
        // Left out of the search index (src/lib/searchAdapter.ts): its text is the entries', from their frontmatter,
        // rather than /blog's own.
        <div data-pagefind-ignore>
            {/* Its bars, above its entries and below them: rules, as between each entry and the next (Parker,
                2026-12-07). */}
            <hr />
            {entries.map((entry, index) => {
                // Its page's OpenGraph image (src/app/(play)/c/[...path]/page.tsx): its own (opengraphThumbnail), or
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
                return (
                    <Fragment key={entry.href}>
                        {index > 0 && <hr />}
                        {/* classic.css makes an <article> a block, so the row is inside it. */}
                        <article>
                            <div className="flex items-start gap-4">
                                <div className="min-w-0 flex-1">
                                    <h2>
                                        <Link href={entry.href}>{entry.title}</Link>
                                    </h2>
                                    <ContentDetails metadata={entry} />
                                    {/* The description its frontmatter gives, and nothing else: never prose of the entry's
                                        own, and never a summary of it (Parker, 2026-12-07). */}
                                    {entry.description !== undefined && <p>{entry.description}</p>}
                                </div>
                                {/* Its top level with the title's: an <h2>'s top margin is 0.75em of its 1.5em
                                    (classic.css). */}
                                <Link href={entry.href} className="sunkenBorder mt-[1.125em] shrink-0" style={{ width: `${THUMBNAIL_SHARE * 100}%` }}>
                                    {/* The still as it's drawn, unoptimized: next/image's optimizer fetches a local image
                                        through a request with no headers (image-optimizer.js, Next.js 16.4.6), without the
                                        Host that /og/ draws the page from (requestOrigin, src/lib/og/pageImage.ts). A
                                        thumbnail of its own is drawn the same way. A link to the entry grows it into the
                                        entry's page while it's in view (blogTransition.tsx). */}
                                    <BlogThumbnail
                                        href={entry.href}
                                        sources={sources}
                                        src={thumbnail.url}
                                        alt={thumbnail.alt}
                                        width={thumbnail.width}
                                        height={thumbnail.height}
                                        unoptimized
                                        className="block h-auto w-full"
                                    />
                                </Link>
                            </div>
                        </article>
                    </Fragment>
                );
            })}
            <hr />
        </div>
    );
}
