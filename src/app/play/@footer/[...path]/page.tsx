import { drawsPill } from "@/components/ui/contentDetails/contentDetails";
import { PlayFooterLines } from "@/components/ui/footerLine/footerLine";
import { valvePulpFooterLines } from "@/constants";
import { loadContent, resolveContentPath } from "@/lib/content";

// The lines a play page under /play but /play/blog adds to the footer (the play layout's `footer` slot): the notice for
// Valve Pulp on a content page that draws the `deadlock` pill in it (drawsPill), and nothing on any other, such as
// /play/connect or /play/search, which aren't content pages. A client-side navigation leaves a slot as it was when it
// has no page for the address, so without this one, a navigation from /play/blog would keep /play/blog's lines; it's
// how Next.js's docs close a slot's modal ("Parallel Routes," Next.js 16.4.6). It matches every address under /play,
// so everything under /play is a page: next build's strict route matching turns away an address the slot has a page
// for and `children` hasn't, such as a route handler's, which is why the cards and the diagrams are served from outside
// it (AGENTS.md, "Licenses"). Its parameter has content's name, `path` (src/app/play/[...path]/), so the two are the
// same route: next build turns away two catch-alls at one place whose parameters are named differently as ambiguous.

type Props = Readonly<{ params: Promise<{ path: string[] }> }>;

export default async function ContentFooter({ params }: Props) {
    const path = await resolveContentPath((await params).path);
    if (path === undefined || !drawsPill((await loadContent(path)).metadata)) return null;
    return <PlayFooterLines lines={valvePulpFooterLines} />;
}
