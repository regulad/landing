import type { MetadataRoute } from "next";
import { siteOrigin } from "@/constants";

/**
 * /robots.txt (AGENTS.md, "Search engines"): every crawler may crawl every page, as without one, and
 * it names the sitemap, which is how a search engine that isn't told of it finds it (Google's "Build
 * and submit a sitemap"). Preview deployments need no rules of their own: Vercel sends them with
 * `X-Robots-Tag: noindex`.
 */
export default function robots(): MetadataRoute.Robots {
    return {
        rules: { userAgent: "*", allow: "/" },
        sitemap: new URL("/sitemap.xml", siteOrigin).href,
    };
}
