// A remark plugin, which next.config.ts runs on content/'s MDX before remark-toc: it counts the words of the file's
// body, and the file exports the count as `wordCount`, which src/lib/content.ts reads, for a blog entry's read event
// (BlogReadEvent, src/components/ui/blogReadEvent/). The words counted are those the body draws as text, as written:
// its prose, headings, tables, footnotes, link text and inline code, and its code blocks. A ```mermaid block's aren't,
// since rehypeMermaid.ts draws it as a picture, and neither are an image's alt text, the frontmatter, or the table of
// contents that remark-toc fills in after this runs. The text is split into words by Intl.Segmenter, the platform's
// own word breaker (Unicode's UAX #29, through ICU), which takes `don't` as one word and punctuation as none. Each
// run of text is joined to the next with a space, so a word that formatting splits, as `**bold**ness` is, counts as
// two. @next/mdx loads this with Node.js's own import(), not through the bundler, so it imports nothing Node.js can't
// load by itself.

/** What this reads and writes of mdast; mdast's own types aren't one of the site's dependencies. */
type MdastNode = { type: string; value?: string; lang?: string | null; data?: unknown; children?: MdastNode[] };

/** The nodes whose `value` is text that the page draws as text. */
const TEXT_NODES = new Set(["text", "inlineCode", "code"]);

const WORDS = new Intl.Segmenter("en", { granularity: "word" });

/** The text of every node in `node` that the page draws as text (TEXT_NODES), but for a ```mermaid block's. */
function drawnText(node: MdastNode, found: string[] = []): string[] {
    if (TEXT_NODES.has(node.type) && !(node.type === "code" && node.lang === "mermaid")) found.push(node.value ?? "");
    node.children?.forEach((child) => drawnText(child, found));
    return found;
}

/** An ESM export of `wordCount`, for MDX to compile into the file: as estree, which an mdxjsEsm node carries. */
function wordCountExport(count: number): MdastNode {
    const declaration = {
        type: "VariableDeclaration",
        kind: "const",
        declarations: [{ type: "VariableDeclarator", id: { type: "Identifier", name: "wordCount" }, init: { type: "Literal", value: count } }],
    };
    const body = [{ type: "ExportNamedDeclaration", declaration, specifiers: [], source: null, attributes: [] }];
    return { type: "mdxjsEsm", value: "", data: { estree: { type: "Program", sourceType: "module", body } } };
}

export default function remarkWordCount() {
    return (tree: MdastNode) => {
        let count = 0;
        for (const { isWordLike } of WORDS.segment(drawnText(tree).join(" "))) {
            if (isWordLike) count += 1;
        }
        tree.children?.unshift(wordCountExport(count));
    };
}
