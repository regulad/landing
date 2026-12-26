import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogReadEvent } from "@/components/ui/blogReadEvent/blogReadEvent";
import { MetadataBlock } from "@/components/ui/metadataBlock/metadataBlock";
import { authorName, siteOrigin, webzoneName } from "@/constants";
import { contentHref, contentPaths, isBlogEntry, loadContent, resolveContentPath } from "@/lib/content";
import { pageImage } from "@/lib/og/pageStill";
import { enabled as reporting } from "../../../../sentry.dsn";

// A page for every MDX file in content/ but index.mdx, at /play/ and its path there (src/lib/content.ts), beside the
// play side's own pages under /play, which no file's path may be.

type Props = Readonly<{ params: Promise<{ path: string[] }> }>;

// Every page is prerendered; any other path under /play/ that isn't one of the play side's own pages is a 404.
export const dynamicParams = false;

export async function generateStaticParams(): Promise<{ path: string[] }[]> {
    return (await contentPaths()).map((path) => ({ path }));
}

/** The path under content/ of the page that `params` are for (resolveContentPath), or a 404. */
async function contentPath(params: Props["params"]): Promise<string[]> {
    return (await resolveContentPath((await params).path)) ?? notFound();
}

/**
 * The page's metadata, from its frontmatter: an article in its OpenGraph data, with every property
 * the frontmatter has a value for (Parker, 2026-12-06). Next.js copies the title, the template's
 * included, and the description into og:title and og:description, and the OpenGraph data into the
 * Twitter card's, so neither is given twice.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const path = await contentPath(params);
    const {
        title, description, author = authorName, tags, "publish-date": published, "updated-date": updated, opengraphThumbnail,
    } = (await loadContent(path)).metadata;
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
            publishedTime: published ?? undefined,
            modifiedTime: updated ?? undefined,
            authors: author,
            tags,
            // Its own, if its frontmatter names one, or else a still of itself, since it has no counterpart on the other
            // side.
            images: [pageImage(url, title, opengraphThumbnail)],
        },
    };
}

/**
 * The page: its metadata block (MetadataBlock), its title as its first heading, so the file doesn't open
 * with one, and under it its tags and the days it was published and updated, over its title background if
 * it has one; then a rule across the column, and the file's body (Parker, 2026-12-08). A blog entry sends Google
 * Analytics an event once it's been read (BlogReadEvent), which draws nothing, where Google Analytics is loaded: on
 * Vercel's production deployments alone (src/app/layout.tsx).
 */
export default async function ContentPage({ params }: Props) {
    const path = await contentPath(params);
    const { Content, metadata, wordCount } = await loadContent(path);
    return (
        <>
            <MetadataBlock metadata={metadata} />
            <hr />
            <Content />
            {reporting && isBlogEntry(metadata) && <BlogReadEvent slug={path.join("/")} words={wordCount} />}
        </>
    );
}
