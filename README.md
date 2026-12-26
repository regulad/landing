This is a [Next.js](https://nextjs.org/) project bootstrapped
with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and
load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions
are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use
the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme)
from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Pinned versions

TypeScript is pinned to an exact version, as it doesn't follow Semantic Versioning: its minor releases can make
breaking changes, and it declined to adopt SemVer in
[`microsoft/TypeScript#14116`](https://github.com/microsoft/TypeScript/issues/14116).

The tsParticles packages are pinned exactly too: `@tsparticles/react` requires `@tsparticles/engine` at its own exact
version, so the three move together.

`@zumer/snapdom` is pinned exactly: its versions look like SemVer, but it doesn't say it follows SemVer, and its
releases remove public options within a major, as 3.3.6 dropped `layoutZoom` (its CHANGELOG, checked 2026-11-27).

`@next/mdx` is pinned exactly, at `next`'s version, which it's released with.

`react-transition-progress` is pinned exactly at 0.0.4, its latest release (2024-06): a 0.0.x version can break with
any release. `framer-motion`, its peer, says it adheres to Semantic Versioning (its CHANGELOG, checked 2026-11-28).

`@mdx-js/loader` and `@mdx-js/react` follow patch releases only (`~`): MDX doesn't say it follows SemVer (its
contributing guide only says releases bump a "patch, minor, or major," checked 2026-11-28), so a minor release could
break, but a patch is taken as safe.

`takumi-js`, which draws the OpenGraph cards, is pinned exactly: it doesn't say it follows SemVer, and it releases every
few days (checked 2026-11-29). `sharp`'s `^0.35.5` takes patches only, being a 0.x range.

`jsdom`, which parses the cards' pages and in which tsParticles draws their particle background, is pinned exactly: it
doesn't say it follows SemVer (its README and release notes, checked 2026-11-29). `@napi-rs/canvas`, which tsParticles
draws into there, is pinned exactly too: neither its README nor its CHANGELOG says it follows SemVer (checked
2026-11-29). `@types/jsdom` is pinned exactly: DefinitelyTyped aligns only a package's major and minor versions with
the library's, and its patches are its own (its README, "How do Definitely Typed package versions relate to versions of
the corresponding library?"). Its latest, 30.0.0, describes jsdom 30; there's none for 31 yet.

`negotiator`, which picks a card's format from a request's `Accept`, is pinned exactly: its README doesn't say it
follows SemVer (checked 2026-11-29). `@types/negotiator` is pinned exactly too, for DefinitelyTyped's reason above. Its
latest, 0.6.5, describes negotiator 0.6, but the constructor and `mediaTypes` the cards use are the same in 1.1.0.

<!-- LTeX: rules-=MASS_AGREEMENT -->
`undici`, whose HTTP cache the OpenGraph images fetch through, is pinned exactly, at the version jsdom already brought
in: its README doesn't say it follows SemVer (checked 2026-11-29).
<!-- LTeX: rules#=MASS_AGREEMENT -->

## LLM usage

<!--AI_USAGE_DISCLOSED-->
Anthropic's Claude Code using the models Claude Opus 5.5, Claude Opus 5.6, and Claude Sonnet 5.6 was used to accelerate
the iteration of this project's code, not its prose: as [AGENTS.md](AGENTS.md) says, the site's prose is Parker's, apart
from the few exceptions it lists.

## License

Free software, under the GNU Affero General Public License, version 3 or (at your option) any later version
([`LICENSE.md`](LICENSE.md)). The content and code blocks the site shows have their own licenses, which its footer
states.
