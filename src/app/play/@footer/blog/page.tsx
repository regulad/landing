import { FooterLine } from "@/components/ui/footerLine/footerLine";
import { blogFooterLines } from "@/constants";

// /play/blog's lines in the play side's footer, after every page's (the play layout's `footer` slot): the credit for the feed
// icon beside its heading, which no other page draws (Parker, 2026-12-08). Left out of the search index, as the rest
// of the footer is.
export default function BlogFooter() {
    return blogFooterLines.map((line, index) => (
        <p key={index} data-pagefind-ignore>
            <FooterLine segments={line} fLinks />
        </p>
    ));
}
