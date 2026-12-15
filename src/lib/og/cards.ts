import { COUNTERPARTS } from "../pairs.ts";
import { CARD_COLOR_SCHEME, COLOR_SCHEMES, schemeOf, type ColorScheme } from "./colorScheme.ts";
import { CARD_EXTENSIONS, type CardFormat } from "./formats.ts";

// Every OpenGraph card there is (pairCard.ts), and where each is. A card is drawn at build, in
// every format (CARD_FORMATS), by the site's adapter (buildCards.ts), into the build's
// .next/static/ under CARD_FILES, and the proxy (src/proxy.ts) sends a request for one to its file
// in the format the request takes. Under `next dev`, which has no build, the cards' routes draw
// them on request (request.ts).
//
// A card is the paired page's at /card/<path>/card.webp, or /card/card.webp for /'s, which the page
// names in its metadata (cardImage in pairCard.ts), its tiles turning away onto its counterpart
// (src/lib/pairs.ts); or /'s at /_github, for regulad/regulad's README.md, in an outline, in the
// scheme its ?mode asks for. It imports nothing Node.js can't load by itself, for the adapter, and
// nothing of the renderer, for the proxy.

/**
 * The last segment of a card's URL, which ends in .webp: Discord animates a link preview's image only
 * when its URL's path ends in .webp, whatever its Content-Type and og:image:type say
 * (https://github.com/discord/discord-api-docs/issues/8756; AGENTS.md, "The OpenGraph cards"). A
 * request that takes no WebP is still sent the format it takes from that URL.
 */
export const CARD_FILE = "card.webp";

/**
 * The folder of the build's .next/static/ the cards are built into, which Next.js serves at
 * /_next/static/ (CARD_FILES_URL). Its `_` sets it apart from Next.js's own folders there (Parker).
 * Putting files of the site's in Next.js's build output is a hack (src/lib/searchAdapter.ts).
 */
export const CARD_FILES = "_cards";

/** Where CARD_FILES is served. */
const CARD_FILES_URL = `/_next/static/${CARD_FILES}`;

/** An OpenGraph card. */
export interface Card {
    /** The path of the paired page it starts on, and ends on as it loops. */
    readonly from: string;
    /** The path of that page's counterpart, which its tiles turn away onto. */
    readonly to: string;
    /** The pages are drawn as a browser preferring this scheme shows them. */
    readonly colorScheme: ColorScheme;
    /** Whether it has an outline around it, outside CARD_SIZE (OUTLINE_PIXELS in pairCard.ts): /_github's has. */
    readonly outline: boolean;
    /** What names it in the build's log and the server's warnings. */
    readonly what: string;
    /** Its files' path under CARD_FILES, without their extension (cardFile). */
    readonly file: string;
}

/** The URL of the card of the paired page at `path`: /card/<path>/card.webp, or /card/card.webp for /'s. */
export function cardUrl(path: string): string {
    return `/card${path === "/" ? "" : path}/${CARD_FILE}`;
}

/** The card of the paired page at `path`, or undefined for a page that isn't paired. */
export function pairedCard(path: string): Card | undefined {
    const to = COUNTERPARTS.get(path);
    if (to === undefined) return undefined;
    return { from: path, to, colorScheme: CARD_COLOR_SCHEME, outline: false, what: `${path}'s OpenGraph card`, file: `${path.slice(1)}${path === "/" ? "" : "/"}card` };
}

/** /_github's card in `colorScheme`: /'s, going to /play, in an outline. */
export function githubCard(colorScheme: ColorScheme): Card {
    return { from: "/", to: "/play", colorScheme, outline: true, what: `/_github's ${colorScheme} card`, file: `_github/${colorScheme}` };
}

/** Every card there is: each paired page's, and /_github's in each scheme. */
export const CARDS: readonly Card[] = [...Array.from(COUNTERPARTS.keys(), (path) => pairedCard(path)!), ...COLOR_SCHEMES.map(githubCard)];

/**
 * The card `url` names, as the cards' routes read it: /card/<path>/card.webp, without a query, for
 * a paired page, and /_github with ?mode a ColorScheme, or none; undefined for any other URL, which
 * the routes answer with a 400 or a 404.
 */
export function cardAt(url: URL): Card | undefined {
    if (url.pathname === "/_github") {
        const scheme = schemeOf(url.searchParams.get("mode"));
        return scheme && githubCard(scheme);
    }
    // A query only makes another URL of the same card, so the route refuses one.
    const file = `/${CARD_FILE}`;
    if (url.search || !url.pathname.startsWith("/card/") || !url.pathname.endsWith(file)) return undefined;
    return pairedCard(url.pathname.slice("/card".length, -file.length) || "/");
}

/** The path of `card`'s file in `format` under CARD_FILES, with slashes. */
export function cardFile(card: Card, format: CardFormat): string {
    return `${card.file}.${CARD_EXTENSIONS[format]}`;
}

/** The URL `card`'s file in `format` is served at. */
export function cardFileUrl(card: Card, format: CardFormat): string {
    return `${CARD_FILES_URL}/${cardFile(card, format)}`;
}
