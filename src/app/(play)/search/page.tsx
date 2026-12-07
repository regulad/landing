import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchHold, SearchResults } from "@/components/ui/searchResults/searchResults";
import { searchText } from "@/constants";
import { stillImage } from "@/lib/og/pageStill";
import { SEARCH_PATH } from "@/lib/pagefind";

// /search: what the site's search finds for the query in its URL, `q`, which the play side's search
// box sends (SearchBox). It's prerendered without results, which Pagefind finds in the browser
// (SearchResults). It isn't in the sitemap, and the index leaves it out (src/lib/searchAdapter.ts).

export const metadata: Metadata = {
    title: searchText.name,
    // A page of search results isn't one to find through a search engine.
    robots: { index: false },
    // A still of itself, as it has no counterpart on the other side: without results, which only a
    // script finds.
    openGraph: { images: [stillImage(SEARCH_PATH, searchText.name)] },
};

export default function Search() {
    return (
        <SearchHold>
            <h1>{searchText.name}</h1>
            {/* Its results read the URL's query, which a prerendered page has none of. */}
            <Suspense>
                <SearchResults />
            </Suspense>
        </SearchHold>
    );
}
