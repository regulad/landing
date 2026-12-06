// @types/mdx's `declare module "*.mdx"`, for the imports below: TypeScript 6 brings in no @types
// package that nothing names.
/// <reference types="mdx" />
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { MDXContent } from "mdx/types";

// The play side's pages, as MDX in content/ at the repository's root (AGENTS.md, "Content").
// content/index.mdx is /play, and every other file is a page at /c/ and its path under content/:
// content/nav/gallery.mdx is /c/nav/gallery. The files directly in content/nav/ are also the play
// side's navigation. All of it is found at build: the pages are prerendered (generateStaticParams
// in src/app/(play)/c/[...path]/page.tsx), and the play layout reads the navigation then.

const CONTENT = join(process.cwd(), "content");

/** A content file's frontmatter, which it exports as `metadata` (next.config.ts), beside its body. */
export interface ContentMetadata {
    /** The page's title: in the tab, and on its link in the navigation for a page in content/nav/. */
    title: string;
    /** Where a page in content/nav/ sits in the navigation, lowest first; pages without one follow by title. */
    order?: number;
}

interface ContentFile {
    default: MDXContent;
    metadata?: ContentMetadata;
    /** Its Mermaid diagrams, as SVG, by the name each is served at (src/lib/rehypeMermaid.ts), if it has any. */
    diagrams?: Record<string, string>;
}

/** The content file at `path` (contentPaths), or content/index.mdx's at ["index"]. */
function importContent(path: readonly string[]): Promise<ContentFile> {
    // Relative paths, here and in loadIndex: webpack resolves a template literal's import from the
    // folder its static part names, which a tsconfig paths alias such as @content/* doesn't match.
    return import(`../../content/${path.join("/")}.mdx`);
}

/** Every page's path under content/, without its .mdx, such as ["nav", "gallery"]. content/index.mdx is /play's. */
export function contentPaths(): string[][] {
    return readdirSync(CONTENT, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
        .map((entry) => relative(CONTENT, join(entry.parentPath, entry.name)).slice(0, -".mdx".length).split(sep))
        .filter((path) => path.join("/") !== "index");
}

/** content/index.mdx, /play's. */
export async function loadIndex(): Promise<MDXContent> {
    return (await import("../../content/index.mdx")).default;
}

/** The content file at `path` (contentPaths), its metadata checked. */
export async function loadContent(path: readonly string[]): Promise<{ Content: MDXContent; metadata: ContentMetadata }> {
    const file = await importContent(path);
    if (typeof file.metadata?.title !== "string") {
        throw new Error(`content/${path.join("/")}.mdx needs a string \`title\` in its frontmatter`);
    }
    return { Content: file.default, metadata: file.metadata };
}

/** Every Mermaid diagram in content/, as SVG, by the name it's served at (src/app/(play)/diagram/[file]/route.ts). */
export async function contentDiagrams(): Promise<Map<string, string>> {
    const files = await Promise.all([["index"], ...contentPaths()].map(importContent));
    return new Map(files.flatMap((file) => Object.entries(file.diagrams ?? {})));
}

/** The play side's navigation: a link to each page directly in content/nav/, in order. */
export async function navLinks(): Promise<{ href: string; title: string }[]> {
    const links = await Promise.all(
        contentPaths()
            .filter((path) => path.length === 2 && path[0] === "nav")
            .map(async (path) => ({ href: `/c/${path.join("/")}`, ...(await loadContent(path)).metadata })),
    );
    // Infinity - Infinity is NaN, which falls through to the titles.
    return links.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.title.localeCompare(b.title));
}
