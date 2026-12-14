import type { Metadata } from "next";
import { Cousine, Inter, Libre_Franklin, Noto_Sans_JP, Tinos } from "next/font/google";
import localFont from "next/font/local";
import { GoogleAnalytics } from "@next/third-parties/google"
import "./globals.css";
import { clsx } from "clsx";
import { TileTransitionProvider } from "@/components/ui/tileTransition/tileTransition";
import { authorName, blogName, siteDescription, tabTitle } from "@/constants";
import { FEED_PATH, FEED_TYPE } from "@/lib/content";
import { enabled as reporting } from "../../sentry.dsn";

// The landing property's Google Analytics tag: NEXT_PUBLIC_GA_TAG, which regulad/homelab's
// tofu/vercel sets from tofu/ga4, read at build time, or the same tag by default. Only Vercel's
// production deployments load it, as only they report to Sentry (sentry.dsn.ts), so that next dev,
// local builds and preview deployments send it nothing (Parker, 2026-12-14).
const GA_TAG = process.env.NEXT_PUBLIC_GA_TAG || "G-Y3206D9PHB";

const inter = Inter({ subsets: ["latin"] });

const libre_franklin = Libre_Franklin({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-libre_franklin',
})

// Open faces metric-compatible with IE9's defaults, Times New Roman and Courier New, for /play's
// classic.css and the theme's serif and mono families (globals.css). Declared here, beside the
// site's other faces, so every page preloads them and nothing falls back to the device's fonts
// (AGENTS.md, "Goals").
const tinos = Tinos({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-tinos" });
const cousine = Cousine({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-cousine" });

// A face for U+FF20 FULLWIDTH COMMERCIAL AT, which BogusEmail draws in place of an address's "@" and
// none of the faces above has, for the theme's fullwidth family (globals.css). Google Fonts serves
// Noto Sans JP's fullwidth forms in numbered unicode-range slices, not in a named subset, so
// next/font can't preload them: it hosts every slice, and the browser fetches only the one holding
// U+FF20, when a page draws it.
const notoSansJp = Noto_Sans_JP({ preload: false, variable: "--font-noto_sans_jp" });

// Valve Pulp, Valve's face for Deadlock, for a `deadlock` tag's pill (ContentTags) and the footer of a page that draws
// one, which names it in it (`valvePulpFooterLines`, src/constants.ts). It's the one weight Valve has published, Bold,
// which the face's own `font-weight` says, so a lighter request takes it as it is rather than making it bolder. It's
// https://cdn.deadlock.wiki/ValvePulp-Bold.woff2, as deadlock.wiki's Help:Font links it, unchanged: SHA-256
// ac23344ed4bd3ca0d9f0bae984d19fb140e969170ce79b95c45fdbbe87dfcdf0, and the SHA-1 the wiki's file page gives,
// 7a8ec4ea574a7c56ed25c9601bae1b3efd67f156 (2026-12-08). Its own license metadata reads: "Copyright 2025 Valve Corp.
// All Rights Reserved. Like other Valve game content, you may use this font to create Fan Art, as described in the
// Steam Subscriber Agreement." (AGENTS.md, "Licenses").
const valvePulp = localFont({ src: "./fonts/ValvePulp-Bold.woff2", weight: "700", variable: "--font-valve_pulp" });

export const metadata: Metadata = {
  title: {
    template: tabTitle("%s"),
    default: authorName,
  },
  description: siteDescription,
  // The blog's feed (src/app/rss.xml/route.ts), which a feed reader given any of the site's pages finds by this link,
  // under the feed's own title. No page sets `alternates` of its own, which would replace it.
  alternates: { types: { [FEED_TYPE]: [{ url: FEED_PATH, title: tabTitle(blogName) }] } },
  // Tells Dark Reader, and darkening extensions like it, that the site has a dark mode of its own (AGENTS.md,
  // "Dark mode"). It checks only that the tag is there; the content is there because Next.js leaves out a <meta>
  // whose content is empty.
  other: { "darkreader-lock": "true" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={clsx(libre_franklin.variable, tinos.variable, cousine.variable, notoSansJp.variable, valvePulp.variable)}>
      <body className={clsx(inter.className, libre_franklin.className)}>
        <TileTransitionProvider>
          {children}
        </TileTransitionProvider>
      </body>
      {reporting && <GoogleAnalytics gaId={GA_TAG} />}
    </html>
  );
}
