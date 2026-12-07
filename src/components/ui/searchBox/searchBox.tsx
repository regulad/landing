"use client";

import Form from "next/form";
import Link from "next/link";
import React, {
    createContext,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { searchText } from "@/constants";
import { preloadSearch, SEARCH_PATH, warmSearch } from "@/lib/pagefind";

// The play side's search box, in its navigation's right-hand block (src/app/(play)/layout.tsx): a
// text box and a button, which go to /search with what's typed as `q`. It's Next.js's <Form>, so
// it goes there client-side, prefetched once it's in view, and it's a plain HTML form before a
// script runs. It starts Pagefind as the visitor heads for it, and loads the parts of the index each
// term needs as it's typed, so /search doesn't wait on them (src/lib/pagefind.ts).
//
// On a device that types through an on-screen keyboard, an IME, it's a link instead, like the nav's
// others, which asks for the query in the browser's own prompt, though that blocks the main thread
// while it's open (Parker, 2026-12-07). No media query tells whether a device has one, so it's a
// device whose primary pointer is coarse: a touchscreen. The prompt's answer goes in the box, hidden
// but still the form's, which it submits, so the navigation is the form's own.
//
// A convertible is where the media query is wrong. With its keyboard detached, Windows reports it in
// slate mode, and Chrome then reports a coarse pointer, no hover and no mouse at all, even with a
// mouse and a keyboard plugged in (GetAvailablePointerAndHoverTypesImpl in Chromium's
// ui/base/pointer/pointer_device_win.cc), as on Parker's ROG Flow Z13 (2026-12-07). So the box
// follows the pointer actually in use: once the visitor moves or clicks a mouse, it's the box
// whatever the media query says, until the document is reloaded. That's a tradeoff, which Parker
// accepted for the convertible's sake: there, after each load, the link shows until the mouse
// first moves, and then the box takes its place.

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

/** Whether the visitor has used a mouse since the document loaded, which shows the box whatever the media query says. */
let mouseSeen = false;

export function SearchBox() {
    const { query } = useContext(SearchQueryContext);
    // What's typed, until /search shows another query, or a page shows none.
    const [value, setValue] = useState(query);
    const [shown, setShown] = useState(query);
    if (query !== shown) {
        setShown(query);
        setValue(query);
    }
    const form = useRef<HTMLFormElement>(null);

    // Watches for a mouse, where the media query shows the link, until one is used.
    const [mouse, setMouse] = useState(mouseSeen);
    useEffect(() => {
        const view = form.current?.ownerDocument.defaultView;
        if (mouse || !view?.matchMedia("(pointer: coarse)").matches) return;
        const spot = (event: PointerEvent) => {
            if (event.pointerType !== "mouse") return;
            mouseSeen = true;
            setMouse(true);
        };
        view.addEventListener("pointermove", spot, { passive: true });
        view.addEventListener("pointerdown", spot, { passive: true });
        return () => {
            view.removeEventListener("pointermove", spot);
            view.removeEventListener("pointerdown", spot);
        };
    }, [mouse]);

    // The link's click: the query from the browser's prompt, searched for as if typed in the box.
    const askForQuery = (event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault();
        warmSearch();
        // The window's own dialog, which it alone has.
        const answer = event.currentTarget.ownerDocument.defaultView?.prompt(searchText.name, value);
        if (!answer?.trim()) return;
        flushSync(() => setValue(answer));
        form.current?.requestSubmit();
    };

    return (
        <Form ref={form} action={SEARCH_PATH} role="search" onFocus={warmSearch} onPointerEnter={warmSearch}>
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
                className={mouse ? undefined : "pointer-coarse:hidden"}
            />{" "}
            <button type="submit" className={mouse ? undefined : "pointer-coarse:hidden"}>
                {searchText.name}
            </button>
            {/* Without a script, it goes to /search, which can't search without one either. */}
            <Link href={SEARCH_PATH} onClick={askForQuery} className={mouse ? "hidden" : "hidden pointer-coarse:inline"}>
                {searchText.name}
            </Link>
        </Form>
    );
}
