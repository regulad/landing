import { Agent, cacheStores, fetch, interceptors, type RequestInit as UndiciRequestInit } from "undici";

// The HTTP client the OpenGraph images fetch everything through: the site's own pages and the
// stylesheets, fonts and images they use (pageImage.ts). It keeps responses in this process's
// memory as RFC 9111 has a shared cache keep them (undici's cache interceptor), so a server
// instance drawing an image reuses what it fetched for an earlier one, as far as each response's
// Cache-Control lets it. On Vercel, a deployment's stylesheets, fonts and images (/_next/static,
// /_next/image) are `public,max-age=31536000,immutable` and come from memory; its pages are
// `public, max-age=0, must-revalidate`, and are asked after again with If-None-Match.
//
// FLink fetches other sites' pages and icons through it too, as the pages it's on are built
// (src/lib/favicon.ts), so an icon that links on several pages share is fetched once, as far as
// its Cache-Control lets it.
//
// It's undici's own fetch, which its dispatchers are made for, rather than Node.js's, which bundles
// a copy of undici of its own (undici's docs, "Undici vs. built-in fetch").

/** The client: an Agent whose responses go through an in-memory cache. */
const cachingAgent = new Agent().compose(interceptors.cache({ store: new cacheStores.MemoryCacheStore() }));

/** A fetch that was answered with an error status. */
export class FetchError extends Error {
    constructor(
        readonly url: string,
        readonly status: number,
        statusText: string,
    ) {
        super(`Fetching ${url}: ${status} ${statusText}`);
    }
}

/**
 * `url` fetched through the cache, failing with a FetchError on an error status. It takes and gives
 * the Fetch API's standard types, as Takumi's `fetch` option does, though undici implements them.
 * It adds no headers of its own: pageImage.ts adds the protection bypass for the site's own origin
 * only, so the secret never reaches another site.
 */
export async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
    const response = await fetch(url, { ...(init as UndiciRequestInit), dispatcher: cachingAgent });
    if (!response.ok) throw new FetchError(url, response.status, response.statusText);
    return response as unknown as Response;
}
