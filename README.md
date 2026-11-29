# gpt-skins

Build a companion app for ChatGPT. Each generated repository gives the conversation and a private website access to the same saved records. A user can log something in chat, correct it on the website, and ask ChatGPT to read back the correction.

## Reference apps

| App | What the user does | Source |
| --- | --- | --- |
| Hayiti | Reconstruct a trip in chat, review the stops on a daily map, and correct the itinerary. Guests can also keep a draft on their device. | [idan-rubin/hayiti](https://github.com/idan-rubin/hayiti) |
| weightomo | Log meals and activity in chat, review daily and weekly trends, and correct a meal in a signed-in journal. | [idan-rubin/weightomo](https://github.com/idan-rubin/weightomo) |

Both apps run against the same [executable contract](contract/verify.ts) in this repository’s CI. Their [reference adapters](docs/reference-apps.md) show how each app maps its own record types, storage and tools to that contract.

## Create an app

Give your coding agent the [create-skin skill](skills/create-skin/SKILL.md) and one real exchange you want the app to support. For example, “Let me log a reading session in ChatGPT, correct the book title on my phone, and ask chat what I read this week.”

To try the starter yourself, use Node.js 24.12 or later and run these commands from a checkout of this repository:

```sh
node scripts/create-skin.ts reading-journal ../reading-journal
cd ../reading-journal
npm ci
npm run check
npm run dev
```

Open the local URL printed by the development server. The generated reading journal starts empty and includes a working web editor, MCP tools, a database migration, its own operator skill, and the contract tests. Its README covers local development and binding the app to a new ChatGPT Site. The output directory must be new. To give it its own Git history, run `git init` in that directory before committing it to the destination repository.

## How the pieces fit

- [Creator skill](skills/create-skin/SKILL.md) guides an agent through generating, adapting and verifying a new app. The operator skill it puts in each app explains how ChatGPT should work with that domain’s data.
- [TypeScript starter](template/) includes the public home, signed-in journal, web API, MCP endpoint and per-user storage. Adapt the record model and interface to the domain.
- [Shared contract](docs/skin-contract.md) defines the behavior users can rely on across apps, including account isolation, corrections and retries.

## Verify the kit

```sh
npm ci
npm run check
npm run check:references
```

The first check type-checks the kit, exercises the generator and builds and tests a freshly generated project. The reference check fetches pinned revisions of the two public repositories and exercises their handlers with synthetic accounts and disposable storage. When a shared behavior changes, run all three implementations and record which applications need an update.
