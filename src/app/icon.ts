import { SITE_ICON } from "@/lib/siteIcon";

// The site's icon, which src/lib/siteIcon.ts describes. Chrome 80, Firefox 41 and Safari 26 draw an
// SVG icon.

export const contentType = "image/svg+xml";

export default function Icon(): Response {
    // A generated icon's response goes out as it is, so it names its own type.
    return new Response(SITE_ICON, { headers: { "Content-Type": contentType } });
}
