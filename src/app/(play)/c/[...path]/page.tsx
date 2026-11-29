import type { Metadata } from "next";
import { contentPaths, loadContent } from "@/lib/content";
import { stillImage } from "@/lib/og/pageStill";

// A page for every MDX file in content/ but index.mdx, at its path there (src/lib/content.ts).

type Props = Readonly<{ params: Promise<{ path: string[] }> }>;

// Every page is prerendered; any other path under /c/ is a 404.
export const dynamicParams = false;

export function generateStaticParams(): { path: string[] }[] {
    return contentPaths().map((path) => ({ path }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { path } = await params;
    const { title } = (await loadContent(path)).metadata;
    // Its OpenGraph image is a still of itself, since it has no counterpart on the other side.
    return { title, openGraph: { images: [{ ...stillImage(`/c/${path.join("/")}`), alt: `${title}, a page of Parker's Webzone` }] } };
}

export default async function ContentPage({ params }: Props) {
    const { path } = await params;
    const { Content } = await loadContent(path);
    return <Content />;
}
