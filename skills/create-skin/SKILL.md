---
name: create-skin
description: Create a TypeScript companion app from agentic-skins when a user wants a chat app such as ChatGPT or Claude and a website to read and edit the same private records. Use for generating a new repository, adapting the starter to a domain, or checking a change against Hayiti and weightomo.
---

# Create a companion app for a chat

Start with one exchange in the user's words. For a plant-care app, log watering the basil in chat, correct its date on the website, then ask the chat when the basil was last watered. Use the user's equivalent exchange as the first acceptance test.

## Generate the repository

1. Locate the kit checkout. From this skill directory, the repository root is `../..`. If you have only this document, check out [agentic-skins](https://github.com/idan-rubin/agentic-skins) first. Read the [shared contract](../../docs/skin-contract.md) for what each channel must guarantee.
2. From the kit root, run `node scripts/create-skin.ts <slug> [destination] --provider <chatgpt|claude>`. Use a lowercase, hyphenated name and a new directory. The provider is the chat app the skin works with. It sets the name in the skin's pages and documents and picks the host that signs people in. Ask the user which one they want if they have not said. For example, `node scripts/create-skin.ts reading-log ../reading-log --provider claude` produces an independent project for Claude.
3. Work in the generated project. If the user supplied an existing GitHub repository, clone it separately, generate in a sibling directory, and apply the generated project on a feature branch. Preserve existing files and review overlapping paths. If the user requested a new remote, initialize Git in the output and publish to their chosen owner and visibility.

## Adapt the two surfaces together

Define the smallest useful record, its stable ID, units and relevant dates. Update the domain types, validation, schema migration, MCP tool descriptions, web form and views together. Keep the verified owner, bounded reads and revision checks intact. Leave the [host](../../template/src/server/host.ts) as the only code that knows how people are identified. Assign a new ID to a new record and reuse its ID on retry or correction.

Write the operating instructions in `skills/<slug>/SKILL.md` in the child repository. Give the agent the actual tool names and a worked correction. Have it read the current record, save the change and confirm it with another read. An import from a previous conversation needs an explicit source and user-approved scope.

Use both [reference apps](../../docs/reference-apps.md) when choosing a design. [Hayiti](https://github.com/idan-rubin/hayiti) combines saved trips with device-local guest drafts. [weightomo](https://github.com/idan-rubin/weightomo) opens a private journal and distinguishes missing readings from measured zero. Choose the account and first-entry experience that fits the new domain. Keep personal records out of source and screenshots.

## Verify and deliver

- In the generated app, run `npm ci` and `npm run check`. Exercise the first exchange with a synthetic account through the MCP tools and the web interface. Reopen the site in the same session and check that the correction persists. Check that a second account sees its own records. Inspect the signed-out and first-entry states at phone width.
- When changing the kit or its shared contract, run `npm run check` and `npm run check:references` from the kit root. Record which of the two reference apps is affected and why.
- A PR delivers code for review. For a requested deployment, follow the generated `docs/hosting.md` for the skin's host. Give the app its own sign-in and a fresh database, apply its migrations, and connect it in the user's chat app. Repeat the exchange against the live website under the same account. Report the PR, live URL and checks actually completed.
