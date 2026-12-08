import { Fragment } from "react";
import { parseDay, type ContentMetadata } from "@/lib/content";
import styles from "./contentDetails.module.css";

// What a content page draws under its title, in its metadata block (src/components/ui/metadataBlock/), and /blog under
// each entry's (BlogBrowser): its tags, between middle dots that no line starts or ends with
// (contentDetails.module.css), and the days it was written and updated,
// if it gives them, as Parker's old blog (regulad.github.io/old-blog) drew a post's date under its
// title, in an <h6>. The update is a size smaller than the writing, which takes an <h5> so that it
// can be (Parker, 2026-12-06).

/**
 * A day in a page's frontmatter in full American style, `Monday, December 7, 2026` (Parker,
 * 2026-12-07). The page is prerendered, so the build's Node.js formats it, not the visitor's locale.
 */
const DAY_FORMAT = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });

/** A day in a page's frontmatter, already checked (parseDay, src/lib/content.ts). */
function Day({ date }: Readonly<{ date: string }>) {
    return <time dateTime={date}>{DAY_FORMAT.format(parseDay(date))}</time>;
}

/**
 * A page's tags, in a paragraph, each an element of its own, between middle dots that its
 * stylesheet draws; nothing if it has none. The spaces between them, which a flex container
 * doesn't draw, keep them words apart for Pagefind and a copy of the text.
 */
export function ContentTags({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    return metadata.tags?.length ? (
        <p className={styles.tags}>
            {metadata.tags.map((tag, index) => (
                <Fragment key={tag}>
                    {index > 0 && " "}
                    <span className={styles.tag}>{tag}</span>
                </Fragment>
            ))}
        </p>
    ) : null;
}

/** The days a page was written and updated, each if it gives it. */
export function ContentDays({ metadata }: Readonly<{ metadata: ContentMetadata }>) {
    const written = metadata["written-date"];
    const updated = metadata["updated-date"];
    return (
        <>
            {written != null && <h5>Written: <Day date={written} /></h5>}
            {updated != null && <h6>Updated: <Day date={updated} /></h6>}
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
