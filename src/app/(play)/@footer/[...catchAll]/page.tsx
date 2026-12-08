// Every play page but /blog adds nothing to the footer (the play layout's `footer` slot). A client-side navigation
// leaves a slot as it was when it has no page for the address, so without this one, a navigation from /blog would keep
// /blog's lines; it's how Next.js's docs close a slot's modal ("Parallel Routes," Next.js 16.4.6).
export default function NoFooter() {
    return null;
}
