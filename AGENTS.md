# Agent notes for `regulad/landing`

This repository is the source of Parker Wahle's homepage at regulad.net, a Next.js site that Vercel builds and deploys
from `master`. [README.md](README.md) covers running it.

## Goals

- **Reproducibility.** The site renders identically on any standards-compliant browser, whatever the visitor's device has
  installed. Nothing it draws may depend on which entry of a font stack, or any other fallback list, the device happens
  to have.
  - Every face is served by the site itself, through next/font, or inside an image that draws text with it, as a
    Mermaid diagram carries its Arimo (Content). A fallback in a `font-family` only covers the moment before the
    site's own face loads; it is never what a page is meant to look like.
  - A page that imitates a system's look uses an open face with the same metrics in place of the system font. `/play`
    imitates IE9's defaults with Tinos for Times New Roman and Cousine for Courier New.
  - Tailwind's theme families (`--font-sans`, `--font-serif`, `--font-mono` in `globals.css`) point at those faces, so
    its defaults for `<html>` and `code`, `kbd`, `samp` and `pre` don't reach for the device's fonts either.
  - `/play` draws Windows XP's default cursors in place of the device's, and the work side keeps the device's.
    `src/app/play/xpCursors.css` sets them as `--xp-cursor-*` properties only while a play page is showing
    (`:root:has(#htmlSurrogate)`). A rule on the play side names one, and a rule on both sides falls back from one to
    the device's keyword, as the busy cursor and the clapboard do (`var(--xp-cursor-wait, wait)`).
- **Speed.** The main thread is never blocked. The target is 240 Hz, which gives each turn of the main thread's loop a
  budget of 1000 ms / 240 = 4.16̅ ms. Work that can't finish well inside that runs in a worker or is split across frames.
  - The site preloads liberally, so a transition never waits on loading: any delay in a transition is intentional, part
    of its design. Faces any page uses are declared in the root layout, so every page preloads them, but for an
    image's own, which come inside it, and the clapboard prefetches its destination.
  - Next.js prefetches nothing under `next dev`, so a navigation there waits on the dev server compiling the page. In
    development only, `src/lib/devPrefetch.ts` requests the pages that production would prefetch (the clapboard's
    destination, and pages that links and forms in view go to), and the scripts and stylesheets their HTML loads, so the dev
    server compiles, renders and builds them ahead. It can't fill the router's cache, so a click still makes its
    request, to a server that's ready for it.
  - Noto Sans JP, which draws the U+FF20 that `BogusEmail` puts in place of an address's `@`, is the one face that isn't
    preloaded. Google Fonts serves that glyph in a slice with no subset name, and next/font preloads only named subsets
    (`layout.tsx`). The build hosts every slice; the browser fetches only that one, when a page draws it.
  - Nothing goes in `public/`, and the site has none (Parker, 2026-12-15): Vercel sends every file of `public/`'s with
    `Cache-Control: public, max-age=0, must-revalidate`, so a browser asks for it again each time it's used. The files
    the build makes for the site, the search index and the OpenGraph cards, go in `.next/static/` instead, a hack
    (Search).

## Conventions

<!-- LTeX: rules-=EN_UNPAIRED_QUOTES -->
- No `globalThis`, or `window` or `self` globals, unless it's the only way to reach a resource, as reading the viewport's
  size or posting from a worker are. Code gets what it depends on through dependency injection: props, context and refs.
  The particle background hands the tile transition a ref to itself through `useTileBackdrop`, for example, rather than
  the transition finding tsParticles' engine on `globalThis`.
  <!-- LTeX: rules#=EN_UNPAIRED_QUOTES -->
- A file a page reads as it renders, rather than imports, such as the logo's export and the photo store's sidecars,
  goes in `outputFileTracingIncludes` (`next.config.ts`), for every route. The pages are prerendered, but Next.js
  renders one on request for some requests, such as a scraper's form `POST`, and on Vercel, that render fails without
  the file.

## Dark mode

- Dark mode follows the browser's `prefers-color-scheme` media query and nothing else. The site never gets a toggle
  of its own: no switch on the page, no stored preference, no class on `<html>`, no `next-themes`.
- The root layout's metadata puts `<meta name="darkreader-lock">` in every page's head, which tells Dark Reader, and
  darkening extensions like it, that the site has a dark mode of its own (`darkreader/darkreader`'s CONTRIBUTING.md,
  "Disabling Dark Reader on your site"). Dark Reader checks only that the tag is there, but it carries content, since
  Next.js leaves out a `<meta>` whose content is empty.
- The work side's colors are `shadcn/ui`'s tokens in `globals.css`: light on `:root`, dark under the media query, which
  sets `color-scheme` too, so scrollbars and form controls follow. A color that should change with the mode comes
  from a token, as the particle background's fade does, rather than being written out.
- The play side's dark mode is what a browser draws for an unstyled page in its dark `color-scheme`, as its light
  mode is IE9's defaults. `classic.css` takes its colors from `--classic-*` variables: IE9's, and in dark mode
  Chrome's, from Blink's `LayoutTheme::DefaultSystemColor` and Chrome 158's rendering (its header gives the details).
  The work side's dark tokens skip a document with a play page in it (`:root:not(:has(#htmlSurrogate))`), and the
  root `<body>` around a play page takes the play page's background (`classicAddendum.css`). XP's I-beam and
  crosshair turn white in dark mode (`xpCursors.css`), over the dark page.
- An inversion (`filter: invert(1)`, with media inverted back) was tried first and dropped: it turned links yellow
  and green, and inverted text selection too.
- The OpenGraph cards draw the dark pages (`CARD_COLOR_SCHEME` in `colorScheme.ts`), and only `/_github` and the stills
  at `/og/` can be asked for the light ones, by their `?mode` (`requestedScheme`), as `/play/blog`'s thumbnails ask for the
  scheme a visitor's browser prefers (Content). Takumi's core can match `prefers-color-scheme: dark`, but `takumi-js` 2.22.1's render options can't
  ask it to (`kane50613/takumi#2798`), so `pageImage.ts` swaps the stylesheets' `prefers-color-scheme` queries instead,
  which reaches everything here that changes with the mode, since none of it uses `light-dark()` or system colors.
  Where a page has no background, the card shows a browser's own canvas for the scheme, white or Chrome's dark #121212.

## Licenses

- The code is AGPL-3.0-or-later ([LICENSE.md](LICENSE.md)). What the site shows has its own licenses, which the footer
  on both sides states, from `footerLines` in `src/constants.ts`: CC BY-NC-SA 4.0 for its content, and Apache-2.0 for
  code blocks on its pages.
- They mix within files, by choice: a page's prose is CC BY-NC-SA 4.0 though the `.tsx` file it sits in is AGPL, and
  there's no per-file license marking. `content/` holds the play side's pages, but it isn't a license boundary either.
- regulad/brand's assets, the logo among them, are under neither: its README reserves all rights to them.
- The work side's portrait (`src/app/(work)/page.tsx`) is Noah Varman's photo, taken on
  commission, and its copyright is his, not Parker's, whom the footer's copyright line names. Parker holds the sole
  right to redistribute it, so it's under the site's CC BY-NC-SA 4.0 with the rest of the page (Parker, 2026-11-30).
  Every work-side page's footer credits him, from `workFooterLines` in `src/constants.ts`, and no play-side page's
  does.
- Microsoft's Windows pointers are under none of these licenses: XP's default cursors in
  `src/app/play/xpCursors.css`, whose generator, `scripts/xpCursors.ts`, gives their source and how they were
  converted.
- Valve Pulp, Valve's face for Deadlock, which a `deadlock` tag's pill is drawn in (Content), is under none of them
  either: its copyright is Valve's, and its own license metadata lets anyone use it to make fan art, "as described in
  the Steam Subscriber Agreement," whose section `1.D` allows fan art on a non-commercial basis (Parker, 2026-12-08).
  It's `deadlock.wiki`'s copy, unchanged, whose source and hashes `src/app/layout.tsx` gives, and Parker would take it
  down if Valve asked. The pill's groove, the game's own `TagGrooveSm`, is Valve's game content under the same license.
  Only the footer of a page that draws the pill gives the notice, with the face's name drawn in the face, from
  `valvePulpFooterLines` in `src/constants.ts` (Parker): a content page tagged `deadlock`, and `/play/blog` while it
  lists one, by `drawsPill` (`contentDetails.tsx`). The play layout's `footer` slot draws it (below), so no work-side
  page's footer gives it, nor the 404's.
- Font Awesome Free's icons, which a Mermaid diagram may draw (Content), are under CC BY 4.0. It asks for credit, so
  each diagram's SVG names the packs it draws from, with their author and license, in a comment, as Font Awesome's own
  files do.
<!-- LTeX: rules-=EN_A_VS_AN dictionary+=Aurélio dictionary+=Heckert -->
- The GNU head that an `FLink` to GNU's site draws (Content) is Aurélio A. Heckert's Bold GNU Head, from Simple Icons
  through `react-icons`, under CC BY-SA 2.0 by Simple Icons' data, which gnu.org offers it under among others. It's
  also the GNU Project's trademark, which the FSF lets a link to GNU's site use. Every play-side page's footer credits
  it, after a semicolon in the line that links to the GNU AGPL (Parker, 2026-12-08), in a clause Claude wrote at
  Parker's direction, an exception to "Prose and the `drafting` branch." It's a `withFLinks` run of `footerLines` in
  `src/constants.ts`, which `FooterLine` draws only with `fLinks`, as the play side's footer passes it, so no work-side
  page's footer gives it, since the work side never draws the head.
<!-- LTeX: rules#=EN_A_VS_AN -->
- The feed icon beside `/play/blog`'s heading (Content) is under none of them either: it's Wikimedia Commons'
  `File:Feed-icon.svg`, which Parker chose (2026-12-08), and which Commons gives as the Mozilla Foundation's, from
  feedicons.com, under Mozilla's tri-license, MPL 1.1, GPL 2.0 or later, or LGPL 2.1 or later, at the user's choice
  (its `{{MTL}}` template). It's Commons' file byte for byte, whose hashes `feedIcon.tsx` gives, CRLF line endings and
  trailing space included: `.gitattributes` marks it `-text`, and pre-commit's hooks skip it, as they skip
  `LICENSE.md`. Only `/play/blog`'s footer credits it, since no other page draws it (Parker, 2026-12-08), in a line
  Claude wrote at Parker's direction, an exception to "Prose and the `drafting` branch." It's `blogFooterLines` in
  `src/constants.ts`. The play layout's footer draws it after every page's lines, from its `footer` slot, a parallel
  route (`src/app/play/@footer/`), whose `blog/page.tsx` draws it, after Valve Pulp's notice. It's rendered on the
  server and prerendered with the page, with no client component (Parker, 2026-12-08). A client-side navigation leaves
  a slot as it was where it has no page for the new address. So the slot's catch-all, `[...path]`, draws Valve Pulp's
  notice for a content page that draws the pill, and nothing for every other play page, as Next.js's docs close a
  slot's modal. Its `page.tsx`, for `/play` itself, draws nothing, and its `default.tsx` does the same on a load of
  the document. A slot's catch-all matches every address under its layout's, and `next build`'s strict
  route matching, on by default in Next.js 16.4.6, turns away a slot with a page for an address where `children` has
  none, a route handler's included (`normalizeCatchAllRoutes`). While the play side's pages sat at the site's root, in
  a `(play)` route group, the catch-all matched every address with a path, the work side's `/contact` and the images'
  routes included, which failed every deployment from `0a60604` to `22cf474` (2026-12-09). So the play side moved under
  `/play`, and what isn't a page, the cards (`/card/`) and the diagrams (`/diagram/`), moved out from under it
  (Parker, 2026-12-09): everything under `/play` is a page. The catch-all's parameter is `path`, as content's is, since
  `next build` turns away two catch-alls at one place whose parameters are named differently, as ambiguous routes.
  `deprecated.looseRouteMatching` would turn the check off,
  but Next.js calls what it finds a bug in the routes. With the slot, every page was
  still prerendered, and only `/play/blog`'s HTML had the credit, even in its payload. Through `next start`, in Chrome 158
  (2026-12-08), it was drawn only while the address was `/play/blog`, through the blog's transition, the mosaic and Back,
  each a client-side navigation.

## regulad/brand

- Parker's brand assets come from regulad/brand, a submodule at `regulad/brand`, where its README asks projects to put
  it. Vercel clones the submodule, which it can because it's public and over HTTPS; CI's checkout fetches it;
  Dependabot's `gitsubmodule` updates keep it current, without a cooldown, since every commit there is Parker's own
  export, and the auto-merge workflow merges them.
- The logo (`src/components/ui/logo/`) reads the Logo Vector export's markup at build and puts it in the page, its own
  stroke attributes set to `currentColor`, so it's drawn in the text's color, and heavier than the export: they're
  attributes rather than CSS so that the OpenGraph cards' renderer, which applies no stylesheet inside an SVG, draws
  them too. The stroke is `STROKE_MULTIPLIER` times the export's,
  which Parker tunes by eye, clamped between 1 and the stem width of the text beside it (which each layout passes,
  measured). The full stem width, three to four times the export's stroke, clogged its details into a blot. Figma sizes the export to the mark's outline at its own stroke, so `logo.tsx` grows
  the `viewBox` for the heavier one, and the logo's box bounds the whole stroke. It's an atomic inline, so a link doesn't underline it.
  Neither Next.js bundler imports an SVG's text without a loader rule, and webpack's would collide with Next.js's own
  SVG image rule.
- The site's icon (`src/app/icon.ts`, from `src/lib/siteIcon.ts`) is the Logo with Background export, both modes
  nested in one SVG whose own stylesheet shows the one for `prefers-color-scheme` (`src/lib/colorSchemeSwitch.ts`, which
  Mermaid diagrams share), cropped to a square. It replaced a Minecraft `favicon.ico`
  (2026-12-05), and there's no `/favicon.ico` anymore: Chrome 80, Firefox 41 and Safari 26 take an SVG icon.

## The work side's loading bar

- Navigating between `/` and `/contact` shows a bar at the top that creeps along while the page loads and goes once it
  commits, as in `regulad/doppelganger`, from the same library, `react-transition-progress` (with `framer-motion`, its
  peer). The `(work)` layout holds its provider and the bar. The header's two links are the library's `<Link>`, which
  starts the bar inside the navigation's React transition. Other links don't show it.
- A prefetched page commits in the same render as the click, so the bar paints only when something is loading.

## The play side's logo

- The logo in the play side's header spins around its vertical axis when the pointer crosses it fast enough, and
  slows under drag (`LogoSpin`, `src/components/ui/logo/logoSpin.tsx`, whose header gives the details; Parker,
  2026-12-08). Once it has been still for `STILL_MS`, 2,200 ms, it turns back to face the page by the shorter way. A
  pass takes the spin to the pointer's speed, never more, as a finger brushing a spinner does: a slower pass the same
  way leaves it, and one the other way reverses it. The drag is framer-motion's `inertia`, which the loading bar
  brings in. `MIN_SPEED`, `DEGREES_PER_PIXEL`, `DRAG_SECONDS`, `RETURN_SECONDS`, `RETURN_EASING` and `PERSPECTIVE` are
  Parker's to tune. `Logo`'s `spins` asks for it, which only the play layout passes, so the work side's logo never
  spins. Neither does a touch, which has no hover, nor anything for a visitor who prefers reduced motion.
- `framer-motion` 15.0.1 skips an animation to the value a motion value is already at, whatever its `velocity`,
  unless its `type` is `"spring"` (`canAnimate`, in `motion-dom`'s `can-animate.mjs`). So the spin's target is the angle the drag
  stops it at, which `inertia` works out for itself and ignores. Passing the `inertia` generator as the `type` instead
  doesn't help: `isGenerator` takes only a generator with `applyToOptions`, which only `spring` has.
- The logo's box takes the pointer's events, and a span inside it turns, since a turned box is hit only where it's
  drawn, and edge on, that's almost nowhere. At rest, the span's transform is `none`, and `/play`'s OpenGraph stills
  were the same to the byte as before it, in both schemes (2026-12-08).
- Measured under `next dev` with dispatched pointer events (2026-12-08): in Chrome 158, a pass at 1,353 px/s spun it
  to 537 degrees, where it rested about 3.5 s after the pass, and 2.2 s later it turned back to 360 degrees, and its
  transform to `none`. Firefox 160.0.1 decayed the same way. Safari's engine is unverified, since Safari can't run on
  Parker's machine.

## The play side's mosaic

- A navigation from one play page to another goes through a mosaic, as a Super Nintendo game's does between scenes
  (`src/components/ui/mosaic/`, whose header gives the details; Parker, 2026-12-07): the page below its header (the
  navigation and the rule under it) breaks into blocks that grow for `IN_SECONDS`, the navigation happens, and the new
  page's blocks shrink for `OUT_SECONDS`, while the header stays as it is. Each block takes the color of its top-left
  pixel, as the console's mosaic does, with no blur, so text and rules drop out as the blocks grow. It replaced a circle that grew from the cursor to uncover a blurred mosaic, which replaced the 56k modem
  load, which Parker found too slow, and feared would read as the site being slow.
- Only a navigation that changes the play page's address, its path or its query, goes through it. A document's load or
  reload, an arrival through the clapboard, and the 404 (above) mount the play layout afresh and show the page at
  once, and a fragment link keeps the address. A visitor who prefers reduced motion gets every page at once.
- Another transition can take a navigation from the mosaic, as the blog's does, and `/play/blog`'s swipe and move (both
  below), by claiming it: a claimer that registers through `useMosaic` is asked about each click or submission the
  mosaic would hold, and navigates itself to its address when it takes one, and about each Back or Forward to another
  address (`MosaicNavigation`, whose `trigger`, the link or the form, is null for those). The mosaic cancels and
  stops a claimed click or submission as it does one it holds, and shows the page a claimed navigation goes to whole.
  It asks no claimer about a click or a submission it wouldn't hold, or about Back or Forward for a visitor who
  prefers reduced motion, who gets no claimer's transition either.
- It hears Back and Forward through the Navigation API's `navigate` event, which comes before `popstate`. React
  renders a transition that a `popstate` listener starts as soon as the listener returns
  (`shouldAttemptEagerTransition`, `react-dom` 19.3.1). Next.js's listener, added before any of the page's, ran
  first, even against one added in the capture phase, since Chrome 158 ran them in the order they were added, so the
  new page had committed before a claimer was asked (2026-12-08). In a browser without the Navigation API, Back and
  Forward go through the mosaic.
<!-- LTeX: rules-=EN_A_VS_AN -->
- A link's click or a form's submission that would navigate is held while the blocks grow: a listener on the document,
  in the capture phase, cancels it and stops it before it reaches Next.js's `<Link>` or `<Form>`, and replays it once
  they're grown, by `click()` or `requestSubmit()`, so that each navigates as it would have. Canceling it alone
  doesn't stop a `<Form>`, which checks `defaultPrevented` only when it's given an `onSubmit` of its own (`form.js`,
  Next.js 16.4.6). The replay is on a timer rather than at the animation's end, since a hidden tab draws no frames: a
  click and a switch to another tab left the navigation held (Firefox 160, 2026-12-07). The blocks stay grown until
  the new address commits, so a page that's still loading waits behind them, and a navigation that isn't held, such
  as Back, starts at the grown blocks.
  <!-- LTeX: rules#=EN_A_VS_AN -->
- A link whose `type` names something other than a page (`text/html`), such as `/play/blog`'s to the blog's feed, isn't
  held. A browser may download what it goes to rather than leave the page, as Firefox 160 does the feed (2026-12-08),
  which would leave the blocks grown, since no new address commits.
- The page is drawn through an SVG filter (`filter: url()`), one for each of the `LEVELS` block sizes, and each frame
  switches to its level's: changing one filter's attributes each frame took 11 ms a frame in Chrome. A view
  transition's snapshots would have held the page without holding the navigation, but Chrome 158 doesn't apply an SVG
  filter to a view transition's pseudo-elements, though it applies `blur()`.
- At a density such as 1.75, a block isn't a whole number of device pixels, and browsers round its sizes differently. A
  dot a CSS pixel wide, which picks each block's pixel, left the blocks overlapping by a hairline in Chrome 158 and
  Firefox 160, and one half as wide (`DOT`) left Firefox's short of each other by a device pixel. So each filter
  draws its blocks over themselves moved a pixel down and right, which fills a gap from the block before it. On
  `/play`, 1,307 CSS pixels tall, at 1.75 in Chrome 158 (2026-12-07), switching filters each frame without that filler
  took no longer than the page without a filter, and with it, a median of 2.9 ms more a frame: 14.9 ms against 12.0,
  and at the 95th percentile 31.4 against 23.1, on a machine loaded enough that the page without a filter took about
  twice the display's 5.6 ms.
- Chrome 158 and Firefox 160 draw it. Safari's drawing of it is unverified, since Safari can't run on Parker's machine.
- What's filtered is a wrapper in `#bodySurrogate`, after the header. `classicAddendum.css` makes the body's children
  the page's column, but for the rules marked `pageSpanBreak`, and the wrapper's children instead of the wrapper, so
  that the rule after the page still spans it, in the browser and in the OpenGraph cards alike. While the mosaic runs, its filter makes the wrapper
  the containing block of a `position: fixed` element inside it, which no play page has. The clapboard is outside it,
  so it's never filtered.

## The blog's transition

- A click on a link from `/play/blog` to one of its entries, while the entry's thumbnail is in the window, even in part,
  goes through the blog's transition rather than the mosaic (`src/components/ui/blogTransition/`, whose header gives the
  details; Parker, 2026-12-07): the zoom, for a thumbnail that's a still of the page, and the morph (below) for a
  thumbnail of the entry's own (`opengraphThumbnail`, Content). In the zoom, the thumbnail grows to the window's size,
  stretched to the window's shape, while the entry's page loads. Once the page commits, it fades in over the thumbnail,
  where the thumbnail is, and grows on from there, however far that was; a page that commits after the growth's end
  fades in at the window's size. `FADE_IN_SECONDS`, `FADE_BLUR_PIXELS`, `GROW_SECONDS` and `GROW_EASING`, which Parker
  tunes, are the fade's length and blur, and the growth's length and easing.
- What tells the page from the thumbnail, a still of it, is made to agree, or hidden (Parker, 2026-12-07):
  - Layout: the page is laid out in a viewport that's its OpenGraph still's when it takes over, 800 by 420 CSS pixels
    (`OG_VIEWPORT` in `src/lib/og/viewport.ts`), which is how the thumbnail shows it, and grows to the window's by the
    growth's end, from however far the growth had come (`--blog-swap`). It grew with the whole growth at first, from
    the click, so a page that committed partway was laid out wider than the still, and its text drawn smaller than the
    thumbnail's. `#htmlSurrogate` takes the viewport's width, and `--play-viewport-width` and `--play-viewport-height`
    its size, which the column (`classicAddendum.css`) and a photo's height (`mdx-components.tsx`) take in place of
    `100vw` and `100vh`, which they fall back to; the OpenGraph stills drawn with the fallbacks were the same to the
    byte as those drawn before them (2026-12-07). Each frame lays the page out again: on `/play/blog/dl30rock`, 10,106 px
    tall, a median of 0.2 ms and at most 2.2 ms in Chrome 158 (2026-12-07).
  - Colors: the thumbnail is in the scheme the visitor's browser prefers, as the page is (Content). It was always
    dark, as the cards are, so a visitor preferring light saw a dark page turn light.
  - Fine detail: the fade blurs the thumbnail as it goes, and the page from the same blur to none, as Apple's "blur
    replace" does (SwiftUI's `.blurReplace`), so that the text and rules of Takumi's still and Chrome's page, which
    miss each other by a pixel, don't show doubled. Each blur is scaled by its box's transform, so both are the same
    in the window. In Chrome 158, with the growth lengthened to 60 s so that the page's viewport held still (2026-12-07),
    the page's heading, details, paragraphs, and table of contents lay on the thumbnail's through the fade, but for
    the end of a line Takumi breaks differently. The blur cost nothing measurable: over four fades with it and four
    without, interleaved, on a Radeon 8060S at 180 Hz, each drew 27 to 29 frames in its 0.16 s, at a median of 5.6 ms.
  - The swap itself: the growth eases out, fastest at its start, when a page that was prefetched commits, since a
    change to something moving fast is much harder to see than to something still (Suchow and Alvarez, "Motion
    silences awareness of visual change," Current Biology, 2011).
- `BlogBrowser` draws each thumbnail with `BlogThumbnail`, which registers its image with `BlogTransition`. The play
  layout puts `BlogTransition` around the page, inside the mosaic, which it claims the click from (above). A click on
  an entry's link while one is under way is dropped.
- The thumbnail grows as an image of its own, put in the body through a portal, over the page, as big as the window
  without its scrollbar, which the page's viewport grows to. The page takes over in a view transition. The thumbnail is
  named, so it has a group of its own above the root's, which grows on by the thumbnail's keyframes, from the
  thumbnail's start on the document's timeline, and fades out over the page. The keyframes place the thumbnail in
  shares of the box they grow, as `translate()`'s percentages, so they grow the group as they grow the image. The
  root's old snapshot, `/play/blog`, stays as it is, and its new one, the entry's page, which is live, is drawn where the
  thumbnail's group is. How far the growth has come is `--blog-growth`, a registered custom property animated on
  `<html>` from the same start with the same timing, from the page's commit. How far it had come at the swap is
  `--blog-swap`, which the arrival sets as the page commits and again as the view transition's first frame is drawn.
  By them, the component's stylesheet lays the page out, scales its viewport onto the group, and clips the snapshot
  to it. How far the fade has come is `--blog-fade`, animated on the view transition's root pseudo-element, whose
  descendants inherit it: a view transition lasts while an animation of one of its pseudo-elements runs, and on
  `<html>`, it let the view transition finish before the fade did, for a page that committed after the growth's end.
  Measured in Chrome 158 under `next dev`, with the growth lengthened to 4 s (2026-12-07), the group and the page's
  viewport were the same box to the pixel in every frame. At the swap, the thumbnail went from 363 by 204 px in the
  last frame before the view transition to 375 by 212 in the first after it was ready, 69 ms later, at the pace it
  had grown before. With it at 3 s, the page was laid out 801 px wide in that first frame, 37% through the growth.
- A navigation between play pages starts no view transition, since the `main` `<ViewTransition>` is `"none"` there
  (`vtwrapper.tsx`). So `BlogTransition` mounts a `<ViewTransition>` as the entry's page commits, which React counts as
  entering whatever its class (`trackEnterViewTransitions` in `react-dom` 19.3.1), and starts one for. React then cancels
  the root's snapshot, since nothing outside a `<ViewTransition>` changed, unless `<html>` has a `view-transition-name`
  in its own style (`commitAfterMutationEffectsOnFiber`). So the arrival's layout effect, which React runs within the
  view transition's update and before that check, gives it `root`, which the UA's stylesheet gives it anyway, and takes
  it away once the view transition is finished. Both rest on React's internals, which an upgrade of React could
  change; the page would then show at once, without growing.
- React holds the new page's passive effects (`useEffect`) until a view transition is finished, so an entry's page
  runs them once it's grown. The arrival's work is in a layout effect for that reason.
- In a browser without view transitions, their types, or `document.activeViewTransition`, the page shows at once as it
  commits.
- An entry with a thumbnail of its own morphs into its page instead (`morph.ts`, Parker, 2026-12-08): the zoom grew a
  thumbnail that isn't a still of the page into the page, which didn't work. It's a view transition of elements named
  the same before and after, which the browser moves and resizes from one box to the other. The entry's title, its tags,
  the `deadlock` pill on its own, its days, and its thumbnail go into the metadata block's title, tags, pill, days, and
  title background (Content). They take `MORPH_SECONDS` by `MORPH_EASING`, which Parker tunes, while the rest of
  `/play/blog` cross-fades with the rest of the page. A part of text is drawn at its own size, scaled by the ratio of its
  font sizes, as the title grows from its `<h2>` on `/play/blog` to the page's `<h1>`, and fades with `FADE_BLUR_PIXELS` of
  blur. The thumbnail is drawn at its box's width, from its top, and clipped to the box as it takes the title
  background's shape. An entry with a thumbnail and no title background fades its thumbnail out with `/play/blog`. Back,
  like every other way to `/play/blog`, goes through the mosaic (Parker, 2026-12-08).
- Its parts are marked with attributes (`morphPart`), in a scope (`MORPH_SCOPE`): on `/play/blog`, the `<article>` of an
  entry that morphs, which is how the claim tells the morph from the zoom, and on its page, the metadata block. They're
  named only for the view transition: the entry's as the click is taken, and the page's in `MorphArrival`'s layout
  effect as the page commits, which gives `<html>` `root` too, as the zoom's arrival does. A `<ViewTransition>` around
  each would name them, but React starts a view transition for each one a commit mounts, whatever its class (above).
  Every navigation to `/play/blog` or a content page, and every swipe of its pager, would have started one. The title
  background's fade is a mask on the box it's clipped to, which starts where it does, since a snapshot takes an
  element's own mask and none of an ancestor's. A browser without `document.activeViewTransition` goes through the
  mosaic, since it couldn't tell the morph's view transition, which would leave the entry's parts fading out over the
  page.
- Measured in headless Chrome 158 under `next dev`, slowed tenfold (2026-12-08): at 1,100 and 560 px wide, the title,
  tags, pill, day and thumbnail each paired, the root cross-faded, every name was gone once it finished, and Back went
  through the mosaic without a view transition. `lipsum`, a still, zoomed as before. The metadata block, with its
  title background's box moved, drew the same as before to the pixel at both widths, but for the pill's groove, and
  its OpenGraph stills the same to the byte.

## The 404 page

- `src/app/not-found.tsx` is the site's 404, for every URL that matches no page, on either side, and for any
  `notFound()`: a play-side page, by Parker's choice (2026-12-05). It has to be the root's: a `not-found.tsx` in
  `src/app/play/` renders only for a `notFound()` thrown inside that segment, and a URL that matches no route reaches
  only the root's, which renders under the root layout alone. That includes a path under `/play/` that no content file
  has, since `dynamicParams = false` turns it away before it reaches the segment. So it renders the play layout itself,
  importing `play/layout.tsx`'s default export, which it gives nothing but `children`; a layout export that the play layout
  starts to depend on, such as `params` or segment config, doesn't reach the 404 that way. Nor does its `footer` slot
  (Licenses), which the layout takes as optional, so the 404's footer draws every page's lines alone.
- A visitor on the work side who follows a broken link or mistypes an address reaches it without the clapboard, as one
  who follows the footer's link to the privacy policy reaches that (The privacy policy): the two ways onto the play
  side that don't go through it.
- Navigating between it and a play page mounts the play layout afresh, since the root's not-found sits in a different
  tree from the play pages. A catch-all under `/play` that took every path and called `notFound()` would keep the
  layout mounted, but would render each unmatched URL on request, rather than serving the 404 Next.js prerenders.

## Content

The play side is written in MDX, in `content/` at the repository's root, beside `src/` rather than in it, since it's
prose and not code. `src/lib/content.ts` finds and loads it, and its header comment gives the details.

- `content/index.mdx` is `/play`. Every other file is a page at `/play/` and its path under `content/`:
  `content/nav/gallery.mdx` is `/play/nav/gallery`. A new file anywhere in `content/` is a new page with no new route, from
  the one catch-all, `src/app/play/[...path]/page.tsx`, which prerenders them all and 404s anything else. A file's
  name may have a space, or another character a URL escapes: its address percent-encodes each segment (`contentHref`
  in `src/lib/content.ts`), as its links, `og:url`, sitemap entry and search result have it (2026-12-08). Next.js
  16.4.6 hands the page its segments percent-encoded under `next dev`, and hands its prerendered HTML to the search
  adapter under its path as it is, so the page (`resolveContentPath`) and the adapter match a path in either form.
- The play side's own pages, `/play/blog`, `/play/connect` and `/play/search`, sit beside that catch-all, and a file at
  one of their addresses would be hidden behind its page, so `contentPaths` fails the build for one (`PLAY_PAGES` in
  `src/lib/content.ts`). Content was under `/c/`, and the blog, Connect and the search at the site's root, until the
  play side moved under `/play` (Parker, 2026-12-09, Licenses); their old addresses redirect permanently to their new
  ones (`next.config.ts`).
<!-- LTeX: rules-=EN_A_VS_AN -->
<!-- LTeX: rules-=THE_SUPERLATIVE -->
- Every page but `/play` opens with YAML frontmatter, whose keys are `ContentMetadata`'s (`src/lib/content.ts`), with
  a `title` at least. `loadContent` checks it, and a key it doesn't take, likelier a typo than not,
  or a value of the wrong kind fails the build (Parker, 2026-12-06). The files directly in `content/nav/` are the play
  side's navigation too, after the title, Connect and Blog (`/play/connect` stays a page of its own, paired with `/contact`
  for the clapboard, and `/play/blog` is one of its own, below): the `title` is also the link's, and an `order`, such as
  `order: 1`, places it, lowest first, then by title.
  <!-- LTeX: rules#=THE_SUPERLATIVE -->
- The page draws its `title` as its first heading, an `<h1>` before the file's body, so a file doesn't open with one of
  its own. Its `tags`, a list, each one of `tags` in `src/constants.ts`, which is the list of every tag there is, go
  in a paragraph under it, between middle dots. Each tag is an element of its own, and its stylesheet hangs a dot in
  the gap before it, which the paragraph clips where a tag starts a line, so no line starts or ends with one
  (`contentDetails.module.css`, Parker, 2026-12-08). No CSS feature knows where a line breaks, so this is the
  clipping that separators hidden at a wrap are usually drawn with. A page tagged `deadlock` draws that tag first, as
  a pill, as `deadlock.wiki` draws a hero's tags in its `Infobox hero` template (`.infobox-h-herotag-pill`), in Valve
  Pulp (Licenses). Unlike the wiki's, it has no drop shadow, which doesn't fit the site, and it's half as far from the
  tag after it as the tags are apart, with no dot between them (Parker, 2026-12-08). Its background is the page's
  `deadlockPillColor`, a hex color in quotes, since YAML takes an unquoted `#` for a comment's start, as in
  `deadlockPillColor: "#563b2b"`, or else black, the wiki's default. Its letters are the page's
  `deadlockPillStroke`, written the same way, or else the wiki's #FFEFD7, as a hero's `--th-heroinfobox-tags-text`
  sets them on the wiki, and its `--th-heroinfobox-tags-back` the background (Parker, 2026-12-08). It grooves as
  Deadlock's small labels do, by the game's own `TagGrooveSm`, the smallest of its grooves: it holds each of four
  tilts, 2 degrees at most, for half a second and snaps to the next, without end, but for a visitor who prefers
  reduced motion (Parker, 2026-12-08). A span
  around it, which is the flex item in its place, leaves room for its corners as it tilts, as much as the game's
  widest stepped groove, 3 degrees, would take (Parker, 2026-12-08). Under them go the days it was published and
  updated, `publish-date` and `updated-date`, written as `2026-12-06`: the publication in an `<h5>`, with no label,
  and `Updated:` in an `<h6>` (Parker). A blog entry has to give a `publish-date`; another page may leave it out or
  give null, and then has no line for it. `updated-date` is optional (Parker, 2026-12-06).
  Parker's old blog (regulad.github.io/old-blog) drew a post's title so, and its date in an `<h6>` under it; the
  update is a heading smaller than the publication, which takes an `<h5>` so that it can be. Days are drawn in full
  American style, `Monday, December 7, 2026` (Parker, 2026-12-07).
- A page's `written-date`, the day it was written, is optional too, and needs a `publish-date` after it, or the build
  fails (Parker). With one, the publication's line is a range from it to the `publish-date`, without weekdays, which
  gives once what the two share: `December 11-22, 2026`, `November 11-December 12, 2026`, or
  `November 11, 2026-January 12, 2027` (Parker). `Intl.DateTimeFormat`'s `formatRange` draws it, with a hyphen in place
  of its spaced en dash. Its `<time>` gives the publication's day.
- The title, tags, and days are the page's metadata block (`MetadataBlock`, `src/components/ui/metadataBlock/`), and a
  rule across the column goes under it, before the file's body (Parker, 2026-12-08). The title and the tags are no
  wider than 70 `ch` of the body text, 560 px (`MEASURE`), at the block's left (Parker, 2026-12-08): they're in a box
  that wide, since a `ch` is of the font of the element it's on, and the title's own 70 would be 1,120 px, wider than
  the column ever is. A page's `titleBackground`, an
  image named by its path, as `opengraphThumbnail` is (below), is drawn behind the block: from a quarter of the
  block's width to its right edge, as wide as that, at its own aspect ratio, from the rule above the block, under the
  play layout's header, down to the rule below it, which clips it. A mask fades it into the page toward the left,
  transparent at a quarter of the block's width and whole at three quarters, so it shows the page's background in
  either scheme. `BACKGROUND_START`, `FADE_FROM` and `FADE_TO` are those shares. The block reaches the rules by taking
  back their margin (`--classic-rule-margin` in `classic.css`) and holding its children's (`flow-root`), so its text
  is where it would be without the block. The image also fades out toward its own bottom, from `BOTTOM_FADE_FROM` of
  its height, by a mask of its own, which shows where it ends inside the block, as in a narrow window; in a wide
  window it reaches past the rule below, which clips the fade away and leaves a hard edge (Parker, 2026-12-08). Over
  an image, the block's text has an outline `OUTLINE_POINTS` wide, `1pt`, in the page's background color
  (`--classic-canvas`), so that it reads over the image (Parker, 2026-12-08): a `-webkit-text-stroke` twice that wide,
  drawn behind the glyphs' fill (`paint-order: stroke fill`), which covers its inner half, so the glyphs keep their
  shapes and nothing moves. It's drawn through next/image, since a GIMP export is full size: `dl30rock.png` is 4126
  by 2160 pixels and 10.6 MB. Takumi draws all of it in the OpenGraph stills as Chrome 158 does, masks and the
  stroke's paint order included (2026-12-08).
- A page tagged `placeholder` doesn't exist when `NODE_ENV` is `production`, as under `next build`, a preview
  deployment's included, and `next start`: `contentPaths` leaves it out, so it has no route, navigation link, sitemap
  entry or diagram, and its address is a 404 (Parker, 2026-12-07). Under `next dev` it's a page like any other. Its
  file is still compiled, so its photos are still emitted with the build's other media.
<!-- LTeX: rules-=THE_SUPERLATIVE -->
- `/play/blog` (`src/app/play/blog/page.tsx`) is the blog: its name, `blogName` in `src/constants.ts`, over `BlogBrowser`
  (`src/components/ui/blogBrowser/`), which lists the blog's entries (`blogEntries` in `src/lib/content.ts`), newest
  first by `publish-date`, which each has to give (Parker). An entry is a page tagged `blog`,
  wherever its file is in `content/` (Parker, 2026-12-07). It finds them through `contentPaths`, so a placeholder
  isn't among them in production. Its link in the play side's navigation follows Connect's.
- `/rss.xml` (`src/app/rss.xml/route.ts`) is the blog's feed, RSS 2.0, of the entries `/play/blog` lists, in its order, by
  `feed` (`jpmonette/feed`; Parker, 2026-12-08). An item is an entry's title, its address at `siteOrigin`, as
  `og:url` gives it, its `publish-date` as its `pubDate`, its tags as categories, its `description`, the
  frontmatter's alone, as on `/play/blog`, and its `opengraphThumbnail`, if it has one, as an image `enclosure`, at
  `siteOrigin` too, which feed readers show as the item's picture, and nothing for an entry without one, rather than
  a still of its page (Parker, 2026-12-08). Never the entry's text (Parker, 2026-12-08). A `pubDate` is at noon UTC, which is the day the frontmatter names from UTC-11
  to UTC+11, where midnight UTC, `parseDay`'s, is the day before anywhere west of Greenwich. The channel is titled as
  `/play/blog`'s tab is (`tabTitle` in `src/constants.ts`), and described by `siteDescription`, as `/play/blog` is. Its
  `lastBuildDate` is the latest day an entry was published or updated, so a build of the same content writes the same
  file. It's prerendered (`dynamic = "force-static"`), as `application/rss+xml`, and every page's head links to it, by
  the root layout's `alternates`, so a feed reader given any of the site's addresses finds it. `feed`'s README and
  releases make no SemVer statement (checked 2026-12-08), so it's pinned exactly, at 6.0.0.
- `/play/blog`'s heading is a link to the feed: the blog's name, drawn as a content heading's link to itself is
  (`heading-link`), and the feed icon after it (`FeedIcon`, `src/components/ui/feedIcon/`; Parker, 2026-12-08), as
  tall as the text's capitals and on its baseline. The icon's height is `1cap` after an em, Tinos' cap height, since
  the OpenGraph images' Takumi doesn't know the `cap` unit, and drew the icon at its own 128 px. It has no alt text,
  so the link's name is the blog's. It's a plain `<a>`, with the feed's `type`, which the mosaic leaves to the browser
  (The play side's mosaic): Chrome 158 shows the feed as text, and Firefox 160 downloads it and stays on `/play/blog`
  (2026-12-08).
- Each entry in `BlogBrowser` is its title, a link to its page, over its tags and days, as its page draws them
  (`ContentDetails`, `src/components/ui/contentDetails/`), and its `description`, beside a thumbnail. Rules, which
  span the column, are the browser's bars, above its entries and below them, and go between each entry and the next
  (Parker, 2026-12-07). The description is the frontmatter's alone:
  never prose from the entry, and never a summary of it, a machine's least of all (Parker, 2026-12-07). The thumbnail
  is the page's OpenGraph image (`pageImage` in `src/lib/og/pageStill.ts`), in the hr's sunken border (`sunkenBorder`
  in `classicAddendum.css`): its `opengraphThumbnail` (below), or a still of the page (`stillImage`), the fallback for
  an entry without a thumbnail of its own (Parker, 2026-12-07). It has an `<h2>`'s margin above it and a `<p>`'s below
  it, and sits at the bottom of the entry's row (Parker, 2026-12-08): level with the description's last line where the
  text is the taller, and with the title's top where it's the shorter. It's drawn as it is, not through next/image's
  optimizer, which fetches a local image without the request's headers since Next.js 15.4.5 (CVE-2025-57752's fix),
  so without the Host that `/og/` draws the page from. A still is in the scheme the visitor's browser prefers, as the
  page is (Parker, 2026-12-07): a `<picture>` whose source for each scheme but the cards' is the still drawn in it
  (`stillImage`'s `?mode`), and whose `<img>` is the OpenGraph image. The browser chooses, without a script, and
  fetches only the one it shows. Until it has loaded, which for a still takes seconds the first time, a thumbnail
  shows a placeholder, blurred (Parker, 2026-12-08): a thumbnail of the entry's own, its import's `blurDataURL`, as
  next/image's `placeholder="blur"` draws one; a still, which has none until it's drawn, a fake, a play page in blocks,
  in the page's own colors (`StillPlaceholder`, `src/components/ui/blogTransition/thumbnailPlaceholder.tsx`). The fake
  is muted to `SATURATION` of those colors, and its blur reads the page's background past the box's edges rather than
  transparency. Its blocks sit `OFFSET` lower than a still's, so that the header's blur isn't cut off sharply at the
  box's top. The header's links are drawn at text's coverage, `TEXT_OPACITY`, which makes them a gray-blue. It throbs as a Suspense fallback's skeleton does, by Tailwind's `animate-pulse`, but for a visitor who
  prefers reduced motion (Parker, 2026-12-08).
<!-- LTeX: rules-=SERIAL_COMMA_ON -->
- `/play/blog` shows its entries as the URL's query asks (`BlogList`, `src/components/ui/blogBrowser/blogList.tsx`, Parker,
  2026-12-08): sorted by `sort`, which is `title`, `oldest`, or `newest`, the default, the order `blogEntries` gives;
  filtered to those with every one of its `tag` values, rather than any of them (Parker, 2026-12-08); and in pages of `PAGE_SIZE`, 5, at `page`. A value it doesn't take,
  such as a sort there isn't or a tag no entry has, is left out, and a page past the last is the last. The controls,
  the filter's checkboxes in a `<details>` and then a dropdown for the sort, are a `<Form>` that goes to `/play/blog` with
  them as any of them changes, leaving out the page. The pager below, `« ‹ 1 2 › »`, is links. So each
  view is an address. A change the controls make moves the entries into their places, and one the pager makes swipes
  (both below). Both leave a default out of
  the query: the pager's links by `hrefOf`, and the form by deleting the default sort in its `formdata` event, which
  Next.js's `<Form>` fires by building its URL from `new FormData(form)` (`form-shared.js`, Next.js 16.4.6), as the
  mosaic does to find a submission's address. The controls are uncontrolled, keyed by their values in the view: a
  value bound to the view would put the old one back until the navigation commits. The pager's characters are guillemets, which Tinos has in the slice every
  page loads, where it has neither `⇤` nor `⏮` (Goals: Reproducibility). `/play/blog` is prerendered, so reading the query
  takes a Suspense boundary, whose fallback, the view without a query, is the page's HTML: without a script, the
  controls and the pager still go to their addresses, which show that view.
  <!-- LTeX: rules#=SERIAL_COMMA_ON -->
- The controls sit at the right of `/play/blog`'s heading, on its baseline, with the filter nearer the heading (Parker,
  2026-12-08): `BlogBrowser` takes the page's `<h1>` as its `heading`, and the controls read the query in a Suspense
  boundary of their own (`BlogListControls`). A flex container holds its items' margins, so the row takes the rules'
  margin back, as the metadata block does (Content). The heading takes a paragraph's margin rather than an `<h1>`'s
  (`--classic-paragraph-margin`, `classic.css`), since it names a list rather than a page (Parker, 2026-12-08): on a
  box at the body text's size around it, since an em of the `<h1>` is twice that. In a window too narrow for both, the
  controls go under the heading, still at the right, where the play layout's search box is. They're as far above the
  rule below as that box is above the header's, by the rule's margin (Parker, 2026-12-08). The filter
  offers only the tags some entry carries: `bogey`, in `tags` though no page has it, is left there to show it (Parker,
  2026-12-08). Its checkboxes are in a box that hangs from it, positioned absolutely, so it opens over the entries
  rather than moving them. It closes as a dropdown's list does, at a press outside it or at Escape, but stays open
  while its checkboxes change the view. Its triangle is after its text, in its summary's `::after` rather than its
  `::marker`, drawn as Chrome draws a disclosure marker, by Chromium's own geometry (`blogList.module.css`).
- In a window narrower than `xs`, a breakpoint of 30rem under Tailwind's `sm` that `globals.css` adds, the sort shows
  `...` rather than its value, and its list, once it's opened, shows every value (Parker, 2026-12-08). A second
  dropdown, `inert`, whose one option is `...`, is drawn over it, at the size the browser gives a dropdown of that
  option, with its arrow and text where the browser draws them. The sort, transparent, is stretched under it to take
  the click, opens its list at that box, and is the label's control, since it comes first. The one over it draws the
  sort's focus ring, `outline: auto 1px`, when the sort matches `:focus-visible`. In Chrome 158 at 375 and 479 px wide
  (2026-12-08), both were 36 by 23 px, a click at their middle landed on the sort, and the form's data held only the
  sort's value. Under `xs`, the controls fit on the heading's line.
- A page the pager goes to swipes in, rather than going through the mosaic (`BlogView`, Parker, 2026-12-08), and so
  does one that Back or Forward goes to from another page of the same view (Parker, 2026-12-08): it slides in beside
  the one it replaces, from the right for a later page and from the left for an earlier one, pushing it out, in
  `SWIPE_SECONDS` by `SWIPE_EASING`, which Parker tunes. The list's height goes from the old page's to the new one's
  with it, moving the bar and the pager below. `BlogView` claims those navigations from the mosaic. Each page is a
  pane on a track, at a slot, and the list shows the track from its position, so a click during a swipe goes on from
  where the track is: going back to the page it swiped from, it swipes back. The list clips the pages while more than
  one is on it, and the ones it swiped from are `inert`, and go once it's still. Another view moves the entries
  instead (below), and any other navigation to `/play/blog`, such as the play side's navigation's link, still goes through
  the mosaic. A visitor who prefers reduced motion, about whose navigations the mosaic asks no claimer, sees each page
  at once.
- A view the controls go to, or that Back or Forward goes to from another view, moves the entries into their places,
  rather than going through the mosaic (`BlogView`, Parker, 2026-12-08). The page shown stays, and an entry in both
  views goes from its place to its new one. One that comes into the view fades in at its place, and one that leaves
  it fades out at its own. It all takes `SWIPE_SECONDS` by `SWIPE_EASING`, while the list's height goes from the old
  view's to the new one's, as in the swipe. A rule between entries goes by its place in the page, the first from
  where the first was to where it is. The animations are framer-motion's (`PaneEntries`). `layout="position"`
  measures an entry before and after the change, and moves it from one place to the other by a transform.
  `AnimatePresence`'s `popLayout` takes one that leaves out of the flow, where it was, while it fades, so that the
  rest go into their places as it does. The controls' move leaves the window where it is.
- `BlogView` goes to a view it claims by the native `history.pushState`, which Next.js's router follows without asking
  the server for the page ("Native History API" in Next.js's docs, whose example is a sort): `/play/blog` is prerendered,
  the same for every query, which only the client reads. `router.push` asked the server for a query it hadn't
  prefetched, such as a sort's, and the entries moved 164 ms after the change under `next dev` (2026-12-08). It pushes
  the address it was asked about, the one the mosaic shows whole: a form's has its query in the form's order, and
  pushed in `hrefOf`'s, it was another address to the mosaic, which drew its blocks over the move (2026-12-08).
- A view shown at once, as through the mosaic or for a visitor who prefers reduced motion, has its entries there at
  once. An entry is measured when its pane's `moves` changes (`layoutDependency`), so a swipe, which moves the pane,
  doesn't move them. One that comes into the view isn't faded in, and the rest take no time (`AT_ONCE`):
  framer-motion measures every element of its tree once one changes, as one that leaves does, and moved them all for
  a visitor who prefers reduced motion though their `moves` hadn't changed (2026-12-08). One that leaves is
  transparent at framer-motion's next frame, before it's painted, by its exit variant (`gone`), which
  `AnimatePresence`'s `custom` tells whether the view moved.
- Measured in Chrome 158 under `next dev` (2026-12-08): a change of sort moved up to 8 entries and rules; the layout a
  series of moves left was a fresh load's of its address, every entry and rule where it was and as tall; and a move's
  frames took a median of 5.6 ms at 180 Hz, but for the commit's, about 22 ms, React's render under `next dev`, as in
  the swipe.
- The pager's swipe takes the window up with it, to the list's top, where the bar above the entries is a rule's
  margin below the window's top, if the window is below that (Parker, 2026-12-08): from the bottom of `/play/blog`'s
  first page, 1,221 px down in a window 420 by 560, to 127, while the list went from 1,188 px tall to 175 (Chrome
  158, 2026-12-08). For a visitor who prefers reduced motion, the window jumps there with the page (`pick`). Back
  and Forward leave the window to the browser, which restores where it was on that page.
- The render holds the list at the height it had as the swipe started, in the same commit as the new page, and the
  layout effect measures the new page's own box rather than the list's. Laid out once at the new page's height, the
  list shortened the page under a window scrolled to its bottom, and Chrome 158 clamped the window's scroll to the
  shorter page before the swipe began, from 891 px to 0 (2026-12-08). Held, the window scrolls up only as the list
  shortens, and a page shorter than the window ends at the top. The browser restores the window's scroll for Back
  and Forward once the new page has committed, as far as the page then reaches. So a traversal to a longer page
  keeps the document as tall as that page from the start, by padding below the pager that shrinks as the list
  grows. Held at the shorter page's height alone, Back to the bottom of `/play/blog`'s first page came back to 208 px
  rather than 1,221 (Chrome 158, 2026-12-08).
- A rule on the play side spans the column, as the rest of the page's text does, and only one marked `pageSpanBreak`
  spans the page: the play layout's, under its header and after its page (`classicAddendum.css`, Parker,
  2026-12-07). A content page's footnotes, which `remark-gfm` puts in a `<section data-footnotes>` at its end, come
  after one across the column, as its body comes after its metadata block's (`ContentSection` in
  `mdx-components.tsx`, Parker, 2026-12-09).
  <!-- LTeX: rules#=THE_SUPERLATIVE -->
- A page's metadata is an article's (`generateMetadata` in `src/app/play/[...path]/page.tsx`), with as much of
  OpenGraph's data as the frontmatter fills (Parker, 2026-12-06): its `description`, which is optional, and without
  which the page takes the site's (`siteDescription`); its tags as `keywords` and `article:tag`; its
  `publish-date` and `updated-date` as `article:published_time` and `article:modified_time`; its `author`, which is Parker's name (`authorName`) unless
  the frontmatter gives another, as `article:author`; its `opengraphThumbnail`, if it has one, as its image, in place
  of a still of the page (Parker, 2026-12-07); and `webzoneName` and `en_US` as its site name and locale. Next.js copies the title and description into `og:title` and `og:description`, and the
  OpenGraph data into the Twitter card's, so neither is given twice. Its `og:url` is its address at `siteOrigin`,
  `https://regulad.net`, on every deployment: without a `metadataBase`, Next.js leaves `og:url` relative, though it
  resolves an image's URL against the deployment's own address (`resolve-url.js`, Next.js 16.4.6). A `metadataBase`
  would point a preview deployment's still images at production's.
- `remark-frontmatter` parses the frontmatter, and `remark-mdx-frontmatter` makes it the file's `metadata` export
  (`name: "metadata"`, `next.config.ts`), which `src/lib/content.ts` reads, rather than an `export const metadata` in
  the file (Parker, 2026-12-06). A file that also exports a `metadata` of its own fails to compile, by the plugin's
  default (`conflict: 'throw'`). YAML holds only literal values, so anything computed, such as a value from an
  `import`, would still be an `export`, under another name. The one exception is an image the frontmatter names by its
  path, as a Markdown image is named, which `src/lib/remarkFrontmatterImages.ts`, run after `remark-mdx-frontmatter`,
  makes an import of it: `opengraphThumbnail: "@gimp/dl30rock.og.png"` (Parker, 2026-12-07), or
  `titleBackground: "@gimp/dl30rock.png"` (Parker, 2026-12-08). `remark-mdx-frontmatter`
  can't do that itself, since its parsers are functions, which Turbopack can't take, and no package on npm does it
  (checked 2026-12-07). YAML types an unquoted value itself: `title: 2026` is a number, which `loadContent` turns
  away, and a title with a colon in it needs quotes, as does a path that starts with `@`, a character YAML reserves
  (`yaml`: "Plain value cannot start with reserved character @"). A date stays a string, since
  the plugin parses with `yaml`, which follows YAML 1.2, and YAML 1.2 has no timestamps. Neither README makes a SemVer
  statement (checked 2026-12-06), so both are pinned exactly: `remark-frontmatter` at 5.0.0 and
  `remark-mdx-frontmatter` at 6.0.0.
- `@next/mdx` compiles it under both bundlers. `src/mdx-components.tsx`, which it requires, draws every Markdown link
  as an `FLink` (`src/components/ui/fLink/`, Parker, 2026-12-05), as the play side's footer draws its links
  (`FooterLine`'s `fLinks`, Parker, 2026-12-08): a `<Link>`, so a link to the site's own pages
  navigates client-side, prefetched and through the sides' view transitions, with the icon of the page it goes to, in a
  fullwidth character's box, before its text. A link into the site, a path such as `/gallery` (a redirect elsewhere
  included) or a fragment of its own page (`#…`), has no icon, so that its lack marks a link as internal (`isSitePath`
  in `src/lib/utils.ts`, Parker, 2026-12-06); it had the site's icon before. `src/lib/favicon.ts` finds another site's
  icon as a browser would and puts it in the page as a data URL, so a visitor's browser asks no other site for it. So
  a build fetches every linked page and its icon; one that can't be fetched gets a globe, and a warning in the build's
  log, rather than failing the build. A link to GitHub or to GNU's site isn't fetched: it gets Simple Icons' mark, in
  the text's color, from `HOST_ICONS` (`fLink.tsx`, Parker, 2026-12-08), since gnu.org goes down a lot and isn't always
  reachable, and GitHub's own icon doesn't always switch between light and dark. A link to another scheme gets that
  scheme's icon from `SCHEME_ICONS`
  (`fLink.tsx`), such as the Discord social's for a `discord:` deep link, or a globe with a question mark for a scheme
  it doesn't list (Parker, 2026-12-05). The icon is awaited without a Suspense boundary (Parker, 2026-12-05): React
  outlines a boundary that resolves after the shell even in a prerendered page, so the static HTML held the
  placeholder, and only a script put the icon in, which neither a browser without scripts nor the OpenGraph images'
  Takumi runs.
  <!-- LTeX: rules#=EN_A_VS_AN -->
- Content is GitHub Flavored Markdown, from `remark-gfm` (`next.config.ts`, Parker, 2026-12-06): a bare URL or email
  address is a link, as on GitHub and Discord, which MDX alone never makes (its docs: "Autolinks do not work in MDX"),
  and tables, footnotes, task lists and strikethrough are drawn too. Strikethrough takes two tildes, not one
  (`singleTilde: false`), since prose writes one for "about," as in `~5 ms`. A heading such as `## Table of Contents`
  is filled with a numbered list of links to the headings after it, up to the next heading of its level or above, by
  `remark-toc` (`ordered: true`, Parker, 2026-12-06). `rehype-slug` gives every heading the `id` they point to, by the
  same slugs, GitHub's (`github-slugger`). None of the three READMEs makes a SemVer statement, only naming a release
  line (checked 2026-12-06), so they're pinned exactly: `remark-gfm` at 4.0.1, `remark-toc` at 9.0.0 and `rehype-slug`
  at 6.0.0.
- A click on a link to a fragment of its own page, such as a table of contents' (`FragmentLink`,
  `src/components/ui/fragmentLink/`), scrolls there in a fast animation rather than a jump (Parker, 2026-12-06). It
  takes `SCROLL_SECONDS` in every browser, which the browser's own `scroll-behavior: smooth` wouldn't: each chooses
  how long that takes. It's animated by framer-motion, which the work side's loading bar brings in, and a visitor who
  prefers reduced motion gets the jump.
- Every heading in content is a link to itself: `rehype-autolink-headings`, after `rehype-slug`, wraps its text in a
  link to its `id` (`behavior: "wrap"`, `next.config.ts`), which is a `FragmentLink` like a table of contents' (Parker,
  2026-12-07). It's drawn in the heading's own color whatever its state, rather than a link's, but underlined and with
  the hand, as every link is, so it shows as one (`heading-link` in `classicAddendum.css`). The plugin doesn't look
  inside a heading, so one with a link of its own would put a link inside another, which HTML doesn't allow: a heading
  in content has none. A page's title isn't a link, since the page draws it (above), not the file. The README makes no
  SemVer statement, only naming a release line (checked 2026-12-07), so it's pinned exactly, at 7.1.0.
- A photo is a Markdown image of a photo in the store (below), by the `@/` alias from any MDX file:
  `![alt](@/assets/3f/3f8e….jpg)`, with the whole hash, as `scripts/importPhotos.ts` prints it. They're committed at
  full size; next/image scales them on request. A photo is drawn across the column, but never taller than the window,
  `100vh`, unless its alt text gives it a size (below). A paragraph of nothing but images, such as consecutive image
  lines, is a photo grid: a row that wraps, which photos share when their sizes leave room.
  `rehype-mdx-import-media` (named by string in `next.config.ts`, since Turbopack can't take a function) makes each path
  a static import, as written (`resolve: false`, which keeps it from putting `./` before an alias), which carries the
  file's size and a blurred placeholder, and `mdx-components.tsx` draws it with next/image at its own aspect ratio,
  blurred until it loads: as wide as the column at its widest (`COLUMN_WIDTH`, Tailwind's `lg` breakpoint, as
  `classicAddendum.css` has it) or as the photo, whichever is less, and narrower with the column or with the window's
  height at the photo's aspect ratio, whichever is less again, with a `sizes` that has the browser choose by that
  width. Its link is as wide as the photo, rather than the column. Takumi draws the OpenGraph images with the same
  limit, in their viewport. Next.js makes no placeholder for a GIF or an animated picture, and next/image throws if
  it's asked to blur one without, so those are drawn without. Its `width` and `height` attributes are that drawn size,
  at most. `rehype-mdx-import-media` is pinned exactly at 1.4.0: its README makes no
  SemVer statement (checked 2026-11-29).
- An image takes classes from tags in its alt text, which are lifted out of it before what's left, trimmed, becomes
  its `alt` (`liftClasses` in `mdx-components.tsx`, Parker, 2026-12-06). Each class is a size, which sets how tall a
  photo is drawn (`SIZE_HEIGHTS`): `class:sizeSmall`, 180 px, for a row of photos or a screenshot, and
  `class:sizeMedium`, 360 px. A size decides alone whether a photo is drawn across the column, which a photo's place
  on its own line or among others decided before (Parker, 2026-12-06). The tag goes in backticks:
  ``![`class:sizeSmall` The installer's first step](@/...)``. They leave only its text in the `alt`, and LTeX+ skips
  them, since it would take the tag for a misspelling and for a sentence that doesn't start with a capital. A class
  that isn't a size, likelier a typo than not, fails the build, as do two sizes. A size changes nothing for an image at
  a URL or a diagram, which are drawn at their own size.
- A Markdown image takes a caption by going in a `<figure>`, with the caption in a `<figcaption>` after it, and a
  blank line before the `<figcaption>`, as `content/blog/dl30rock.mdx` does (Parker, 2026-12-08):

  ```mdx
  <figure>
  ![`class:sizeSmall` The first photo's alt text](@/assets/...)
  ![`class:sizeSmall` The second photo's alt text](@/assets/...)

  <figcaption>The caption, on one line, whose text is Markdown, footnotes included.</figcaption>
  </figure>
  ```

  The images stay Markdown, one to a line, so they're a photo grid as anywhere else, and a diagram's code block takes a
  caption the same way. Without the blank line, MDX puts the `<figcaption>` in the images' paragraph, where HTML
  doesn't allow it: a browser parsing the server's HTML closes the paragraph before the `<figcaption>`, which leaves a
  page that doesn't match what React renders, and React's hydration fails. The caption is drawn as a blockquote is, bar and all, against what it
  captions, with no margin between them (`classicAddendum.css`): the figure is spaced as a paragraph is, and what's in
  it has no margins of its own.
- A video is a Markdown image of a video in the store (below), as a photo is: `![alt](@/assets/27/27e2....webm)`
  (Parker, 2026-12-08). It's drawn as a photo is, across the column or at the size its alt text gives, but by
  `ContentVideo` (`src/components/ui/contentVideo/`), a `<video>` of the size its sidecar gives, since its import
  gives none. It plays muted, inline and in a loop, as a GIF does, with no controls, and a click opens it whole in a
  new tab, as a photo's does.
  - Its script downloads the entire file with `fetch`, at low priority, and plays it from memory through a `blob:` URL,
    so that it never stalls partway (Parker): a video here is there to be compared frame by frame, and streamed, it
    stalled where the connection was slower than its bitrate, about 5 Mbit/s for `dl30rock`'s clips. So it has no
    `src`, and shows its poster, until the download is done, which on a slow connection is long: `dl30rock`'s three
    clips are 65 MB. A download that fails leaves the poster rather than streaming, and the link still opens the file.
  - A browser that can't play the blob is given the file's own URL, once it's downloaded, since WebKit has failed to
    play media from a blob URL that plays from its own (WebKit bug 245428).
  - Until the first frame, a bar over the video's middle shows how much of the file has arrived (Parker), counted as it
    streams in, against the response's `Content-Length`, which Vercel sends for a video, uncompressed. A response without
    one shows no bar. It's a `<progress>` drawn as Windows Classic's, a sunken box of blocks in the play side's colors
    (`contentVideo.module.css`), positioned in the video's link, which is kept as tall as the video for it
    (`self-start`, `mdx-components.tsx`). The bar waits 200 ms before it shows, so that a quick load doesn't flash it.
    Without a script, and in the OpenGraph stills (`OMIT_ATTRIBUTE`), it isn't drawn.
  - The script then plays it, since it carries no `autoplay` attribute, or holds it at its first frame for a visitor
    who prefers reduced motion, and follows the preference as it changes.
  - Without a script, a second `<video>`, in a `<noscript>`, with the file as its `src`, shows its first frame
    (`preload="auto"`), and `noscript:hidden` hides the first. Takumi matches no `scripting` media query, so the
    OpenGraph stills draw the first, by its poster.

  Until a frame is decoded, it shows its poster, its first frame blurred (The photo store), as
  its CSS background, which the frame then covers (Parker, 2026-12-08). The `poster` attribute would show over the
  first frame until the video first plays, by the HTML Standard's show poster flag, which only playing or seeking
  clears. So it would stay, blurred, for a visitor who prefers reduced motion or has no script. Chrome 158 and Firefox
  160 drew the poster where a video had no frame, and Chrome 158 drew the sharp first frame for reduced motion
  (2026-12-08). Its alt text is its `aria-label`, and its fallback content, which a browser that can't
  play it shows. Each bundler imports a `.webm` as its URL (`next.config.ts`): Turbopack by a `turbopack.rules` entry
  of type `asset`, and webpack by a rule of that type whose server build writes the file where the client's goes,
  `.next/static/media/`, as `next-image-loader` sends an image there (its `outputPath`), so the URL the server renders
  is the file's. `next start` served it as `video/webm`, with ranges and an immutable `Cache-Control`, and Chrome 158
  and Firefox 160.0.1 played three of `dl30rock`'s 60 fps clips on one page, dropping 3 frames and 1 by
  `getVideoPlaybackQuality()` (2026-12-08). Playing from memory, Chrome 161 and Firefox 162, both headless, waited on
  no data once a clip was attached. Playwright's WebKit 27.2 for Windows plays no WebM, and Safari's playback is
  unverified, since Safari can't run on Parker's machine.
- A YouTube video is `<ContentYTNC videoId="SUK60jpN4UA" />` in any MDX file, its ID alone (Parker).
  `mdx-components.tsx` provides the tag, so no file imports it. It's `src/components/ui/contentYTNC/`'s plain `<iframe>`
  of `youtube-nocookie.com`, YouTube's privacy-enhanced mode, across the column at 16:9, with `loading="lazy"`, as
  Next.js's video guide embeds another platform's video. `@next/third-parties`' `YouTubeEmbed` isn't used, since it
  loads its script and stylesheet from jsDelivr at `@master` (16.5.0).
- A code block whose language is named, ```` ```java ````, is highlighted as GitHub highlights it, at build, by
  `rehype-starry-night` (`src/lib/rehypeHighlight.ts`, which `next.config.ts` runs after `rehype-mdx-import-media`)
  with every grammar `starry-night` has, rather than its default `common`: the TextMate grammars GitHub's Linguist
  highlights with, drawn as the classes GitHub's stylesheets color. The play layout imports `starry-night`'s
  `both.css`, GitHub's colors, light and dark by `prefers-color-scheme`. Only the tokens are colored: the block is
  still IE9's unstyled `pre`, but that it wraps (below), and everything inside a `pre` or `code` takes Cousine
  (`classic.css`), since its rule for spans would set the tokens in Tinos. `rehypeHighlight.ts` hands over the
  grammars, which are objects of functions, since Turbopack takes a plugin's options only as JSON. All 752 take about
  1 s longer to load than `common`'s 35, once each build (2026-12-05). Neither `rehype-starry-night`'s README nor
  `starry-night`'s makes a SemVer statement, nor does `unified`'s contributing guide (checked 2026-12-05), so both are
  pinned exactly, at 2.2.0 and 3.12.0.
- A line of a code block, or of any `pre` on the play side, that's too long for the column wraps, rather than running
  past its edge as IE9's would (`classicAddendum.css`, Parker, 2026-12-06). Each line a wrap starts is indented by half
  a character, so that it shows as one. It's `text-indent`'s `hanging` and `each-line`, which Chrome took last, in
  146; a browser without them wraps without the indent.
- Anywhere else on the play side, a word too long for a line of its own, such as a bare URL in a footnote, breaks too,
  by `overflow-wrap: break-word` on the body, which its elements inherit (`classicAddendum.css`). Without it, such a
  URL made a blog entry scroll sideways on a phone.
- A ```` ```mermaid ```` block is drawn as a picture, at build, by `src/lib/rehypeMermaid.ts`, whose header gives the
  details. Mermaid draws the diagram as SVG in Node.js, and the block becomes a paragraph of nothing but its image, a
  data URL with its size. `mdx-components.tsx` draws it in a photo grid of its own, at its own size, and like prose,
  it can be taller than the window (Parker, 2026-12-06). It has no zoom or pan controls, unlike GitHub's, but a click opens it in a new tab (below). It runs after
  `rehype-mdx-import-media`, which would make the data URL an import, and before `rehypeHighlight.ts`. Mermaid
  draws it twice, in its `redux-color` theme and in that theme's dark counterpart, `redux-dark-color`, and the SVG
  carries both, showing the one for `prefers-color-scheme`, as the site's icon does (`src/lib/colorSchemeSwitch.ts`).
  Mermaid 13's own `auto` theme was used first, but it left each subgraph's palette colors light in dark mode, under a
  near-white title (2026-12-05). It carries the Arimo it draws with, which Mermaid measures as Arial, whose metrics
  Arimo has, since an image can't use the page's faces. The OpenGraph images' Takumi draws it too, Arimo included,
  since `pageImage.ts` lets Takumi load data URLs, and in its light colors on every card, since Takumi doesn't match
  `prefers-color-scheme` inside an image. A diagram Mermaid can't parse fails the build at its line, and its warnings
  go to the build's log, such as for an icon it can't draw.
- A diagram's icons, `fa:fa-car` and Mermaid 12's other Font Awesome prefixes, are drawn by Mermaid's icons
  extension, `@mermaid-js/plugin-icons`, as SVG shapes from Font Awesome Free 7's Iconify packs
  (`@iconify-json/fa7-*`), so nothing loads Font Awesome's font or stylesheet, and the cards draw them too (Parker,
  2026-12-05). Mermaid's docs register Font Awesome 6's packs, which Iconify archived once 7 came out. Font Awesome's
  Pro styles and kits (`fal`, `fad`, `fak`) have no free pack, and are shown as written. Each diagram's SVG credits
  the packs it draws from (Licenses), which `rehypeMermaid.ts` tells by giving each diagram a Mermaid instance of its
  own.
- A packet diagram's front matter can ask, under `packetPaint`, for a background behind each group of its fields, as a
  flowchart's subgraph is behind its nodes, and for SMPTE color bars across fields, as `dl30rock`'s access unit does
  (Parker's decision). `src/lib/mermaidPacketPaint.ts`, a Mermaid extension that `rehypeMermaid.ts` registers, draws
  them in its `postRender` hook, and its header gives the details. Mermaid's packet diagram draws every field in its
  theme's fill, with nothing that styles or groups fields, and a hook writes only what Mermaid's allow-list takes: no
  `<pattern>`, `<clipPath>` or `paint-order`, and an element only after its siblings. So the bars are plain `<rect>`
  elements, and a background is drawn after the fields, with their boxes cut out of it. A range that takes no field fails the build,
  as a typo would. The extension is one of the modules of `src/` that `next.config.ts` makes build dependencies of
  webpack's cache (below).
- A gantt chart's front matter can ask, under `ganttPaint`, for SMPTE color bars in every bar of the sections it names,
  a full picture in each, so that each bar stands for one frame of video (Parker's request).
  `src/lib/mermaidGanttPaint.ts` draws them, and its header gives the details. It names a bar's section from the
  chart's AST, in its `postParse` hook, since the SVG doesn't. The bars' colors and drawing are `src/lib/smpteBars.ts`,
  which both extensions import. A name no section has fails the build. Both modules are build dependencies of
  webpack's cache too.
- A click on a photo or a diagram in content opens the picture whole in a new tab, where it can be zoomed (Parker,
  2026-12-06), as a diagram drawn at its size may have to be on a screen of low density: a photo's original, as
  committed, and a diagram at `/diagram/<hash>.svg`, by its SVG's SHA-256. Navigating to a data URL from a page is
  blocked everywhere (MDN's `data:` URLs, "Security issues"), so `rehypeMermaid.ts` also exports a file's diagrams, as
  `diagrams`, which `src/app/diagram/[file]/route.ts` prerenders, and gives each image its path. In
  development, `devPrefetch.ts` reads only the headers of a link to a file, such as a photo's original.
- Mermaid 12, its latest release, needs a browser to lay a diagram out, which a Vercel build would have to install
  (`rehype-mermaid` drives one through Playwright). Mermaid 13, in beta, doesn't, and its output is deterministic. It's
  pinned exactly, at `13.0.0-beta.5`, as its beta announcement asks, since any beta may change its APIs and output
  (2026-12-05), and so is `@mermaid-js/plugin-icons`, at the same version, as its README asks. `@fontsource/arimo` is
  pinned exactly too, at 5.3.0, and the `@iconify-json` packs: their READMEs make no SemVer statement (checked
  2026-12-05).
- `next dev` doesn't compile MDX again when a local plugin (`src/lib/rehype*.ts` and `remark*.ts`), something it imports, or a package
  it imports changes or is installed: neither bundler knows the compilation depends on them. It keeps a compilation
  that failed, too: one that ran before `rehype-starry-night` was installed failed until the plugins' list changed
  (2026-12-05). Delete `.next/dev/cache` and restart it.
- `next build` would keep them too, in webpack's cache, `.next/cache/webpack`, which Vercel restores between builds:
  webpack can't follow `@next/mdx`'s `import()` of the plugins, which its log warns of ("Parsing of ...
  mdx-js-loader.js for build dependencies failed"), so it doesn't know a compilation depends on them. A build after
  `@mermaid-js/plugin-icons` was installed still drew a diagram's icon as text, until the cache was deleted
  (2026-12-05). So `next.config.ts` makes the local plugins, the modules of `src/` they import (`photoStore.ts`,
  `colorSchemeSwitch.ts`, `mermaidPacketPaint.ts`, `mermaidGanttPaint.ts` and `smpteBars.ts`), and `pnpm-lock.yaml` build dependencies of the cache (Parker, 2026-12-05): a change to any
  of them starts it afresh, as a change to `next.config.ts` does. Since webpack hashes a TypeScript file without
  following its imports ("Assuming ... has no dependencies"), a module of `src/` that a plugin comes to import joins
  the list. Measured on 2026-12-05, a change to `rehypeMermaid.ts` or to the lockfile invalidated the cache and reached
  the page, and a build with neither reused it, compiling in 7.0 s against 21.6 s.
- `next dev` can drop a Tailwind class from an edit that lands while Turbopack is running `globals.css`'s PostCSS
  transform for an earlier one, about 40 ms before it. Turbopack watches the files a transform read only once it
  returns, a race a TODO in its source admits (`turbopack-node/src/transforms/webpack.rs`, Next.js 16.4.6), so the
  HTML has the class and the CSS doesn't, until the file is saved again. An edit to a second file 40 ms after a first
  lost the second file's class every time (2026-12-07), as an agent's edits can. That TODO tracks it, so it has no
  issue upstream (Parker, 2026-12-07): before taking a missing class for a bug in the code, save its file again.
- `next dev` can keep a module as it was before an edit for a route handler while a page has it as it is: `/rss.xml`'s
  handler read `FEED_PATH` and `FEED_TYPE`, which were new in `src/lib/content.ts`, as `undefined`, through a save of
  the file, while `/play/blog`'s page read them, and the handler's compiled chunk had them (Next.js 16.4.6, 2026-12-08).
  The dev server had served `/sitemap.xml`, a route handler that imports `content.ts` too, before they were added.
  `next build` gave the handler them. Before taking such a value for a bug in the code, check a build, or restart
  `next dev`.
- An LTeX+ magic comment in MDX is a link reference definition, `[comment]: <> "LTeX: ..."`, which compiles to nothing,
  so one on its own line beside a photo grid leaves the grid a paragraph of nothing but images (`@mdx-js/mdx` 3.1.1,
  checked 2026-12-05).
- `src/lib/content.ts` imports content by relative path: webpack resolves a template literal's import from the folder
  its static part names, which a tsconfig `paths` alias doesn't match. It also references `@types/mdx` itself, since
  TypeScript 6 brings in no `@types` package that nothing names.
- `/gallery` and `/portfolio` redirect to Parker's Instagram and GitHub (`next.config.ts`), as placeholders, so the
  redirects are temporary.

## The photo store

- The site's photos, the portrait among them, are a content-addressed store in `src/assets/`
  (`src/lib/photoStore.ts`, whose header gives its layout), by Parker's decision (2026-11-30). Each is named by the
  SHA-256 of its original's bytes and stripped of all metadata but what says how to draw it (`DRAWING_TAGS` in
  `scripts/importPhotos.ts`): its ICC profile, which the Xbox photo's Adobe RGB and the portrait's Display P3 need, a
  PNG's gamma and sRGB chunks, and its EXIF Orientation (Parker, 2026-12-06), all of which ExifTool's `-all=` deletes
  too. A JSON5 sidecar beside it holds what its tooltip shows. Nothing else goes in `src/assets/`, which pre-commit
  checks (`scripts/checkPhotoStore.ts`).
- Each photo is kept in its own format, which has to be one that the store takes (`PHOTO_EXTENSIONS` in `photoStore.ts`):
  JPEG, PNG, WebP, GIF or AVIF, which next/image re-encodes for the browser that asks, rather than being converted to
  one (Parker, 2026-12-06). Its extension is ExifTool's for its contents, whatever its original's name. A format
  next/image can't take, such as HEIC or TIFF, is turned away; convert it first.
- A video is kept as VP9 in WebM, one file at its full size, with no smaller copies and no fallback in another codec
  (Parker, 2026-12-08), which the current Chrome, Firefox and Safari all play (`caniuse.com`, checked 2026-12-08). No codec
  or container has a Baseline status: `web-features` has none. On `dl30rock`'s two clips, 3840 by 1080 at 60 fps,
  VP9 came out 20 to 25% smaller than H.264 at the same mean VMAF, and 21 to 45% smaller at the same worst frame
  (2026-12-08). An animated WebP at 60 fps, which Parker tried first, didn't play at full speed.
  - `importPhotos.ts` encodes a video's original with FFmpeg, from the `PATH`, which regulad/dotfiles installs, as
    Google's settings for VP9 on demand have it (`developers.google.com/media/vp9/settings/vod`, read 2026-12-08): two
    passes at `-quality good`, the first at speed 4 and the second at 1 below 720 lines or 2 from 720 up, a keyframe
    every 240 frames, and tile columns and threads by its width, at a CRF of `VIDEO_CRF`, 31, Google's for 1080 lines,
    which Parker tunes. `syncOff`'s scored a VMAF of 96.3 against its master, and the two clips took 94 s together
    (2026-12-08).
  - It keeps the first video stream alone, without audio, subtitles, chapters or metadata, and the muxer and encoder
    write their names without versions (`bitexact`). Its colors are converted to BT.709, at limited range, and tagged
    so. An HDR original (PQ or HLG), one in BT.2020, or one whose pixels aren't square is turned away.
  - ExifTool reads a WebM but can't write one (13.64's `-listwf`), so encoding it is what strips it, and `strayTags`
    (`scripts/exiftool.ts`) checks it against the Matroska tags `KEPT_TAGS` allows.
  - Its sidecar holds its width and height, since nothing else gives them to the page, and `checkPhotoStore.ts`
    checks them, and that the file is one VP9 stream, through `ffprobe`.
  - Its poster is a second sidecar beside it, `<hash>.poster.webp` (`POSTER_EXTENSION`): its first frame as the store
    has it, which `importPhotos.ts` blurs and writes as a lossy WebP at the video's full size (Parker, 2026-12-08).
    The blur is a Gaussian whose standard deviation is `POSTER_BLUR` of its long edge, which started at
    `StillPlaceholder`'s blur, 14 px of 800, and which Parker tunes. Parker asked for it at half size if the blur compressed badly (2026-12-08). Losslessly it did, at 470 KB as WebP
    and 834 KB as PNG, and as lossy WebP it didn't, at 23 KB, which half size would have made 8 KB (2026-12-08). AVIF was
    11 KB, but Takumi 2.22.1 draws no AVIF. `importPhotos.ts --posters` makes every poster again, from the videos as
    the store has them, after a change to how they're made.
  - `rehypePhotoStore.ts` gives a video's image its poster's path, which `rehype-mdx-import-media` imports, as it does
    `src`, since `next.config.ts` adds `poster` to the `img` attributes it imports. `checkPhotoStore.ts` checks
    that each video has its poster, and each poster its video, at its size.
- Originals go in `imports/`, which is gitignored, and `scripts/importPhotos.ts` files them; its header says how.
  `scripts/filmAnnotate.ts` writes a film scan's camera and film into it first, since that changes the original's bytes,
  and so its name. Before 2026-11-30 the originals were committed as they were, metadata and all; Parker left that
  history as it is, since nothing in it is sensitive to him but the serials, which he doesn't mind.
- A sidecar never holds a photo's coordinates or when it was taken: `importPhotos.ts` reverse-geocodes the coordinates
  to the nearest town offline, from GeoNames' dumps (`local-reverse-geocoder`), so they never leave the machine.
- A photo or a video in content shows its sidecar as its `title`, the browser's own tooltip, and takes `.tooltip-span`'s dotted
  underline, as the play side's text with a tooltip does (Parker, 2026-11-30). A photo whose sidecar says nothing has
  neither. The portrait has no tooltip: it's on the work side, and it isn't Parker's photo.
  - `src/lib/rehypePhotoStore.ts` marks each image with its photo's hash before `rehype-mdx-import-media` replaces its
    path with an import. `ContentImage` reads the sidecar as the page renders, at build, since every page that shows one
    is prerendered. An MDX compilation that read it would be cached past a change to the sidecar: neither bundler knows
    the compilation depends on it, and webpack's cache outlives a build on Vercel.
  - For the same reason, `next dev` doesn't compile MDX again when `rehypePhotoStore.ts` or `photoStore.ts` changes
    (Content, above).
- ExifTool comes from `exiftool-vendored`, which follows SemVer by its CHANGELOG, and its majors agree (checked
  2026-11-30), as `json5`'s CHANGELOG and releases do; `json5` is a dependency rather than a dev one, since
  `ContentImage` parses sidecars. `local-reverse-geocoder` is pinned exactly at 0.17.0: its README makes no SemVer
  statement (checked 2026-11-30). Its `postinstall`, which downloads dumps only when environment variables ask it to, is
  denied in `pnpm-workspace.yaml`.
- ExifTool doesn't know AnalogExif's XMP schema, where a scan's film goes, so the scripts give it
  `scripts/analogExif.config`, whose header gives its sources.

## The photo-paste extension

- A photo pasted or dropped into an MDX file in VS Code is filed in the photo store and linked where it lands, by a VS
  Code extension of this workspace's own, in `.vscode/extensions/photo-paste/` (`extension.js`, whose header says how).
  It runs `scripts/importPhotos.ts --json` on the photo, by the project's Node.js, and inserts `![](@/assets/...)`
  with the cursor in its empty alt text; several photos are a photo grid, one to a line, each tagged
  `` `class:sizeSmall` `` so that they share a row, with the cursor after the tag (Parker, 2026-12-06), and one alone
  takes no tag, and is drawn across the column (Content). A video in a format FFmpeg reads, such as MP4, MOV, MKV or
  WebM, is filed and linked the same way, encoded as the store keeps one (The photo store), which takes a minute or
  so. An image's bytes alone, as a
  browser copies one, are imported from a temporary folder of their own. A picture `importPhotos.ts` won't take, such
  as a HEIC, gets its error as a message, and anything that isn't a picture is left to VS Code's own edits.
- Claude writes each photo's alt text, from the picture and the page it's on, by `scripts/altText.ts`, which the
  extension runs once the links are in (Parker, 2026-12-06). It goes in a few seconds later, as an edit of its own,
  which undo takes back alone, unless alt text has been written there by then. It goes after the link's tag, if it has
  one, which Claude is told isn't alt text. The model is Opus 5.5
  (`claude-opus-5-5`), at `low` effort, since it always thinks, and the alt text came in 2.6 s (2026-12-06). It's
  sent the page and the photo, at most 1,568 pixels on its long edge as a JPEG that sharp writes without the photo's
  metadata, so a photo's coordinates still never leave the machine. For a video, it's sent `VIDEO_FRAMES`, 3, frames
  in order, from the middles of the video's thirds, which FFmpeg takes, and told the video plays muted in a loop
  (2026-12-08). The Anthropic SDK finds its own credentials: the
  profile `ant auth login` signs in to, which Parker uses (2026-12-06), or `ANTHROPIC_API_KEY`. Without either, or if
  the request fails, the extension shows why, and the link stays with its alt text empty. `altText.ts` also works on
  its own, for a photo linked already.
- `@anthropic-ai/sdk`, a dev dependency since nothing the site runs uses it, is pinned exactly, at 1.17.0: its README
  makes no SemVer statement (checked 2026-12-06).
- Nothing on VS Code's Marketplace does this (checked 2026-12-06): VS Code's own image paste takes only Markdown files,
  and none of the extensions that paste images into MDX or write alt text knows a content-addressed store.
- It's a local workspace extension, which VS Code has had since 1.89: an unpacked extension in `.vscode/extensions/`,
  which the Extensions view lists under Workspace Recommendations, to be installed with a click once in each clone, in
  a trusted workspace, for that workspace only (Parker, 2026-12-06). VS Code 1.149 keeps only the folder's location
  and loads the extension from it at each start, so a change takes effect at the next start, or at
  `Developer: Reload Window`, without installing it again. It doesn't run in a remote window, such as WSL's.
  `.gitignore` keeps it and `.vscode/extensions.json` in the repository.
- `.vscode/extensions.json` names it in `forceInstall`, the key `microsoft/vscode#299826` proposes for installing a
  workspace extension with no click, so that a VS Code that implements it installs this one by itself (Parker,
  2026-12-06). VS Code 1.149 reads only `recommendations` and `unwantedRecommendations` from the file, so the key does
  nothing yet, though the file's schema flags it.
- It's plain JavaScript, CommonJS checked by `// @ts-check` and its JSDoc types, so that what's committed is what runs,
  with no build to go stale after a pull (Parker, 2026-12-06). `tsconfig.json` includes `.vscode/extensions/**/*.js`,
  so `pnpm run type-check` checks it against `@types/vscode`, which is pinned exactly at 1.97.0: the version of VS Code
  its manifest's `engines` asks for, which made the paste API stable, so that the types offer only what it has.
  Dependabot ignores it (`.github/dependabot.yml`), since a bump to 1.146.0 merged by itself once (#20, reverted;
  Parker, 2026-12-07), and it moves only with `engines`.
- `.vscode/settings.json` puts its edit's kind, `markdown.link.image.photoStore`, ahead of VS Code's own edits for a
  file, such as its path (`editor.pasteAs.preferences`, `editor.dropIntoEditor.preferences`). VS Code reads both for
  the document, with no language overrides, so they're set for every file, and only MDX has an edit of that kind.
- A canceled paste lets the import finish rather than stopping it, since `importPhotos.ts` stopped partway can leave
  a photo's copy in the store before it's stripped.

## GIMP's files

- `gimp/` holds GIMP's files, the images a page takes from them: a page's thumbnails, drawn on the canvas of
  `thumbnail-and-opengraph_TEMPLATE.xcf`. A file whose name ends in `_TEMPLATE` is one to start others from, and
  isn't exported.
- They're in Git LFS (`.gitattributes`), by Parker's choice (2026-12-07): each is tens of megabytes, saved whole again
  at each change, every copy of which git's own history would keep. The photo store stays in git itself, since its
  photos won't get too large. CI's checkout takes only the pointers, which nothing it checks reads. Vercel's clone
  takes the files, by the project's Git LFS setting (`regulad/homelab`'s `tofu/vercel`), since its build exports them
  (below).
<!-- LTeX: rules-=EN_UNPAIRED_QUOTES -->
- A push sends them by Git LFS's `pre-push` hook. A clone's `pre-push` is pre-commit's, so regulad/dotfiles' Git
  template gives every clone Git LFS's as `.git/hooks/pre-push.legacy`, which pre-commit's runs first (its
  `docs/git-hooks.md`, 2026-12-07). A clone older than the template's copy gets it from `git init` inside it.
  <!-- LTeX: rules#=EN_UNPAIRED_QUOTES -->
- `scripts/exportXcf.ts` exports each to PNGs in `gimp/dist/`, which is gitignored: itself, and a thumbnail's
  OpenGraph image and YouTube thumbnail (Parker, 2026-12-07). Its header gives the details. A page imports them by the
  `@gimp/` alias in `tsconfig.json`, which `next dev`'s Turbopack and `next build`'s webpack resolve, from TypeScript
  and from MDX alike (checked 2026-12-07).
- `pnpm dev` runs `next dev` and the script's `--watch` side by side, as `dev:next` and `dev:gimp`, so that every file
  is exported as it starts, and each again as GIMP saves it (Parker, 2026-12-07). It exports every file at the start,
  rather than those newer than their PNGs, since a PNG's time can't tell that the export itself has changed. They run by pnpm's regex form of `run`,
  `pnpm run "/^dev:/"`, which runs every script it matches at once, prefixes each line with its script's name, hands
  each the arguments it's given, such as `--port`, and stops the rest when one fails (pnpm 12.23.0, checked
  2026-12-07). `pnpm run a b` would hand `b` to `a` instead. So the watcher logs a file it can't export rather than
  failing. `next dev` alone doesn't export.
- `pnpm build` runs the script before `next build`, so that a build has every PNG its pages import, Vercel's included
  (Parker, 2026-12-13).
- GIMP draws them, since nothing in Node.js draws an XCF as GIMP does. The one maintained reader,
  `@theprogrammingiantpanda/xcfreader` 1.1.0, drew `dl30rock.xcf`'s single opaque layer to the pixel, but not layers
  that blend, measured against GIMP 3.2's own export (2026-12-07): two Normal layers at partial opacity left 86,500 of
  240,000 pixels off by up to 44 of 255; ten blend modes, and a group with a layer mask, were off by up to 192, the mask ignored; and
  a text layer's edges were off by up to 26. It reads XCF up to version 12, where GIMP 3.2 saved the blend modes'
  test as version 23 and the text layer's as 19.
- Vercel's build has no GIMP, so the script runs GIMP's own AppImage there, where `VERCEL` is set (`APPIMAGE`, Parker,
  2026-12-13): GIMP 3.2.8, the version the Microsoft Store's package gives Parker, so that a deployment draws what he
  sees. It's fetched once, checked against the SHA-256 gimp.org publishes, and kept in Next.js's build cache,
  `.next/cache/gimp/`, which Vercel restores before each build, and it's extracted on each, since its batch mode needs
  it extracted. In `amazonlinux:2023`, which Vercel's build image is based on, the script exported `dl30rock.xcf`'s
  three PNGs the same to the byte as the Store's GIMP does on Windows, in 57 to 60 s with the AppImage to fetch and 26
  to 34 s with it cached (2026-12-13). When the Store updates Parker's GIMP, `APPIMAGE` follows it, so that both still draw alike.
- The AppImage's Python plug-in doesn't start there: its `AppRun` preloads its own libraries into every process GIMP
  starts, which require a newer glibc than Amazon Linux 2023's 2.34 (`GLIBC_2.38 not found`), and the batch interpreter
  `python-fu-eval` isn't registered. Script-Fu's is, so the script's batch program is Script-Fu, everywhere.
- A checkout with Git LFS's pointers in place of the files, such as Vercel's without its Git LFS setting, fails the
  script with a message that says so.

## Domains

- The site is served at `regulad.net`. regulad/homelab's Cloudflare `redirect` Worker sends `www.regulad.net`,
  `regulad.xyz` and `www.regulad.xyz` to it.
- The Matrix `.well-known` files (`/.well-known/matrix/client`, `server` and `support`) belong to `regulad.xyz`, the
  server name in `@regulad:regulad.xyz`. A Worker in regulad/homelab serves them there, so the site has no
  `.well-known` routes of its own.

## Search engines

- `/sitemap.xml` (`src/app/sitemap.ts`) and `/robots.txt` (`src/app/robots.ts`) are Next.js's own metadata routes,
  prerendered at build, rather than a package such as `next-sitemap`. The sitemap lists every page, each at its
  address at `siteOrigin` on every deployment, as `og:url` gives it: the clapboard's pairs (`src/lib/pairs.ts`, which
  `vtwrapper.tsx` reads too), `/play/blog`, and every content page (`contentPaths`). A new page outside them adds itself there. The
  404, the redirects, the images' routes and the blog's feed aren't pages, and aren't listed.
- A content page's `lastmod` is its `updated-date`, or else its `publish-date`. The paired pages and `/play/blog` give none: Google uses
  a `lastmod` only if it's accurate, and its docs ask for one left out over one guessed. Google ignores `changefreq`
  and `priority`, so no page gives either ("Build and submit a sitemap," checked 2026-12-07).
- `robots.txt` lets every crawler crawl everything, as having none did, and names the sitemap. Vercel sends a preview
  deployment, and a production deployment at its own URL, with `X-Robots-Tag: noindex`, so they need no rules of their
  own.

## Search

<!-- LTeX: rules-=EN_REPEATEDWORDS -->
- The site's search is Pagefind's (Parker, 2026-12-07). The site's deployment adapter (`src/lib/searchAdapter.ts`,
  `adapterPath` in `next.config.ts`) indexes the sitemap's pages as `next build` completes, from the HTML Next.js
  hands its `onBuildComplete` for each page it prerendered, each at its path, and writes the index, with Pagefind's
  module, into the build's `.next/static/_pagefind/` (`PAGEFIND_FILES` in `src/lib/pagefind.ts`), served at
  `/_next/static/_pagefind/`, a hack (below). It then draws the OpenGraph cards into `.next/static/_cards/` (The
  OpenGraph cards). In the browser, Pagefind searches it with WebAssembly in a Web Worker of its own, fetching only the
  parts of the index a query needs, and nothing third-party is involved. `next dev`, whose build output is
  `.next/dev/`, has no index, so its search shows `searchText.failed`.
  <!-- LTeX: rules#=EN_REPEATEDWORDS -->
- **The site's own files are a hack:** the index and the cards go in the build's `.next/static/`, each in a folder
  whose name starts with `_` (`OWN_FOLDERS` in `searchAdapter.ts`), which sets it apart from Next.js's own there
  (Parker), rather than in `public/` (Goals: Speed). `.next/static/` is Next.js's build output, not a folder it offers
  for a project's own files, and Next.js's adapter docs describe the outputs it hands an adapter, not one adapter
  adding to them before it hands them to another. Next.js lists the build's static files, `outputs.staticFiles`, from
  `.next/static/` before it runs the adapter, so the adapter hands the platform's those and its own files
  (`ownStaticFiles`). Each is described as Next.js describes a file of that folder's, with no `immutableHash`, which
  Next.js gives only a name it hashed. Vercel's adapter puts every static file it's handed in the deployment at its
  `pathname` (`handleStaticOutputs`, `nextjs/adapter-vercel`'s `packages/adapter/src/outputs.ts`), and `next start`
  serves every file `.next/static/` has as it starts. All of that is how Next.js 16.4.6 and Vercel's adapter work
  rather than anything either promises, so an upgrade of either could break it.
- On Vercel, Next.js 16.4.6 marks immutable for a year only the files of its own folders under `/_next/static/`, whose
  names hold a hash or the build's ID (`onMatch` in `next/dist/build/adapter/build-complete.js`), and Vercel sends any
  other static file with `public, max-age=0, must-revalidate`. `next start` marks every file under `/_next/static/`
  immutable where the response has no `Cache-Control` yet (`router-server.js`). So each of the site's own files is
  given one: the cards' by the proxy (The OpenGraph cards), and the index's by the adapter (`HASHED` in
  `searchAdapter.ts`). The files whose names hold a hash are immutable: Pagefind 1.6.0's fragments, its index's chunks,
  its filters and its metadata (`pagefind.<language>_<hash>.pf_meta`). The rest, its module, its worker and its
  WebAssembly, are `max-age=0, must-revalidate`. `pagefind-entry.json`, which names the metadata, Pagefind asks for with
  the time in its query (`loadEntry` in `pagefind.js`), so no cache keeps it.
- The platform's adapter is handed the index's immutable rule among the routes it applies only to a request that found
  a file, `routing.onMatch`, where Next.js hands it the rule for its own files (`INDEX_ON_MATCH`), and Vercel sends the
  rest of the index as any static file. Vercel's adapter puts those routes after its `hit` phase
  (`extractOnMatchRoutes`, `nextjs/adapter-vercel`'s `packages/adapter/src/routing.ts`). The config's headers would
  reach it in `routing.beforeMiddleware` instead, applied whether a file was found or not: on production, a missing
  fragment's 404 was immutable for a year, where a missing chunk of Next.js's own was `max-age=0` (2026-12-15), which a
  tab opened before a deployment would ask for, searching after it. Under `next start`, which no platform's adapter
  serves, the rules are headers the adapter's `modifyConfig` adds (`withIndexCaching`), and a 404's are `no-store`.
  `next build` warns of them, as it does of any `Cache-Control` under `/_next/` ("Custom Cache-Control headers
  detected"), which it says "can break Next.js development behavior," so `next dev` isn't given them.
- Searching is the play side's (Parker, 2026-12-07): a search box in its navigation's right-hand block, where Windows'
  hourglass once was (`src/components/ui/searchBox/`), which goes to `/play/search?q=...`, a page of its own
  (`src/app/play/search/`). The box is Next.js's `<Form>`, so it navigates client-side, prefetching `/play/search` once
  in view, and without a script, it's a plain HTML form. It starts Pagefind as the visitor heads for it, and loads
  each term's parts of the index as it's typed (`src/lib/pagefind.ts`), so `/play/search` doesn't wait on them.
- The box takes the room the links leave it, at the right, and shrinks to fit it, from its full width down to 7em
  (Parker, 2026-12-08). Where the room is too narrow for that and the button, the box is the link that asks for the
  query in a prompt (below), whatever the pointer, rather than going under the links (Parker, 2026-12-08). The room
  is a container (`searchBox.module.css`), whose query has the button's width written out: a label other than
  `Search` needs its width there. Its full width, 13.1875em, is the one Chrome 158 gave a text box of 20 characters,
  its default, in Tinos at 16 px, 211 px, so every browser draws it alike, Takumi included, which had drawn it 228 px
  wide. A container's size is its parent's, so a copy of the link that isn't drawn gives the room its least width.
  Where the links and the link don't fit beside the site's name, they go together to a line of their own under it,
  rather than the links wrapping one by one (Parker, 2026-12-08). The search takes the room the links leave it there
  too, so with a mouse it's the box again. Measured in Chrome 158 under `next dev` (2026-12-08), the box was 211 px
  wide at 640 px, 114 at 536, and the link from 534 px down to 403, on the links' baseline. From 402 px down, the
  links and the search were on the second line, and the box was 211 px wide at 402, 195 at 375 and 140 at 320.
- On a device that types through an on-screen keyboard, an IME, the box is a link like Connect, which asks for the
  query in the browser's own prompt, `window.prompt` (Parker, 2026-12-07). It blocks the main thread while it's open,
  by Parker's choice, the one exception to the Speed goal. No media query tells whether a device has an IME, so it's
  one whose primary pointer is coarse, a touchscreen (`pointer-coarse:`). The answer goes in the box, hidden but still
  the form's, which it submits, so the navigation is the form's own.
- A convertible is where the media query is wrong: with its keyboard detached, Windows reports it in slate mode, and
  Chrome then reports a coarse pointer and no mouse at all, even with one plugged in, as on Parker's ROG Flow Z13
  (`GetAvailablePointerAndHoverTypesImpl` in Chromium's `ui/base/pointer/pointer_device_win.cc`). So once the visitor
  moves or clicks a mouse, it's the box where it has room, until the document is reloaded. On a convertible, the link
  shows after each load until the mouse first moves, a tradeoff Parker accepted (2026-12-07).
- `/play/search` finds its results in the browser, through Pagefind's JavaScript API, `pagefind.js`, which it loads from the
  site as it runs rather than bundling it, and draws them as plain HTML, which `classic.css` draws as IE9 would: a
  numbered list of the pages' titles, each a link, over the excerpt Pagefind marks the terms in. Pagefind's own UIs were
  passed over, since they bring styles of their own. Pagefind publishes types only for its Node.js API, so
  `pagefind.ts` types the parts of the browser's the site uses. By default, Pagefind 1.6.0 puts a result's path under
  the folder above its own (`getDefaultBaseUrl` in `pagefind.js`), `/_next/static/`, so `pagefind.ts` gives it a
  `baseUrl` of `/`: without it, the results linked to `/_next/static` and `/_next/static/play` (2026-12-15).
- `/play/search` is prerendered without results: they read the URL's query (`useSearchParams`), so they're in a Suspense
  boundary, which the build renders as its fallback. The box shows `/play/search`'s query through a context
  (`SearchQueryProvider`) rather than reading the URL, which would take it out of every page's prerendered HTML.
- Its words are `searchText` in `src/constants.ts`, in the 404 page's voice, which Claude wrote at Parker's direction
  (2026-12-07), an exception to "Prose and the `drafting` branch."
- `/play/search` isn't in the sitemap, and it's `noindex`, since a page of search results isn't one to find through a
  search engine. Its OpenGraph image is a still of itself, without results.
- Google's Programmable Search Engine, the embeddable search it still offers for a site, was passed over: it's free
  only with Google's ads, it draws in Google's own styles and scripts, and it finds only what Google has crawled
  (checked 2026-12-07).
- The index was built at first by a script after `next build`, from the files in `.next/server/app/`, which is the
  layout of Next.js's build, not an interface of it. It failed on Vercel, whose builds run through Vercel's own adapter
  (2026-12-07): under an adapter, Next.js 16.4.6 writes those files to `.next/server/route-cache/` instead, under a
  hash of each route. An adapter's `onBuildComplete` is handed them, which is the interface: each page's HTML in
  `outputs.prerenders`, as its `fallback`, and the sitemap in `outputs.staticFiles`. A page Next.js doesn't hand over
  fails the build.
- A project names one adapter, and its `adapterPath` overrides the one a platform names by `NEXT_ADAPTER_PATH`, as
  Vercel's builder does where the environment has `NEXT_ENABLE_ADAPTER=1`, as Vercel's own builds do
  (`vercel/vercel`'s `packages/next/src/index.ts`). So the site's adapter loads the platform's from
  `NEXT_ADAPTER_PATH`, and runs its `modifyConfig`, before its own, and its `onBuildComplete` once the index and the
  cards are among the build's static files (above), which Vercel's copies into the deployment. Next.js's docs don't describe one adapter running another, so an upgrade of Next.js or of Vercel's
  adapter could break it. Under `next build` on Parker's machine, no platform names one, and
  the site's runs alone; a local `vercel build` uses Vercel's only with `NEXT_ENABLE_ADAPTER=1` in its environment.
- Pagefind leaves a page's `<nav>` and `<footer>`, and its scripts and forms, out of the index by itself. Anything else
  that isn't the page's own text carries `data-pagefind-ignore`: the play side's footer lines, which aren't in a
  `<footer>`, the clapboard, and `/play/blog`'s list of entries, whose titles are their own pages'. A result's title is the page's first `<h1>`, or its `<title>` if it has none. `/play`
  has none, and its `<title>` carries the template's `| Parker Wahle`, so it gives Pagefind the play side's name alone
  in a `<meta data-pagefind-meta="title[content]">` (Parker, 2026-12-07).
- `pagefind` is pinned exactly, at 1.6.0: neither its README nor its releases make a SemVer statement (checked
  2026-12-07). Its binary comes in a package for each platform, with no install script.

## Analytics

- The site sends to Google Analytics' `landing` property, through `@next/third-parties`' `GoogleAnalytics` in the root
  layout, by the tag that regulad/homelab's `tofu/vercel` sets from `tofu/ga4` (`NEXT_PUBLIC_GA_TAG`). Only Vercel's
  production deployments load it, as only they report to Sentry (`enabled` in `sentry.dsn.ts`), so `next dev`, a local
  build and a preview deployment send it nothing (Parker), and mount no `BlogReadEvent`.
- A blog entry (`isBlogEntry` in `src/lib/content.ts`) sends `read_blog_post` once it's been read: once the visitor has
  had it open for as long as its body takes to read at 200 words a minute, or for 5 minutes if that's sooner
  (`BlogReadEvent`, `src/components/ui/blogReadEvent/`, whose header gives the details; Parker). Its `slug` parameter is
  the entry's path under `content/`, such as `blog/dl30rock`. The time counts only while the page is visible, by the
  Page Visibility API, and starts afresh at each navigation to an entry. regulad/homelab's `tofu/ga4` marks the event a
  key event of the property, and registers `slug` as an event-scoped custom dimension, so a change to either name
  here is a change there too.
- A body's words are counted at build, by `src/lib/remarkWordCount.ts`, which every content file's compilation runs,
  and which exports the count as `wordCount`: the text the body draws, as written, its code blocks' included, but not a
  Mermaid diagram's source, an image's alt text, or the table of contents, which `remark-toc` fills in after it runs.

## The privacy policy

- `content/privacy.mdx` is the site's privacy policy, at `/play/privacy`, on the play side (Parker), which Claude drafted
  at Parker's direction, as tersely as it could be (2026-12-14), an exception to "Prose and the `drafting` branch." It
  says what Google Analytics, Sentry, and YouTube get, and what the site keeps in the browser: Google Analytics'
  cookies, Sentry's IDs for the visit in `sessionStorage` (`@sentry/replay`'s `sentryReplaySession`, and the browser
  SDK's previous trace), and the pages a visitor has viewed in `localStorage` (`src/lib/visitedLinks.ts`).
- What it says of YouTube rests on `ContentYTNC`'s embed (Content). In headless Chrome 159, signed in to nothing, an
  embed requested nothing before it was scrolled near, then Google's hosts alone, with the site's origin for its
  referrer. It set no cookies, before or after playing, and kept `localStorage` and IndexedDB entries on its own origin.
  YouTube's help page on the mode (`answer/171780`) promises no personalization and says nothing of cookies or storage,
  so the policy claims nothing about cookies.
- Every page's footer, on both sides, links to it, as `Privacy` after a semicolon in the copyright line (`footerLines`
  in `src/constants.ts`, Parker). The work side's footer draws its links as plain `<a>` elements, so it loads
  `/play/privacy` as a document, without the clapboard. `/privacy` redirects to it permanently (`next.config.ts`).
- What it says Google Analytics gets is what the `landing` property received in the 60 days to 2026-12-14:
  `page_view`, `session_start`, `first_visit`, `user_engagement`, and enhanced measurement's `scroll` and outbound
  `click`. Enhanced measurement, which `tofu/ga4` doesn't manage, also reads a search's `q`, as `/play/search` has it. The
  property has no Google Ads link, which would send Google Ads the IP addresses Google Analytics collects (Analytics
  Help, "Usage of IP address for non-EU, non-Switzerland, or non-UK users").

## Version

`package.json`'s version stays `0.1.0` for good, rather than taking a release date as its version, and so does the
photo-paste extension's. Nothing ships out of this repository: it's the source of a web page that Vercel builds and
hosts, with no releases, tags or packages, so there's nothing for a version to name.

## Config files

- The ESLint config is `.config/eslint.config.ts`, as ESLint's maintainers suggest for keeping it out of the root
  (`eslint/eslint#18294`). ESLint doesn't look in `.config/` by itself, so `pnpm run lint` passes `--config`, and with
  `--config` the patterns in `files` and `ignores` resolve against the working directory, the repository root.
  `tsconfig.json` includes `.config/**/*.ts`, since its `**` globs skip dot-directories. Editors need the path too:
  `.vscode/settings.json` gives it to VS Code's ESLint extension through `eslint.options`.
- `postcss.config.mjs` stays at the root, in JavaScript. `next build` (webpack) reads `package.json`'s `postcss` key,
  `.postcssrc.json`, `postcss.config.json` and `postcss.config.{js,mjs,cjs}` (`next/dist/lib/find-config.js`), and
  `next dev` (Turbopack) reads `postcss.config.{js,mjs,cjs,ts,mts,cts}`, so `.js`, `.mjs` and `.cjs` are the only
  formats both see. Neither looks for it outside the root.
- `next.config.ts`, `tsconfig.json`, `components.json`, pnpm's files, `.pre-commit-config.yaml` and
  `git-conventional-commits.yaml` stay at the root too: Next.js, editors, the shadcn CLI, pnpm, pre-commit and
  git-conventional-commits look for them only there.
- `.prettierignore` stays at the root, where Prettier's editor extensions look for it by default, and keeps Prettier off
  MDX, though the project itself doesn't use Prettier. Prettier reads MDX by MDX 1's rules (`prettier/prettier#12209`,
  Prettier 3.7.4). So a format on save, where a user's settings turn that on, joins a code block that follows an opening
  tag, such as a diagram's in a `<figure>`, into a paragraph, which breaks the build.

## Checks

- `pnpm run type-check` runs `next typegen` before `tsc`. `next-env.d.ts`, which declares image and stylesheet imports
  for TypeScript, is generated by Next.js and gitignored, so a fresh clone, CI's included, has none until then.
- Two of the pre-commit hooks come from regulad/pre-commit-hooks: `ltex-plus`, LanguageTool through LTeX+ on the
  Markdown and MDX, and `codebook`, Codebook on the names the code defines. They run the tools and settings
  regulad/dotfiles installs, and both read this project's words from `.vscode/ltex.dictionary.en-US.txt`, which is
  committed in `.vscode/` beside `settings.json` and the photo-paste extension. No CI job runs pre-commit, so neither
  needs skipping there.
- The `file-contents-sorter` hook, from `pre-commit/pre-commit-hooks`, keeps the dictionary in alphabetical order,
  without regard to case (`--ignore-case`), wherever a word was added (Parker, 2026-12-08). It fails a commit that
  stages the dictionary out of order, having sorted it, so the file is staged again and the commit made again.

## Scripts

- `scripts/` holds scripts that are run by hand, and that CI doesn't run. Four are run by something else too:
  `checkPhotoStore.ts` by pre-commit, `importPhotos.ts` and `altText.ts` by the photo-paste extension, and
  `exportXcf.ts` by `pnpm dev` and `pnpm build`, the one the build runs and the one with package scripts (GIMP's
  files). Each one's header says how to run it.
  - `xpCursors.ts` is a generator, run once: it wrote `src/app/play/xpCursors.css`, which `.gitattributes` marks
    `linguist-generated`.
  - `ogTimes.ts` times the OpenGraph images, on Parker's machine only (the limit on time, below).
  - `importPhotos.ts`, `filmAnnotate.ts` and `checkPhotoStore.ts` keep the photo store (above), and share
    `exiftool.ts`. `altText.ts` writes a photo's alt text (The photo-paste extension, above). `importPhotos.ts`,
    `checkPhotoStore.ts` and `altText.ts` run FFmpeg's `ffmpeg` and `ffprobe`, from the `PATH`, through `ffmpeg.ts`.
  - `exportXcf.ts` exports GIMP's files (above).
  - Node.js runs them as TypeScript as they are, so their imports of `src/` end in `.ts`, which `tsconfig.json` allows
    (`allowImportingTsExtensions`), and reach only modules that import nothing Node.js can't load by itself, such as
    `src/lib/og/limits.ts`.

## The tile transition

The clapboard's transition from a page to its counterpart on the other side lives in `src/components/ui/tileTransition/`,
and each file's header comment says how its part works; `tileTransition.tsx`'s gives the sequence. `vtwrapper.tsx` pairs
the pages, by `src/lib/pairs.ts`, and the clapboard hides on any page without a counterpart.

- It's a capture held over the page, not a view transition. On the click, the sleight overlay (`sleightOverlay.ts`)
  fades the tile grid's borders in over the live page, as plain DOM, while snapdom captures the page beneath it. The
  final overlay (`finalOverlay.ts`) then takes its place in one frame, holds the capture while the router navigates,
  and, once the new route commits, flips it away in tiles. Both overlays take the grid from `tileGrid.ts`, so they agree
  to the device pixel, and the transition's sizes, colors, and timing are tuned there. The provider sits in the root
  layout, since the layout that starts the transition unmounts during it.
- Resizing the window aborts the transition, leaving whichever page is beneath.
- While a transition runs, `<html>` carries `data-tile-transition`, and the whole site shows the busy cursor
  (`var(--xp-cursor-wait, wait)`: XP's hourglass on the play side, the device's own on the work side). The rule is
  `!important` in a cascade layer of its own, which beats every `!important` outside a
  layer whatever its specificity, such as `classic.css`'s `#htmlSurrogate button`.
- Every other navigation shows it too (`src/lib/navigationBusy.ts`). `instrumentation-client.ts`'s
  `onRouterTransitionStart` marks `<html>` with `data-navigating`, the path it's headed for. Next.js has no hook for a
  navigation's end, so the provider clears the mark once that path commits, after its view transition's `finished`.
- People click the clapboard over and over for fun, so a click during a transition queues one more. It's a flag, not a
  count: however many clicks come, one transition waits, so a burst doesn't send the page back and forth for long. The
  click is accepted `MANDATORY_LENGTH_BEFORE_BUFFERED_INPUT_ACCEPTED_MS` (`tileGrid.ts`) into the reveal, as the final
  overlay's tiles turn away, or at the reveal's end on a grid whose reveal is shorter (`revealDuration`), or at once if
  it comes later. The queued transition's sleight overlay then starts fading in beneath the turning tiles, and the rest
  of it starts from the new page as soon as the tiles are gone. The provider takes the clapboard's clicks (`click`) and
  starts each transition through the clapboard mounted at the time (`registerClapboard`).
- The capture is the one stretch where the page falls short of the 240 Hz target, by choice: about 60 Hz beneath the
  sleight overlay is enough for the effect. snapdom reads the DOM, so it runs on the main thread, and with `fast: false`
  it yields once each slice has used up a 16 ms budget, which snapdom 3.8.3 doesn't let a caller lower; slices overrun
  it to about 28 ms. On a production build at 1035×665, the click's own task took 2 ms, and the 384 ms from the click
  to the final overlay held 130 ms of main-thread work in slices of up to 28 ms, none over 50 ms.
<!-- LTeX: rules-=EN_A_VS_AN -->
- The tiles are drawn by a worker, on WebGL2 through an OffscreenCanvas: one instanced draw call a frame, whatever the
  tile count. The new route mounts during the reveal, and tsParticles starts with it on `/`, so a renderer on the main
  thread would drop frames. The DOM version this replaced animated an `outline` and a transform on one `<canvas>` per
  tile, about 1,600 at 2560×1440, and ran at about 10 fps.
  <!-- LTeX: rules#=EN_A_VS_AN -->
- React still starts a view transition for the navigation, because the new route group's layout mounts a
  `<ViewTransition>`; the provider's CSS for the `tiles` transition type makes it show the new state at once.
<!-- LTeX: rules-=EN_UNPAIRED_QUOTES -->
- A canvas that paints beneath the rest of the page registers with the transition through `useTileBackdrop`, handing
  it the canvas and a way to freeze and thaw it, as the particle background does. The transition freezes it for the
  capture and copies its bitmap under snapdom's capture rather than serializing it, which costs hundreds of
  milliseconds for a full-viewport canvas, and which snapdom 3.8.3 gets blank for tsParticles' canvas.
  <!-- LTeX: rules#=EN_UNPAIRED_QUOTES -->
- Links to this site's pages show as visited from the site's own record (`src/lib/visitedLinks.ts`) as well as from
  `:visited`. Browsers hide `:visited` from scripts, so snapdom, which copies computed styles, drew visited links as
  unvisited, and they changed color when the capture replaced the page. The record, in `localStorage`, holds only the
  paths of this site's pages the visitor has viewed. Links to other sites are never recorded or marked, so a visited one
  still changes color at the swap. A Suspense boundary's content, which React can hydrate after the surrounding page,
  marks its own links, as `BlogList`'s does: its root carries `VISITED_ISLAND_ATTRIBUTE`, which the page's marking
  skips, and calls `useVisitedLinks` itself. Marked with the page's, `/play/blog`'s links had `data-visited` before React
  hydrated them under `next dev`, which failed their hydration (2026-12-08).
<!-- LTeX: rules-=EN_A_VS_AN -->
- Since Chrome 136, a link to another site is drawn as visited only once it's been followed from this site: Chrome keys
  `:visited` history by the top-level site and the frame's origin as well as the link (Chrome's blog, "Making
  :visited more private"). So a page visited from anywhere else is drawn unvisited here, an `FLink`'s as any other's,
  which isn't the site's doing (checked 2026-12-08: the footer's GitHub link turned visited once followed from
  `/play/connect`).
  <!-- LTeX: rules#=EN_A_VS_AN -->
- snapdom ships an agent skill, which `pnpm-workspace.yaml` denies.

## The OpenGraph cards

- A paired page's OpenGraph image is an animation (`src/lib/og/pairCard.ts`, whose header comment gives the
  details): the page, then the clapboard's tile transition onto its counterpart on the other side
  (`src/lib/og/cardTiles.ts`), and back the same way, so the loop has no seam. It replaced Minecraft's nether portal,
  which didn't fit the rest of the site (Parker, 2026-11-29). Frame 0 is the page itself, for the sites that show only
  an animation's first frame, `/_github`'s as every card's. `/_github` serves `/`'s card at a fixed address for
  regulad/regulad's README; its folder is `%5Fgithub`, since a folder starting with `_` is private to the App Router.
  Its `?mode=light` or `?mode=dark` draws the pages in that scheme (dark, as every card, without one; 400 for anything
  else), for a `<picture>`'s `prefers-color-scheme` sources. It's the only card whose scheme can be chosen.
- `/_github`'s card alone has an outline, `1pt` as its pages measure it, which is one pixel at a card's density
  (`OUTLINE_PIXELS`), in the color opposite its scheme's: white around the dark pages, black around the light (Parker,
  2026-11-29). It's drawn outside the card, which is drawn as every card is (`CARD_SIZE`), so the image is 602 × 317.
  It replaced a nether portal's frame of Minecraft's obsidian, with the portal.
- **Every card is drawn at build** (Parker, 2026-12-15), in every format it comes in (`CARD_FORMATS`, below), as
  `next build` completes: the site's adapter (Search) runs `src/lib/og/buildCards.ts` after it writes the search
  index, and before the platform's adapter. `CARDS` in `src/lib/og/cards.ts` lists them: each paired page's, and
  `/_github`'s in each scheme. Each card's frames are drawn once for all its formats. On Parker's machine, the build
  drew the six cards' 24 files in 24 s, one card after another (2026-12-15).
- **The cards' files are a hack** (Search): they go in the build's `.next/static/_cards/` (`CARD_FILES`), served at
  `/_next/static/_cards/`, rather than in `public/` (Parker, 2026-12-15).
- The proxy (`src/proxy.ts`) is Next.js 16's middleware, which it renamed proxy, and the site's only one. It runs on
  the cards' addresses alone (its `matcher`), and sends a request for a card to its file in the format the request's
  `Accept` takes, by a rewrite, so the address stays the card's. It adds `Vary: Accept`, and
  `Cache-Control: public, max-age=0, must-revalidate`, since a card's file changes with each deployment under the same
  name: Vercel would send it anyway, and `next start` would mark the file immutable (Search). A request the cards'
  routes would turn away, a 400, a 404 or a 406, goes on to them, and they turn it away. Under `next dev`, which has
  no build, the proxy lets every request through, and the routes draw the card on request (`src/lib/og/request.ts`),
  over HTTP, as every card was drawn before (Parker is unhappy with fetching the pages over HTTP, below).
- At build, the cards' pages come from the build's own files, which Next.js hands the adapter (`outputs`), rather
  than over HTTP, since no deployment serves them yet (`buildSite` in `buildCards.ts`): each page's HTML, as its
  prerender's `fallback`, and the files under `/_next/static/`, as `staticFiles`. Nothing in the build serves
  next/image's `/_next/image`, so `buildSite` does it as Next.js 16.4.6's optimizer does, with sharp (`optimized`).
  Takumi's fetches name no format in their `Accept`, so a photo keeps its own, a JPEG by mozjpeg's encoder. `/`'s
  card drawn at build was the same to the pixel as one drawn on request from `next start`, and `/contact`'s WebP
  the same in every frame as production's (2026-12-15). On Vercel, `/_next/image` is Vercel's own image service, whose
  portrait in `/`'s card was off by at most 20 of 255. A file the build doesn't have fails it. On Windows, Next.js
  16.4.6 hands a file under `/_next/static/` over at a path with backslashes in it, which `buildSite` mends
  (`urlPathname`).
- The adapter loads the drawing modules with Node.js as they are, as it loads itself. So the modules of `src/lib/og/`
  that it reaches, and what they import of `src/`, import each other by relative paths that end in `.ts`. They use no
  parameter properties, which Node.js's type stripping can't take, and import nothing of Next.js's server, which only
  a request has: `request.ts`, which the routes import, reads the request's headers.
- **The tile transition in a card** is the site's in a window of the pages' viewport (800 × 420 CSS pixels, a grid of
  15 × 8), from the same constants and functions (`tileGrid.ts`), and its borders from the sleight overlay's own
  `drawBorders`: the borders fade in over the page as it stands at the click, which then holds still, as the site
  freezes it, and its tiles turn away onto the counterpart. The site draws the tiles with WebGL2, which a Vercel
  function can't run: headless-gl (`gl` 8.1.6) implements WebGL2, but on Linux it needs an X server and an OpenGL
  driver, Xvfb and Mesa (its README). So they're drawn with `@napi-rs/canvas`, whose Skia takes only affine
  transforms, as the canvas spec's does: a turning tile is drawn as it looks without perspective, squashed across its
  axis by the cosine of the angle it's turned, as Parker suggested over porting the shader to the CPU (2026-11-29).
  The perspective it leaves out moves a corner by at most about half a pixel of a card. `canvaskit-wasm`, Skia's
  WebAssembly build, would draw it. The canvas work comes to under 1 ms a frame.
- The transition is drawn a frame every `TILE_FRAME_MS`, 50 ms, by Parker's decision (2026-11-29): at `FRAME_MS`, a
  tile's 350 ms turn would be two frames. The page beneath is still drawn a frame every `FRAME_MS`, so the faster
  frames cost no more of Takumi's renders. They compress worse than the portal's did: `/`'s WebP went from 0.82 to
  1.99 MB, which Parker accepted, and its GIF from 1.53 to 1.08 MB (2026-11-29). Drawing a card takes as long as it did: alternating the two
  on Parker's `next dev`, `/_github`'s dark WebP took a median of 1,635 ms through the portal and 1,675 ms by the
  tiles.
- Everything an image drawn on request fetches, a still or a card under `next dev`, goes through one HTTP client with
  a cache in the server's memory (`src/lib/og/cachingFetch.ts`: `undici`'s `interceptors.cache` with a
  `MemoryCacheStore`, which follows RFC 9111): the site's own pages and their stylesheets, fonts, and images. An
  instance then doesn't fetch again what it fetched for an earlier image, as far as each response's `Cache-Control`
  lets it: a deployment's `/_next/static` and `/_next/image` files are immutable, and its pages are asked after again
  with `If-None-Match`. Parker asked for a caching client rather than a cache of our own (2026-11-29). The protection
  bypass is added for the site's own origin only (`request.ts`, and `allowUrl` in `pageImage.ts`). At build,
  `buildSite` keeps each file it reads, and each image it resizes, for every card after.
- The pages in it are the real pages, as the site serves them, with no browser: `src/lib/og/pageImage.ts` reads a
  page's HTML from a `Site`, the build's or the deployment's (above), which jsdom parses, and the stylesheets it
  links, and Takumi (`takumi-js`) lays them out and draws them,
  with their fonts. jsdom, which replaced htmlparser2, gives it a standard DOM, and runs the particles' bundle too.
  It patches only what Takumi can't take as served, which its header comment lists: scripts and anything marked with
  `OMIT_ATTRIBUTE` (`markers.ts`), such as the clapboard, are left out; so are comments, since `ultrahtml` 1.7.0's
  parser, which Takumi bundles, drops the text just before one (`natemoo-re/ultrahtml#104`, `kane50613/takumi#2948`),
  and React writes `<!-- -->` between text nodes that
  sit together, which left a content page's tags line only its last tag (2026-12-08); a closed `<details>` keeps only
  its `<summary>`, and a drop-down `<select>` only its selected `<option>`, since Takumi draws every child of both
  (`kane50613/takumi#2958`, `kane50613/takumi#2959`), which drew `/play/blog`'s filter open over its first entry
  (2026-12-08); a `<video>` becomes an image, `<img>`, of its poster (Content), or of an empty SVG of its size without
  one, since Takumi draws no video, and drew its alt text in its place, as a line of its link, which left a still laid out shorter than the page (2026-12-08), and
  the picture is laid out by the rules for both, such as Preflight's `display: block`, where Chrome 158 lays out the
  video, to within a pixel; `:link` becomes `[href]`; an image takes the
  `srcset` candidate a browser would at the density it's drawn at (`candidateFor`), on a card always the smallest,
  which Parker asked for once `/play` had photos (2026-11-29), or of a `srcset` of widths, a photo's drawn across the
  column, the narrowest as wide as the image it's drawn in, which no photo is wider than; and `text-decoration`
  and `border` with `!important` are split into their longhands, since Takumi 2.22.1 drops shorthands that mix value
  types when they're `!important` (`kane50613/takumi#2797`). What only a script draws isn't in the card, but for the
  particle background. It also leaves out the `@font-face` rules whose `unicode-range` covers
  nothing the page can draw (`pruneFontFaces`), for speed rather than for Takumi: next/font gives every page every
  face's slices, 209, of which a page needs about 23, and Takumi took a quarter longer over each frame of `/` and
  `/play` with them all (2026-11-29). What's drawn is the same. The site's CSS is otherwise tree-shaken only as
  Tailwind does it, across the whole site.
<!-- LTeX: rules-=EN_A_VS_AN -->
- The particle background moves in the card, drawn by tsParticles itself (`src/lib/og/particles.ts`): its browser
  bundle runs in a jsdom window with the page's own options (`particleOptions.ts`), drawing into an `@napi-rs/canvas`,
  given each frame's time on the page's clock, and with a seeded `Math.random`, so every deployment draws the same
  particles. `ParticleBackground` server-renders the area the canvas mounts in, marked with `PARTICLES_ATTRIBUTE`, and
  that area carries the size, opacity and gradient, so Takumi measures it and draws each frame in it as an image, placed
  and faded by the page's own CSS. A page with particles holds a frame every `FRAME_MS` rather than one frame, and the first
  page's frames for its return come first, so the loop runs on into frame 0.
  <!-- LTeX: rules#=EN_A_VS_AN -->
- **A card comes in a format the request's `Accept` takes** (`acceptedFormat`, which reads it with `negotiator`), by
  preference: an animated WebP, lossless, at the card's size (`CARD_SIZE`); an animated GIF at that size too, for a
  request that takes no WebP; frame 0 alone, drawn without the rest of the card or the page it goes to, as PNG, or
  else JPEG, for one that takes neither; and a 406 for one that
  takes none of them (`animation.ts`, and `acceptedFormat` in `src/lib/og/formats.ts`, which the proxy and
  `pairCardResponse` share). Each response says `Vary: Accept`, which Vercel's CDN keys its cache on anyway. A still
  page's image (below) comes as PNG or JPEG the same way.
- Parker chose WebP after pasting test links into Discord and iMessage (2026-11-29): both animated the GIF and the
  WebP, only iMessage the APNG, and the WebP looked best. Discordbot sent no `Accept` for the image, and Apple's
  fetchers `*/*` or a list with `image/webp` first, so both get the WebP.
<!-- LTeX: rules-=YOUR_YOU_2 rules-=IT_IS_2 -->
- **Discord animates a preview's image only when its URL's path ends in `.webp`**, whatever its `Content-Type` and
  `og:image:type` say, which is Discord's bug, reported as `discord/discord-api-docs#8756`. The test pages of 2026-11-29 had their image at `anim.webp`, but the
  cards' `opengraph-image.tsx` URLs had no extension, and production's previews came out as a still PNG. Tested on
  2026-11-30 through a Cloudflare quick tunnel: Discordbot fetched the card with no `Accept` and was sent the WebP every
  time; the same bytes animated from a path ending in `.webp` and didn't from one without; lossless WebP at efforts
  0, 2 and 4, and the GIF, all animated from a `.webp` path; and one answered after 3 s still animated. Next.js gives
  a generated image's URL no extension (only the sitemap, `robots` and the manifest get one, in
  `get-metadata-route.js`), and a static `opengraph-image` may only be `.jpg`, `.jpeg`, `.png` or `.gif`. So the cards
  have addresses of their own, a paired page's at `/card/<path>/card.webp`, and `/`'s at `/card/card.webp` (Parker,
  2026-12-09; `cardUrl` in `cards.ts`), which the proxy sends to the card's file, and whose route,
  `src/app/card/[...path]/route.ts`, draws it under `next dev`. Each paired page names its card as its
  image in its metadata, with the card's size, type and alt text (`cardImage` in `pairCard.ts`). It answers a
  query with a 400, as `/og/` does, since each URL names one card. The route replaced each paired page's
  `opengraph-image.tsx`, which declared its one image through `generateImageMetadata`, whose `id` Next.js put in the
  URL, as `/opengraph-image-.../card.webp?...`, a shape the docs don't promise. Under `/play`, it was also a route
  handler that the play layout's `footer` slot matched (Licenses). `scripts/ogTimes.ts` reads each page's `og:image`,
  so it times the cards wherever they are.
  <!-- LTeX: rules#=YOUR_YOU_2 rules#=IT_IS_2 -->
- `animation.ts` keeps each frame raw as it's drawn and hands sharp them all as one image, a frame to a page
  (`pageHeight`), which libvips encodes in process, with libwebp or cgif; nothing runs `ffmpeg` or another process.
  **Memory isn't a cost yet** (Parker, 2026-11-29): a card's frames raw come to tens of megabytes, 39 MB for `/`'s.
  While cards were 1200 × 630 at 20 frames a second, each frame was kept as a PNG instead, which sharp decoded again
  to encode the animation, a round trip that cost about 80 ms of `/`'s card.
- libvips encodes an animation's frames one after another. Encoding each frame with sharp on its own, four at once,
  and stitching the GIF together by hand was faster (9.7 s against 28.6 s for `/`'s full-size GIF card), but it was a
  GIF writer of our own, and bigger (18.7 MB against 13.4 MB). Parker left parallel encoding aside (2026-11-29): it
  gives up the encoders' work across frames, a Vercel function may have few processors to run it on, and at the
  encoders' least effort there's little left to win.
- `sharp` runs a libvips thread per processor this process may run on (`SHARP_THREADS_PER_CPU` in `animation.ts`,
  Parker, 2026-11-29). Its own default is that too, except on glibc-based Linux without jemalloc, where it's one in
  all, to keep glibc's allocator from fragmenting memory, which isn't a cost here yet. The encoders hardly use the
  threads (`animation.ts` gives the measurements), so it's worth little more than a tenth of a second on production.
<!-- LTeX: rules-=HAVE_NO_VB -->
- **Parker is unhappy with fetching the pages over HTTP**, which only what's drawn on request does: the stills, and a
  card under `next dev`. Next.js has no supported way for a route to render another route in its own process, and
  reading the build's prerendered files from disk was ruled out for a route. If the fetch ever breaks, the
  replacement is Next.js's internals, not another workaround. The build reads them through the adapter's `outputs`,
  which is Next.js's interface to them, as the search index does (Search).
  <!-- LTeX: rules#=HAVE_NO_VB -->
- A still is drawn on the first request for it after each deployment, since the pages it shows only exist once the
  deployment serves them, and the scraper that asks first waits while it's drawn (the limit on time, below). Reading
  the request's headers (`requestSite` in `request.ts`) is what makes Next.js render it on request.
  `Vercel-CDN-Cache-Control` keeps each on Vercel's CDN for the rest of the deployment. Preview deployments behind
  Vercel Authentication need the project's Protection Bypass for Automation, whose secret Vercel provides as
  `VERCEL_AUTOMATION_BYPASS_SECRET`, which the fetches send.
<!-- LTeX: rules-=EN_UNPAIRED_QUOTES -->
- `takumi-js` and `@napi-rs/canvas` load native addons, so `next.config.ts` keeps them out of the bundle
  (`serverExternalPackages`); jsdom is on Next.js's own list of such packages. `particles.ts` reads tsParticles' bundle
  from disk rather than importing it, so `outputFileTracingIncludes` puts it in the deployment.
  <!-- LTeX: rules#=EN_UNPAIRED_QUOTES -->
- `@napi-rs/canvas` replaced node-canvas (`canvas`). It ships a prebuilt package for each platform and has no install
  script, where node-canvas's fetched its binary or compiled it against cairo; it draws with Skia, as Chrome does; and
  jsdom 31 backs its own `<canvas>` with it. jsdom has no `OffscreenCanvas`, which tsParticles 4 draws into, so
  `particles.ts` still hands it one.
- Satori was tried first, through `next/og` and on its own. `next/og`'s Satori 0.29 lays out only flex boxes and takes
  no stylesheets, so it needed hand-made copies of the pages. Satori 0.63 renders the real pages, but only at a variable
  font's default instance, which lost Libre Franklin's weights. Takumi applies `font-weight` to a variable font's axis.
- `PAGE_SCALE` sets how big the pages are drawn: each is laid out in a viewport that many times smaller than
  1200 × 630 (`OG_SIZE`), as a screen of that pixel density shows it. Parker tunes it by eye. Both are in
  `src/lib/og/viewport.ts` rather than `pairCard.ts`, which imports Node.js's modules, so that the browser can take
  them too, for the blog's transition (above). `RENDER_DIVISOR` sets
  how many times smaller than 1200 × 630 a card is drawn, in pixels (`CARD_SIZE`): its pages keep that viewport at a
  lower pixel density, and the tile transition's grid with them, so a card looks the same, only less sharp. Parker
  tunes it too. At 2, a card is 600 × 315,
  which Facebook needs "to display link page posts with larger images"; smaller, "the size will be much smaller" (its
  sharing docs). The still pages (`pageStill.ts`) are drawn at 1200 × 630, since they're well under the limits.
- **A card has two limits, and has to meet both** (Parker, 2026-11-29): on its size, and on the time a fetch of it
  takes (`src/lib/og/limits.ts`). They pull against each other: what makes a card smaller can make it slower to draw,
  as an encoder's effort does (`WEBP_EFFORT`, `GIF_EFFORT` in `animation.ts`). `cardResponse` warns in the server's
  console when an image it returns breaks either, and the build warns of a card over the limit on size
  (`checkWeight`). A card drawn at build is fetched in the network's share of the limit on time alone, so that limit
  binds what's drawn on request, the stills; the cards' settings below were chosen while it bound them too.
- **A card may weigh at most 4.4 MB** (`CARD_BYTE_LIMIT`, 4,400,000 bytes): under Vercel's limit on a function's
  response body that isn't streamed, 4.5 MB, which covers the whole body, so 100,000 bytes are left for the rest of
  the response. A card drawn at build is a static file, which isn't a function's response, but it's held to the
  limit all the same. It's under what the scrapers take, by their own docs and code (checked 2026-11-29):
  - X: under 5 MB, and only an animated GIF's first frame
    ([its Cards docs, now only on the Wayback Machine](https://web.archive.org/web/20260204074639/https://developer.x.com/en/docs/x-for-websites/cards/overview/summary-card-with-large-image)).
  - LinkedIn: 5 MB ([its help center](https://www.linkedin.com/help/linkedin/answer/a521928)).
  - Facebook: 8 MB ([its sharing docs](https://developers.facebook.com/docs/sharing/webmasters/images)).
  - Mastodon: 8 MB from 4.6, 2 MB before 4.3, and a GIF becomes a still JPEG (`app/models/preview_card.rb`).
  - Apple Messages: 10 MB for all of a preview's images and other resources (TN3156).
  - Discord: at most 50 MB of data returned for a preview
    ([its link preview docs](https://docs.discord.com/developers/link-previews/overview)).
  - WhatsApp (under 600 KB) and Bluesky (which makes the image a JPEG under 1 MB) don't show a card as it is.
- **A fetch of a card must take under 4 s** (`FETCH_TIME_LIMIT_MS`), from the request to the response's last byte. How
  that's decided, by Parker:
  1. Each place a card is shown waits so long for a fetch of it, and gives up after (`FETCH_TIME_LIMITS_MS`):
     - Discord: "The whole fetch, including measuring your images and video, must finish within 10 seconds"
       ([its link preview docs](https://docs.discord.com/developers/link-previews/overview)).
     <!-- LTeX: rules-=ENGLISH_WORD_REPEAT_BEGINNING_RULE rules-=EN_REPEATEDWORDS -->
     - GitHub's camo, the proxy a README's images come through, which shows `/_github`: about 4 s. GitHub publishes
       no limit, so it was measured (2026-11-29). GitHub's Markdown API (`gh api markdown`) gave camo URLs for links to
       a test server, reached through a Cloudflare quick tunnel, which waited a set time before it answered. Camo
       served one that waited 3.7 s, and answered 504 about 4 s after it was asked for one that waited 3.8 s or longer.
       One that sent its headers and first byte at once and the rest late got the 504 too, so the limit is on the whole
       response, not its first byte. Camo also fetches at most five at once from a host, and the rest wait their turn
       with their clocks running. Others' reports agree: about 4 s (`VMAFx/vmafx#3188`) and 4.5 s
       (`thetahealth/mirobody#117`).
       <!-- LTeX: rules#=ENGLISH_WORD_REPEAT_BEGINNING_RULE rules#=EN_REPEATEDWORDS -->
     - A new place a card is shown adds its limit there.
  2. The lowest of them wins, so a card is shown in every place: camo's 4 s.
  3. The network takes its share of that, so the budget for drawing a card is lower, and lower the bigger the card.
     Parker's budget (2026-11-29) is the limit, less a round trip between a scraper and Vercel, less the card's
     transfer over the link between them, with both assumed (`networkMs`): 4 s − 100 ms − the card's size at
     100 Mbit/s. A 2.93 MB card has 3.67 s to be drawn in.
  4. `cardResponse` warns when the time from the handler's start until the card is encoded, plus that estimate,
     reaches the limit. A cold start, before the handler runs, isn't counted.
- **Production draws a card about 4 times as slowly as Parker's development machine** (Parker, 2026-11-29), so a time
  measured locally is multiplied by 4 (`PRODUCTION_SCALAR` in `scripts/ogTimes.ts`) before it's held against the
  budget; the network's share isn't. Measured 2026-11-29 on `/`'s card as WebP: 36.6–37.2 s on production (`iad1`, each
  drawn for a query string its CDN hadn't seen, less the 0.15 s a cached copy took) against 10.3–10.4 s on `next dev`
  locally, about 3.6 times, which Parker rounded to 4. After the optimizations it was about 2.7 times (`/_github`'s
  WebP, 2.7–3.0 s on production against 1.03 s, 2026-11-30), but **the scalar stays 4**, by Parker's decision: it's
  better to overestimate the headroom a card needs.
- **`/_github` through GitHub's camo on production** (2026-11-30, each request a `_cachebuster` the CDN hadn't seen):
  warm, all six fetches were served, in 3.05–3.50 s, under camo's 4 s. The first two after a deployment got camo's 504,
  since the function was cold (a direct request took 6.9 s to its first byte), and Vercel doesn't keep a render the
  client has given up on, so each retry draws the card again until an instance is warm. Parker found that acceptable,
  but on 2026-12-15 camo's fetches were still timing out. By Sentry's traces, a cold instance drew `/_github`'s card
  in 5 to 6.5 s, before its boot, and sparse traffic left most requests cold. Vercel's CDN, whose cache keys on
  `Accept` and region as well as the URL, and lets a copy rarely asked for go, seldom held the one a README's viewer
  asked for. So the cards are drawn at build (above).
- **A change to the images is measured with `scripts/ogTimes.ts`**, before it and after, against Parker's `next dev`:
  `node scripts/ogTimes.ts`. It times every OpenGraph image in every format it comes in, scales the times to
  production's, and prints a table of each one's size and estimated fetch against the limits (its header gives the
  details). It means something only on Parker's machine, which the scalar was measured on, so it's never made a CI
  task. A card it times is drawn on request, as `next dev` draws one; deployed, a card is a file, which the limit on
  time doesn't bind (above).
- **A card's frame rate and size are at their lower bounds** (Parker, 2026-11-29), so a card can't be made faster by
  drawing fewer or smaller frames:
  - Frame rate: a page's frame every `FRAME_MS`, 150 ms, about 6.7 a second. It's noticeably low, but still fine to
    look at. The tile transition is drawn faster (`TILE_FRAME_MS`, above).
  - Size: half of 1200 × 630 (`RENDER_DIVISOR` 2), 600 × 315, the least Facebook shows as a large preview (above).
- **An image drawn on request is drawn on 1 vCPU with 2 GB of memory, the target** (Parker, 2026-11-29). On Hobby,
  Vercel's functions "will always execute with 2 GB (1 vCPU)," which Hobby can't change; only Pro and Enterprise can
  choose 4 GB / 2 vCPUs ([its docs](https://vercel.com/docs/functions/configuring-functions/memory)). So nothing an
  image does is spread across threads to go faster: there's one processor to run them on. The build draws the cards
  one after another, as a function would.
- **Takumi's prepared renderer doesn't fit the cards.** `Renderer.prepare` (in `@takumi-rs/core` 2.22.1, which
  `takumi-js` doesn't export) fixes a page's markup, CSS, images and `timeMs`, and a render of what it prepares takes
  only `dithering`, `drawDebugBorder`, the output format and a signal (`BackendPreparedRenderOptions`). Every frame a
  card draws more than once changes one of those: a particle frame its image. Drawing a prepared page was no faster
  than `render` anyway (2026-11-29): a frame's time goes to styling, layout and drawing, not to reading the page. It
  would fit if a prepared render took new images.
- **Vercel has no official way to warm the cards after a deployment.** Its CDN cache is per region and keys on
  `Accept` ([its docs](https://vercel.com/docs/caching/cdn-cache)), so a request sent after a deployment, from a job on
  the `deployment.succeeded` webhook or a `vercel.deployment.success` `repository_dispatch`, fills only its own
  region's entry for its own `Accept`. Runtime Cache is regional too. ISR is the one durable cache every region falls
  back on, but it would need a card per format at a URL of its own, rather than one chosen by `Accept`. It would also
  need the deployment's origin from its environment rather than the request, and a card drawn on its first request
  rather than at build. So the build draws every card, a file for each format, which the deployment has from its
  start, and the proxy picks one by `Accept` (above).
- **How a card gets under its size, by Parker's decision:** every scalar here is tuned at 1200 × 630 (`PAGE_SCALE`, the
  holds' timing). Until the limit on time, the pages were always drawn at that size, and whatever made a card smaller
  happened after they were drawn, on the frames or in encoding them. For the limit on time, Parker had cards drawn at
  half that (`RENDER_DIVISOR`, 2026-11-29), in the same viewport, so the scalars still hold. What follows was chosen
  when only the size counted, before the limit on time did too, and while the cards went through the nether portal.
<!-- LTeX: rules-=QUESTION_MARK -->
- **What does it:** a page is drawn a frame every `FRAME_MS`, and every frame drawn is shown, with what moves placed by
  time rather than by counting frames (Parker, 2026-11-29). It replaced drawing a frame every 50 ms and showing only
  every second one in the portal's fades and the portal, which Parker could barely tell from every frame, but whose
  dropped frames were drawn for nothing. **It's the lowest frame rate a page in a card may have**, by Parker's
  decision: noticeably low, but still fine to look at. The card is a lossless WebP, which he put ahead of frame rate,
  and since the limit on time, at libwebp's least effort (`WEBP_EFFORT`), as the GIF is at cgif's (`GIF_EFFORT`). What
  didn't:
  - libvips's lossy GIF settings turned the portal blue, since `interPaletteMaxError` let it reuse a page's palette,
    and left the portal's pixels on the page, since `interFrameMaxError` skips pixels near the last frame's.
  - Smoothing a card down to a smaller size made it bigger, as GIF and as WebP: resampling the text adds colors, which
    both compress badly. Nearest-neighbor halving keeps them whole, which the GIF fallback used until cards were drawn
    at half size.
  - Lossy WebP was bigger than lossless; mixed lossy and lossless frames fit at every frame, but Parker took lossless
    at half rate.
  <!-- LTeX: rules#=QUESTION_MARK -->
<!-- LTeX: rules-=EN_A_VS_AN -->
- A page outside the four pairs, such as a content page under `/play/`, gets a still PNG of itself, as `next/og` makes
  PNGs, or a JPEG for a request that takes no PNG, rather than a card (`src/lib/og/pageStill.ts`). `/og/<path>` serves
  it for any page of the site, a 404 for a path that isn't one, drawn in the scheme its `?mode` asks for, as
  `/_github`'s does, and a 400 for any other query. A page points to it with
  `openGraph: { images: [stillImage(path)] }` in its metadata, as `/play/[...path]`'s `generateMetadata` does for every
  content page without an `opengraphThumbnail` (Content); a new static page does the same. It can't be an `opengraph-image.tsx`: a root one can't know which page
  it's for, and Next.js refuses one under a catch-all segment ("Catch-all must be the last part of the URL"), which
  fails the build and takes the dev server down.
  <!-- LTeX: rules#=EN_A_VS_AN -->

## Sentry's files

- `sentry.server.config.ts` and `sentry.edge.config.ts` stay at the project root, not in `src/` or a config directory.
  That is where Sentry's setup wizard puts them in a project with `src/`: its `instrumentation.ts` template imports
  `../sentry.server.config` and `../sentry.edge.config` when it writes `src/instrumentation.ts`
  (`getInstrumentationHookContent` in `getsentry/sentry-wizard`'s `src/nextjs/templates.ts`). Sentry's
  [manual setup guide](https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/) allows the root too, and
  `regulad/doppelganger`'s web app has the same layout.
- `sentry.dsn.ts` and `sentry.data-collection.ts` sit beside them, as in `regulad/doppelganger`, since both configs and
  `src/instrumentation-client.ts` import them.
- `src/instrumentation.ts` and `src/instrumentation-client.ts` stay in `src/`, next to `src/app/`: Next.js production
  builds don't pick up instrumentation from other folders.
- The browser drops errors the site's own code didn't raise (`src/instrumentation-client.ts`, Parker), as scrapers
  and extensions do, running code of their own, or a copy of the site's, in browsers that aren't quite browsers: one
  thrown from anywhere but a script under `/_next/` (`allowUrls`, which goes by the innermost frame that names a
  file), and one that nothing caught and that has no stack, which `allowUrls` lets through. Code with no file name,
  `<anonymous>`, run from a callback the SDK wraps, such as a timer's, still gets through, since the wrapper's frame is
  the only one that names a file.

## Prose and the `drafting` branch

- The site's prose is Parker's, and an agent doesn't write it (Parker, 2026-12-07): not a page in `content/`, a passage
  of one, or the text the code draws, such as `src/constants.ts`'s. An agent may make an edit to prose that Parker
  spells out, such as a word he names, and may add LTeX+'s magic comments. A photo's alt text, which
  `scripts/altText.ts` writes (The photo-paste extension), is the one exception.
- An agent proofreads a page by the `content-proofreading` skill (`.claude/skills/content-proofreading/`), which covers
  what isn't committed, or the whole file when asked, reports numbered findings, and applies only those Parker picks.
- Parker writes prose on the `drafting` branch, which the main checkout has checked out while he does (Parker,
  2026-12-07). A commit an agent makes on `drafting` that isn't prose, a tooling commit, such as a change to the code,
  the configuration or this file, is cherry-picked onto `master` too, so that `master` has it without the draft. The
  cherry-pick is made in a worktree of `master`, since checking `master` out in the main checkout would take the draft
  out from under him.
- After a cherry-pick, `drafting` is rebuilt onto `master`, so that it's always a strict descendant of `master`:
  `master`'s commits, then the draft's (Parker, 2026-12-07). Its tooling commits, which `master` now has, are dropped,
  and the draft's own commits are cherry-picked, in order, onto a detached worktree of `master`, since the main
  checkout has `drafting` checked out under Parker's uncommitted draft. The draft's commits are those `git cherry master drafting`
  marks `+` that change only the draft: its prose, its photos and the words it adds to the LTeX+ dictionary. A tooling
  commit whose cherry-pick was resolved differently shows `+` too, and is dropped all the same. Then `drafting` is
  moved to the result with `git update-ref`, given its old commit so that a commit of Parker's in between stops it.
  That leaves the main checkout's index and files as they were only when the result's tree is `drafting`'s, so they're
  compared first (`git diff drafting <result>`); if they differ, Parker decides.

## Commits

<!-- LTeX: rules-=EN_UNPAIRED_QUOTES -->
- Conventional commits, `<type>(<scope>): <summary>`, which the conventional-commits hook checks. The types are
  git-conventional-commits' defaults and `ci`, for workflow changes (`git-conventional-commits.yaml`). Scopes are
  free-form, such as `deps`, `eslint`, `pnpm`, or `agents` for this file.
  <!-- LTeX: rules#=EN_UNPAIRED_QUOTES -->
