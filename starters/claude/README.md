# __SKIN_NAME__

__SKIN_NAME__ is a companion to your reading conversation in Claude. Ask Claude to save a book and a thought. Open the journal page to browse by month or correct an entry. Claude and the page read and write the same signed-in person’s records.

## How it runs

Claude hosts the journal as a single artifact. Claude signs the viewer in and gives the page a database, so there is no server to deploy and no sign-in to build. Claude reads and writes that database from the conversation, and the page shows each change as it lands.

## Build and check

**Write only strict TypeScript and plain CSS.** Edit the page in `src/web/page.ts`, interactions in `src/web/journal.ts` and styles in `public/styles.css`. The build generates HTML and JavaScript in `dist/`. Keep those files out of Git. `npm run check:source` flags handwritten HTML and JavaScript files.

Use Node.js 24.12 or newer.

```sh
npm ci
npm run check
```

The full check validates source files, runs the TypeScript compiler and tests, then builds the uploadable skill at `dist/__SKIN_SLUG__.zip`. An unpacked copy is in `dist/__SKIN_SLUG__/`. The build combines the TypeScript page, browser code and CSS into a self-contained `journal.html` for Claude. `SKILL.md` tells Claude how to publish it and how to read, save and correct entries.

## Use it in Claude

In Claude, open Customize > Skills and upload `dist/__SKIN_SLUG__.zip`. Enable the skill and ask Claude to open your reading journal. Claude publishes the page the first time and gives you its link. For example, ask Claude to save a note about a book, change the note on the page, and ask Claude to read it back. Entries come from explicit saves. Bringing an older conversation into the journal takes a separate import from that conversation.

The page is private to you until you share it. Each person keeps their own journal under their own account. Inside a Team or Enterprise organization, people you share the page with as contributors each get a private journal on it. People outside your organization who open a public link have read-only access and can publish their own copy.

## Adapt the domain

Start with one example of a record and a correction your users will make in chat. The reading example uses a stable ID, calendar date, title and optional note.

| Change | Files |
| --- | --- |
| Record fields and validation | [Record](src/domain/entry.ts), [page corrections](src/domain/corrections.ts) |
| What Claude reads and writes | [Operator skill](skills/__SKIN_SLUG__/SKILL.md) |
| Page, copy and editor | [Page](src/web/page.ts), [styles](public/styles.css), [browser app](src/web/journal.ts) |
| Checks | [Journal and build](test/journal.test.ts), [editor](test/editor.test.ts) |

The page fits the window. In a narrow panel or on a phone it is one column. From 60rem wide it puts the title and controls beside the entries, and the entries flow into as many columns as fit. Those rules are the last block of the page’s styles. Keep both sizes working as you add views.

Keep the record’s shape the same in the domain file and in the operator skill. A test reads the skill’s example entry and fails if the page would not accept it.

## What the tests cover

The tests check the record rules, the month view, concurrent corrections, the unavailable state and the packaged skill. They cannot run the round trip through Claude. To check that by hand, save an entry in chat, see it on the page, correct it on the page, and have Claude read it back.

The browser saves each corrected field with the value it was based on. This keeps a chat update that arrives during a page save. Both the journal and the operator skill read the base record together with its corrections. Edits to different fields combine. When one field has conflicting values, open “Review conflicting edits” and choose which to keep. Chat writes are pinned to the document version Claude read.

## GitHub dependency checks

Dependabot checks npm packages and GitHub Actions weekly. Public GitHub repositories run dependency review on pull requests. For a private repository with GitHub Code Security and the dependency graph enabled, set the Actions variable `ENABLE_DEPENDENCY_REVIEW` to `true` to run the same check.
