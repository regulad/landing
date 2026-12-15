/**
 * The site's deployment adapter (Next.js's `adapterPath`, next.config.ts), which builds the search index (AGENTS.md,
 * "Search") from the pages `next build` prerendered, draws the OpenGraph cards from the build's files
 * (src/lib/og/buildCards.ts), and then hands the build to the platform's own adapter, if one is named. Node.js loads it
 * as it is, as it does the MDX plugins beside it, so it imports nothing it can't load by itself.
 *
 * Next.js hands an adapter's `onBuildComplete` every page it prerendered, each with the file its HTML is in
 * (`outputs.prerenders`, "Output Types" in Next.js's adapter docs), which is the interface the index is built from,
 * rather than the layout of .next/, where those files are, which isn't one: under an adapter, Next.js 16.4.6 writes
 * them to .next/server/route-cache/, under a hash of each route (`getRouteCacheKey`), rather than to .next/server/app/.
 * A script that read .next/server/app/ after `next build` built the index at first, and failed on Vercel, which builds
 * through its own adapter (2026-12-07).
 *
 * A project names one adapter, and a platform names its own by `NEXT_ADAPTER_PATH`, which a project's `adapterPath`
 * overrides. So this one takes the platform's place, and runs the platform's after it: its `modifyConfig` before this
 * one's own, and its `onBuildComplete` once the index and the cards are written. Vercel's builder names Vercel's adapter
 * where the environment has `NEXT_ENABLE_ADAPTER=1`, as Vercel's own builds do (vercel/vercel's
 * packages/next/src/index.ts). Where no platform names one, as under `next build` on Parker's machine, this one runs
 * alone.
 *
 * The files it makes, the index and the cards, go in the build's .next/static/, each in a folder of the site's whose
 * name starts with `_` (OWN_FOLDERS), and nothing goes in public/, by Parker's decision (2026-12-15): Vercel sends every
 * file of public/'s with `Cache-Control: public, max-age=0, must-revalidate`, so a browser asks for it again each time
 * it's used. This is a hack. .next/static/ is Next.js's build output, not a folder Next.js offers for a project's own
 * files, and Next.js's adapter docs describe the outputs it hands an adapter, not an adapter adding to them before it
 * hands them to another. Next.js lists the build's static files, `outputs.staticFiles`, from .next/static/ before it runs
 * the adapter (handleBuildComplete in next/dist/build/adapter/build-complete.js), so the platform's adapter is handed
 * them with the site's own files added (ownStaticFiles). `next start` serves every file .next/static/ has as it starts,
 * and Vercel's adapter puts each static file it's handed in the deployment at its `pathname` (`handleStaticOutputs`,
 * nextjs/adapter-vercel's packages/adapter/src/outputs.ts). Next.js 16.4.6 marks immutable only the files of its own
 * folders of /_next/static/ on Vercel (`onMatch` in build-complete.js), and every file there under `next start` where
 * the response has no Cache-Control yet (next/dist/server/lib/router-server.js), so each of the site's files is given
 * its Cache-Control: the index's by routes this adds to those the platform's adapter applies to a file it found
 * (INDEX_ON_MATCH), or under `next start` by headers this adds to the config (withIndexCaching), and the cards' by the
 * proxy (src/proxy.ts). Any of that is how Next.js 16.4.6 and Vercel's adapter work rather than anything either
 * promises, so an upgrade of either could break it.
 *
 * It indexes the sitemap's pages (src/app/sitemap.ts), so search finds what search engines are told of, each at its
 * path, rather than at its file's name, which Pagefind would otherwise give it. A page whose HTML Next.js didn't hand
 * over fails the build rather than going unindexed.
 */
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import type { AdapterOutput, NextAdapter } from "next";
// With its extension, which Node.js's resolution of an ES module needs, since next has no `exports`.
import { AdapterOutputType, PHASE_DEVELOPMENT_SERVER } from "next/constants.js";
import { CARD_FILES } from "./og/cards.ts";
import { PAGEFIND_FILES, PAGEFIND_FILES_URL } from "./pagefind.ts";

type BuildContext = Parameters<NonNullable<NextAdapter["onBuildComplete"]>>[0];
type Config = Parameters<NonNullable<NextAdapter["modifyConfig"]>>[0];

/** The folders of .next/static/ the adapter writes the site's own files into: the search index's and the cards'. */
const OWN_FOLDERS = [PAGEFIND_FILES, CARD_FILES];

/** A Cache-Control that has a browser ask again each time, as Vercel sends for a static file but Next.js's own. */
const REVALIDATE = "public, max-age=0, must-revalidate";

/** A Cache-Control that has a browser keep a file for good, for one whose name holds its hash: Next.js's own. */
const IMMUTABLE = "public, max-age=31536000, immutable";

/**
 * The paths under PAGEFIND_FILES_URL of the search index's files whose names hold a hash, as a regular expression:
 * Pagefind 1.6.0's fragments, its index's chunks, its filters, and its metadata (`pagefind.<language>_<hash>.pf_meta`).
 * Pagefind's module, its worker and its WebAssembly have no hash in their names, and pagefind-entry.json, which names
 * the metadata, Pagefind asks for with a query of the time (`loadEntry` in pagefind.js), so neither Vercel nor a browser
 * keeps it.
 */
const HASHED = String.raw`(?:fragment|index|filter)/[^/]+|pagefind\.[^/]+\.pf_meta`;

/**
 * The routes that make the index's hashed files IMMUTABLE on the platform's adapter, among those it applies only to a
 * request that found a file (`routing.onMatch`), where Next.js puts the rule that marks its own (build-complete.js).
 * Vercel's adapter puts them after its `hit` phase (`extractOnMatchRoutes` in nextjs/adapter-vercel's
 * packages/adapter/src/routing.ts), and sends the rest of the index with REVALIDATE, as any static file. The config's
 * headers would reach it in `routing.beforeMiddleware` instead, applied whether a file was found or not: on Vercel, a
 * missing fragment's 404 was immutable for a year, where a missing chunk of Next.js's own was REVALIDATE (2026-12-15).
 * PAGEFIND_FILES_URL holds no character a regular expression treats specially.
 */
const INDEX_ON_MATCH = [{ sourceRegex: `^${PAGEFIND_FILES_URL}/(?:${HASHED})$`, headers: { "cache-control": IMMUTABLE } }];

/** The platform's adapter, loaded as Next.js loads one (`handleBuildComplete` in next/dist/build/adapter/build-complete.js). */
async function platformAdapter(): Promise<NextAdapter | undefined> {
    const path = process.env.NEXT_ADAPTER_PATH;
    if (!path) return undefined;
    const loaded = await import(pathToFileURL(createRequire(import.meta.url).resolve(path)).href);
    return loaded.default || loaded;
}

/** Throws if Pagefind reported errors where it was asked to do `what`. */
function check(what: string, errors: string[]): void {
    if (errors.length > 0) throw new Error(`Pagefind couldn't ${what}:\n${errors.join("\n")}`);
}

/** Writes the search index to .next/static/ under PAGEFIND_FILES, from the prerendered HTML of the sitemap's pages. */
async function writeSearchIndex({ outputs, distDir }: BuildContext): Promise<void> {
    // Loaded here rather than with the module, which Next.js loads for every command, `next dev` included.
    const [{ JSDOM }, { close, createIndex }] = await Promise.all([import("jsdom"), import("pagefind")]);

    /**
     * `pathname` as a URL has it, percent-encoded. Next.js 16.4.6 hands a page over at its path as it is, such as
     * `/play/blog/space test`, where the sitemap's URL for it has `/play/blog/space%20test` (2026-12-08). The URL parser
     * encodes what a pathname has to, and leaves an escape as it is, so either comes out the same.
     */
    const urlPathname = (pathname: string): string => new URL(pathname, "http://pathname.invalid").pathname;

    /**
     * The file holding the response the build prerendered for `pathname`, as a URL has it: a page's HTML, which Next.js
     * hands over as a prerender's fallback, or the sitemap's XML, which it hands over as a static file (Next.js 16.4.6).
     */
    const prerendered = (pathname: string): string => {
        const file =
            outputs.prerenders.find((output) => urlPathname(output.pathname) === pathname)?.fallback?.filePath ??
            outputs.staticFiles.find((output) => urlPathname(output.pathname) === pathname)?.filePath;
        if (!file) throw new Error(`The build prerendered no file for ${pathname}, which the search index needs`);
        return file;
    };

    const sitemap = new JSDOM(await readFile(prerendered("/sitemap.xml"), "utf8"), { contentType: "application/xml" });
    const paths = [...sitemap.window.document.querySelectorAll("loc")].map((loc) => new URL(loc.textContent ?? "").pathname);

    const { errors, index } = await createIndex();
    check("start an index", errors);
    if (!index) throw new Error("Pagefind started no index");
    for (const path of paths) {
        const content = await readFile(prerendered(path), "utf8");
        check(`index ${path}`, (await index.addHTMLFile({ url: path, content })).errors);
    }
    // Next.js empties .next/ as a build starts, but for its cache and its own logs (`cleanDistDir`), so no file of an
    // earlier build's index is there.
    const output = join(distDir, "static", PAGEFIND_FILES);
    check("write the index", (await index.writeFiles({ outputPath: output })).errors);
    await close();
    console.log(`Indexed ${paths.length} pages for search, into ${output}`);
}

/**
 * The files the adapter wrote into OWN_FOLDERS, as static files of the build's, each described as Next.js describes a
 * file of .next/static/'s (handleBuildComplete), with no `immutableHash`, which Next.js gives only a name it hashed.
 */
async function ownStaticFiles(distDir: string): Promise<AdapterOutput["STATIC_FILE"][]> {
    const files: AdapterOutput["STATIC_FILE"][] = [];
    for (const folder of OWN_FOLDERS) {
        for (const entry of await readdir(join(distDir, "static", folder), { recursive: true, withFileTypes: true })) {
            if (!entry.isFile()) continue;
            const filePath = join(entry.parentPath, entry.name);
            const id = relative(distDir, filePath);
            files.push({ type: AdapterOutputType.STATIC_FILE, id, pathname: `/_next/${id.split(sep).join("/")}`, filePath, immutableHash: undefined });
        }
    }
    return files;
}

/**
 * `config` with the search index's Cache-Control for `next start`, where no platform's adapter is handed
 * INDEX_ON_MATCH: REVALIDATE for its files, and IMMUTABLE for those whose names hold a hash (HASHED). A later header for
 * the same path takes the place of an earlier one (Next.js's `headers` docs). `next start` replaces a 404's headers
 * with `no-store`, so a missing file isn't kept.
 */
function withIndexCaching(config: Config): Config {
    const { headers } = config;
    return {
        ...config,
        async headers() {
            return [
                ...((await headers?.()) ?? []),
                { source: `${PAGEFIND_FILES_URL}/:path*`, headers: [{ key: "Cache-Control", value: REVALIDATE }] },
                { source: `${PAGEFIND_FILES_URL}/:file(${HASHED})`, headers: [{ key: "Cache-Control", value: IMMUTABLE }] },
            ];
        },
    };
}

const platform = await platformAdapter();

const adapter: NextAdapter = {
    ...platform,
    name: platform ? `the search index and the cards, then ${platform.name}` : "the search index and the cards",
    async modifyConfig(config, context) {
        const modified = (await platform?.modifyConfig?.(config, context)) ?? config;
        // Not for a platform's adapter, which is handed INDEX_ON_MATCH instead, nor under `next dev`, which has no build,
        // so no index, and for which Next.js warns of a Cache-Control under /_next/ that it "can break Next.js
        // development behavior" (load-custom-routes.js), as it warns under `next build`.
        return platform || context.phase === PHASE_DEVELOPMENT_SERVER ? modified : withIndexCaching(modified);
    },
    async onBuildComplete(context) {
        await writeSearchIndex(context);
        // Loaded here rather than with the module, as the search index's packages are, since it brings in the renderer.
        const { writeCards } = await import("./og/buildCards.ts");
        await writeCards(context);
        // The hack (above): the platform's adapter is handed the site's own files as if Next.js had listed them, and the
        // index's routes among Next.js's own.
        const staticFiles = [...context.outputs.staticFiles, ...(await ownStaticFiles(context.distDir))];
        const routing = { ...context.routing, onMatch: [...context.routing.onMatch, ...INDEX_ON_MATCH] };
        await platform?.onBuildComplete?.({ ...context, routing, outputs: { ...context.outputs, staticFiles } });
    },
};

export default adapter;
