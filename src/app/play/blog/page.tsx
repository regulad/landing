import type { Metadata } from "next";
import { BlogBrowser } from "@/components/ui/blogBrowser/blogBrowser";
import { FeedIcon } from "@/components/ui/feedIcon/feedIcon";
import { blogName } from "@/constants";
import { BLOG_PATH, FEED_PATH, FEED_TYPE } from "@/lib/content";
import { stillImage } from "@/lib/og/pageStill";

// /blog: the blog's entries, the pages tagged `blog` (blogEntries, src/lib/content.ts), under its name.

export const metadata: Metadata = {
    title: blogName,
    // A still of itself, as it has no counterpart on the other side.
    openGraph: { images: [stillImage(BLOG_PATH, blogName)] },
};

export default function Blog() {
    return (
        <BlogBrowser heading={
            <h1>
                {/* The blog's name is a link to its feed (src/app/rss.xml/route.ts), with the feed icon after it, drawn
                    in the heading's color as a content heading's link to itself is (`heading-link`, classicAddendum.css;
                    Parker, 2026-12-08). It's a plain link, not a <Link>, since the feed isn't a page, which its type
                    tells the mosaic (mosaic.tsx). */}
                <a href={FEED_PATH} type={FEED_TYPE} className="heading-link">
                    {blogName}
                    <FeedIcon />
                </a>
            </h1>
        } />
    );
}
