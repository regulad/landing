import Link from "next/link";
import type { ComponentProps } from "react";
import { TbWorld } from "react-icons/tb";
import { faviconFor } from "@/lib/favicon";
import { SITE_ICON } from "@/lib/siteIcon";
import { isSitePath } from "@/lib/utils";
import styles from "./fLink.module.css";

// A link with the icon of the page it goes to before its text, in a fullwidth character's box
// (fLink.module.css). It's a server component: the icon is found and drawn on the server
// (src/lib/favicon.ts), into the page as a data URL, and a page of this site's own has the site's
// icon (src/lib/siteIcon.ts). A link that isn't to a page (`mailto:`, `#…`), or to one without an
// icon that can be fetched, has a globe in its place.
//
// The icon is awaited without a Suspense boundary, by Parker's decision (2026-12-05), so a page with
// an FLink waits for it: at build, for every page it's on, which are prerendered, and for each
// request under `next dev`. A boundary would show a placeholder for nothing, since a visitor never
// waits on an icon that's in the page, and React outlines a boundary that resolves after the page's
// shell, even when it prerenders: the static HTML then holds the placeholder, and a script swaps the
// icon in, which a browser that runs no scripts, and the OpenGraph images' Takumi, never do.

/** The site's icon, for a link to one of its own pages. */
const SITE_ICON_URL = `data:image/svg+xml,${encodeURIComponent(SITE_ICON)}`;

/** The icon of the page at `href`, or a globe if it has none. */
async function PageIcon({ href }: Readonly<{ href: string }>) {
    const icon = isSitePath(href) ? SITE_ICON_URL : /^https?:\/\//i.test(href) ? await faviconFor(href) : undefined;
    if (icon === undefined) return <TbWorld aria-hidden className={styles.icon} />;
    // eslint-disable-next-line @next/next/no-img-element -- a data URL, which next/image has nothing to optimize in
    return <img src={icon} alt="" className={styles.icon} />;
}

/**
 * A link to `href`, through Next.js's <Link>, with the icon of the page it goes to before its
 * text. The icon is decorative, so the text names the link.
 */
export function FLink({ href, children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
    return (
        <Link href={href} {...props}>
            <PageIcon href={href} />
            {children}
        </Link>
    );
}
