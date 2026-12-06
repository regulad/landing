import Link from "next/link";
import { Fragment } from "react";
import { navLinks } from "@/lib/content";
import "./classic.css";
import "./classicAddendum.css"
// GitHub's colors for a highlighted code block's tokens (src/lib/rehypeHighlight.ts), light and dark by
// prefers-color-scheme, as the rest of the play side's are.
import "@wooorm/starry-night/style/both";
// Windows XP's default cursors as --xp-cursor-* custom properties, set only while a play page is showing:
// classicAddendum.css's rules use them, and so do the clapboard and the busy cursor (tileTransition.tsx), which fall
// back to the device's cursors on the work side.
import "./xpCursors.css";
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { Logo } from "@/components/ui/logo/logo";
import { ModemLoad } from "@/components/ui/modemLoad/modemLoad";
import { footerLines, webzoneName } from "@/constants";

export default async function Layout({children}: Readonly<{ children: React.ReactNode; }>) {
    const navigation = await navLinks();
    // we treat htmlSurrogate the same as an html for the purpose of applying the IE9 style after the style reset
    return (
        <>
            <VTClapboardWrapper classic>
                <main lang="en" className="mb-32">
                    <div id="htmlSurrogate">
                        {/* Its pages load as if over a 56k modem when the visitor navigates between them. Its
                            text is a centred column, the rules spanning the page (classicAddendum.css). */}
                        <ModemLoad id="bodySurrogate">
                            <nav>
                                {/* One line: a line may otherwise break after the logo, an inline-block, or between the
                                    words. The links after it wrap as they like. */}
                                <span className="whitespace-nowrap text-2xl">
                                    <Link href="/play">
                                        {/* Its centre on the text's, measured against Tinos at this size to within half a
                                            pixel. stemWidth: Tinos 700's, a lowercase l drawn at 400px in Chrome measuring
                                            0.1413em. */}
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
                            </nav>
                            <hr />
                            {children}
                            <hr />
                            {footerLines.map((line, index) => (
                                <p key={index}>
                                    <FooterLine segments={line} />
                                </p>
                            ))}
                        </ModemLoad>
                    </div>
                </main>
            </VTClapboardWrapper>
        </>
    )
}
