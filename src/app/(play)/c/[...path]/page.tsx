import type { Metadata } from "next";
import { Fragment } from "react";
import { authorName, siteOrigin, webzoneName } from "@/constants";
import { contentHref, contentPaths, loadContent, parseDay } from "@/lib/content";
import { stillImage } from "@/lib/og/pageStill";

// A page for every MDX file in content/ but index.mdx, at its path there (src/lib/content.ts).

type Props = Readonly<{ params: Promise<{ path: string[] }> }>;

// Every page is prerendered; any other path under /c/ is a 404.
export const dynamicParams = false;

export async function generateStaticParams(): Promise<{ path: string[] }[]> {
    return (await contentPaths()).map((path) => ({ path }));
}

/**
 * The page's metadata, from its frontmatter: an article in its OpenGraph data, with every property
 * the frontmatter has a value for (Parker, 2026-12-06). Next.js copies the title, the template's
 * included, and the description into og:title and og:description, and the OpenGraph data into the
 * Twitter card's, so neither is given twice.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { path } = await params;
    const { title, description, author = authorName, tags, "written-date": written, "updated-date": updated } = (await loadContent(path)).metadata;
    const url = contentHref(path);
    return {
        title,
        // Only if it has one: a description that's there but undefined would clear the site's too.
        ...(description !== undefined && { description }),
        keywords: tags,
        openGraph: {
            type: "article",
            url: new URL(url, siteOrigin),
            siteName: webzoneName,
            locale: "en_US",
            publishedTime: written ?? undefined,
            modifiedTime: updated ?? undefined,
            authors: author,
            tags,
            // A still of itself, since it has no counterpart on the other side.
            images: [{ ...stillImage(url), alt: `${title}, a page of ${webzoneName}` }],
        },
    };
}

/**
 * A day in a page's frontmatter as Parker's old blog drew its posts' (regulad.github.io/old-blog):
 * `20 May 2021`. The page is prerendered, so the build's Node.js formats it, not the visitor's locale.
 */
const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A day in a page's frontmatter, already checked (parseDay, src/lib/content.ts). */
function Day({ date }: Readonly<{ date: string }>) {
    return <time dateTime={date}>{DAY_FORMAT.format(parseDay(date))}</time>;
}

/**
 * The page: its title as its first heading, so the file doesn't open with one; its tags under it,
 * between middle dots; and the days it was written and updated, if it gives them, as the old blog
 * drew a post's title and its date, in an <h6>. The update is a size smaller than the writing, which
 * takes an <h5> so that it can be (Parker, 2026-12-06).
 */
export default async function ContentPage({ params }: Props) {
    const { path } = await params;
    const { Content, metadata } = await loadContent(path);
    const written = metadata["written-date"];
    const updated = metadata["updated-date"];
    return (
        <>
            <h1>{metadata.title}</h1>
            {metadata.tags?.length ? (
                <p>
                    {metadata.tags.map((tag, index) => (
                        <Fragment key={tag}>{index > 0 && <> &middot; </>}{tag}</Fragment>
                    ))}
                </p>
            ) : null}
            {written != null && <h5>Written: <Day date={written} /></h5>}
            {updated != null && <h6>Updated: <Day date={updated} /></h6>}
            <Content />
        </>
    );
}
