import {type ClassValue, clsx} from "clsx"
import {twMerge} from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Whether `href` is a path on this site, rather than a URL elsewhere (`//host/…` included). */
export function isSitePath(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//")
}
