import {type ClassValue, clsx} from "clsx"
import {twMerge} from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** An origin that stands in for this site's, to resolve a relative reference against (`.invalid`, RFC 2606). */
const PLACEHOLDER_ORIGIN = "https://site.invalid"

/**
 * Whether `href` points into this site, rather than to a URL elsewhere: a relative reference, a path (`/contact`) or a
 * fragment of the page it's on (`#introduction`), as a table of contents links, but not one that names a host of its
 * own (`//host/…`, or `/\host/…`, which a browser reads the same).
 */
export function isSitePath(href: string): boolean {
  return URL.parse(href) === null && URL.parse(href, PLACEHOLDER_ORIGIN)?.origin === PLACEHOLDER_ORIGIN
}
