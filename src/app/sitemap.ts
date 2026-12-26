import type { MetadataRoute } from "next";
import { siteOrigin } from "@/constants";
import { BLOG_PATH, contentHref, contentPaths, loadContent } from "@/lib/content";
import { PAIRS } from "@/lib/pairs";

/**
 * /sitemap.xml, for search engines (AGENTS.md, "Search engines"): every page of the site at its
 * address at siteOrigin, on every deployment, as og:url gives it. That's the clapboard's pairs, /play/blog,
 * and the play side's content pages; a new page outside them adds itself here. It's prerendered at
 * build, since nothing in it depends on a request.
 *
 * A content page gives the day it was updated, or else published, as its lastmod. The paired pages and
 * /play/blog give none: Google uses a lastmod only if it's "consistently and verifiably" accurate, and its docs ask
 * for one left out over one guessed ("Build and submit a sitemap"; "Sitemaps FAQs", 2008). No page
 * gives a changefreq or priority, which Google ignores.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const content = await Promise.all(
        (await contentPaths()).map(async (path) => {
            const metadata = (await loadContent(path)).metadata;
            const lastModified = metadata["updated-date"] ?? metadata["publish-date"];
            return { href: contentHref(path), ...(lastModified != null && { lastModified }) };
        }),
    );
    // Content in path order, so the file comes out the same whichever order the file system lists it in.
    content.sort((a, b) => a.href.localeCompare(b.href));
    return [...[...PAIRS.flat(), BLOG_PATH].map((href) => ({ href })), ...content].map(({ href, ...entry }) => ({
        url: new URL(href, siteOrigin).href,
        ...entry,
    }));
}
