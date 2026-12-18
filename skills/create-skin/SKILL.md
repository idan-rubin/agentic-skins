---
name: create-skin
description: Create a TypeScript companion app from agentic-skins when a user wants ChatGPT or Claude and a companion page to read and edit the same private records. Use for generating a new repository, adapting the starter to a domain, or checking a change against Hayiti and weightomo.
---

# Create a companion app for a chat

Start with one exchange in the user's words. For a plant-care app, log watering the basil in chat, correct its date on the website, then ask the chat when the basil was last watered. Use the user's equivalent exchange as the first acceptance test. If they want to continue talking inside the skin, identify the original provider thread and the view the agent should know about. Read the [conversation continuity contract](../../docs/conversation-continuity.md). Verify which surfaces can read earlier turns and send the next one before selecting an integration or promising the feature. A saved record confirms a record write only.

## Source files

Use strict TypeScript (`.ts`) for page structure, behavior, tests and build scripts. Use plain CSS (`.css`) for styles. Do not author HTML, JavaScript, JSX or TSX files. The build generates the browser files in `dist/`. Keep that directory out of Git.

## Generate the repository

1. Locate the kit checkout. From this skill directory, the repository root is `../..`. If you have only this document, check out [agentic-skins](https://github.com/idan-rubin/agentic-skins) first. Read the [shared contract](../../docs/skin-contract.md) for what each channel must guarantee.
2. From the kit root, run `node scripts/create-skin.ts <slug> [destination] --provider <chatgpt|claude>`. The provider is the chat app the skin works with, and each has its own starter. Ask the user which one they use if they have not said. Use a lowercase, hyphenated name and a new directory. For example, `node scripts/create-skin.ts reading-log ../reading-log --provider claude` produces an independent project for Claude.
3. Work in the generated project. If the user supplied an existing GitHub repository, clone it separately, generate in a sibling directory, and apply the generated project on a feature branch. Preserve existing files and review overlapping paths. If the user requested a new remote, initialize Git in the output and publish to their chosen owner and visibility.

## Adapt the two surfaces together

Define the smallest useful record, its stable ID, units and relevant dates. In a ChatGPT skin, update the domain types, validation, schema migration, MCP tool descriptions, web form and views together. Keep the verified owner, bounded reads and revision checks intact. In a Claude skin, update the domain types, the entry described in the operator skill, and the page together. Keep each person's entries under their own `data/users/me` path. Assign a new ID to a new record and reuse its ID on retry or correction.

Write the operating instructions in `skills/<slug>/SKILL.md` in the child repository. Give the agent the actual tool names, or the collection and fields it writes, and a worked correction. Have it read the current record, save the change and confirm it with another read. An import from a previous conversation needs an explicit source and user-approved scope.

If a correction can move a record out of the current view, describe how to find it again by its stable ID. For example, a record moved from Friday to Saturday disappears from a Friday search. Check the current record before retrying a save or preparing a reminder. An empty view alone cannot establish that a write failed. Include the [delayed retry check](../../docs/skin-contract.md#delayed-chat-retries) in the ChatGPT adapter.

Use both [reference apps](../../docs/reference-apps.md) when choosing a design. [Hayiti](https://github.com/idan-rubin/hayiti) combines saved trips with device-local guest drafts. [weightomo](https://github.com/idan-rubin/weightomo) opens a private journal and distinguishes missing readings from measured zero. Choose the account and first-entry experience that fits the new domain. Keep personal records out of source and screenshots.

Build the page in `src/web/page.ts` with the typed element helper. Add interactions in `src/web/journal.ts` and styles in `public/styles.css`. Run `npm run check:source` in the generated project to catch unsupported source files.

Keep the page responsive as you reshape it. The starter is one column on a phone. From 60rem wide it puts the title and controls beside the records, and the records flow into as many columns as fit. Put new views and navigation in that side column, and give a wide window something to do with its width. A phone column centered on a desktop screen is unfinished.

## Verify and deliver

- In the generated app, run `npm ci` and `npm run check`. Exercise the first exchange with a synthetic account through the chat side and the web interface. Reopen the site in the same session and check that the correction persists. Check that a second account sees its own records. Inspect the signed-out, first-entry and populated states at phone width and in a wide desktop window.
- When changing the kit or its shared contract, run `npm run check` and `npm run check:references` from the kit root. Record which of the two reference apps is affected and why.
- A PR delivers code for review. For a requested ChatGPT deployment, bind a fresh Sites identity and D1 database to the generated app, apply its migrations, and enable MCP. Connect the published app in ChatGPT and repeat the exchange against the live website under the same account. For a Claude skin, upload the built `dist/<slug>.zip` in Claude's skill settings, have Claude publish the page, and repeat the exchange against the live page. Report the PR, live URL and checks actually completed.
