// Every play page under /play but /play/blog adds nothing to the footer (the play layout's `footer` slot). A client-side
// navigation leaves a slot as it was when it has no page for the address, so without this one, a navigation from
// /play/blog would keep /play/blog's lines; it's how Next.js's docs close a slot's modal ("Parallel Routes," Next.js
// 16.4.6). It matches every address under /play, so everything under /play is a page: next build's strict route
// matching turns away an address the slot has a page for and `children` hasn't, such as a route handler's, which is
// why the cards and the diagrams are served from outside it (AGENTS.md, "Licenses"). Its parameter has content's name,
// `path` (src/app/play/[...path]/), so the two are the same route: next build turns away two catch-alls at one place
// whose parameters are named differently as ambiguous.
export { default } from "../default";
