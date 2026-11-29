import Link from "next/link";
import "./classic.css";
import "./classicAddendum.css"
import { VTClapboardWrapper } from "@/components/ui/vtwrapper/vtwrapper";
import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { footerLines } from "@/constants";

export default function Layout({children}: Readonly<{ children: React.ReactNode; }>) {
    // we treat htmlSurrogate the same as an html for the purpose of applying the IE9 style after the style reset
    return (
        <>
            <VTClapboardWrapper destination="/" classic>
                <main lang="en" className="mb-32">
                    <div id="htmlSurrogate">
                        <div id="bodySurrogate">
                            <nav>
                                <span className="text-2xl">
                                    <Link href="/play">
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
                                    <a href="https://github.com/regulad">
                                        Portfolio
                                    </a>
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
