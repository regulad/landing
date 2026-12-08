"use client";

import Form from "next/form";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, type ReactNode, Suspense, useEffect, useRef } from "react";
import { blogBrowserText } from "@/constants";
import { useVisitedLinks, VISITED_ISLAND_ATTRIBUTE } from "@/lib/visitedLinks";

// /blog's entries as the URL's query has them (Parker, 2026-12-08): sorted by `sort`, filtered to those with any of
// the `tag`s, and in pages of PAGE_SIZE, at `page`. The controls above them, a sort and a filter, and the pager below
// them, write the query: the controls are a form that goes to /blog with theirs, and the pager's pages are links. So a
// view is an address, which Back and Forward, a reload, and a link someone shares keep, and each change navigates as a
// play page does, through the mosaic. The entries are BlogBrowser's, drawn on the server, which this only orders and
// chooses from.
//
// /blog is prerendered, so its HTML is the view without a query: reading the query (useSearchParams) takes a Suspense
// boundary, as /search's results do, which the build renders as its fallback, that view.

/** An entry, with what it's sorted and filtered by, and its markup, drawn on the server. */
export interface BlogItem {
    href: string;
    title: string;
    /** The day it was written, in milliseconds since the epoch, or null if it gives none. */
    written: number | null;
    tags: readonly string[];
    entry: ReactNode;
}

type Sort = keyof typeof blogBrowserText.sorts;

/** The sorts, in the order the dropdown lists them. */
const SORTS = Object.keys(blogBrowserText.sorts) as Sort[];

/** The sort without a `sort` in the query: blogEntries' own (src/lib/content.ts). */
const DEFAULT_SORT: Sort = "newest";

/** How many entries a page shows, at most (Parker, 2026-12-08). */
const PAGE_SIZE = 5;

/** Titles in one order wherever they're sorted, rather than the visitor's locale's. */
const COLLATOR = new Intl.Collator("en-US");

const byTitle = (a: BlogItem, b: BlogItem) => COLLATOR.compare(a.title, b.title);

/**
 * Each sort's order. An entry without a day goes after those with one either way, and -Infinity - -Infinity, or
 * Infinity - Infinity, is NaN, which falls through to the titles.
 */
const COMPARE: Record<Sort, (a: BlogItem, b: BlogItem) => number> = {
    newest: (a, b) => (b.written ?? -Infinity) - (a.written ?? -Infinity) || byTitle(a, b),
    oldest: (a, b) => (a.written ?? Infinity) - (b.written ?? Infinity) || byTitle(a, b),
    title: (a, b) => byTitle(a, b) || COMPARE.newest(a, b),
};

/** What the query asks to see. */
interface View {
    sort: Sort;
    /** The tags an entry has to have one of, or none, for every entry. */
    tags: readonly string[];
    /** The page, from 1. */
    page: number;
}

/** The view `query` asks for, leaving out what it doesn't take: a sort there isn't, a tag no entry has, a page that's no number. */
function viewOf(query: URLSearchParams, offered: readonly string[]): View {
    const sort = query.get("sort");
    const page = Number(query.get("page"));
    return {
        sort: SORTS.find((candidate) => candidate === sort) ?? DEFAULT_SORT,
        tags: query.getAll("tag").filter((tag) => offered.includes(tag)),
        page: Number.isInteger(page) && page >= 1 ? page : 1,
    };
}

/** The address of `view` at `path`, with only what isn't the default in its query. */
function hrefOf(path: string, view: View): string {
    const query = new URLSearchParams();
    if (view.sort !== DEFAULT_SORT) query.set("sort", view.sort);
    for (const tag of view.tags) query.append("tag", tag);
    if (view.page > 1) query.set("page", String(view.page));
    const search = query.toString();
    return search ? `${path}?${search}` : path;
}

type Props = Readonly<{
    /** /blog's path, which the controls and the pager go to. */
    path: string;
    items: readonly BlogItem[];
    /** The tags the filter offers. */
    offered: readonly string[];
}>;

/** /blog's controls, entries and pager, as the URL's query has them. */
export function BlogList(props: Props) {
    return (
        <Suspense fallback={<BlogView {...props} query={new URLSearchParams()} />}>
            <BlogViewFromUrl {...props} />
        </Suspense>
    );
}

function BlogViewFromUrl(props: Props) {
    return <BlogView {...props} query={useSearchParams()} />;
}

function BlogView({ path, items, offered, query }: Props & Readonly<{ query: URLSearchParams }>) {
    const asked = viewOf(query, offered);
    const shown = items
        .filter((item) => asked.tags.length === 0 || item.tags.some((tag) => asked.tags.includes(tag)))
        .toSorted(COMPARE[asked.sort]);
    const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
    // A page past the last is the last.
    const view = { ...asked, page: Math.min(asked.page, pages) };
    // An island for the visited links' marking (src/lib/visitedLinks.ts), since React hydrates it after the page.
    const island = useRef<HTMLDivElement>(null);
    useVisitedLinks(island);
    return (
        <div ref={island} {...{ [VISITED_ISLAND_ATTRIBUTE]: "" }}>
            <BlogControls path={path} view={view} offered={offered} />
            {/* Its bars, above its entries and below them: rules, as between each entry and the next (Parker,
                2026-12-07). */}
            <hr />
            {shown.slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE).map((item, index) => (
                <Fragment key={item.href}>
                    {index > 0 && <hr />}
                    {item.entry}
                </Fragment>
            ))}
            <hr />
            <Pager path={path} view={view} pages={pages} />
        </div>
    );
}

/**
 * The sort, a dropdown, and the filter, a dropdown of the tags, each a checkbox: a form that goes to /blog with them
 * as each changes, leaving out the page, so that a new view starts at its first. Each control is keyed by its value
 * in the view, so that one the visitor changed is the view's again after Back or Forward, as it would be with the
 * value bound, which would put the old value back before the mosaic replays the submission (mosaic.tsx).
 */
function BlogControls({ path, view, offered }: Readonly<{ path: string, view: View, offered: readonly string[] }>) {
    const form = useRef<HTMLFormElement>(null);
    const submit = () => form.current?.requestSubmit();
    useEffect(() => {
        const element = form.current;
        if (!element) return;
        // The default sort is left out of the query, as the pager's links leave it out (hrefOf), so that a view has one
        // address. Next.js's <Form> builds its URL from `new FormData(form)` (form-shared.js, Next.js 16.4.6), which
        // fires `formdata`, as a browser's own submission does.
        const omitDefaultSort = ({ formData }: FormDataEvent) => {
            if (formData.get("sort") === DEFAULT_SORT) formData.delete("sort");
        };
        element.addEventListener("formdata", omitDefaultSort);
        return () => element.removeEventListener("formdata", omitDefaultSort);
    }, []);
    return (
        // On their first lines' baselines, so the filter's summary is level with the sort's label, which is in a
        // paragraph, with its margins, and the filter's checkboxes open below it.
        <Form ref={form} action={path} className="flex flex-wrap items-baseline gap-x-4">
            <p>
                <label>
                    {blogBrowserText.sort}{" "}
                    <select key={view.sort} name="sort" defaultValue={view.sort} onChange={submit}>
                        {SORTS.map((sort) => <option key={sort} value={sort}>{blogBrowserText.sorts[sort]}</option>)}
                    </select>
                </label>
            </p>
            <details>
                <summary>{blogBrowserText.filter}</summary>
                {offered.map((tag) => {
                    const checked = view.tags.includes(tag);
                    return (
                        <label key={tag} className="block">
                            <input key={String(checked)} type="checkbox" name="tag" value={tag} defaultChecked={checked} onChange={submit} />{" "}
                            {tag}
                        </label>
                    );
                })}
            </details>
        </Form>
    );
}

/**
 * The pager, `« ‹ 1 2 ... N › »` (Parker, 2026-12-08): links to the first page, the one before, each page, the one
 * after, and the last, each as text instead where it's the page shown or there's no such page.
 */
function Pager({ path, view, pages }: Readonly<{ path: string, view: View, pages: number }>) {
    const { first, previous, next, last } = blogBrowserText.pager;
    const to = (label: string, page: number, rel?: string) =>
        page === view.page || page < 1 || page > pages
            ? <span>{label}</span>
            : <Link href={hrefOf(path, { ...view, page })} rel={rel}>{label}</Link>;
    return (
        <p className="text-center">
            {to(first, 1)} {to(previous, view.page - 1, "prev")}{" "}
            {Array.from({ length: pages }, (_, index) => (
                <Fragment key={index}>{to(String(index + 1), index + 1)} </Fragment>
            ))}
            {to(next, view.page + 1, "next")} {to(last, pages)}
        </p>
    );
}
