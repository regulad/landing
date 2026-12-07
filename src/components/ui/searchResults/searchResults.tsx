"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { searchText } from "@/constants";
import { search, type FoundPage } from "@/lib/pagefind";
import { useModemHold } from "../modemLoad/modemLoad";
import { useShowSearchQuery } from "../searchBox/searchBox";

// /search's results: the pages Pagefind finds in the browser for the query in the URL, `q`, as a
// numbered list, each page's title a link to it, over the stretch of its text where the terms were
// found, the found words marked. They're plain HTML, which classic.css draws as IE9 would. The page
// holds its load over the modem until they're in (SearchHold), so they arrive with the rest of it.

/** Tells /search its results are in (SearchHold). */
const SettledContext = createContext<() => void>(() => {});

/**
 * Holds /search's load over the modem (useModemHold, modemLoad.tsx) until its results are in, which
 * SearchResults tells it. It's apart from them, outside their Suspense boundary: they read the URL's
 * query, so the build prerenders the boundary's fallback, and a browser loading the document renders
 * them only once the page has hydrated, by when the load would have started without them.
 */
export function SearchHold({ children }: Readonly<{ children: ReactNode }>) {
    const [settled, setSettled] = useState(false);
    useModemHold(!settled);
    const settle = useCallback(() => setSettled(true), []);
    return <SettledContext value={settle}>{children}</SettledContext>;
}

/** What a search for `query` found, or null if it couldn't run. */
type Found = { query: string; pages: FoundPage[] | null };

/** Replaces `[COUNT]` and `[SEARCH_TERM]` in `template`, Pagefind's way of writing them. */
function fill(template: string, count: number, term: string): string {
    // Functions, so that a `$` in the term isn't read as a pattern.
    return template.replace("[COUNT]", () => String(count)).replace("[SEARCH_TERM]", () => term);
}

export function SearchResults() {
    const query = useSearchParams().get("q")?.trim() ?? "";
    const settle = useContext(SettledContext);
    const [found, setFound] = useState<Found | null>(null);
    const current = found?.query === query ? found : null;
    useShowSearchQuery(query);

    useEffect(() => {
        if (!query) return;
        let stale = false;
        search(query).then(
            (pages) => {
                if (!stale) setFound({ query, pages });
            },
            () => {
                if (!stale) setFound({ query, pages: null });
            },
        );
        return () => {
            stale = true;
        };
    }, [query]);

    // Once they're in the page, or there's nothing to look for.
    useLayoutEffect(() => {
        if (!query || current) settle();
    }, [query, current, settle]);

    if (!current) return null;
    if (!current.pages) return <p>{searchText.failed}</p>;
    const { pages } = current;
    const summary = pages.length === 0 ? searchText.zeroResults : pages.length === 1 ? searchText.oneResult : searchText.manyResults;
    return (
        <>
            <p>{fill(summary, pages.length, query)}</p>
            {pages.length > 0 && (
                <ol>
                    {pages.map((page) => (
                        <li key={page.url}>
                            <Link href={page.url}>{page.meta.title ?? page.url}</Link>
                            <br />
                            {/* Pagefind's HTML: the page's text with its < and > escaped, so that it makes no
                                element but Pagefind's <mark>s (raw_content in pagefind.js 1.6.0). An & isn't,
                                so an entity written out in a page's text shows as its character. */}
                            <span dangerouslySetInnerHTML={{ __html: page.excerpt }} />
                        </li>
                    ))}
                </ol>
            )}
        </>
    );
}
