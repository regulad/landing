import Link from "next/link";
import { Fragment } from "react";
import { BLOG_PATH, navLinks } from "@/lib/content";
import "./classic.css";
import "./classicAddendum.css"
// GitHub's colors for a highlighted code block's tokens (src/lib/rehypeHighlight.ts), light and dark by
// prefers-color-scheme, as the rest of the play side's are.
import "@wooorm/starry-night/style/both";
// Windows XP's default cursors as --xp-cursor-* custom properties, set only while a play page is showing:
// classicAddendum.css's rules use them, and so do the clapboard and the busy cursor (tileTransition.tsx), which fall
// back to the device's cursors on the work side.
import "./xpCursors.css";
import { BlogTransition } from "@/components/ui/blogTransition/blogTransition";
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { Logo } from "@/components/ui/logo/logo";
import { Mosaic } from "@/components/ui/mosaic/mosaic";
import { SearchBox, SearchQueryProvider } from "@/components/ui/searchBox/searchBox";
import { blogName, footerLines, playFooterLines, webzoneName } from "@/constants";

// `footer`, a parallel route's slot (./@footer), is the lines a page adds to the footer. The 404 renders this layout
// with its children alone (src/app/not-found.tsx), so it adds none.
export default async function Layout({children, footer}: Readonly<{ children: React.ReactNode; footer?: React.ReactNode }>) {
    const navigation = await navLinks();
    // we treat htmlSurrogate the same as an html for the purpose of applying the IE9 style after the style reset
    return (
        // The query /search shows, for the search box above it in the nav.
        <SearchQueryProvider>
            <VTClapboardWrapper classic>
                <main lang="en" className="mb-32">
                    <div id="htmlSurrogate">
                        {/* Its text is a centred column, but for the rules marked pageSpanBreak, which span the page
                            (classicAddendum.css). */}
                        <div id="bodySurrogate">
                            <nav>
                                {/* The links on the left and the search box on the right, where Windows' hourglass
                                    once was (ac71870), and the work side's header once had its Linktree button. A
                                    flex row inside the nav, which classic.css makes a block, with the box's text on
                                    the links' baseline. The box takes the room the links leave it, which it fills,
                                    and shrinks to fit it, and in a room too narrow for it, it's the link that asks
                                    for the query in a prompt (searchBox.tsx, Parker, 2026-12-08). Where even that
                                    has no room, the links wrap, rather than the box going under them. */}
                                <div className="flex items-baseline justify-between gap-x-2">
                                    <div>
                                        {/* One line: a line may otherwise break after the logo, an inline-block, or
                                            between the words. The links after it wrap as they like. */}
                                        <span className="whitespace-nowrap text-2xl">
                                            <Link href="/play">
                                                {/* Its centre on the text's, measured against Tinos at this size to within
                                                    half a pixel. stemWidth: Tinos 700's, a lowercase l drawn at 400px in
                                                    Chrome measuring 0.1413em. */}
                                                <Logo className="mr-2 align-[-0.4em]" height={1.5} stemWidth={0.141} />
                                                <b>{webzoneName}</b>
                                            </Link>
                                        </span>
                                        &#8203;
                                        <span className="ml-2">
                                            <Link href="/connect">
                                                Connect
                                            </Link>
                                        </span>
                                        &#8203;
                                        <span className="ml-2">
                                            <Link href={BLOG_PATH}>
                                                {blogName}
                                            </Link>
                                        </span>
                                        {/* The pages in content/nav/, found at build (src/lib/content.ts) */}
                                        {navigation.map(({ href, title }) => (
                                            <Fragment key={href}>
                                                &#8203;
                                                <span className="ml-2">
                                                    <Link href={href}>
                                                        {title}
                                                    </Link>
                                                </span>
                                            </Fragment>
                                        ))}
                                    </div>
                                    <div className="grow">
                                        <SearchBox />
                                    </div>
                                </div>
                            </nav>
                            <hr className="pageSpanBreak" />
                            {/* Below the header, navigating between play pages goes through a mosaic (mosaic.tsx), but
                                from /blog to an entry whose thumbnail is in view, which goes through the blog's
                                transition (blogTransition.tsx). */}
                            <Mosaic>
                                <BlogTransition>
                                    {children}
                                </BlogTransition>
                                <hr className="pageSpanBreak" />
                                {/* Left out of the search index, which takes a page's own text (src/lib/searchAdapter.ts):
                                    Pagefind leaves out a <nav> or <footer> by itself, but these lines are neither.
                                    Their links are FLinks, with the icons of the pages they go to, as content's are
                                    (Parker, 2026-12-08). */}
                                {[...footerLines, ...playFooterLines].map((line, index) => (
                                    <p key={index} data-pagefind-ignore>
                                        <FooterLine segments={line} fLinks />
                                    </p>
                                ))}
                                {/* The lines a page adds, from the footer slot (./@footer): /blog's credit for the
                                    feed icon, which no other page draws (Parker, 2026-12-08). */}
                                {footer}
                            </Mosaic>
                        </div>
                    </div>
                </main>
            </VTClapboardWrapper>
        </SearchQueryProvider>
    )
}
