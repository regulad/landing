import { Children, isValidElement, type CSSProperties, type ReactNode } from "react";

// Inline text for Satori, which lays out only flex boxes (display: flex or none, in 0.29, the
// version next/og bundles): the children of a box are flex items side by side, not runs of text
// that flow into lines, so a paragraph's words and the links and emphasis among them overlap.
// InlineFlow lays such a paragraph out as a browser would, near enough: each word, with the space
// after it, becomes a flex item of its own style, in a row that wraps.

/** The style each inline HTML element adds to the text inside it, by tag name or from its props. */
export type InlineStyles = Readonly<Record<string, CSSProperties | ((props: Record<string, unknown>) => CSSProperties)>>;

/** A run of text in one style. */
interface Run {
    text: string;
    style: CSSProperties;
}

/** The runs of text in `node`, each with the styles of the elements around it (`styles`) on `style`. */
function runs(node: ReactNode, style: CSSProperties, styles: InlineStyles, out: Run[]): Run[] {
    Children.forEach(node, (child) => {
        if (typeof child === "string" || typeof child === "number") {
            out.push({ text: String(child), style });
        } else if (isValidElement<Record<string, unknown> & { children?: ReactNode }>(child)) {
            const own = typeof child.type === "string" ? styles[child.type] : undefined;
            const added = typeof own === "function" ? own(child.props) : own;
            runs(child.props.children, { ...style, ...added }, styles, out);
        }
    });
    return out;
}

/** `children`, text and inline elements, flowed into lines as a paragraph is. */
export function InlineFlow({ children, style, styles }: Readonly<{ children: ReactNode; style?: CSSProperties; styles: InlineStyles }>) {
    return (
        <div style={{ display: "flex", flexWrap: "wrap", ...style }}>
            {runs(children, {}, styles, []).flatMap(({ text, style: runStyle }, run) =>
                // White space collapses to one space, as HTML's does, and goes with the word before it.
                (text.replace(/\s+/g, " ").match(/\S+ ?| /g) ?? []).map((word, index) => (
                    <span key={`${run}.${index}`} style={{ ...runStyle, whiteSpace: "pre" }}>
                        {word}
                    </span>
                )),
            )}
        </div>
    );
}
