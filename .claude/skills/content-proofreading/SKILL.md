---
name: content-proofreading
description: Proofread a page of the play side's prose (content/*.mdx) for flow, correctness, readability and brevity. By default it covers only what isn't committed yet, and skips sections that still have a TODO; with `all`, it covers the whole file. Use it whenever Parker asks to proofread, review, check, sweep or "do a pass" over a post, page, draft or new section, even without naming this skill.
argument-hint: "[file] [all]"
---

# Content proofreading

Proofread one page in `content/`, report numbered findings, and change nothing until Parker picks. The site's prose is
his (AGENTS.md, "Prose and the `drafting` branch"), so a finding may offer wording, but only the wording he picks goes
into the file.

## Which file

The one the arguments name. Without one, it's the content file open in the editor, or else the one `git status` shows
changed. If several are, ask which.

The pass reads the file on disk. If the editor holds unsaved changes to it, as `getOpenEditors` shows, say so in the
report.

## What's in scope

By default, only what isn't committed. `git diff HEAD` takes staged and unstaged changes together:

```sh
git diff HEAD -U1 -- <file>
git diff HEAD -U0 --word-diff -- <file>
```

The first shows the lines that changed, and the second what changed inside a paragraph, which is one long line. The
word diff doesn't show a removed blank line, so read both. An untracked file is uncommitted all through.

- Report on text that was added or changed. Read the whole page for context, but leave committed text alone unless the
  new text makes it wrong, repetitive or inconsistent.
- A deletion is in scope for what it breaks: a blank line MDX needed, a footnote's definition that is still referenced,
  a heading that a link points at.

With `all` among the arguments, or when Parker asks for it, everything in the file is in scope.

Either way, **leave out every section that has a `TODO` outside a code block**, since he's still writing it. A section
runs from a heading to the next heading of any level, so a `TODO` takes out its own section, not its parent's or its
subsections'. The text before the first heading is a section too. A `#` line inside a code fence isn't a heading.

If nothing is left in scope, say so, mention `all`, and stop.

## What to look for

Work out who the page is for from its introduction. Pitch the pass a level above the smallest nitpick, at what a reader
would notice, stumble on or be misled by: his deadlines are short.

- **Flow:** the order of ideas, what's used before it's introduced, what's said twice, whether each section leads to the
  next, and whether each qualifier in a sentence sits by what it qualifies. For example, from `dl30rock`:

  > **A:** The observers in a custom game see the match live, while the SteamTV replay is perpetually 30 seconds behind
  > it, for purposes of anti-streamsniping as of publishing time.
  >
  > **B:** The observers in a custom game see the match live, but the SteamTV replay includes a delay for purposes of
  > anti-streamsniping, which is 30 seconds as of publishing time.

  A tacks the purpose and the date onto the end, so `as of publishing time` seems to date the purpose rather than the
  30 seconds. B says that there's a delay and what it's for, and then gives its length, with the date beside it.

  Consider the entire page, not only what's in scope, when judging where a concept is introduced and how it's referred
  to afterward.
- **Correctness:** grammar, American spelling and facts. Check a fact against its source rather than from memory: the
  documentation, the code of the project it describes (Parker's are in `D:\repositories`) or a measurement. Check that
  each link resolves and says what the text says it does. Give the source with the finding, since a correction that's
  wrong costs him more than a miss, and say what you couldn't check.
- **Readability:** sentences that take a second read, and terms that drift.
- **Brevity and focus:** what the page can do without.

Keep his voice: first person and informal, with its asides and jokes. Offer the smallest change that fixes the problem,
not a rewrite in your own style. Keep a term of the trade, even one LanguageTool doesn't know.

Also run these, and report what falls in scope:

- LTeX+, from the repository's root:

  ```sh
  ltex-cli-plus --client-configuration="$HOME/.config/ltex-plus/settings.json" --initialization-options="$HOME/.config/ltex-plus/initialization-options.json" <file>
  ```

  A clean run isn't proof it read everything. It skips prose, without saying so, after a `<figure>` whose Mermaid fence
  follows the tag with no blank line, if the diagram has blank lines in it.
- Footnotes: each reference has a definition, and each definition a reference.
- Figures: a blank line before each `<figcaption>`, without which the page can fail to hydrate.
- If `pnpm dev` is already running, load the page. A page that fails to compile or hydrate comes before any finding
  about its prose.

Don't raise what he has declined before: look up earlier passes over the page in Basic Memory's
`areas/landing-history/`.

## Report

Open with one line naming who the suggested wording is written for. Then say briefly what was covered, what was skipped
for a `TODO`, and that nothing was edited. Then give the findings, numbered straight through so that he can answer with
numbers, under these headings, leaving out the empty ones:

1. Fix before publishing: what would break the page or embarrass him.
2. Other correctness.
3. Flow and focus.
4. Wording.

Each finding has a short bold title, a link to its line, the problem in a sentence or two, and the replacement text in
a quote block. Small word fixes share one number and one table, with the line, the current text and the fix. End by
asking which numbers to apply.

## Applying his picks

- Apply only the numbers he picks, with his changes to them, and nothing else you noticed on the way.
- `not 3` means that he declines it: don't raise it again, and record what he declines in the pass's history note.
- Don't write to the file while the editor holds unsaved changes to it, since his next save can overwrite the edit. Ask
  him to save first, and check afterward that the edit is still there.
- Run the checks again.
- If the page says which models did what, as an AI disclosure does, and that's no longer true, tell him. Don't edit it
  unasked.
- Leave it uncommitted unless he asks for a commit.
