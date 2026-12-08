import { Feed, type Item } from "feed";
import { blogName, siteDescription, siteOrigin, tabTitle } from "@/constants";
import { BLOG_PATH, FEED_PATH, FEED_TYPE, blogEntries, parseDay } from "@/lib/content";

// /rss.xml (FEED_PATH): the blog's feed, RSS 2.0, of its entries (blogEntries, src/lib/content.ts), newest first, as
// /blog lists them, by `feed` (jpmonette/feed). Every page's head links to it (the root layout's `alternates`), and
// /blog's heading does (src/app/(play)/blog/page.tsx). It's titled as /blog's tab is, and described as /blog is, by the
// site's description. Each entry is its title, its address at siteOrigin, as og:url and the sitemap give it, the day
// it was written, its tags, and its description, which is its frontmatter's alone, as on /blog (AGENTS.md, "Content").
// It's prerendered at build, as /blog is, since nothing in it depends on a request.

export const dynamic = "force-static";

/**
 * A frontmatter day as a time: at noon UTC, rather than parseDay's midnight, since RSS 2.0's dates carry a time, and a
 * reader shows one in its own time zone. Noon is the same day everywhere from UTC-11 to UTC+11, where midnight UTC is
 * the day before anywhere west of Greenwich.
 */
function dayTime(date: unknown): Date | undefined {
    const day = parseDay(date);
    return day && new Date(day.getTime() + 12 * 60 * 60 * 1000);
}

export async function GET() {
    const entries = await blogEntries();
    const blog = new URL(BLOG_PATH, siteOrigin).href;
    // When the feed last changed: the latest day an entry was written or updated, so the file is the same on every
    // build of the same content. Without any, `feed` gives the build's time.
    const days = entries.flatMap((entry) => [dayTime(entry["written-date"]), dayTime(entry["updated-date"])])
        .filter((day) => day !== undefined);
    const feed = new Feed({
        title: tabTitle(blogName),
        description: siteDescription,
        id: blog,
        link: blog,
        language: "en",
        updated: days.length > 0 ? new Date(Math.max(...days.map((day) => day.getTime()))) : undefined,
        feedLinks: { rss: new URL(FEED_PATH, siteOrigin).href },
    });
    for (const entry of entries) {
        const link = new URL(entry.href, siteOrigin).href;
        const written = dayTime(entry["written-date"]);
        // `feed`'s types ask every item for a date, but RSS 2.0's pubDate is optional, and `feed` writes one only for an
        // item given one (rss2.ts, 6.0.0), so an entry without a day has none.
        const item: Omit<Item, "date"> & { date?: Date } = {
            title: entry.title,
            link,
            ...(written && { date: written }),
            ...(entry.description !== undefined && { description: entry.description }),
            category: entry.tags?.map((name) => ({ name })),
        };
        feed.addItem(item as Item);
    }
    return new Response(feed.rss2(), { headers: { "Content-Type": `${FEED_TYPE}; charset=utf-8` } });
}
