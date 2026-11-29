# __SKIN_NAME__

__SKIN_NAME__ is a companion to your reading conversation in __PROVIDER_NAME__. Ask __PROVIDER_NAME__ to save a book and a thought. Open `/journal` to browse by month or correct an entry. __PROVIDER_NAME__ and the website read and write the same signed-in account’s records.

## Run locally

Use Node.js 24.12 or newer.

```sh
npm ci
npm run check
npm run dev
```

Open [the local journal](http://127.0.0.1:4310). Choose **Open my journal** to enter a fictional local account. Add an entry, sign out, and open it again. Local records persist in `.local/journal.sqlite`. The loopback preview runs the same request handlers and SQL migrations as the hosted app. Its sign-in button simulates the host handoff for one test user on your machine.

## Use it in __PROVIDER_NAME__

[Host the skin](docs/hosting.md), then connect it to your conversation in __PROVIDER_NAME__. The app exposes `get_journal` and `save_entry` at `/mcp`. For example, ask __PROVIDER_NAME__ to save a note about a book, change the note on the website, and ask __PROVIDER_NAME__ to read it back. Entries come from explicit saves. Bringing an older conversation into the journal takes a separate import from that conversation.

The [operator skill](skills/__SKIN_SLUG__/SKILL.md) describes how to read, write and reconcile changes. Run `npm test` to exercise the round trip with two synthetic accounts on each host.

## Adapt the domain

Start with one example of a record and a correction your users will make in chat. The reading example uses a stable ID, calendar date, title and optional note.

| Change | Files |
| --- | --- |
| Record fields, validation and persistence | [Domain](src/domain/entry.ts), [database](src/server/journal.ts), [migrations](drizzle/) |
| Chat tool schemas and behavior | [MCP](src/server/mcp.ts), [operator skill](skills/__SKIN_SLUG__/SKILL.md) |
| Website, copy and editor | [Pages and styles](public/), [browser app](src/web/journal.ts) |
| Who signs people in | [Hosts](src/server/host.ts), [hosting guide](docs/hosting.md) |
| Cross-channel acceptance checks | [Contract adapter](test/contract.test.ts), [host checks](test/hosts.test.ts) and the generated `test/contract/verify.ts` scenario |

Preserve ownership and revision checks when changing the record. The originating chat, site, and any other connected sources can each have a separate permission or session.

## GitHub dependency checks

Dependabot checks npm packages and GitHub Actions weekly. Public GitHub repositories run dependency review on pull requests. For a private repository with GitHub Code Security and the dependency graph enabled, set the Actions variable `ENABLE_DEPENDENCY_REVIEW` to `true` to run the same check.
