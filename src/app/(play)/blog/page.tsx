import type { Metadata } from "next";
import { BlogBrowser } from "@/components/ui/blogBrowser/blogBrowser";
import { blogName } from "@/constants";
import { BLOG_PATH } from "@/lib/content";
import { stillImage } from "@/lib/og/pageStill";

// /blog: the blog's entries, the pages tagged `blog` (blogEntries, src/lib/content.ts), under its name.

export const metadata: Metadata = {
    title: blogName,
    // A still of itself, as it has no counterpart on the other side.
    openGraph: { images: [stillImage(BLOG_PATH, blogName)] },
};

export default function Blog() {
    return (
        <>
            <h1>{blogName}</h1>
            <BlogBrowser />
        </>
    );
}
