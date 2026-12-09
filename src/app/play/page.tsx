import { webzoneName } from "@/constants";
import { loadIndex } from "@/lib/content";
import { cardImage } from "@/lib/og/pairCard";

// The play side's front page, content/index.mdx (src/lib/content.ts).

/**
 * The play side's name, as its title (Parker, 2026-12-07), and its card, its tiles turning away onto /
 * (src/app/card/[...path]/route.ts).
 */
export const metadata = {
    title: webzoneName,
    openGraph: { images: [cardImage("/play", `${webzoneName}, its tiles turning away onto its modern counterpart`)] },
};
export default async function Play() {
    const Index = await loadIndex();
    return (
        <>
            {/* Its title in search results, the play side's name alone (Parker, 2026-12-07): without it, Pagefind would
                take its <title>, with the template's "| Parker Wahle", since content/index.mdx has no <h1>. React puts
                a <meta> in the <head>, where Pagefind reads it as well. */}
            <meta data-pagefind-meta="title[content]" content={webzoneName} />
            <Index />
        </>
    );
}
