import Link from "next/link";
import "./classic.css";
import "./classicAddendum.css"
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { Logo } from "@/components/ui/logo/logo";
import { footerLines } from "@/constants";

export default function Layout({children}: Readonly<{ children: React.ReactNode; }>) {
    // we treat htmlSurrogate the same as an html for the purpose of applying the IE9 style after the style reset
    return (
        <>
            <VTClapboardWrapper classic>
                <main lang="en" className="mb-32">
                    <div id="htmlSurrogate">
                        <div id="bodySurrogate">
                            <nav>
                                {/* One line: a line may otherwise break after the logo, an inline-block, or between the
                                    words. The links after it wrap as they like. */}
                                <span className="whitespace-nowrap text-2xl">
                                    <Link href="/play">
                                        {/* Its centre on the text's, measured against Tinos at this size to within half a
                                            pixel. stemWidth: Tinos 700's, a lowercase l drawn at 400px in Chrome measuring
                                            0.1413em. */}
                                        <Logo className="mr-2 align-[-0.4em]" height={1.5} stemWidth={0.141} />
                                        <b>Parker&apos;s Webzone</b>
                                    </Link>
                                </span>
                                &#8203;
                                <span className="ml-2">
                                    <Link href="/connect">
                                        Connect
                                    </Link>
                                </span>
                                <span className="ml-2">
                                    <Link href="/gallery">
                                        Gallery
                                    </Link>
                                </span>
                                &#8203;
                                <span className="ml-2">
                                    <Link href="/blog">
                                        Blog
                                    </Link>
                                </span>
                            </nav>
                            <hr />
                            {children}
                            <hr />
                            {footerLines.map((line, index) => (
                                <p key={index}>
                                    <FooterLine segments={line} />
                                </p>
                            ))}
                        </div>
                    </div>
                </main>
            </VTClapboardWrapper>
        </>
    )
}
