# agentic-skins

Give one conversation or project a view of its own. Reconstruct a trip in chat, then open a map to put two stops in the right order. Log meals as you go, then open a journal to see how your week went.

A *skin* augments the chat app you already use. The conversation, the assistant, and its connected tools stay there. The skin adds a small website for the part of the task that’s easier to see or edit. This repository gives you a TypeScript starter and a skill for building one.

## Two conversations, two views

<p>
  <a href="https://github.com/idan-rubin/hayiti/blob/647da72205cff5351880902281887219cacc7738/docs/screenshots/sample-stops.png"><img src="https://raw.githubusercontent.com/idan-rubin/hayiti/647da72205cff5351880902281887219cacc7738/docs/screenshots/sample-stops.png" width="215" align="top" alt="Hayiti sample itinerary. Seven numbered stops on a Tel Aviv map, with an editable list below."></a>
  <a href="https://github.com/idan-rubin/weightomo/blob/ef47fa3472f5d638783f5883579904842ba15e76/docs/screenshots/journal-populated-fixture.webp"><img src="https://raw.githubusercontent.com/idan-rubin/weightomo/ef47fa3472f5d638783f5883579904842ba15e76/docs/screenshots/journal-populated-fixture.webp" width="215" align="top" alt="weightomo fictional journal. A day of meals, activity and a saved coaching note from ChatGPT."></a>
</p>

- [Hayiti](https://github.com/idan-rubin/hayiti) turns a trip conversation into a daily map. In the sample itinerary above, the numbers on the map match the stops in the list. Reorder the list to correct the route.
- [weightomo](https://github.com/idan-rubin/weightomo) gives a food and activity conversation a journal. The fictional day above brings meals, watch readings and a note from ChatGPT into one view. Browse by date or step back to see a weekly trend.

## How an edit gets back to chat

Say you remember that the museum came **before** the café. You can fix the order on the map and carry on with the conversation.

```mermaid
flowchart TD
    accTitle: Correcting a trip on the map
    accDescr: Chat saves the café first. You move the museum ahead of it on the map. The next chat read returns the museum first.
    C["Chat app"] -->|Save café first| T["Saved trip"]
    T -->|Open route| M["Trip map"]
    M -->|Move museum first| T
    T -->|Read new order| C
```

The map and the assistant use the same saved trip. The host signs you in. A thin backend reads and writes records for that account, through a web API for the site and Model Context Protocol (MCP) tools for the assistant. The journal contains the records you choose to save or import. Your chat history stays in the chat app.

Hayiti and weightomo work with ChatGPT today. Claude Code can follow the same creator skill to build a skin. Access to the two existing private journals from Claude chat still needs end-to-end verification.

## Build a skin

Give your coding agent the [creator skill](skills/create-skin/SKILL.md) and describe one thing you’d like to do in chat and one thing you’d rather do on screen.

> Build me a reading journal. When I finish a book, I want to tell chat the title and one thing I liked. On my phone, I want to browse by month and fix a title. When I ask what I read, use the corrected title.

To try the reading journal locally, run these commands with Node.js 24.12 or later.

```sh
git clone https://github.com/idan-rubin/agentic-skins.git
cd agentic-skins
node scripts/create-skin.ts reading-journal ../reading-journal
cd ../reading-journal
npm ci
npm run check
npm run dev
```

Open the URL printed by the server. You’ll start with an empty journal for a fictional local account. The [starter README](template/README.md) covers connecting a deployed app to ChatGPT and giving it its own private storage.

## What stays the same across skins

Each project chooses its records and its interface. The [shared contract](docs/skin-contract.md) defines how sign-in, saves, corrections and retries behave. The [reference guide](docs/reference-apps.md) shows how Hayiti and weightomo meet that contract with different storage and tools.

From the kit root, run `npm ci`, `npm run check` and `npm run check:references` to test the generator, a freshly generated app and both reference implementations.
