"use client";

import { animate } from "framer-motion";
import Form from "next/form";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Fragment,
    type MouseEvent,
    type ReactNode,
    type Ref,
    Suspense,
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import { blogBrowserText } from "@/constants";
import { useVisitedLinks, VISITED_ISLAND_ATTRIBUTE } from "@/lib/visitedLinks";
import { type MosaicNavigation, useMosaic } from "../mosaic/mosaic";
import styles from "./blogList.module.css";

// /blog's entries as the URL's query has them (Parker, 2026-12-08): sorted by `sort`, filtered to those with any of
// the `tag`s, and in pages of PAGE_SIZE, at `page`. The controls beside /blog's heading, a filter and a sort
// (BlogListControls), and the pager below the entries, write the query: the controls are a form that goes to /blog
// with theirs, and the pager's pages are links. So a view is an address, which Back and Forward, a reload, and a link
// someone shares keep. A change the controls make navigates as a play page does, through the mosaic, and one the
// pager makes, or Back or Forward between pages of a view, swipes the entries instead (BlogView). The entries are
// BlogBrowser's, drawn on the server, which this only orders and chooses from.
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

/** How long the pager's swipe takes, in seconds. Parker tunes it. */
const SWIPE_SECONDS = 0.3;

/** The swipe's easing, a cubic Bezier curve's control points, fast in the middle. Parker tunes it. */
const SWIPE_EASING = [0.4, 0, 0.2, 1] as const;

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

/** The entries of `items` that `asked` shows, and the view it is: a page past the last is the last. */
function pageOf(items: readonly BlogItem[], asked: View) {
    const shown = items
        .filter((item) => asked.tags.length === 0 || item.tags.some((tag) => asked.tags.includes(tag)))
        .toSorted(COMPARE[asked.sort]);
    const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
    const view = { ...asked, page: Math.min(asked.page, pages) };
    return { view, pages, entries: shown.slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE) };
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

type ControlsProps = Readonly<{
    /** /blog's path, which the controls and the pager go to. */
    path: string;
    /** The tags the filter offers. */
    offered: readonly string[];
}>;

type Props = ControlsProps & Readonly<{ items: readonly BlogItem[] }>;

/**
 * /blog's controls, the filter and the sort, as the URL's query has them, which go beside its heading (Parker,
 * 2026-12-08), apart from the entries, so each reads the query for itself.
 */
export function BlogListControls(props: ControlsProps) {
    return (
        <Suspense fallback={<BlogControls {...props} view={viewOf(new URLSearchParams(), props.offered)} />}>
            <BlogControlsFromUrl {...props} />
        </Suspense>
    );
}

function BlogControlsFromUrl(props: ControlsProps) {
    return <BlogControls {...props} view={viewOf(useSearchParams(), props.offered)} />;
}

/** /blog's entries and pager, as the URL's query has them. */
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

/**
 * A page of entries on the swipe's track, at a slot, a whole number: the list shows the track from its position, the
 * slot at its left edge, each slot as wide as the list (BlogView).
 */
interface Pane {
    key: number;
    slot: number;
    /** Its view's address, which tells one page from another. */
    href: string;
    view: View;
}

/** The pages on the swipe's track, in the order of their slots. */
interface Track {
    panes: readonly Pane[];
    /** The page the list shows, one of `panes`, which a swipe goes to. */
    shown: Pane;
    /**
     * The list's height as the swipes to `shown` started, in CSS pixels, the first of them where one came during
     * another, or null if the list didn't swipe there.
     */
    from: number | null;
    /** Whether the window goes up to the list's top as the list shows `shown`, if it's above the window's top. */
    scroll: boolean;
    /** The next page's key. */
    next: number;
}

/** A change from the page of the view shown to another page of it, at `href`, which BlogView shows. */
interface Turn {
    href: string;
    /** 1 for a later page, which comes in from the right, and -1 for an earlier one, which comes in from the left. */
    direction: 1 | -1;
    /** The list's height as it started, in CSS pixels. */
    from: number;
    /** Whether it swipes, rather than showing the page at once. */
    swipe: boolean;
    /** Whether the window goes up to the list's top: the pager's, rather than Back's or Forward's. */
    scroll: boolean;
}

/**
 * The entries, between bars, and the pager below them. A page the pager goes to, or Back or Forward goes to from
 * another page of the same view, swipes in, rather than going through the mosaic (Parker, 2026-12-08): BlogView claims
 * those navigations from it (useMosaic), and the page slides in beside the one it replaces, from the right for a later
 * page and from the left for an earlier one, pushing it out, while the list's height goes from the old page's to the new
 * one's, which moves the bar and the pager below it with it. Each page is a pane on a track, at a slot, and the list
 * shows the track from its position, which goes to the new page's slot: another swipe during one goes on from where the
 * track is. The list clips the pages while more than one is on it, and the ones it swiped from are inert, and go once
 * it's still.
 *
 * The pager's swipe takes the window up to the list's top as it goes, if that's above the window's top (Parker,
 * 2026-12-08), in place of Next.js's jump to the page's top (`scroll`), and Back and Forward leave the window where the
 * browser puts it, as they do everywhere.
 *
 * Any other change of the view, the controls' or Back or Forward to another view, shows its page in place of the shown
 * one at once, through the mosaic. So does every change for a visitor who prefers reduced motion, about whose
 * navigations the mosaic asks no claimer (mosaic.tsx), and the pager's still takes the window to the list's top, at once.
 */
function BlogView({ path, items, offered, query }: Props & Readonly<{ query: URLSearchParams }>) {
    const { view, pages } = pageOf(items, viewOf(query, offered));
    const href = hrefOf(path, view);
    // An island for the visited links' marking (src/lib/visitedLinks.ts), since React hydrates it after the page.
    const island = useRef<HTMLDivElement>(null);
    useVisitedLinks(island);
    const list = useRef<HTMLDivElement>(null);
    const pager = useRef<HTMLParagraphElement>(null);
    /** The track's position: the slot at the list's left edge, which a swipe moves, and a stopped one leaves where it was. */
    const position = useRef(0);
    const router = useRouter();
    const mosaic = useMosaic();
    const [turn, setTurn] = useState<Turn | null>(null);
    const [track, setTrack] = useState<Track>(() => {
        const pane = { key: 0, slot: 0, href, view };
        return { panes: [pane], shown: pane, from: null, scroll: false, next: 1 };
    });

    // A new view goes on the track as it's rendered, as React's docs store what a render needs from the ones before it:
    // beside the shown page, on the side it swipes in from, if a turn that swipes went to it, or else in the shown page's
    // place. A turn that's under way, or that went nowhere, ends with the view's next change.
    if (track.shown.href !== href) {
        const taken = turn?.href === href ? turn : null;
        if (turn) setTurn(null);
        if (taken?.swipe) {
            const slot = track.shown.slot + taken.direction;
            // A page that's still there, as when the pager goes back to the one it swiped from, swipes back.
            const there = track.panes.find((pane) => pane.slot === slot);
            const pane = there?.href === href ? there : { key: track.next, slot, href, view };
            setTrack({
                panes: [...track.panes.filter((other) => other.slot !== slot), pane].toSorted((a, b) => a.slot - b.slot),
                shown: pane,
                // Unchanged during a swipe, so that React leaves the height the swipe has come to as it is.
                from: track.from ?? taken.from,
                scroll: taken.scroll,
                next: track.next + 1,
            });
        } else {
            const pane = { ...track.shown, href, view };
            setTrack({ panes: [pane], shown: pane, from: null, scroll: taken?.scroll ?? false, next: track.next });
        }
    }

    /** A turn to the page at `url`, if it's another page of the view shown, or else null. */
    const turnTo = (url: URL, swipe: boolean, scroll: boolean): Turn | null => {
        const element = list.current;
        if (!element || url.pathname !== path) return null;
        const next = pageOf(items, viewOf(url.searchParams, offered)).view;
        if (next.page === view.page || hrefOf(path, { ...next, page: view.page }) !== href) return null;
        const direction = next.page > view.page ? 1 : -1;
        return { href: hrefOf(path, next), direction, from: element.getBoundingClientRect().height, swipe, scroll };
    };

    // The pager's links, and Back and Forward between pages of the view, which the mosaic would draw. A link's
    // navigation is the claimer's, and a traversal's has already started.
    const claim = useEffectEvent(({ url, anchor }: MosaicNavigation) => {
        if (anchor && !pager.current?.contains(anchor)) return false;
        const taken = turnTo(url, true, anchor !== null);
        if (!taken) return false;
        setTurn(taken);
        if (anchor) router.push(taken.href, { scroll: false });
        return true;
    });
    useEffect(() => mosaic.claim((navigation) => claim(navigation)), [mosaic]);

    // A click on the pager's links that the mosaic left to them, as it does for a visitor who prefers reduced motion,
    // which shows the page at once.
    const pick = (event: MouseEvent<HTMLParagraphElement>) => {
        const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (!(anchor instanceof HTMLAnchorElement) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        setTurn(turnTo(new URL(anchor.href), false, true));
    };

    // A layout effect, so that a swipe's first frame is the one painted with the new page.
    useLayoutEffect(() => {
        const element = list.current;
        const root = island.current;
        const bar = root?.firstElementChild;
        if (!element || !root || !bar) return;
        const scroller = element.ownerDocument.scrollingElement;
        if (!scroller) return;
        const panes = track.panes.map((pane, index) => [element.children[index] as HTMLElement, pane.slot] as const);
        const start = position.current;
        const end = track.shown.slot;
        /** The window's scroll as it goes up to the list's top, the bar above the entries a rule's margin below its top. */
        const lifted = () => {
            const margin = Number.parseFloat(bar.ownerDocument.defaultView?.getComputedStyle(bar).marginTop ?? "0");
            return Math.min(scroller.scrollTop, scroller.scrollTop + bar.getBoundingClientRect().top - margin);
        };
        if (track.from === null) {
            position.current = end;
            element.style.height = "";
            root.style.paddingBottom = "";
            for (const [pane] of panes) pane.style.translate = "";
            if (track.scroll) scroller.scrollTop = lifted();
            return;
        }
        // The height the list had as the new page came, which the render held it at, or a swipe it stopped left on it.
        // Laid out at the new page's own, even once, the list would shorten the page under the window, which would
        // scroll it as far as the page then reached (2026-12-08).
        const from = Number.parseFloat(element.style.height);
        const to = panes[track.panes.indexOf(track.shown)][0].getBoundingClientRect().height;
        const scrollFrom = scroller.scrollTop;
        const scrollTo = track.scroll ? lifted() : scrollFrom;
        const step = (progress: number) => {
            position.current = start + (end - start) * progress;
            const height = from + (to - from) * progress;
            element.style.height = `${height}px`;
            // Back and Forward keep the page as tall as the taller of the two, below the pager: the browser restores the
            // window's scroll once the new page has committed, as far as the page then reaches, so the restoring of
            // the bottom of a longer page under a shorter one's height stopped at the shorter's (Chrome 158, 2026-12-08).
            root.style.paddingBottom = track.scroll ? "" : `${Math.max(0, to - height)}px`;
            for (const [pane, slot] of panes) pane.style.translate = `${(slot - position.current) * 100}%`;
            // After the height, which the scroll lays out first, so that it isn't moved again for the height's change.
            if (scrollTo !== scrollFrom) scroller.scrollTop = scrollFrom + (scrollTo - scrollFrom) * progress;
        };
        step(0);
        const animation = animate(0, 1, {
            duration: SWIPE_SECONDS,
            ease: SWIPE_EASING,
            onUpdate: step,
            onComplete: () => {
                element.style.height = "";
                root.style.paddingBottom = "";
                // Gone once they're out of the list, which clips them until then.
                setTrack((current) => (current === track ? { ...current, panes: [current.shown], from: null, scroll: false } : current));
            },
        });
        return () => animation.stop();
    }, [track]);

    return (
        <div ref={island} {...{ [VISITED_ISLAND_ATTRIBUTE]: "" }}>
            {/* Its bars, above its entries and below them: rules, as between each entry and the next (Parker,
                2026-12-07). */}
            <hr />
            {/* The pages' containing block, and their clip while it swipes, at the height the swipe started from, which
                the layout effect takes from there. The page shown is in the flow, and so the list's height once it's
                still, and the others lie over it, as wide as it. */}
            <div
                ref={list}
                className="relative"
                style={track.from === null ? undefined : { overflow: "clip", height: `${track.from}px` }}
            >
                {track.panes.map((pane) => (
                    <div
                        key={pane.key}
                        inert={pane !== track.shown}
                        className={pane === track.shown ? undefined : "absolute inset-x-0 top-0"}
                    >
                        {pageOf(items, pane.view).entries.map((item, index) => (
                            <Fragment key={item.href}>
                                {index > 0 && <hr />}
                                {item.entry}
                            </Fragment>
                        ))}
                    </div>
                ))}
            </div>
            <hr />
            <Pager ref={pager} path={path} view={view} pages={pages} onClick={pick} />
        </div>
    );
}

/**
 * The filter, the tags, each a checkbox, in a box that opens over the entries rather than moving them, and then the
 * sort, a dropdown, at the column's right edge (Parker, 2026-12-08): a form that goes to /blog with them as any of them
 * changes, leaving out the page, so that a new view starts at its first. Each control is keyed by its value in the
 * view, so that one the visitor changed is the view's again after Back or Forward, as it would be with the value bound,
 * which would put the old value back before the mosaic replays the submission (mosaic.tsx). The filter's box stays
 * open while its checkboxes change the view, and closes as a dropdown's list does, at a press outside it or at Escape.
 */
function BlogControls({ path, view, offered }: Readonly<ControlsProps & { view: View }>) {
    const form = useRef<HTMLFormElement>(null);
    const filter = useRef<HTMLDetailsElement>(null);
    const submit = () => form.current?.requestSubmit();
    useEffect(() => {
        const element = filter.current;
        if (!element) return;
        const document = element.ownerDocument;
        const press = (event: PointerEvent) => {
            if (element.open && !(event.target instanceof Node && element.contains(event.target))) element.open = false;
        };
        const key = (event: KeyboardEvent) => {
            if (!element.open || event.key !== "Escape") return;
            element.open = false;
            element.querySelector("summary")?.focus();
        };
        document.addEventListener("pointerdown", press);
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("pointerdown", press);
            document.removeEventListener("keydown", key);
        };
    }, []);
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
        // On their first lines' baselines, so the filter's summary is level with the sort's label, and both with the
        // heading beside them (BlogBrowser).
        <Form ref={form} action={path} className="flex flex-wrap items-baseline gap-x-4">
            {/* The box's containing block, which it hangs below, from its left. */}
            <details ref={filter} className="relative">
                {/* Its triangle after its text (blogList.module.css). */}
                <summary className={styles.filter}>{blogBrowserText.filter}</summary>
                {/* Drawn as a dropdown's list is, in the field's background inside a border, over the entries after it. */}
                <div className="absolute top-full left-0 z-10 border border-(--classic-border-dark) bg-(--classic-field) px-1 whitespace-nowrap">
                    {offered.map((tag) => {
                        const checked = view.tags.includes(tag);
                        return (
                            <label key={tag} className="block">
                                <input key={String(checked)} type="checkbox" name="tag" value={tag} defaultChecked={checked} onChange={submit} />{" "}
                                {tag}
                            </label>
                        );
                    })}
                </div>
            </details>
            <label>
                {blogBrowserText.sort}{" "}
                <select key={view.sort} name="sort" defaultValue={view.sort} onChange={submit}>
                    {SORTS.map((sort) => <option key={sort} value={sort}>{blogBrowserText.sorts[sort]}</option>)}
                </select>
            </label>
        </Form>
    );
}

/**
 * The pager, `« ‹ 1 2 ... N › »` (Parker, 2026-12-08): links to the first page, the one before, each page, the one
 * after, and the last, each as text instead where it's the page shown or there's no such page. None scrolls the window
 * itself, which BlogView does (`onClick`).
 */
function Pager({ path, view, pages, ref, onClick }: Readonly<{
    path: string,
    view: View,
    pages: number,
    ref: Ref<HTMLParagraphElement>,
    onClick: (event: MouseEvent<HTMLParagraphElement>) => void,
}>) {
    const { first, previous, next, last } = blogBrowserText.pager;
    const to = (label: string, page: number, rel?: string) =>
        page === view.page || page < 1 || page > pages
            ? <span>{label}</span>
            : <Link href={hrefOf(path, { ...view, page })} rel={rel} scroll={false}>{label}</Link>;
    return (
        <p ref={ref} className="text-center" onClick={onClick}>
            {to(first, 1)} {to(previous, view.page - 1, "prev")}{" "}
            {Array.from({ length: pages }, (_, index) => (
                <Fragment key={index}>{to(String(index + 1), index + 1)} </Fragment>
            ))}
            {to(next, view.page + 1, "next")} {to(last, pages)}
        </p>
    );
}
