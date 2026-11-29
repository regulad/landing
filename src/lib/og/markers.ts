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
