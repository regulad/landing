import Image, { type StaticImageData } from "next/image";
import feedIconFile from "./Feed-icon.svg";
import styles from "./feedIcon.module.css";

// The feed icon, after the blog's name in /play/blog's heading, which links to the blog's feed (src/app/play/blog/page.tsx,
// Parker, 2026-12-08). Feed-icon.svg is Wikimedia Commons' File:Feed-icon.svg
// (https://commons.wikimedia.org/wiki/File:Feed-icon.svg), unchanged: SHA-1 4a2b83e67aa129081104766d87307332d9d8e194,
// which Commons' imageinfo gives for it, and SHA-256 6382e9f44fbafd0d9079d2c742f716c9bd74e67174fae7f8909f2189e63c5844
// (2026-12-08). Commons gives its author as the Mozilla Foundation, its source as feedicons.com, and its license as
// Mozilla's MPL 1.1 / GPL 2.0 or later / LGPL 2.1 or later tri-license, any one of them at the user's choice (its
// {{MTL}} template; AGENTS.md, "Licenses").

/** The icon's import, which Next.js's own image rule makes: its types give every SVG's as `any`. */
const FEED_ICON: StaticImageData = feedIconFile;

/**
 * The feed icon, as tall as the text's capitals and on its baseline (feedIcon.module.css). It has no alt text: an
 * image's other than a photo's is Parker's to write (AGENTS.md, "Prose and the `drafting` branch").
 */
export function FeedIcon() {
    // Drawn as it is, as next/image's docs advise for an SVG, which its optimizer turns away (`dangerouslyAllowSVG`).
    return <Image src={FEED_ICON} alt="" unoptimized className={styles.icon} />;
}
