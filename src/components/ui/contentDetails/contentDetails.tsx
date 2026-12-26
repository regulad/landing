import { clsx } from "clsx";
import { Fragment } from "react";
import { morphPart } from "@/components/ui/blogTransition/morph";
import type { Tag } from "@/constants";
import { parseDay, type ContentMetadata } from "@/lib/content";
import styles from "./contentDetails.module.css";

// What a content page draws under its title, in its metadata block (src/components/ui/metadataBlock/), and /play/blog under
// each entry's (BlogBrowser): its tags, between middle dots that no line starts or ends with
// (contentDetails.module.css), but for `deadlock`, a pill before them, and the days it was
// published and updated, if it gives them, as Parker's old blog (regulad.github.io/old-blog) drew a
// post's date under its title, in an <h6>. The update is a size smaller than the publication, which
// takes an <h5> so that it can be (Parker, 2026-12-06).

/**
 * A day in a page's frontmatter in full American style, `Monday, December 7, 2026` (Parker,
 * 2026-12-07). The page is prerendered, so the build's Node.js formats it, not the visitor's locale.
 */
const DAY_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });

/** The days from a page's `written-date` to its `publish-date`, without weekdays (Parker). */
const RANGE_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/** A day in a page's frontmatter, already checked (parseDay, src/lib/content.ts). */
function Day({ date }: Readonly<{ date: string }>) {
    return <time dateTime={date}>{DAY_FORMAT.format(parseDay(date))}</time>;
}

/**
 * The days from `written` to `date`, a later one, both already checked, as `December 11-22, 2026`,
 * `November 11-December 12, 2026`, or `November 11, 2026-January 12, 2027`, with what they share given once
 * (Parker). Intl sets them apart with a spaced en dash, in whose place Parker wants a hyphen. The
 * machine-readable day is the publication's, `date`.
 */
function DayRange({ written, date }: Readonly<{ written: string, date: string }>) {
    const range = RANGE_FORMAT.formatRange(new Date(written), new Date(date));
    return <time dateTime={date}>{range.replace(/\s*\u2013\s*/, "-")}</time>;
}

/** The tag drawn as a pill, as deadlock.wiki draws a hero's tags, and first (Parker, 2026-12-08). */
const PILL_TAG: Tag = "deadlock";

/**
 * Whether the page draws PILL_TAG's pill, in Valve Pulp, which only a page that draws it gives the notice for in its
 * footer (`valvePulpFooterLines`, src/constants.ts).
 */
export function drawsPill(metadata: ContentMetadata): boolean {
    return metadata.tags?.includes(PILL_TAG) ?? false;
}

/**
 * A page's tags, in a paragraph, each an element of its own, between middle dots that its
 * stylesheet draws; nothing if it has none. PILL_TAG, if it's one of them, goes first, as a pill
 * on the page's deadlockPillColor, in its deadlockPillStroke. The spaces between them, which a
 * flex container doesn't draw, keep them words apart for Pagefind and a copy of the text. In the
 * blog's morph (morph.ts), the pill is a part of its own, so it keeps its shape as it moves.
 */
export function ContentTags({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    if (!metadata.tags?.length) return null;
    const pill = drawsPill(metadata);
    const { deadlockPillColor: backgroundColor, deadlockPillStroke: color } = metadata;
    return (
        <p className={styles.tags} {...morphPart("tags")}>
            {pill && (
                <span className={styles.pillRoom} {...morphPart("pill")}>
                    <span className={clsx("immune", styles.pill)} style={{ backgroundColor, color }}>{PILL_TAG}</span>
                </span>
            )}
            {metadata.tags.filter((tag) => tag !== PILL_TAG).map((tag, index) => (
                <Fragment key={tag}>
                    {(pill || index > 0) && " "}
                    <span className={styles.tag}>{tag}</span>
                </Fragment>
            ))}
        </p>
    );
}

/** The days a page was published, or written and published, and updated, each if it gives it. */
export function ContentDays({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    const published = metadata["publish-date"];
    const written = metadata["written-date"];
    const updated = metadata["updated-date"];
    return (
        <>
            {published != null && (
                <h5 {...morphPart("published")}>
                    {written != null ? <DayRange written={written} date={published} /> : <Day date={published} />}
                </h5>
            )}
            {updated != null && <h6 {...morphPart("updated")}>Updated: <Day date={updated} /></h6>}
        </>
    );
}

/** A page's tags, then its days. */
export function ContentDetails({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    return (
        <>
            <ContentTags metadata={metadata} />
            <ContentDays metadata={metadata} />
        </>
    );
}
