// The site's search in the browser (AGENTS.md, "Search"): Pagefind's module, pagefind.js, which the
// build writes to .next/static/ under PAGEFIND_FILES with the index, a hack (src/lib/searchAdapter.ts),
// and which searches in a Web Worker of its own. It's loaded from the site as it runs rather than
// bundled, since it's the build's output and finds the index beside itself, as Pagefind's JavaScript
// API documentation has it. Pagefind publishes types only for its Node.js API, so these are the parts
// of the browser's the site uses, as Pagefind 1.6.0 gives them. It imports nothing, so that Node.js
// can load it for the adapter.

/**
 * The search's page, src/app/play/search/, which the play side's search box goes to (SearchBox),
 * with what's typed as `q`.
 */
export const SEARCH_PATH = "/play/search";

/** A page a search found, as a result's `data()` gives it. */
export type FoundPage = {
    /** Its path, as the index has it (src/lib/searchAdapter.ts). */
    url: string;
    /** The stretch of its text where the terms were found, as HTML, each found word in a <mark>. */
    excerpt: string;
    /** Its title among them: its first <h1>, or its <title> without one. */
    meta: { title?: string };
};

/** The parts of pagefind.js the site uses. */
type Pagefind = {
    options(options: { baseUrl: string }): Promise<void>;
    init(): Promise<void>;
    preload(term: string): Promise<void>;
    search(term: string): Promise<{ results: { data(): Promise<FoundPage> }[] }>;
};

/**
 * The folder of the build's .next/static/ the search index goes in, with Pagefind's module, which
 * Next.js serves at /_next/static/. Its `_` sets it apart from Next.js's own folders there, as the
 * cards' does (CARD_FILES in src/lib/og/cards.ts).
 */
export const PAGEFIND_FILES = "_pagefind";

/** Where the index is served (src/lib/searchAdapter.ts). */
export const PAGEFIND_FILES_URL = `/_next/static/${PAGEFIND_FILES}`;

/** Pagefind's module, which finds the index beside itself. */
const PAGEFIND_URL = `${PAGEFIND_FILES_URL}/pagefind.js`;

/** Pagefind's module, started; null until it's asked for, and after a load that failed, so it's tried again. */
let pagefind: Promise<Pagefind> | null = null;

function loadPagefind(): Promise<Pagefind> {
    if (!pagefind) {
        // Left to the browser by both bundlers: it's a file of the site's, not a module of the build's.
        const loading = import(/* webpackIgnore: true */ /* turbopackIgnore: true */ PAGEFIND_URL).then(async (module: Pagefind) => {
            // The index has each page at its path from the site's root (src/lib/searchAdapter.ts), which Pagefind would
            // otherwise put under the folder above its own, /_next/static/ (`getDefaultBaseUrl` in pagefind.js, Pagefind
            // 1.6.0). Given before `init`, the options are the instance's from its start.
            await module.options({ baseUrl: "/" });
            await module.init();
            return module;
        });
        pagefind = loading;
        loading.catch(() => {
            if (pagefind === loading) pagefind = null;
        });
    }
    return pagefind;
}

/** Starts Pagefind, so a search won't wait on it: as the visitor heads for the search box. */
export function warmSearch(): void {
    loadPagefind().catch(() => {});
}

/** Loads the parts of the index a search for `term` needs, so it won't wait on them: as the visitor types it. */
export function preloadSearch(term: string): void {
    if (!term.trim()) return;
    loadPagefind()
        .then((module) => module.preload(term))
        .catch(() => {});
}

/** The pages a search for `term` finds, best first: every one, since the site has few. */
export async function search(term: string): Promise<FoundPage[]> {
    const { results } = await (await loadPagefind()).search(term);
    return Promise.all(results.map((result) => result.data()));
}
