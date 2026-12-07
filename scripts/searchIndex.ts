/**
 * Builds the site's search index (AGENTS.md, "Search") with Pagefind, from the pages `next build` prerendered. The
 * build script runs it after `next build`, since Next.js has a page's HTML only once the build has prerendered it,
 * which makes it the other script here that something other than a person runs; by hand, after a build:
 *
 *     node scripts/searchIndex.ts
 *
 * It indexes the sitemap's pages (src/app/sitemap.ts), so search finds what search engines are told of, each at its
 * path, rather than at its file's name, which Pagefind would otherwise give it (contact.html). Each page's HTML is the
 * file Next.js wrote for it in .next/server/app/: index.html for `/`, and its path's for any other, such as
 * c/blog/dl30rock.html. That's the layout of Next.js 16.4.6's build, not an interface of it, so a page whose file
 * isn't there fails the build rather than going unindexed. The index goes to public/pagefind/, which is gitignored,
 * and which the site serves as it serves the rest of public/.
 */
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { close, createIndex } from "pagefind";

const ROOT = join(import.meta.dirname, "..");
/** Where `next build` writes the prerendered pages, and the sitemap's body beside them. */
const PRERENDERED = join(ROOT, ".next", "server", "app");
/** Where the index goes, which the site serves at /pagefind/. */
const OUTPUT = join(ROOT, "public", "pagefind");

/** Throws if Pagefind reported errors where it was asked to do `what`. */
function check(what: string, errors: string[]): void {
    if (errors.length > 0) throw new Error(`Pagefind couldn't ${what}:\n${errors.join("\n")}`);
}

const sitemap = new JSDOM(await readFile(join(PRERENDERED, "sitemap.xml.body"), "utf8"), { contentType: "application/xml" });
const paths = [...sitemap.window.document.querySelectorAll("loc")].map((loc) => new URL(loc.textContent ?? "").pathname);

const { errors, index } = await createIndex();
check("start an index", errors);
if (!index) throw new Error("Pagefind started no index");
for (const path of paths) {
    const file = join(PRERENDERED, `${path === "/" ? "index" : path.slice(1)}.html`);
    check(`index ${path}`, (await index.addHTMLFile({ url: path, content: await readFile(file, "utf8") })).errors);
}
// So that no file of an earlier build's index is left beside this one's.
await rm(OUTPUT, { recursive: true, force: true });
check("write the index", (await index.writeFiles({ outputPath: OUTPUT })).errors);
await close();
console.log(`Indexed ${paths.length} pages for search, into ${OUTPUT}`);
