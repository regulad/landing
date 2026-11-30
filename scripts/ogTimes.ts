/**
 * Times every OpenGraph image the site serves, in each format it comes in, and prints a Markdown table of each one's
 * size and time against the limits an image has to meet (src/lib/og/limits.ts; AGENTS.md, "The OpenGraph cards").
 * Parker runs it by hand before and after a change to the images, to see what the change did:
 *
 *     node scripts/ogTimes.ts [base URL]
 *
 * The base URL is a server's already running the site, http://localhost:3000 unless it's given: `next dev`, which
 * PRODUCTION_SCALAR was measured against. Nothing runs it for the build or in CI: its times are this machine's, and
 * PRODUCTION_SCALAR, which turns them into production's, was measured on this machine alone. Leave the server
 * otherwise idle and the tree unchanged while it runs: other requests compete for the processor, and next dev
 * rebuilds what a change touches. The table goes to stdout, and Node.js's warnings to stderr.
 *
 * It finds the images as a scraper would: the og:image of every page a link reaches from START_PAGES, and /_github in
 * each colour scheme (COLOR_SCHEMES), which no page links to. It requests each image once untimed, so that next dev
 * compiling its route isn't timed, then once in each format (CARD_TYPES), one request at a time, so that they don't
 * compete for the processor. A format an image doesn't come in, which is answered 406, is left out.
 *
 * An image's local time is the time to its response's headers, which come with the whole body, once the image is
 * drawn. Production's is PRODUCTION_SCALAR times that, and the network's share (networkMs) is added to it unscaled.
 */
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import { JSDOM } from "jsdom";
import { COLOR_SCHEMES } from "../src/lib/og/colorScheme.ts";
import { CARD_TYPES, type CardFormat } from "../src/lib/og/formats.ts";
import { CARD_BYTE_LIMIT, FETCH_TIME_LIMIT_MS, networkMs } from "../src/lib/og/limits.ts";

/**
 * How many times as long production takes to draw an image as this machine's `next dev`: measured 2026-11-29 on /'s
 * card as WebP, 36.6–37.2 s on production against 10.3–10.4 s here, about 3.6 times, which Parker rounded to 4. After
 * the optimizations, /_github's WebP took 2.7–3.0 s on production against 1.03 s here (2026-11-30), about 2.7 times,
 * but Parker kept 4: overestimating production leaves the headroom a card needs.
 */
const PRODUCTION_SCALAR = 4;

/** The pages the search for og:images starts from: each side's home. */
const START_PAGES = ["/", "/play"];

/** An image to time: the page that names it, or itself if none does, and its path and query. */
interface Image {
    readonly label: string;
    readonly path: string;
}

/** Every page of the site at `base` that a link reaches from START_PAGES, by its og:images, then /_github's. */
async function findImages(base: string): Promise<Image[]> {
    const images = new Map<string, string>();
    const seen = new Set<string>();
    const queue = [...START_PAGES];
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
        if (seen.has(path)) continue;
        seen.add(path);
        const response = await fetch(new URL(path, base));
        // A redirect's target is the page, once.
        const page = new URL(response.url).pathname;
        if (page !== path && seen.has(page)) continue;
        seen.add(page);
        if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html")) continue;
        const { window } = new JSDOM(await response.text(), { url: response.url });
        // A DOM Document: @types/jsdom's window gives it as any.
        const document: Document = window.document;
        for (const meta of document.querySelectorAll('meta[property="og:image"]')) {
            // On the base's origin, whatever origin the page names: a production build names production's.
            const image = new URL(meta.getAttribute("content") ?? "", base);
            const imagePath = image.pathname + image.search;
            if (!images.has(imagePath)) images.set(imagePath, page);
        }
        for (const link of document.querySelectorAll("a[href]")) {
            const url = new URL(link.getAttribute("href") ?? "", response.url);
            if (url.origin === new URL(base).origin) queue.push(url.pathname);
        }
        window.close();
    }
    for (const scheme of COLOR_SCHEMES) images.set(`/_github?mode=${scheme}`, `/_github?mode=${scheme}`);
    return Array.from(images, ([path, label]) => ({ label, path }));
}

/** `ms` as seconds, to two places. */
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

const base = process.argv[2] ?? "http://localhost:3000";
const images = await findImages(base);
for (const { path } of images) await (await fetch(new URL(path, base), { headers: { accept: CARD_TYPES.png } })).arrayBuffer();

const commit = execFileSync("git", ["describe", "--always", "--dirty"], { encoding: "utf8" }).trim();
console.log(`Measured ${new Date().toISOString()} on ${base}, at ${commit}.\n`);
console.log(`| Image | Format | Size | Compute, local | Compute, production (×${PRODUCTION_SCALAR}) | Network | Estimated fetch | Over ${seconds(FETCH_TIME_LIMIT_MS)} by |`);
console.log("|---|---|--:|--:|--:|--:|--:|--:|");
for (const { label, path } of images) {
    for (const format of Object.keys(CARD_TYPES) as CardFormat[]) {
        const started = performance.now();
        const response = await fetch(new URL(path, base), { headers: { accept: CARD_TYPES[format] } });
        const local = performance.now() - started;
        const bytes = (await response.arrayBuffer()).byteLength;
        if (response.status === 406) continue;
        if (!response.ok) {
            console.log(`| ${label} | ${format} | HTTP ${response.status} | | | | | |`);
            continue;
        }
        const production = local * PRODUCTION_SCALAR;
        const network = networkMs(bytes);
        const fetchMs = production + network;
        const size = `${(bytes / 1e6).toFixed(2)} MB${bytes > CARD_BYTE_LIMIT ? " (over the limit)" : ""}`;
        const over = fetchMs >= FETCH_TIME_LIMIT_MS ? seconds(fetchMs - FETCH_TIME_LIMIT_MS) : "under";
        console.log(`| ${label} | ${format} | ${size} | ${seconds(local)} | ${seconds(production)} | ${seconds(network)} | ${seconds(fetchMs)} | ${over} |`);
    }
}
