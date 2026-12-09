"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { searchText } from "@/constants";
import { search, type FoundPage } from "@/lib/pagefind";
import { useShowSearchQuery } from "../searchBox/searchBox";

// /play/search's results: the pages Pagefind finds in the browser for the query in the URL, `q`, as a
// numbered list, each page's title a link to it, over the stretch of its text where the terms were
// found, the found words marked. They're plain HTML, which classic.css draws as IE9 would.

/** What a search for `query` found, or null if it couldn't run. */
type Found = { query: string; pages: FoundPage[] | null };

/** Replaces `[COUNT]` and `[SEARCH_TERM]` in `template`, Pagefind's way of writing them. */
function fill(template: string, count: number, term: string): string {
    // Functions, so that a `$` in the term isn't read as a pattern.
    return template.replace("[COUNT]", () => String(count)).replace("[SEARCH_TERM]", () => term);
}

export function SearchResults() {
    const query = useSearchParams().get("q")?.trim() ?? "";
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
