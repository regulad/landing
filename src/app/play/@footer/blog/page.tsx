import { drawsPill } from "@/components/ui/contentDetails/contentDetails";
import { PlayFooterLines } from "@/components/ui/footerLine/footerLine";
import { blogFooterLines, valvePulpFooterLines } from "@/constants";
import { blogEntries } from "@/lib/content";

// /play/blog's lines in the play side's footer, after every page's (the play layout's `footer` slot): the notice for
// Valve Pulp while it lists an entry that draws the `deadlock` pill (drawsPill), as BlogBrowser does on whichever of
// its views has it, and the credit for the feed icon beside its heading, which no other page draws (Parker,
// 2026-12-08).
export default async function BlogFooter() {
    const pill = (await blogEntries()).some(drawsPill);
    return <PlayFooterLines lines={[...(pill ? valvePulpFooterLines : []), ...blogFooterLines]} />;
}
