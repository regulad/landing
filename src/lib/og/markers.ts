// Attributes the site's components set for the OpenGraph cards' pages (pageImage.ts), in a module of
// their own so that client components can set them without importing the cards' renderer.

/** Leaves an element out of the cards, for page chrome that isn't the page, such as the clapboard. */
export const OMIT_ATTRIBUTE = "data-og-omit";

/**
 * Marks where the particle background draws, which the cards fill with tsParticles' own frames
 * (particles.ts), since only a script draws them.
 */
export const PARTICLES_ATTRIBUTE = "data-og-particles";

/**
 * Marks the part of a page that loads over the modem (ModemLoad), which a card shows loading where
 * the page is the counterpart it arrives at (modemPage.ts).
 */
export const MODEM_ROOT_ATTRIBUTE = "data-og-modem";

/**
 * Marks what shows only while a card's page arrives over the modem (modemPage.ts), from its first
 * frame until it's in, such as the play side's hourglass. The site never shows it, and it isn't
 * part of the page the modem load counts (modemLine.ts).
 */
export const BUSY_ATTRIBUTE = "data-og-busy";
