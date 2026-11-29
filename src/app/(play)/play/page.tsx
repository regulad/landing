import { loadIndex } from "@/lib/content";

// The play side's front page, content/index.mdx (src/lib/content.ts).
export default async function Play() {
    const Index = await loadIndex();
    return <Index />;
}
