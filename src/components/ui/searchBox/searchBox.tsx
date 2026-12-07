"use client";

import Form from "next/form";
import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { searchText } from "@/constants";
import { preloadSearch, SEARCH_PATH, warmSearch } from "@/lib/pagefind";

// The play side's search box, in its navigation's right-hand block (src/app/(play)/layout.tsx): a
// text box and a button, which go to /search with what's typed as `q`. It's Next.js's <Form>, so
// it goes there client-side, prefetched once it's in view, and it's a plain HTML form before a
// script runs. It starts Pagefind as the visitor heads for it, and loads the parts of the index each
// term needs as it's typed, so /search doesn't wait on them (src/lib/pagefind.ts).

/** The query /search shows, which the box shows too, and a way to set it; "" on any other page. */
const SearchQueryContext = createContext<{ query: string; show: (query: string) => void }>({ query: "", show: () => {} });

/** Holds the query /search shows, for the search box: around the play side's pages, which the box sits above. */
export function SearchQueryProvider({ children }: Readonly<{ children: ReactNode }>) {
    const [query, show] = useState("");
    const value = useMemo(() => ({ query, show }), [query]);
    return <SearchQueryContext value={value}>{children}</SearchQueryContext>;
}

/**
 * Shows `query` in the search box while the component calling it is mounted, as /search does its
 * own, which the box can't read from the URL: reading it would take its every page's box out of the
 * prerendered HTML, rendering it in the browser only after the page's load over the modem has
 * started (useModemHold, modemLoad.tsx).
 */
export function useShowSearchQuery(query: string): void {
    const { show } = useContext(SearchQueryContext);
    useLayoutEffect(() => {
        show(query);
        return () => show("");
    }, [show, query]);
}

export function SearchBox() {
    const { query } = useContext(SearchQueryContext);
    // What's typed, until /search shows another query, or a page shows none.
    const [value, setValue] = useState(query);
    const [shown, setShown] = useState(query);
    if (query !== shown) {
        setShown(query);
        setValue(query);
    }

    return (
        <Form action={SEARCH_PATH} role="search" onFocus={warmSearch} onPointerEnter={warmSearch}>
            {/* A text box, not a search box: IE9 drew type="search" as text, and Chrome draws a search box
                with a clear button of its own. Without a placeholder, which IE9 didn't draw. */}
            <input
                type="text"
                name="q"
                aria-label={searchText.name}
                value={value}
                onChange={(event) => {
                    setValue(event.target.value);
                    preloadSearch(event.target.value);
                }}
            />{" "}
            <button type="submit">{searchText.name}</button>
        </Form>
    );
}
