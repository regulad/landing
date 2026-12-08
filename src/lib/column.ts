import defaultTheme from "tailwindcss/defaultTheme";

/**
 * How wide the play side's column is at its widest, in CSS pixels: Tailwind's lg breakpoint
 * (classicAddendum.css), which the site's theme (globals.css) leaves at Tailwind's default, a length
 * in rem, of a browser's default 16 px. What's drawn across the column, as a photo in content is
 * (src/mdx-components.tsx), is never wider, which its `sizes` tell the browser.
 */
export const COLUMN_WIDTH = Number.parseFloat(defaultTheme.screens.lg) * 16;
