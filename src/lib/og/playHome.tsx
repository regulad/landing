import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { logoSvg } from "@/components/ui/logo/logo";
import { footerLines } from "@/constants";
import { loadIndex, navLinks } from "@/lib/content";
import { InlineFlow, type InlineStyles } from "./inlineFlow";

// The top of the play side's front page, /play, as Satori draws it for the OpenGraph cards
// (portalCard.ts), in the cards' viewport (PAGE_VIEWPORT): the navigation, content/index.mdx
// itself, and the footer, in classic.css's IE9 look, measured in Chrome. A fresh visitor's links:
// the title, a link to /play itself, as visited, and the rest not.

const LINK = "#0000EE";
const VISITED = "#551A8B";

/** classic.css's inline elements. */
const CLASSIC_INLINE: InlineStyles = {
    a: { color: LINK, textDecoration: "underline" },
    em: { fontStyle: "italic" },
    i: { fontStyle: "italic" },
    strong: { fontWeight: 700 },
    b: { fontWeight: 700 },
    code: { fontFamily: "Cousine" },
    // classicAddendum.css's .tooltip-span, dashed where it's dotted: Satori draws only solid and
    // dashed borders.
    span: (props) => (String(props.className ?? "").split(/\s+/).includes("tooltip-span") ? { borderBottom: "1px dashed #333333" } : {}),
};

/** A paragraph: 1em margins, collapsed with its neighbours', so 16px above each. */
function Paragraph({ children }: Readonly<{ children?: ReactNode }>) {
    return <InlineFlow style={{ marginTop: 16 }} styles={CLASSIC_INLINE}>{children}</InlineFlow>;
}

/** classic.css's <hr>: a 1px inset border of #eeeeee, which Chrome draws as these two lines. */
function Rule({ marginTop }: Readonly<{ marginTop: number }>) {
    return <div style={{ display: "flex", flexShrink: 0, height: 2, marginTop, borderTop: "1px solid #9a9a9a", borderBottom: "1px solid #eeeeee" }} />;
}

/** The play side's front page, for Satori. */
export async function playHome(): Promise<ReactElement> {
    const Index = await loadIndex();
    // The MDX's own body, its HTML elements left as tags for InlineFlow to style, and the newlines
    // between its blocks dropped, since Satori would lay each out as a line of its own.
    const body = Index({ components: { p: Paragraph, a: "a", em: "em", strong: "strong", code: "code" } }) as ReactElement<{ children?: ReactNode }>;
    const blocks = Children.toArray(body.props.children).filter((child) => isValidElement(child));
    const navigation = await navLinks();
    // The title's logo: 1.5em of the 24px title, its stroke to Tinos 700's stems.
    const logo = logoSvg(1.5, 0.141, VISITED);
    const logoHeight = 36;

    return (
        <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 8, background: "white", color: "black", fontFamily: "Tinos", fontSize: 16, lineHeight: 1.2 }}>
            {/* The navigation's words share a baseline 9.6px (0.4em of the title) above the logo's foot. */}
            <div style={{ display: "flex", alignItems: "flex-end", flexShrink: 0, height: logoHeight }}>
                <img src={`data:image/svg+xml;base64,${Buffer.from(logo.svg).toString("base64")}`} width={logoHeight * logo.aspectRatio} height={logoHeight} alt="" />
                <span style={{ marginLeft: 8, marginBottom: 3, fontSize: 24, fontWeight: 700, color: VISITED, textDecoration: "underline" }}>Parker&apos;s Webzone</span>
                {[{ href: "/connect", title: "Connect" }, ...navigation].map(({ href, title }) => (
                    <span key={href} style={{ marginLeft: 8, marginBottom: 5, color: LINK, textDecoration: "underline" }}>{title}</span>
                ))}
            </div>
            <Rule marginTop={8} />
            {blocks}
            <Rule marginTop={16} />
            {footerLines.map((line, index) => (
                <Paragraph key={index}>
                    {line.map((segment, part) => (typeof segment === "string" ? segment : <a key={part}>{segment.text}</a>))}
                </Paragraph>
            ))}
        </div>
    );
}
