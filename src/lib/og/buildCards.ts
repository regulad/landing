/**
 * Draws every OpenGraph card (CARDS in cards.ts) in every format (CARD_FORMATS) at build, into the build's
 * .next/static/ under CARD_FILES, which the proxy (src/proxy.ts) sends a request for a card to, by its Accept. The
 * site's adapter (src/lib/searchAdapter.ts) runs it as `next build` completes, and hands the files to the platform's
 * adapter as static files of the build's (writeCards). So no scraper waits while a card is drawn: drawn on request, on
 * a cold instance, a card took longer than GitHub's camo waits (AGENTS.md, "The OpenGraph cards").
 *
 * This is a hack. .next/static/ is Next.js's build output, not a folder Next.js offers for a project's own files, and
 * Next.js's adapter docs describe the outputs it hands an adapter, not an adapter adding to them before it hands them
 * to another. It rests on how Next.js 16.4.6 lists .next/static/ (build-complete.js), serves it under `next start`
 * (router-server.js), and marks some of its folders immutable, and on how Vercel's adapter deploys a static file
 * (nextjs/adapter-vercel's packages/adapter/src/outputs.ts), any of which an upgrade could change. It's in place of
 * public/, where Parker didn't want the cards (2026-12-15).
 *
 * The cards' pages come from the build's own files, which Next.js hands the adapter (`outputs`, "Output Types" in
 * Next.js's adapter docs), rather than over HTTP, since no deployment is serving them yet (buildSite): each page's HTML,
 * a prerender's fallback, and the files under /_next/static/, static files. public/ isn't among them, and no page draws
 * a file of its, which the build would fail for (below). Nothing in the build serves next/image's /_next/image, so
 * it's done here as Next.js 16.4.6's own optimizer does it, with sharp (optimized). A file the build doesn't have fails
 * the build, as a fetch with an error status fails a card drawn on request.
 *
 * It imports nothing Node.js can't load by itself, as the adapter doesn't, and the adapter loads it only as a build
 * completes, since Next.js loads the adapter for every command, `next dev` included.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { performance } from "node:perf_hooks";
import type { AdapterOutput, NextAdapter } from "next";
// With its extension, which Node.js's resolution of an ES module needs, since next has no `exports`.
import { AdapterOutputType } from "next/constants.js";
import sharp from "sharp";
import { CARD_FILES, CARDS, cardFile, cardFileUrl } from "./cards.ts";
import { CARD_FORMATS } from "./formats.ts";
import type { Site } from "./pageImage.ts";
import { checkWeight, pairCard } from "./pairCard.ts";

type BuildContext = Parameters<NonNullable<NextAdapter["onBuildComplete"]>>[0];

/** The origin the build's pages are drawn at: a reserved name (RFC 6761's .invalid), since nothing is fetched from it. */
const BUILD_ORIGIN = "http://build.invalid";

/** next/image's optimizer, which a page's images go through. */
const IMAGE_OPTIMIZER = "/_next/image";

/** The Content-Type of each kind of file the pages draw with, by extension: their stylesheets, fonts and images. */
const CONTENT_TYPES: Record<string, string> = {
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".avif": "image/avif",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
};

/**
 * `pathname` as a URL has it, percent-encoded. Next.js 16.4.6 hands a page over at its path as it is, where a URL has it
 * percent-encoded (searchAdapter.ts), and the URL parser leaves an escape as it is, so either comes out the same.
 *
 * On Windows, it hands a file under /_next/static/ over at `/_next/static/\css\<hash>.css`: it joins the file's path
 * under .next/static/, which recursiveReadDir gives with the platform's separators and a leading one
 * (next/dist/lib/recursive-readdir.js), with path.posix.join, which takes a backslash for a name's own character
 * (build-complete.js). So its separators are made slashes, and the doubled one after `static` one. On Linux, as on
 * Vercel, the path comes clean, and this leaves it as it is.
 */
const urlPathname = (pathname: string): string => new URL(pathname.replaceAll("\\", "/").replace(/\/{2,}/g, "/"), BUILD_ORIGIN).pathname;

/**
 * `bytes`, an image of the site's, as next/image's optimizer answers a request for it at `width` and `quality`, in WebP
 * if `webp`, which `href` names (imageOptimizerTransform and optimizeImage in Next.js 16.4.6's
 * next/dist/server/image-optimizer/transform.js). An animated image is sent as it is. Any other is turned by its EXIF
 * orientation, narrowed to `width`, never widened, and encoded at `quality`: in WebP if `webp`, and otherwise in its own
 * format, mozjpeg's encoder for a JPEG, but for a WebP or an AVIF, which becomes a JPEG. The photo store takes no other
 * format (PHOTO_EXTENSIONS in src/lib/photoStore.ts), so one fails the build.
 */
async function optimized(bytes: Buffer, width: number, quality: number, webp: boolean, href: string): Promise<{ bytes: Buffer; type: string }> {
    const { format, pages = 1 } = await sharp(bytes).metadata();
    if (pages > 1 && (format === "gif" || format === "png" || format === "webp")) return { bytes, type: `image/${format}` };
    const image = sharp(bytes).rotate().resize(width, undefined, { withoutEnlargement: true });
    if (webp) return { bytes: await image.webp({ quality }).toBuffer(), type: "image/webp" };
    switch (format) {
        case "jpeg":
        case "webp":
        // sharp's name for AVIF, which it reads through libheif.
        case "heif":
            return { bytes: await image.jpeg({ quality, mozjpeg: true }).toBuffer(), type: "image/jpeg" };
        case "png":
            return { bytes: await image.png({ quality }).toBuffer(), type: "image/png" };
        case "gif":
            return { bytes: await image.gif().toBuffer(), type: "image/gif" };
        default:
            throw new Error(`${href} is a ${format ?? "picture of no known format"}, which a card can't draw`);
    }
}

/** The site as the build has it, from `outputs`, at BUILD_ORIGIN. */
function buildSite(outputs: BuildContext["outputs"]): Site {
    /** Each file the build has, by its URL's path: its path on disk, and its Content-Type. */
    const files = new Map<string, { path: string; type: string }>();
    for (const output of outputs.staticFiles) {
        files.set(urlPathname(output.pathname), { path: output.filePath, type: CONTENT_TYPES[extname(output.pathname).toLowerCase()] ?? "application/octet-stream" });
    }
    // A page's HTML is its prerender's fallback, as a route handler's body is; the prerenders of a page's payload and
    // segments are at other paths (.rsc).
    for (const output of outputs.prerenders) {
        const path = output.fallback?.filePath;
        const type = output.fallback?.initialHeaders?.["content-type"];
        if (path && !files.has(urlPathname(output.pathname))) files.set(urlPathname(output.pathname), { path, type: (Array.isArray(type) ? type[0] : type) ?? "text/html; charset=utf-8" });
    }

    /** The file at `pathname`, read, failing the build for one it doesn't have. */
    const read = async (pathname: string, url: string) => {
        const file = files.get(urlPathname(pathname));
        if (!file) throw new Error(`The build has no file for ${url}, which a card draws`);
        return { bytes: await readFile(file.path), type: file.type };
    };

    /** Each response's body and Content-Type, by URL, so that an image is resized once however many frames draw it. */
    const cache = new Map<string, Promise<{ bytes: Buffer; type: string }>>();
    const respond = async (url: URL, webp: boolean) => {
        if (url.pathname !== IMAGE_OPTIMIZER) return read(url.pathname, url.href);
        const source = new URL(url.searchParams.get("url") ?? "", url);
        const width = Number(url.searchParams.get("w"));
        const quality = Number(url.searchParams.get("q"));
        if (source.origin !== url.origin || !(width > 0) || !(quality > 0)) throw new Error(`${url.href} isn't an image of the site's that a card can draw`);
        return optimized((await read(source.pathname, url.href)).bytes, width, quality, webp, url.href);
    };

    return {
        origin: BUILD_ORIGIN,
        async fetch(href, init) {
            const url = new URL(href);
            if (url.origin !== BUILD_ORIGIN) throw new Error(`A card drew ${href}, which isn't the site's`);
            // As next/image's optimizer chooses, from the formats it makes, which the site leaves at Next.js's default,
            // WebP alone (`images.formats`): the one the request's Accept names, and none for a request that names none,
            // as Takumi's fetches don't (getSupportedMimeType in next/dist/server/image-optimizer.js).
            const webp = new Headers(init?.headers).get("accept")?.includes("image/webp") ?? false;
            // The query is the build's, such as Vercel's ?dpl= on /_next/static/, but for the optimizer's.
            const key = url.pathname === IMAGE_OPTIMIZER ? `${url.href} ${webp}` : url.pathname;
            if (!cache.has(key)) cache.set(key, respond(url, webp));
            const { bytes, type } = await cache.get(key)!;
            return new Response(new Uint8Array(bytes), { headers: { "Content-Type": type } });
        },
    };
}

/**
 * Draws every card in every format into the build's .next/static/ under CARD_FILES, from the build that `outputs`
 * describes, and returns the files as static files of the build's, to be added to `outputs.staticFiles`, which Next.js
 * listed from .next/static/ before they were drawn (handleBuildComplete in next/dist/build/adapter/build-complete.js).
 * Each is described as Next.js describes a file of .next/static/'s there, with no `immutableHash`, since its name holds
 * no hash of it. `next start` serves them as any file of .next/static/'s, which it lists as it starts, and Vercel's
 * adapter puts each of `outputs.staticFiles` in the deployment at its `pathname` (`handleStaticOutputs`,
 * nextjs/adapter-vercel's packages/adapter/src/outputs.ts).
 */
export async function writeCards({ outputs, distDir }: BuildContext): Promise<AdapterOutput["STATIC_FILE"][]> {
    const site = buildSite(outputs);
    // Next.js empties .next/ as a build starts, but for its cache and its own logs (`cleanDistDir`), so no card of an
    // earlier build's is there.
    const files: AdapterOutput["STATIC_FILE"][] = [];
    for (const card of CARDS) {
        const startedMs = performance.now();
        const drawn = await pairCard(site, card, CARD_FORMATS);
        const sizes: string[] = [];
        for (const [format, image] of drawn) {
            checkWeight(image, `${card.what} (${format})`);
            const id = join("static", CARD_FILES, cardFile(card, format));
            const filePath = join(distDir, id);
            await mkdir(dirname(filePath), { recursive: true });
            await writeFile(filePath, image);
            files.push({ type: AdapterOutputType.STATIC_FILE, id, pathname: cardFileUrl(card, format), filePath, immutableHash: undefined });
            sizes.push(`${format} ${(image.length / 1e6).toFixed(2)} MB`);
        }
        console.log(`Drew ${card.what} in ${((performance.now() - startedMs) / 1000).toFixed(1)} s: ${sizes.join(", ")}`);
    }
    return files;
}
