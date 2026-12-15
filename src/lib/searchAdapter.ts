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
 * overrides. So this one takes the platform's place, and runs the platform's after it: its `modifyConfig` as it is, and
 * its `onBuildComplete` once the index and the cards are written, with the cards' files among the build's static files,
 * a hack (src/lib/og/buildCards.ts). Vercel's builder names Vercel's adapter where the environment has
 * `NEXT_ENABLE_ADAPTER=1`, as Vercel's own builds do (vercel/vercel's packages/next/src/index.ts), and the adapter
 * copies public/, with the index in it, and the build's static files into the deployment in its `onBuildComplete`
 * (`handlePublicFiles` and `handleStaticOutputs`, nextjs/adapter-vercel's packages/adapter/src/outputs.ts). Where no
 * platform names one, as under `next build` on Parker's machine, this one runs alone, and `next start` serves the index
 * from public/ and the cards from .next/static/.
 *
 * It indexes the sitemap's pages (src/app/sitemap.ts), so search finds what search engines are told of, each at its
 * path, rather than at its file's name, which Pagefind would otherwise give it. A page whose HTML Next.js didn't hand
 * over fails the build rather than going unindexed. The index goes to public/pagefind/, which is gitignored.
 */
import { readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { NextAdapter } from "next";

type BuildContext = Parameters<NonNullable<NextAdapter["onBuildComplete"]>>[0];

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

/** Writes the search index to public/pagefind/, from the prerendered HTML of the sitemap's pages. */
async function writeSearchIndex({ outputs, projectDir }: BuildContext): Promise<void> {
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
    const output = join(projectDir, "public", "pagefind");
    // So that no file of an earlier build's index is left beside this one's.
    await rm(output, { recursive: true, force: true });
    check("write the index", (await index.writeFiles({ outputPath: output })).errors);
    await close();
    console.log(`Indexed ${paths.length} pages for search, into ${output}`);
}

const platform = await platformAdapter();

const adapter: NextAdapter = {
    ...platform,
    name: platform ? `the search index and the cards, then ${platform.name}` : "the search index and the cards",
    async onBuildComplete(context) {
        await writeSearchIndex(context);
        // Loaded here rather than with the module, as the search index's packages are, since it brings in the renderer.
        const { writeCards } = await import("./og/buildCards.ts");
        const cardFiles = await writeCards(context);
        // A hack, which buildCards.ts's header explains: the platform's adapter is handed the cards' files as if
        // Next.js had listed them.
        await platform?.onBuildComplete?.({ ...context, outputs: { ...context.outputs, staticFiles: [...context.outputs.staticFiles, ...cardFiles] } });
    },
};

export default adapter;
