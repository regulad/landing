import {FiGithub, FiLinkedin, FiMail} from "react-icons/fi";
import {RiTwitterXLine} from "react-icons/ri";
import React from "react";
import {
  TbBrandBluesky,
  TbBrandDiscord,
  TbBrandInstagram,
  TbBrandLetterboxd,
  TbBrandMatrix,
  TbBrandMedium,
  TbBrandNpm,
  TbBrandPrintables,
  TbBrandSpotify,
  TbBrandSteam,
  TbBrandThingiverse,
  TbBrandTwitch,
  TbBrandWikipedia,
  TbBrandYoutube,
  TbDeviceGamepad2,
  TbStopwatch,
  TbVinyl,
} from "react-icons/tb";
import {
  SiCoursera,
  SiDevpost,
  SiEbay,
  SiHyperskill,
  SiPypi,
  SiRetroachievements,
  SiVenmo,
  SiWakatime,
} from "react-icons/si";

export type Social = {
  name: string;
  iconComponent: React.FC;
  url: string;
  isPriority: boolean;
}

/** Discord's icon: its social's, and an FLink's to a `discord:` deep link (fLink.tsx). */
export const discordIcon = TbBrandDiscord;

/** The mail icon: an FLink's to a `mailto:` address (fLink.tsx). */
export const mailIcon = FiMail;

export const socials = [
  {
    "name": "LinkedIn",
    "iconComponent": FiLinkedin,
    "url": "https://www.linkedin.com/in/parker-wahle/",
    "isPriority": true
  },
  {
    "name": "GitHub",
    "iconComponent": FiGithub,
    "url": "https://github.com/regulad",
    "isPriority": true
  },
  {
    "name": "X (formerly Twitter)",
    "iconComponent": RiTwitterXLine,
    "url": "https://x.com/regulad02",
    "isPriority": false
  },
  {
    "name": "Discord",
    "iconComponent": discordIcon,
    "url": "discord://-/users/440468612365680650",
    "isPriority": true
  },
  {
    "name": "YouTube",
    "iconComponent": TbBrandYoutube,
    "url": "https://www.youtube.com/@regulad",
    "isPriority": false
  },
  {
    "name": "Instagram",
    "iconComponent": TbBrandInstagram,
    "url": "https://www.instagram.com/anirregularlad",
    "isPriority": false
  },
  {
    "name": "Spotify",
    "iconComponent": TbBrandSpotify,
    "url": "https://open.spotify.com/user/regularperson0001",
    "isPriority": false
  },
  {
    "name": "Steam",
    "iconComponent": TbBrandSteam,
    "url": "https://steamcommunity.com/id/regulad0/",
    "isPriority": false
  },
  {
    "name": "Bluesky",
    "iconComponent": TbBrandBluesky,
    "url": "https://bsky.app/profile/regulad.xyz",
    "isPriority": false
  },
  {
    "name": "Matrix",
    "iconComponent": TbBrandMatrix,
    "url": "https://matrix.to/#/@regulad:regulad.xyz",
    "isPriority": false
  },
  {
    "name": "Venmo",
    "iconComponent": SiVenmo,
    "url": "https://venmo.com/Parker-Wahle",
    "isPriority": false
  },
  {
    "name": "eBay Store",
    "iconComponent": SiEbay,
    "url": "https://www.ebay.com/usr/regulad",
    "isPriority": false
  },
  {
    "name": "npm",
    "iconComponent": TbBrandNpm,
    "url": "https://www.npmjs.com/~regulad",
    "isPriority": false
  },
  {
    "name": "PyPI",
    "iconComponent": SiPypi,
    "url": "https://pypi.org/user/regulad/",
    "isPriority": false
  },
  {
    "name": "Wikipedia",
    "iconComponent": TbBrandWikipedia,
    "url": "https://en.wikipedia.org/wiki/User:Regularperson0001",
    "isPriority": false
  },
  {
    "name": "WakaTime",
    "iconComponent": SiWakatime,
    "url": "https://wakatime.com/@regulad",
    "isPriority": false
  },
  {
    "name": "Devpost",
    "iconComponent": SiDevpost,
    "url": "https://devpost.com/regulad",
    "isPriority": false
  },
  {
    "name": "Coursera",
    "iconComponent": SiCoursera,
    "url": "https://www.coursera.org/user/d399ea2073524ba057dd4070b4366ddf",
    "isPriority": false
  },
  {
    "name": "Hyperskill",
    "iconComponent": SiHyperskill,
    "url": "https://hyperskill.org/profile/97354556",
    "isPriority": false
  },
  {
    "name": "Printables",
    "iconComponent": TbBrandPrintables,
    "url": "https://www.printables.com/@regulad_870659",
    "isPriority": false
  },
  {
    "name": "Thingiverse",
    "iconComponent": TbBrandThingiverse,
    "url": "https://www.thingiverse.com/regualrperson0001/designs",
    "isPriority": false
  },
  {
    "name": "Twitch",
    "iconComponent": TbBrandTwitch,
    "url": "https://www.twitch.tv/regulad",
    "isPriority": false
  },
  {
    "name": "speedrun.com",
    "iconComponent": TbStopwatch,
    "url": "https://www.speedrun.com/users/regulad",
    "isPriority": false
  },
  {
    "name": "RetroAchievements",
    "iconComponent": SiRetroachievements,
    "url": "https://retroachievements.org/user/regulad",
    "isPriority": false
  },
  {
    "name": "Glitchwave",
    "iconComponent": TbDeviceGamepad2,
    "url": "https://glitchwave.com/user/regulad",
    "isPriority": false
  },
  {
    "name": "Rate Your Music",
    "iconComponent": TbVinyl,
    "url": "https://rateyourmusic.com/~regulad",
    "isPriority": false
  },
  {
    "name": "Letterboxd",
    "iconComponent": TbBrandLetterboxd,
    "url": "https://letterboxd.com/regulad",
    "isPriority": false
  },
  {
    "name": "Medium",
    "iconComponent": TbBrandMedium,
    "url": "https://medium.com/@regulad0",
    "isPriority": false
  },
] satisfies Social[];

/** Parker's name, as the site gives it: after each tab's title, and as a content page's author unless its frontmatter names another. */
export const authorName = "Parker Wahle";

/** A page's title as its tab gives it, `title` and then Parker's name: the root layout's template, and the blog's feed's title. */
export function tabTitle(title: string): string {
  return `${title} | ${authorName}`;
}

/**
 * Where the site is served (AGENTS.md, "Domains"): a page's canonical address, which its og:url gives
 * on every deployment. Next.js would leave og:url relative, without a metadataBase, and one would also
 * point a preview deployment's OpenGraph images at production's.
 */
export const siteOrigin = "https://regulad.net";

/** The site's description, for every page that has none of its own: in its `description` meta tag and its OpenGraph data. */
export const siteDescription = `Welcome to the homepage of Parker Wahle!`;

/** The play side's name: its navigation's first link, and its pages' OpenGraph site name and images' descriptions. */
export const webzoneName = "Parker's Webzone";

export const bio = "NC State 2029 Electrical/Computer Engineering student.";

/** The address the contact pages give, which they draw with BogusEmail. */
export const email = "pw@regulad.net";

/** /contact's paragraph: its text before the address, and after it. */
export const contactText = {
  beforeEmail: "You can reach me via email at ",
  afterEmail: ", or on any of the social media platforms linked below.",
};

/** The blog's name: /play/blog's title and heading, and its link in the play side's navigation. */
export const blogName = "Blog";

/** The words of /play/blog's controls above its entries and its pager below them (BlogList), in Parker's words (2026-12-08). */
export const blogBrowserText = {
  sort: "Sort",
  filter: "Filter",
  /** The sort's options, by the value each gives the query's `sort`, in the order the dropdown lists them. */
  sorts: { title: "Alphabetical by Title", oldest: "Oldest First", newest: "Newest First" },
  /** What the sort shows in place of its value in a window narrower than Tailwind's `xs` (Parker, 2026-12-08). */
  sortAtRest: "...",
  /**
   * The pager's links to the first page, the one before, the one after, and the last, in typographic characters rather
   * than ASCII's `|<` and `<` (Parker, 2026-12-08). They're guillemets because Tinos, which the play side draws text in,
   * has them in the slice every page loads, and it has neither `⇤` nor `⏮`, which only the device's fonts would draw.
   */
  pager: { first: "«", previous: "‹", next: "›", last: "»" },
};

/** /play/connect's text, around its address and its list of socials. */
export const connectText = {
  intro: "Wanna reach out to me? Awesome! The more, the merrier.",
  beforeEmail: "I'd prefer an email: ",
  socials: "My socials are linked below, if you want to see what I'm up to.",
};

/**
 * The search's words: the play side's search box's (SearchBox) and /play/search's (SearchResults), in the 404 page's voice
 * (src/app/not-found.tsx), which Claude wrote at Parker's direction (2026-12-07). [COUNT] and [SEARCH_TERM], which
 * Pagefind's own strings write so, are filled in with how many pages a search found and what it was for.
 */
export const searchText = {
  /** The search's name: /play/search's title and heading, the box's button, and its text box's name for assistive technology. */
  name: "Search",
  /** The line above /play/search's results, by how many there are. */
  zeroResults: `I don't have a page with "[SEARCH_TERM]" on it.`,
  oneResult: `I have [COUNT] page with "[SEARCH_TERM]" on it:`,
  manyResults: `I have [COUNT] pages with "[SEARCH_TERM]" on them:`,
  /** The line /play/search draws in place of its results when it can't search. */
  failed: "I can't search my pages right now.",
};

/** The tags a content page may give in its frontmatter's `tags` (ContentMetadata, src/lib/content.ts). */
export const tags = [
  "deadlock",
  "broadcast-engineering",
  "hackathon",
  "media",
  "network-engineering",
  "homelab",
  "llm",
  "timekeeping",
  // A page with it is one of the blog's entries, which /play/blog lists (blogEntries, src/lib/content.ts).
  "blog",
  // A page with it doesn't exist when NODE_ENV is production (contentPaths, src/lib/content.ts).
  "placeholder",
  // A tag no page has, left here to show that /play/blog's filter offers only the tags its entries carry (BlogBrowser;
  // Parker, 2026-12-08).
  "bogey",
] as const;

export type Tag = (typeof tags)[number];

/**
 * A run of a footer line: plain text, a link, text with classes of its own, or runs drawn only where the footer's links
 * are FLinks, as the play side's are, such as the credit for an icon that only an FLink draws.
 */
export type FooterSegment =
  | string
  | { text: string; url: string }
  | { text: string; className: string }
  | { withFLinks: readonly FooterSegment[] };

/** The footer both sides draw (`FooterLine`), one paragraph per line. */
export const footerLines = [
  // The copyright line, and after a semicolon in it, the link to the privacy policy, content/privacy.mdx, by Parker
  // (2026-12-14).
  ["Copyright © 2006-2026 Parker Edward \"regulad\" Wahle; ", { text: "Privacy", url: "/play/privacy" }],
  [
    "Content on this site is licensed under ",
    { text: "CC BY-NC-SA 4.0", url: "https://creativecommons.org/licenses/by-nc-sa/4.0/" },
    " unless otherwise noted. The site's code is free software under the ",
    { text: "GNU AGPL", url: "https://www.gnu.org/licenses/agpl-3.0.html" },
    ", version 3 or later; its source is at ",
    { text: "github.com/regulad/landing", url: "https://github.com/regulad/landing" },
    // The credit for the GNU head that an FLink to GNU's site draws, as "GNU AGPL" has (fLink.tsx; AGENTS.md,
    // "Licenses"), after a semicolon in this line, by Parker (2026-12-08), in words Claude wrote at his direction.
    {
      withFLinks: [
        "; the GNU head is by Aurélio A. Heckert, under ",
        { text: "CC BY-SA 2.0", url: "https://creativecommons.org/licenses/by-sa/2.0/" },
      ],
    },
    ".",
  ],
  [
    "Code blocks on this site are licensed under the ",
    { text: "Apache License 2.0", url: "https://www.apache.org/licenses/LICENSE-2.0" },
    " unless otherwise noted.",
  ],
] satisfies FooterSegment[][];

/** The lines the work side's footer adds after `footerLines`: the credit for `/`'s portrait (AGENTS.md, "Licenses"). */
export const workFooterLines = [
  ["Portrait copyright © Noah Varman"],
] satisfies FooterSegment[][];

/**
 * The notice for Valve Pulp, which a `deadlock` tag's pill is drawn in, with the face's name drawn in it, so that a
 * reader sees which face it means (AGENTS.md, "Licenses"; Parker, 2026-12-08). The play side's footer adds it after
 * `footerLines` only on a page that draws the pill (drawsPill, src/components/ui/contentDetails/), from the play
 * layout's footer slot (src/app/play/@footer/): a content page tagged `deadlock`, and /play/blog while it lists one.
 * Its class is `!important`, as BogusEmail's is, over classic.css's rule for every span.
 */
export const valvePulpFooterLines = [
  [
    { text: "Valve Pulp", className: "font-valve-pulp!" },
    " is copyright Valve Corporation, used under the ",
    { text: "Steam Subscriber Agreement", url: "https://store.steampowered.com/subscriber_agreement/" },
    "'s license for fan art.",
  ],
] satisfies FooterSegment[][];

/**
 * The lines the play side's footer adds on /play/blog alone, after `valvePulpFooterLines`, from the play layout's footer
 * slot (src/app/play/@footer/blog/page.tsx): the credit for the feed icon beside its heading (FeedIcon; AGENTS.md,
 * "Licenses"), which no other page draws, by Parker (2026-12-08), in words Claude
 * wrote at his direction. The licenses are Mozilla's tri-license, as Wikimedia Commons gives it for the icon.
 */
export const blogFooterLines = [
  [
    "The feed icon is by the Mozilla Foundation, under the ",
    { text: "MPL 1.1", url: "https://www.mozilla.org/MPL/1.1/" },
    ", the ",
    { text: "GPL 2.0", url: "https://www.gnu.org/licenses/old-licenses/gpl-2.0.html" },
    " or later, or the ",
    { text: "LGPL 2.1", url: "https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html" },
    " or later.",
  ],
] satisfies FooterSegment[][];
