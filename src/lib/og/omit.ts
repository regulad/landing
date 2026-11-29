/**
 * The attribute that leaves an element out of the OpenGraph cards' pages (pageImage.ts), for page
 * chrome that isn't the page, such as the clapboard. Its own module, so that client components can
 * set it without importing the cards' renderer.
 */
export const OMIT_ATTRIBUTE = "data-og-omit";
