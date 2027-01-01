# agentic-skins

**Give one chat project its own screen.**

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/skin-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/skin-light.svg">
    <img src="docs/assets/skin-light.svg" alt="On the left, a chat app conversation about a trip to Lisbon. On the right, a skin shows the same trip as a map with three editable stops. Both use one account-owned store. The chat reaches it through MCP tools and the skin through a web API.">
  </picture>
</p>

A skin is a web app for one thing you do with your AI agent. Ask your agent to reconstruct a trip from receipts and photos. Check the route on a map and correct a stop. The next time you ask about that day, the agent can read your correction.

**Write skins in strict TypeScript and plain CSS only.** The build generates HTML and JavaScript for the browser, so there’s no need to write either by hand.

[See two working skins](#two-skins-in-use) · [Build from the command line](#build-a-skin)

## Try it with a coding agent

Paste this into a coding agent that can read GitHub and run code. Try the reading journal first, or swap in your own example.

> Follow the instructions in skills/create-skin/SKILL.md at https://github.com/idan-rubin/agentic-skins to build me a reading journal for ChatGPT. Use only strict TypeScript and plain CSS for the source. I want to log Dune in chat with the note “40 pages” and correct the title to Dune Messiah on my phone. When I ask “What did I read this week?” I should get one entry for Dune Messiah with the same note. Show me a preview with sample data, run the checks and walk me through connecting the journal.

The ChatGPT starter runs on [ChatGPT Sites](https://learn.chatgpt.com/docs/sites). For Claude, replace “ChatGPT” with “Claude” in the prompt. You’ll need a plan that supports [artifact storage](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them).

The chat and the skin share saved entries. Opening the full conversation and replying from either place is a [goal for the project](docs/conversation-continuity.md).

## Why a skin

It’s easy to tell your agent what you had for lunch. To compare a week of meals, you might prefer a journal. A skin lets you switch between those two ways of working without entering lunch twice.

The kit includes a starter for each [provider](#providers), a [guide for your coding agent](skills/create-skin/SKILL.md) and [checks for the finished app](#the-contract).

| The chat app keeps | The skin adds |
| --- | --- |
| The model and the conversation | One view built for one project |
| Memory, connectors, voice, files | An editor to correct what was saved |
| Working out what you meant | Showing what was actually recorded |
| Your account and sign-in | No accounts of its own. It uses the identity the host verified. |

## Two skins in use

| [Hayiti](https://github.com/idan-rubin/hayiti) | [weightomo](https://github.com/idan-rubin/weightomo) |
| :---: | :---: |
| <img src="docs/assets/hayiti.png" width="264" alt="Hayiti on a phone. A map of Tel Aviv with a numbered route, above a list of the day's stops."> | <img src="docs/assets/weightomo.webp" width="249" alt="weightomo on a phone. One day's logged intake, watch burn and estimated deficit, a note from ChatGPT, and recent meals."> |
| **In chat:** rebuild a trip from photos, receipts and calendar events.<br>**On the skin:** review each day on a map and correct the stops. | **In chat:** log meals and activity.<br>**On the skin:** review daily and weekly trends and correct a meal. |

The screenshots show sample data. Both apps run against the same [executable contract](contract/verify.ts) in this repository’s CI. Their [reference adapters](docs/reference-apps.md) show how each app maps its own record types, storage and tools to that contract.

## Launch your skins together

[skinhub](https://github.com/idan-rubin/skinhub) gives each skin a live tile. The front shows the skin’s logo. The back shows a short update on a solid background.

![Nina’s skinhub with a wide Band tile and two solid tiles showing updates. Restaurants reads “Dumplings after swim? 5 min from the pool.” Today reads “Sign Lucy’s permission slip by 6 pm.”](https://raw.githubusercontent.com/idan-rubin/skinhub/3b8b327a48dd7cc7cf8d0213fdab096240ba8d0d/docs/images/personal.png)

In this fictional example, Nina is picking up her daughter Lucy from swim class. Open **Restaurants** in the [interactive demo](https://idan-rubin.github.io/skinhub/) and choose **Lucy ate it**. The tile changes from a suggestion to a note about what Lucy ate.

For your own launcher, start with public links or host it privately. Keep personal records and private destinations out of a public build.

## The record round trip

The current implementations support this round trip. Say it in chat. See it and fix it on the skin. The chat reads the fix.

```mermaid
%%{init: {"sequence": {"mirrorActors": false}}}%%
sequenceDiagram
    autonumber
    actor You
    participant Chat as Chat app
    participant Back as Skin back end
    participant Site as Skin website

    Note over You,Back: Say it in chat
    You->>Chat: "Log Dune, 40 pages"
    Chat->>Back: get_journal, then save_entry
    Back-->>Chat: saved
    Chat-->>You: "Saved to your journal"

    Note over You,Site: Fix it on the skin
    You->>Site: Change the title to "Dune Messiah"
    Site->>Back: PUT /api/journal
    Back-->>Site: saved

    Note over You,Back: The chat reads the fix
    You->>Chat: "What did I read this week?"
    Chat->>Back: get_journal
    Back-->>Chat: Dune Messiah, 40 pages
    Chat-->>You: "Dune Messiah, 40 pages"
```

The tool and route names are the starter’s. Your skin names its own.

The [review queue example](docs/reference-apps.md#review-queue) shows how the same contract works for a draft that needs a decision before any external action.

## Thin on both sides

Write the page in `src/web/page.ts`, interactions in `src/web/journal.ts`, and styles in `public/styles.css`. The generator copies a small [typed renderer](scripts/element.ts) into each app. The [ChatGPT starter](starters/chatgpt/) serves the generated pages from a Worker. The [Claude starter](starters/claude/) packages a self-contained page and its operator instructions in a ZIP. Both builds have zero runtime dependencies.

| Part | What it does | ChatGPT starter | Claude starter |
| --- | --- | --- | --- |
| Front end | A typed view and editor with a separate stylesheet. | [`public/`](starters/chatgpt/public/), [`src/web/`](starters/chatgpt/src/web/) | [`public/`](starters/claude/public/), [`src/web/`](starters/claude/src/web/) |
| Back end | Lets the chat and the website share one account-owned store. | MCP tools and a web API in [`src/server/`](starters/chatgpt/src/server/) | None of its own. Claude’s artifact database is the store. |
| Operator skill | Tells the chat app how to read, save and reconcile this skin’s records. | [`skills/`](starters/chatgpt/skills/__SKIN_SLUG__/SKILL.md) | [`skills/`](starters/claude/skills/__SKIN_SLUG__/SKILL.md) |
| Tests | Check the skin before it ships. | The shared scenario against the real handlers, in [`test/`](starters/chatgpt/test/contract.test.ts) | The record rules, concurrent corrections and the packaged skill, in [`test/`](starters/claude/test/journal.test.ts) |

Everything else is borrowed. The chat app brings the model and the conversation. The host brings sign-in, verified identity and hosting.

The kit and generated apps run `npm run check:source` as part of `npm run check`. Only build output should contain HTML pages or JavaScript bundles.

## The contract

The [record contract](docs/skin-contract.md) covers the following behavior. Its [executable scenario](contract/verify.ts) uses two test accounts. Continuing a native conversation from both surfaces has its own [acceptance scenario](contract/conversation.ts).

- A guest gets a useful public page. Private reads are refused on the website and in chat.
- What the chat saves shows up on the website.
- A retry with the same ID does not create a second record or undo a later correction.
- A correction on the website is what the chat reads next.
- An edit based on stale data is rejected, so the client can reread and reconcile.
- Accounts stay separate, even when a form opened under one account is submitted under another.

Three implementations run this scenario in CI: the ChatGPT starter, Hayiti and weightomo. The scenario drives request handlers, and a Claude skin has none of its own, so its round trip is [checked by hand](docs/skin-contract.md#check-the-hosted-experience).

## Build a skin

The [create-skin instructions](skills/create-skin/SKILL.md) guide a coding agent through the build. To try the starter yourself, use Git and Node.js 24.12 or later.

```sh
git clone https://github.com/idan-rubin/agentic-skins.git
cd agentic-skins
node scripts/create-skin.ts reading-journal ../reading-journal --provider chatgpt
cd ../reading-journal
npm ci
npm run check
```

Choose a new output directory for each build. The generated journal starts empty and includes an editor, instructions for the agent and tests.

- For ChatGPT, run `npm run dev` and open [the preview](http://127.0.0.1:4310) with its fictional account. To use the journal in chat, follow the [Sites setup](starters/chatgpt/README.md#host-on-chatgpt-sites).
- For Claude, use `--provider claude` in the generation command above. After the checks, [upload the skill](starters/claude/README.md#use-it-in-claude) from `dist/reading-journal.zip` and ask Claude to open your reading journal.

## In this repository

```mermaid
flowchart LR
    skill["Creator skill"] -- "guides your coding agent" --> skin
    starter["Starter"] -- "copied, then adapted" --> skin
    contract["Shared contract"] -- "verifies" --> skin["Your skin,<br/>in its own repository"]
    contract -- "verifies" --> refs["Hayiti and weightomo,<br/>at pinned revisions"]
```

- [Creator skill](skills/create-skin/SKILL.md) guides an agent through generating, adapting and verifying a new skin. The operator skill it puts in each skin explains how the chat app should work with that domain’s data.
- [Starters](starters/) hold one starting point for each provider. The ChatGPT starter includes the public home, signed-in journal, web API, MCP endpoint and per-user storage. The Claude starter is one artifact page and the skill that publishes it. Both are one column on a phone and put the controls beside the records in a wide window. Adapt the record model and interface to the domain.
- [Shared contract](docs/skin-contract.md) defines the behavior users can rely on across skins, including account isolation, corrections and retries.
- [Reference adapters](docs/reference-apps.md) run that contract against pinned revisions of Hayiti and weightomo.

### Verify the kit

```sh
npm ci
npm run check
npm run check:references
```

The first check type-checks the kit, exercises the generator and builds and tests a freshly generated project for each provider. The reference check fetches pinned revisions of the two public repositories and exercises their handlers with synthetic accounts and disposable storage. When a shared behavior changes, run all three implementations and record which applications need an update.

## Providers

A provider is the chat app a skin works with. You choose it when you create the skin, and each one has its own starter. A skin borrows hosting, sign-in and storage from its provider. That is what keeps it thin. Neither starter ever sees a password or calls a model.

| | ChatGPT | Claude |
| --- | --- | --- |
| Where the skin runs | [ChatGPT Sites](https://learn.chatgpt.com/docs/sites) | A Claude artifact |
| Who signs people in | Sites, with the visitor’s ChatGPT account | Claude, with the viewer’s Claude account |
| Where records live | A database Sites provides | A database the artifact provides |
| How the chat reaches them | The skin’s MCP tools | Claude reads and writes the artifact’s database |
| Who can use one copy | Anyone who signs in gets a private journal | You, and contributors inside your organization. Anyone else publishes their own copy. |
| How it is checked | The shared contract in CI. Hayiti and weightomo run on Sites. | Its own tests in CI. The chat side was run against a live artifact: a save, a correction and a refused stale write. |

To add a provider, add its starter under [`starters/`](starters/). The generator offers every starter it finds there.

## License

agentic-skins is licensed under [MIT](LICENSE). See [security reporting](SECURITY.md).
