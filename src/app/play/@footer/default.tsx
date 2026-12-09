// The footer slot's content where it matches no page of its own on a load of the document: nothing, as on every play
// page but /play/blog (the play layout's `footer` slot). Without it, Next.js would render a 404 for the page.
export default function NoFooter() {
    return null;
}
