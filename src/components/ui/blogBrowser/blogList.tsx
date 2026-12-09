"use client";

import { AnimatePresence, animate, motion, type Variants } from "framer-motion";
import Form from "next/form";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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

// /blog's entries as the URL's query has them (Parker, 2026-12-08): sorted by `sort`, filtered to those with every one
// of the `tag`s, and in pages of PAGE_SIZE, at `page`. The controls beside /blog's heading, a filter and a sort
// (BlogListControls), and the pager below the entries, write the query: the controls are a form that goes to /blog
// with theirs, and the pager's pages are links. So a view is an address, which Back and Forward, a reload, and a link
// someone shares keep. A change the pager makes, or Back or Forward between pages of a view, swipes the entries, and
// one the controls make, or Back or Forward between views, moves them into their places, rather than going through
// the mosaic as a play page does (BlogView). The entries are BlogBrowser's, drawn on the server, which this only
// orders and chooses from.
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

/** What the sort shows in place of its value in a window narrower than Tailwind's `xs` (Parker, 2026-12-08). */
const SORT_AT_REST = "...";

/** How many entries a page shows, at most (Parker, 2026-12-08). */
const PAGE_SIZE = 5;

/** How long the pager's swipe takes, in seconds, and the entries' move into another view's places. Parker tunes it. */
const SWIPE_SECONDS = 0.3;

/** The swipe's easing, and the move's, a cubic Bezier curve's control points, fast in the middle. Parker tunes it. */
const SWIPE_EASING = [0.4, 0, 0.2, 1] as const;

/** An entry's move, and a rule's, into its place in another view, and its fade in or out, timed as the swipe is. */
const MOVE_TRANSITION = { duration: SWIPE_SECONDS, ease: SWIPE_EASING };

/** An entry's, and a rule's, in a view shown at once, which it's in its place in, or out of, at once. */
const AT_ONCE = { duration: 0 };

/**
 * An entry's states, and a rule's, as the view changes in place (PaneEntries): `hidden`, as one that comes into the
 * view starts, and `gone`, as one that leaves it ends, given whether the change moves the entries (AnimatePresence's
 * `custom`), or else shows the view at once, which takes it out at once.
 */
const MOVE_VARIANTS: Variants = {
    hidden: { opacity: 0 },
    shown: { opacity: 1 },
    gone: (moving: boolean) => ({ opacity: 0, pointerEvents: "none", transition: moving ? MOVE_TRANSITION : AT_ONCE }),
};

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
    /** The tags an entry has to have, every one of them (Parker, 2026-12-08), or none, for every entry. */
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
        .filter((item) => asked.tags.every((tag) => item.tags.includes(tag)))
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
    /** How many times its view has changed in place with its entries moving, which framer-motion measures them at. */
    moves: number;
    /** Whether its view's last change in place moved its entries, rather than showing them at once. */
    moving: boolean;
}

/**
 * What the window does as the list shows another page: `lift`, the pager's, goes up to the list's top, if that's above
 * the window's top; `restore`, Back's and Forward's, is the browser's, which restores where it was on that page; and
 * `keep`, the controls', stays where it is.
 */
type Scroll = "lift" | "restore" | "keep";

/** The pages on the swipe's track, in the order of their slots. */
interface Track {
    panes: readonly Pane[];
    /** The page the list shows, one of `panes`, which a swipe goes to. */
    shown: Pane;
    /**
     * The list's height as the swipes or moves to `shown` started, in CSS pixels, the first of them where one came
     * during another, or null if the list showed it at once.
     */
    from: number | null;
    /** What the window does as the list shows `shown`. */
    scroll: Scroll;
    /** The next page's key. */
    next: number;
}

/** A change from the view shown to another, at `href`, which BlogView shows. */
interface Turn {
    href: string;
    /**
     * For another page of the view, 1 for a later page, which comes in from the right, and -1 for an earlier one, which
     * comes in from the left; for another view, 0, whose entries move into their places in the list instead.
     */
    direction: -1 | 0 | 1;
    /** The list's height as it started, in CSS pixels. */
    from: number;
    /** Whether it swipes or moves, rather than showing the page at once. */
    animated: boolean;
    scroll: Scroll;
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
 * Another view, which the controls go to, or Back or Forward goes to, moves the entries instead (Parker, 2026-12-08):
 * the page shown stays, and an entry in both views goes from its place to its new one, one that comes into the view
 * fades in at its place, and one that leaves it fades out at its own (PaneEntries), while the list's height goes from
 * the old view's to the new one's.
 *
 * The pager's swipe takes the window up to the list's top as it goes, if that's above the window's top (Parker,
 * 2026-12-08), in place of Next.js's jump to the page's top (`scroll`), the controls' move leaves it where it is, and
 * Back and Forward leave it where the browser puts it, as they do everywhere (Scroll).
 *
 * Any other change of the view, such as the play side's navigation's link to /blog, shows its page in place of the
 * shown one at once, through the mosaic. So does every change for a visitor who prefers reduced motion, about whose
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
    const mosaic = useMosaic();
    const [turn, setTurn] = useState<Turn | null>(null);
    const [track, setTrack] = useState<Track>(() => {
        const pane = { key: 0, slot: 0, href, view, moves: 0, moving: false };
        return { panes: [pane], shown: pane, from: null, scroll: "keep", next: 1 };
    });

    // A new view goes on the track as it's rendered, as React's docs store what a render needs from the ones before it:
    // beside the shown page, on the side it swipes in from, if a turn that swipes went to it, or else in the shown page's
    // place, whose entries move into theirs if a turn that moves them went to it. A turn that's under way, or that went
    // nowhere, ends with the view's next change.
    if (track.shown.href !== href) {
        const taken = turn?.href === href ? turn : null;
        if (turn) setTurn(null);
        if (taken?.animated && taken.direction !== 0) {
            const slot = track.shown.slot + taken.direction;
            // A page that's still there, as when the pager goes back to the one it swiped from, swipes back.
            const there = track.panes.find((pane) => pane.slot === slot);
            const pane = there?.href === href ? there : { key: track.next, slot, href, view, moves: 0, moving: false };
            setTrack({
                panes: [...track.panes.filter((other) => other.slot !== slot), pane].toSorted((a, b) => a.slot - b.slot),
                shown: pane,
                // Unchanged during a swipe, so that React leaves the height the swipe has come to as it is.
                from: track.from ?? taken.from,
                scroll: taken.scroll,
                next: track.next + 1,
            });
        } else {
            const moved = taken?.animated ? taken : null;
            const pane = { ...track.shown, href, view, moves: track.shown.moves + (moved ? 1 : 0), moving: moved !== null };
            setTrack({
                panes: [pane],
                shown: pane,
                from: moved ? (track.from ?? moved.from) : null,
                scroll: taken?.scroll ?? "keep",
                next: track.next,
            });
        }
    }

    /** A turn to the view at `url`, if it's another view of /blog, or else null. */
    const turnTo = (url: URL, animated: boolean, scroll: Scroll): Turn | null => {
        const element = list.current;
        if (!element || url.pathname !== path) return null;
        const next = pageOf(items, viewOf(url.searchParams, offered)).view;
        const to = hrefOf(path, next);
        if (to === href) return null;
        // Another page of the view shown swipes in from the side of the pager it's on, and another view moves the entries.
        const direction = hrefOf(path, { ...next, page: view.page }) !== href ? 0 : next.page > view.page ? 1 : -1;
        return { href: to, direction, from: element.getBoundingClientRect().height, animated, scroll };
    };

    // The pager's links, the controls' submissions, and Back and Forward within /blog, which the mosaic would draw. A
    // link's or a form's navigation is the claimer's, and Back's or Forward's is the browser's.
    const claim = useEffectEvent(({ url, trigger }: MosaicNavigation) => {
        // Not another link to /blog, such as the play side's navigation's, which goes through the mosaic.
        if (trigger instanceof HTMLAnchorElement && !pager.current?.contains(trigger)) return false;
        const scroll = trigger === null ? "restore" : trigger instanceof HTMLAnchorElement ? "lift" : "keep";
        const taken = turnTo(url, true, scroll);
        if (!taken) return false;
        setTurn(taken);
        // To the address the link or the form gave, which the mosaic shows whole: a form's has its query in the form's
        // order, rather than hrefOf's. By the native history, which Next.js's router follows ("Native History API,"
        // Next.js's docs) without asking the server for the page: /blog is the same for every query, which only this
        // reads, and router.push asked for one it hadn't prefetched, such as a sort's, and moved 164 ms after the change
        // under `next dev` (2026-12-08).
        if (trigger) list.current?.ownerDocument.defaultView?.history.pushState(null, "", url.href);
        return true;
    });
    useEffect(() => mosaic.claim((navigation) => claim(navigation)), [mosaic]);

    // A click on the pager's links that the mosaic left to them, as it does for a visitor who prefers reduced motion,
    // which shows the page at once.
    const pick = (event: MouseEvent<HTMLParagraphElement>) => {
        const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (!(anchor instanceof HTMLAnchorElement) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        setTurn(turnTo(new URL(anchor.href), false, "lift"));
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
            if (track.scroll === "lift") scroller.scrollTop = lifted();
            return;
        }
        // The height the list had as the new page came, which the render held it at, or a swipe it stopped left on it.
        // Laid out at the new page's own, even once, the list would shorten the page under the window, which would
        // scroll it as far as the page then reached (2026-12-08).
        const from = Number.parseFloat(element.style.height);
        const to = panes[track.panes.indexOf(track.shown)][0].getBoundingClientRect().height;
        const scrollFrom = scroller.scrollTop;
        const scrollTo = track.scroll === "lift" ? lifted() : scrollFrom;
        const step = (progress: number) => {
            position.current = start + (end - start) * progress;
            const height = from + (to - from) * progress;
            element.style.height = `${height}px`;
            // Back and Forward keep the page as tall as the taller of the two, below the pager: the browser restores the
            // window's scroll once the new page has committed, as far as the page then reaches, so the restoring of
            // the bottom of a longer page under a shorter one's height stopped at the shorter's (Chrome 158, 2026-12-08).
            root.style.paddingBottom = track.scroll === "restore" ? `${Math.max(0, to - height)}px` : "";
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
                setTrack((current) => (current === track ? { ...current, panes: [current.shown], from: null, scroll: "keep" } : current));
            },
        });
        return () => animation.stop();
    }, [track]);

    return (
        <div ref={island} {...{ [VISITED_ISLAND_ATTRIBUTE]: "" }}>
            {/* Its bars, above its entries and below them: rules, as between each entry and the next (Parker,
                2026-12-07). */}
            <hr />
            {/* The pages' containing block, and their clip while it swipes or its entries move, at the height it
                started from, which the layout effect takes from there. The page shown is in the flow, and so the list's
                height once it's still, and the others lie over it, as wide as it. */}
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
                        <PaneEntries items={items} pane={pane} />
                    </div>
                ))}
            </div>
            <hr />
            <Pager ref={pager} path={path} view={view} pages={pages} onClick={pick} />
        </div>
    );
}

/**
 * A pane's entries, between rules, which go into their places as its view changes in place, as framer-motion's layout
 * animations draw them: an entry by its address, and a rule by its place in the page, after the first entry, the
 * second, and so on. Each is measured when its pane's entries move (`moves`), so that a swipe, which moves the pane,
 * doesn't move them. A view shown at once has them there at once: one that comes into it isn't faded in, one that
 * leaves it goes at once, and the rest go into their places at once, since framer-motion measures every element of its
 * tree once one changes, as one that leaves it does, and moved them all though their `moves` hadn't changed
 * (2026-12-08). One that leaves is taken out of the flow where it was, as it fades (`popLayout`), so that the rest go
 * into their places as it does, rather than once it's gone.
 */
function PaneEntries({ items, pane }: Readonly<{ items: readonly BlogItem[], pane: Pane }>) {
    const motionProps = {
        layout: "position",
        layoutDependency: pane.moves,
        // Read as it mounts, so only one that comes into a view that moves in fades in.
        initial: pane.moving ? "hidden" : false,
        animate: "shown",
        exit: "gone",
        variants: MOVE_VARIANTS,
        transition: pane.moving ? MOVE_TRANSITION : AT_ONCE,
    } as const;
    return (
        // Its first render's are there at once, as when its page swipes in.
        <AnimatePresence initial={false} mode="popLayout" custom={pane.moving}>
            {pageOf(items, pane.view).entries.flatMap((item, index) => [
                ...(index > 0 ? [<motion.hr key={`rule ${index}`} {...motionProps} />] : []),
                <motion.div key={item.href} {...motionProps}>{item.entry}</motion.div>,
            ])}
        </AnimatePresence>
    );
}

/**
 * The filter, the tags, each a checkbox, in a box that opens over the entries rather than moving them, and then the
 * sort, a dropdown, at the column's right edge (Parker, 2026-12-08): a form that goes to /blog with them as any of them
 * changes, leaving out the page, so that a new view starts at its first. Each control is keyed by its value in the
 * view, so that one the visitor changed is the view's again after Back or Forward, as it would be with the value bound,
 * which would put the old value back until the navigation commits. The filter's box stays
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
                {/* In a window narrower than xs, the sort shows SORT_AT_REST rather than its value, and its list, once
                    it's opened, shows every value (Parker, 2026-12-08). A second dropdown, inert, whose one option is
                    SORT_AT_REST, is drawn over it, as the browser draws a dropdown of that option, at its size, and the
                    sort, transparent, is stretched under it to take the click. It's first, so that it's the label's
                    control, and its focus shows on the one over it. */}
                <span className="*:[grid-area:1/1] max-xs:inline-grid max-xs:items-baseline">
                    <select
                        key={view.sort}
                        name="sort"
                        defaultValue={view.sort}
                        onChange={submit}
                        className="peer max-xs:w-0 max-xs:min-w-full max-xs:opacity-0"
                    >
                        {SORTS.map((sort) => <option key={sort} value={sort}>{blogBrowserText.sorts[sort]}</option>)}
                    </select>
                    <select
                        inert
                        aria-hidden
                        tabIndex={-1}
                        className="pointer-events-none hidden max-xs:block max-xs:peer-focus-visible:[outline:auto_1px]"
                    >
                        <option>{SORT_AT_REST}</option>
                    </select>
                </span>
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
