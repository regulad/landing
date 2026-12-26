// @types/mdx's `declare module "*.mdx"`, for the imports below: TypeScript 6 brings in no @types
// package that nothing names.
/// <reference types="mdx" />
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { MDXContent } from "mdx/types";
import type { StaticImageData } from "next/image";
import { tags, type Tag } from "@/constants";
import { PAIRS } from "@/lib/pairs";
import { SEARCH_PATH } from "@/lib/pagefind";

// The play side's pages, as MDX in content/ at the repository's root (AGENTS.md, "Content").
// content/index.mdx is /play, and every other file is a page at /play/ and its path under content/:
// content/nav/gallery.mdx is /play/nav/gallery. The files directly in content/nav/ are also the play
// side's navigation. All of it is found at build: the pages are prerendered (generateStaticParams
// in src/app/play/[...path]/page.tsx), and the play layout reads the navigation then.

/** /play, the play side's front page, content/index.mdx, under which every play page is (Parker, 2026-12-09). */
export const PLAY_PATH = "/play";

const CONTENT = join(process.cwd(), "content");

/** A content file's frontmatter, which it exports as `metadata` (next.config.ts), beside its body. */
export interface ContentMetadata {
    /**
     * The page's title: in the tab, as the page's first heading, which it draws before the file's
     * body, and on its link in the navigation for a page in content/nav/.
     */
    title: string;
    /**
     * What the page is, in a sentence or two, for its `description` meta tag and its OpenGraph and
     * Twitter cards' text; a page without one takes the site's (`siteDescription`, src/constants.ts).
     */
    description?: string;
    /** Who wrote the page, its OpenGraph data's article:author; Parker (`authorName`, src/constants.ts) if it's left out. */
    author?: string;
    /** Where a page in content/nav/ sits in the navigation, lowest first; pages without one follow by title. */
    order?: number;
    /** What the page is about, each one of `tags` (src/constants.ts), drawn under its title. */
    tags?: Tag[];
    /**
     * The day the page was published (parseDay), which it draws under its title. A blog entry (isBlogEntry) has to give
     * it; another page may leave it out, or give null.
     */
    "publish-date"?: string | null;
    /**
     * The day it was written, before its `publish-date`, which its date is then drawn as a range from (ContentDays);
     * left out, or null, if it's not given.
     */
    "written-date"?: string | null;
    /** The day it was last updated (parseDay), drawn under that; left out, or null, if it hasn't been. */
    "updated-date"?: string | null;
    /**
     * The page's OpenGraph image, which /play/blog shows as its thumbnail too (pageImage, src/lib/og/pageStill.ts), in place
     * of a still of the page: an image named by its path, as a Markdown image is, such as `"@gimp/dl30rock.og.png"`,
     * which the file's compilation imports (src/lib/remarkFrontmatterImages.ts).
     */
    opengraphThumbnail?: StaticImageData;
    /**
     * An image drawn behind the page's title, tags and days, which fades into the page toward its left
     * (MetadataBlock, src/components/ui/metadataBlock/): named by its path, as `opengraphThumbnail` is, such as
     * `"@gimp/dl30rock.png"`.
     */
    titleBackground?: StaticImageData;
    /**
     * The background of the `deadlock` tag's pill (ContentTags, src/components/ui/contentDetails/): a hex color, in
     * quotes, such as `"#563b2b"`, since YAML takes an unquoted `#` for a comment's start; black, deadlock.wiki's own
     * default, if it's left out.
     */
    deadlockPillColor?: string;
    /**
     * The color of the `deadlock` tag's pill's letters, as deadlockPillColor is of its background, and written as it is,
     * such as `"#FFEFD7"`; deadlock.wiki's own, #FFEFD7, if it's left out (Parker, 2026-12-08).
     */
    deadlockPillStroke?: string;
}

/** Whether `value` is an image's import, as src/lib/remarkFrontmatterImages.ts makes the path of one in frontmatter. */
function isImage(value: unknown): value is StaticImageData {
    const image = value as Partial<StaticImageData> | null;
    return typeof image === "object" && image !== null && typeof image.src === "string" && typeof image.width === "number"
        && typeof image.height === "number";
}

/**
 * The day a frontmatter date names, written as `2026-12-06`, at midnight UTC; undefined if it isn't
 * one. YAML leaves such a date a string: `yaml`, which remark-mdx-frontmatter parses it with, follows
 * YAML 1.2, which has no timestamps.
 */
export function parseDay(date: unknown): Date | undefined {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
    const day = new Date(`${date}T00:00:00Z`);
    // A day the month doesn't have, such as 2026-02-30, is Invalid Date or the next month's.
    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date) ? day : undefined;
}

/** What a key of a content file's frontmatter whose value is an image takes, which src/lib/remarkFrontmatterImages.ts imports. */
const IMAGE_FIELD = {
    expected: "an image, named by its path, such as \"@gimp/dl30rock.og.png\", which src/lib/remarkFrontmatterImages.ts imports",
    valid: (value: unknown) => value === undefined || isImage(value),
};

/** What a key of a content file's frontmatter whose value is a color takes. */
const COLOR_FIELD = {
    expected: "a hex color in quotes, such as \"#563b2b\" (YAML takes an unquoted # for a comment's start)",
    valid: (value: unknown) => value === undefined
        || (typeof value === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)),
};

/** What each key of a content file's frontmatter takes, as its build error says it, and whether a value is that. */
const FIELDS = {
    title: { expected: "a string", valid: (value) => typeof value === "string" },
    description: { expected: "a string", valid: (value) => value === undefined || typeof value === "string" },
    author: { expected: "a string", valid: (value) => value === undefined || typeof value === "string" },
    order: { expected: "a number", valid: (value) => value === undefined || typeof value === "number" },
    tags: {
        expected: "a list of tags from `tags` in src/constants.ts",
        valid: (value) => value === undefined || (Array.isArray(value) && value.every((tag) => tags.includes(tag))),
    },
    "publish-date": {
        expected: "a date, such as 2026-12-06, or null",
        valid: (value) => value == null || parseDay(value) !== undefined,
    },
    "written-date": {
        expected: "a date, such as 2026-12-06, or null",
        valid: (value) => value == null || parseDay(value) !== undefined,
    },
    "updated-date": {
        expected: "a date, such as 2026-12-06, or null",
        valid: (value) => value == null || parseDay(value) !== undefined,
    },
    opengraphThumbnail: IMAGE_FIELD,
    titleBackground: IMAGE_FIELD,
    deadlockPillColor: COLOR_FIELD,
    deadlockPillStroke: COLOR_FIELD,
} satisfies { [Key in keyof ContentMetadata]-?: { expected: string; valid: (value: unknown) => boolean } };

/** `metadata`, the frontmatter of the content file at `path`, checked against ContentMetadata; the build fails if it's wrong. */
function checkMetadata(path: readonly string[], metadata: unknown): ContentMetadata {
    const file = `content/${path.join("/")}.mdx`;
    const fields = typeof metadata === "object" && metadata !== null ? (metadata as Record<string, unknown>) : {};
    // A key it doesn't know is likelier a typo, such as `updated_date`, than something to leave out unsaid.
    for (const key of Object.keys(fields)) {
        if (!Object.hasOwn(FIELDS, key)) throw new Error(`${file}'s frontmatter has the key \`${key}\`, which content doesn't take`);
    }
    for (const [key, { expected, valid }] of Object.entries(FIELDS)) {
        const value = fields[key];
        if (valid(value)) continue;
        throw new Error(value === undefined
            ? `${file} needs a \`${key}\` in its frontmatter: ${expected}`
            : `${file}'s \`${key}\`, ${JSON.stringify(value)}, isn't ${expected}`);
    }
    const checked = fields as unknown as ContentMetadata;
    const { "publish-date": published, "written-date": written } = checked;
    if (published == null) {
        if (isBlogEntry(checked)) throw new Error(`${file} is a blog entry, so it needs a \`publish-date\` in its frontmatter`);
        if (written != null) throw new Error(`${file} has a \`written-date\`, so it needs a \`publish-date\` after it`);
    } else if (written != null && written >= published) {
        // Days written as parseDay takes them sort as text.
        throw new Error(`${file}'s \`written-date\`, ${written}, isn't before its \`publish-date\`, ${published}`);
    }
    return checked;
}

interface ContentFile {
    default: MDXContent;
    /** Its frontmatter, unchecked (checkMetadata), if it has any. */
    metadata?: unknown;
    /** How many words its body has (src/lib/remarkWordCount.ts). */
    wordCount: number;
    /** Its Mermaid diagrams, as SVG, by the name each is served at (src/lib/rehypeMermaid.ts), if it has any. */
    diagrams?: Record<string, string>;
}

/** The content file at `path` (contentPaths), or content/index.mdx's at ["index"]. */
function importContent(path: readonly string[]): Promise<ContentFile> {
    // Relative paths, here and in loadIndex: webpack resolves a template literal's import from the
    // folder its static part names, which a tsconfig paths alias such as @content/* doesn't match.
    return import(`../../content/${path.join("/")}.mdx`);
}

/**
 * Whether the pages tagged `placeholder` exist: not when NODE_ENV is production, as under `next build` and
 * `next start`, a preview deployment's included, but otherwise, as under `next dev` (Parker, 2026-12-07).
 */
const PLACEHOLDERS_EXIST = process.env.NODE_ENV !== "production";

/**
 * Every page's path under content/, without its .mdx, such as ["nav", "gallery"], but for the pages tagged
 * `placeholder` when NODE_ENV is production (PLACEHOLDERS_EXIST). content/index.mdx is /play's, and isn't one.
 */
export async function contentPaths(): Promise<string[][]> {
    const paths = readdirSync(CONTENT, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
        .map((entry) => relative(CONTENT, join(entry.parentPath, entry.name)).slice(0, -".mdx".length).split(sep))
        .filter((path) => path.join("/") !== "index");
    // A file at the address of one of the play side's own pages would be hidden behind it, so it fails the build.
    for (const path of paths) {
        if (PLAY_PAGES.has(contentHref(path))) throw new Error(`content/${path.join("/")}.mdx is at ${contentHref(path)}, the address of a page of the play side's own`);
    }
    if (PLACEHOLDERS_EXIST) return paths;
    const placeholder = await Promise.all(paths.map(async (path) => (await loadContent(path)).metadata.tags?.includes("placeholder")));
    return paths.filter((_, index) => !placeholder[index]);
}

/**
 * The address of the page at `path` (contentPaths): /play/ and its path under content/, each segment percent-encoded,
 * so that a file whose name has a space, such as `lipsum copy.mdx`, is at a valid URL, `/play/blog/lipsum%20copy`,
 * which is the pathname a browser shows for it, and which a link's, the sitemap's and og:url's are.
 */
export function contentHref(path: readonly string[]): string {
    return `${PLAY_PATH}/${path.map(encodeURIComponent).join("/")}`;
}

/** `segment` percent-decoded, or as it is if it isn't valid percent-encoding. */
function decodeSegment(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

/**
 * The page (contentPaths) that a request for /play/ and `segments` is for, or undefined if it's for none. Next.js 16.4.6
 * hands a catch-all's segments to a page percent-encoded under `next dev`, `lipsum%20copy` for a file named
 * `lipsum copy.mdx`, which no file's name is (2026-12-08), so a segment matches a file's name as it is or decoded.
 */
export async function resolveContentPath(segments: readonly string[]): Promise<string[] | undefined> {
    const written = segments.join("/");
    const decoded = segments.map(decodeSegment).join("/");
    return (await contentPaths()).find((path) => path.join("/") === written || path.join("/") === decoded);
}

/** content/index.mdx, /play's. */
export async function loadIndex(): Promise<MDXContent> {
    return (await import("../../content/index.mdx")).default;
}

/** The content file at `path` (contentPaths), its metadata checked, and how many words its body has. */
export async function loadContent(
    path: readonly string[],
): Promise<{ Content: MDXContent; metadata: ContentMetadata; wordCount: number }> {
    const file = await importContent(path);
    return { Content: file.default, metadata: checkMetadata(path, file.metadata), wordCount: file.wordCount };
}

/** Every Mermaid diagram in content/, as SVG, by the name it's served at (src/app/diagram/[file]/route.ts). */
export async function contentDiagrams(): Promise<Map<string, string>> {
    const files = await Promise.all([["index"], ...(await contentPaths())].map(importContent));
    return new Map(files.flatMap((file) => Object.entries(file.diagrams ?? {})));
}

/** The play side's navigation: a link to each page directly in content/nav/, in order. */
export async function navLinks(): Promise<{ href: string; title: string }[]> {
    const links = await Promise.all(
        (await contentPaths())
            .filter((path) => path.length === 2 && path[0] === "nav")
            .map(async (path) => ({ href: contentHref(path), ...(await loadContent(path)).metadata })),
    );
    // Infinity - Infinity is NaN, which falls through to the titles.
    return links.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.title.localeCompare(b.title));
}

/** The blog's page, src/app/play/blog/, which lists its entries (blogEntries). */
export const BLOG_PATH = `${PLAY_PATH}/blog`;

/** The play side's own pages under /play, beside content's, whose addresses no content file may have (contentPaths). */
const PLAY_PAGES: ReadonlySet<string> = new Set([BLOG_PATH, SEARCH_PATH, ...PAIRS.map(([, play]) => play)]);

/** The blog's feed, RSS 2.0, of its entries (src/app/rss.xml/route.ts), at the path Next.js's docs give one. */
export const FEED_PATH = "/rss.xml";

/** The feed's media type, which its response, its link in every page's head, and /play/blog's link to it give. */
export const FEED_TYPE = "application/rss+xml";

/** Whether the page whose metadata is `metadata` is one of the blog's entries: a page tagged `blog`, wherever it is in content/ (Parker, 2026-12-07). */
export function isBlogEntry(metadata: ContentMetadata): boolean {
    return metadata.tags?.includes("blog") ?? false;
}

/** A blog entry's address and metadata, whose `publish-date` checkMetadata has made it give. */
export type BlogEntry = ContentMetadata & { href: string; "publish-date": string };

/** The blog's entries (isBlogEntry), newest first by `publish-date`, then by title. */
export async function blogEntries(): Promise<BlogEntry[]> {
    const pages = await Promise.all(
        (await contentPaths()).map(async (path) => ({ href: contentHref(path), ...(await loadContent(path)).metadata })),
    );
    const entries = pages.filter(isBlogEntry) as BlogEntry[];
    // Days written as parseDay takes them sort as text.
    return entries.sort((a, b) => b["publish-date"].localeCompare(a["publish-date"]) || a.title.localeCompare(b.title));
}
