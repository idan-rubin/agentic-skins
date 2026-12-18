# __SKIN_NAME__

__SKIN_NAME__ is a companion to your reading conversation in ChatGPT. Ask ChatGPT to save a book and a thought. Open `/journal` to browse by month or correct an entry. ChatGPT and the website read and write the same signed-in account’s records.

## Run locally

**Write only strict TypeScript and plain CSS.** Edit the page in `src/web/page.ts`, interactions in `src/web/journal.ts` and styles in `public/styles.css`. The build generates HTML and JavaScript in `dist/`. Keep those files out of Git. `npm run check:source` flags handwritten HTML and JavaScript files.

Use Node.js 24.12 or newer.

```sh
npm ci
npm run check
npm run dev
```

Open [the local journal](http://127.0.0.1:4310). Choose **Open my journal** to enter a fictional local account. Add an entry, sign out, and open it again. Local records persist in `.local/journal.sqlite`. The loopback preview runs the same request handlers and SQL migrations as the hosted app. Its sign-in button simulates the host handoff for one test user on your machine.

## Use it in ChatGPT

Deploy the Worker, then connect this installation’s app to your conversation in ChatGPT. The app exposes `get_journal` and `save_entry` at `/mcp`. For example, ask ChatGPT to save a note about a book, change the note on the website, and ask ChatGPT to read it back. Entries come from explicit saves. Bringing an older conversation into the journal takes a separate import from that conversation.

The [operator skill](skills/__SKIN_SLUG__/SKILL.md) describes how to read, write and reconcile changes. Run `npm test` to exercise the round trip with two synthetic accounts.

## Host on ChatGPT Sites

Create or select your own Sites installation. Set the host-issued project ID in that installation’s `.openai/hosting.json`, bind D1 as `DB`, and enable the `mcp` capability.

```json
{
  "project_id": "<your site project ID>",
  "d1": "DB",
  "capabilities": ["mcp"]
}
```

Run `npm ci` and `npm run check`. Publish the built Worker at `dist/server/index.js` with the host manifest and the schema-only migrations under `drizzle/`. Keep the site’s verified identity gateway in front of the Worker. That gateway handles sign-in and strips client-supplied identity headers. Give each installation its own storage. A public site audience lets guests reach the introduction while the app protects the journal and its data.

On the deployed site, open the homepage signed out, follow the sign-in link and save a note. Open the homepage again in the same session and confirm it returns to the journal. Read that note from the connected app, correct it there, and reload the website. Test a second account with its own entries.

## Adapt the domain

Start with one example of a record and a correction your users will make in chat. The reading example uses a stable ID, calendar date, title and optional note.

| Change | Files |
| --- | --- |
| Record fields, validation and persistence | [Domain](src/domain/entry.ts), [database](src/server/journal.ts), [migrations](drizzle/) |
| Chat tool schemas and behavior | [MCP](src/server/mcp.ts), [operator skill](skills/__SKIN_SLUG__/SKILL.md) |
| Website, copy and editor | [Page components](src/web/page.ts), [browser app](src/web/journal.ts), [styles](public/styles.css) |
| Cross-channel acceptance checks | [Contract adapter](test/contract.test.ts) and the generated `test/contract/verify.ts` scenario |

The build renders both pages and bundles the journal module. The introduction works with scripts disabled.

The pages fit the window. On a phone they are one column. From 60rem wide the journal puts its title and controls beside the entries, the entries flow into as many columns as fit, and the homepage sets its heading beside its invitation. Those rules are the last block of [the stylesheet](public/styles.css). Keep both sizes working as you add views.

Preserve ownership and revision checks when changing the record. The originating chat, site, and any other connected sources can each have a separate permission or session.

## GitHub dependency checks

Dependabot checks npm packages and GitHub Actions weekly. Public GitHub repositories run dependency review on pull requests. For a private repository with GitHub Code Security and the dependency graph enabled, set the Actions variable `ENABLE_DEPENDENCY_REVIEW` to `true` to run the same check.
