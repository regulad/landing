import Link from "next/link";
import type { ComponentProps, ReactElement } from "react";
import type { IconType } from "react-icons";
import { SiGithub, SiGnu } from "react-icons/si";
import { TbWorld, TbWorldQuestion } from "react-icons/tb";
import { discordIcon, mailIcon } from "@/constants";
import { faviconFor } from "@/lib/favicon";
import { isSitePath } from "@/lib/utils";
import { FragmentLink } from "../fragmentLink/fragmentLink";
import styles from "./fLink.module.css";

// A link with the icon of the page it goes to before its text, in a fullwidth character's box
// (fLink.module.css). It's a server component: the icon is found and drawn on the server
// (src/lib/favicon.ts), into the page as a data URL, but for a few sites', which are fixed
// (HOST_ICONS). A link that isn't to a web page, or to one
// without an icon that can be fetched, has the icon of its URL's scheme in its place
// (SCHEME_ICONS), or a globe with a question mark for a scheme without one of its own. A link into
// this site has no icon, so that its lack marks a link as internal (Parker, 2026-12-06), and one to
// a fragment of its own page scrolls there (FragmentLink).
//
// The icon is awaited without a Suspense boundary, by Parker's decision (2026-12-05), so a page with
// an FLink waits for it: at build, for every page it's on, which are prerendered, and for each
// request under `next dev`. A boundary would show a placeholder for nothing, since a visitor never
// waits on an icon that's in the page, and React outlines a boundary that resolves after the page's
// shell, even when it prerenders: the static HTML then holds the placeholder, and a script swaps the
// icon in, which a browser that runs no scripts, and the OpenGraph images' Takumi, never do.

/**
 * `Icon` drawn as an FLink's icon. An element rather than a component goes in SCHEME_ICONS, since a
 * component looked up as a page renders is one React can't tell is the same each time
 * (react-hooks/static-components), and an element can be rendered in any number of places.
 */
function schemeIcon(Icon: IconType): ReactElement {
    return <Icon aria-hidden className={styles.icon} />;
}

/** The icon in place of a page's own, by its URL's scheme, with the colon `URL` gives it. */
const SCHEME_ICONS = new Map<string, ReactElement>([
    ["http:", schemeIcon(TbWorld)],
    ["https:", schemeIcon(TbWorld)],
    ["discord:", schemeIcon(discordIcon)],
    ["mailto:", schemeIcon(mailIcon)],
]);

/** The icon for a link to a scheme that SCHEME_ICONS doesn't have (Parker, 2026-12-05). */
const UNKNOWN_SCHEME_ICON = schemeIcon(TbWorldQuestion);

/**
 * The icon of a site whose own isn't fetched, by its host, drawn from Simple Icons in the text's color, as a scheme's
 * is, rather than the site's own (Parker, 2026-12-08). gnu.org goes down a lot, and isn't always reachable, when its
 * link would get the globe: it timed out, over IPv4 and IPv6, each time a build on Parker's machine fetched it on
 * 2026-12-08. GitHub's own icon doesn't always switch between light and dark: github.com's `favicon.svg` is its mark in
 * `#24292E` alone, which hardly shows on a dark page. GNU's is the Bold GNU Head, by Aurélio A. Heckert, under CC BY-SA
 * 2.0 (Simple Icons' data, and gnu.org/graphics/heckert_gnu.html).
 */
const HOST_ICONS = new Map<string, ReactElement>([
    ["github.com", schemeIcon(SiGithub)],
    ["gnu.org", schemeIcon(SiGnu)],
]);

/** The icon HOST_ICONS has for `href`'s host, or for it without a leading `www.`, if it has one. */
function hostIcon(href: string): ReactElement | undefined {
    const host = URL.parse(href)?.hostname;
    return host === undefined ? undefined : HOST_ICONS.get(host.replace(/^www\./, ""));
}

/**
 * The scheme of `href`, with its colon. A relative URL takes the scheme of the page it's on, which
 * is the web's.
 */
function schemeOf(href: string): string {
    return URL.parse(href)?.protocol ?? "https:";
}

/**
 * The icon of the page at `href`, elsewhere than this site: its host's in HOST_ICONS, or else its own, or else its
 * scheme's (SCHEME_ICONS).
 */
async function PageIcon({ href }: Readonly<{ href: string }>) {
    const fixed = hostIcon(href);
    if (fixed !== undefined) return fixed;
    const icon = /^https?:\/\//i.test(href) ? await faviconFor(href) : undefined;
    if (icon === undefined) return SCHEME_ICONS.get(schemeOf(href)) ?? UNKNOWN_SCHEME_ICON;
    // eslint-disable-next-line @next/next/no-img-element -- a data URL, which next/image has nothing to optimize in
    return <img src={icon} alt="" className={styles.icon} />;
}

/**
 * A link to `href`, through Next.js's <Link>, with the icon of the page it goes to before its
 * text, unless it's on this site. The icon is decorative, so the text names the link.
 */
export function FLink({ href, children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
    if (href.startsWith("#")) return <FragmentLink {...props} href={href}>{children}</FragmentLink>;
    if (isSitePath(href)) return <Link {...props} href={href}>{children}</Link>;
    return (
        <Link href={href} {...props}>
            <PageIcon href={href} />
            {children}
        </Link>
    );
}
