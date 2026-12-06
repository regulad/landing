import { contentDiagrams } from "@/lib/content";

// /diagram/<hash>.svg: a Mermaid diagram in content/ as SVG, at a URL of its own, which a click on it opens in a new tab
// (src/mdx-components.tsx). The page draws it from a data URL, which no browser opens as a page of its own, so each
// content file exports its diagrams as well (src/lib/rehypeMermaid.ts), and this serves them.

// Every diagram is prerendered; any other name is a 404.
export const dynamicParams = false;

export async function generateStaticParams(): Promise<{ file: string }[]> {
    return [...(await contentDiagrams()).keys()].map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
    const svg = (await contentDiagrams()).get((await params).file);
    if (svg === undefined) return new Response(null, { status: 404 });
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
}
