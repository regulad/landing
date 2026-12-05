import type { Metadata } from "next";
import PlayLayout from "./(play)/layout";
import Link from "next/link";

// The site's 404, for every URL that matches no page, on either side, and for any notFound(): a play-side page
// (AGENTS.md, "The 404 page"). The root not-found renders under the root layout alone, outside the play layout, so it
// renders the play layout itself.

export const metadata: Metadata = {
    title: "Not Found",
};

export default function NotFound() {
    return (
        <PlayLayout>
            <h1>Page Not Found</h1>
            <p>
                I don&apos;t have a page at this link. It might have existed at one point in time, but it&apos;s not here right now. <Link href="/play">Go back home?</Link>
            </p>
        </PlayLayout>
    );
}
