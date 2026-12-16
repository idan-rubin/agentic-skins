# Reference implementations

[Hayiti](https://github.com/idan-rubin/hayiti) and [weightomo](https://github.com/idan-rubin/weightomo) are the two working apps behind this kit. Both were built for ChatGPT and run on ChatGPT Sites. Both let the website and ChatGPT update the same private records. Each demonstrates a different interface and persistence model.

| | Hayiti | weightomo |
| --- | --- | --- |
| What the user sees | A bilingual daily route map with dated stops, evidence and routes. Guests can keep a draft on their device. | A daily weight journal with meals, Watch readings, feedback and statistics. The guest homepage opens a signed-in journal. |
| What chat operates on | Trips, dated stops, stable source references and routes. [Trip operator skill](https://github.com/idan-rubin/hayiti/blob/a09a5981be35c7df0c271ba30b93ff71fc7c4a02/skills/map-my-trip/SKILL.md) | Daily records, stable meal and feedback IDs, completion status and timestamped activity. [Weight journal operator skill](https://github.com/idan-rubin/weightomo/blob/9c183bfd5679799c2e88eb6c75a0f221530ad7b9/skills/weightomo-journal/SKILL.md) |
| Where changes meet | The web journal API and MCP share an account's R2 object and conditional writes. [Server](https://github.com/idan-rubin/hayiti/blob/a09a5981be35c7df0c271ba30b93ff71fc7c4a02/src/server/journal-api.ts) | The Worker and MCP share the same D1 journal and account revision. [Server](https://github.com/idan-rubin/weightomo/blob/9c183bfd5679799c2e88eb6c75a0f221530ad7b9/src/server/worker.ts) |
| What our adapter checks | Chat creates a stop using a stable reference. A web edit renames it, and `get_day` returns the correction. [Adapter](../references/hayiti.ts) | Chat writes a note using a stable ID. The adapter corrects it through the web API, and `get_journal` returns the correction. [Adapter](../references/weightomo.ts) |
| Additional coverage in the app | Guest draft recovery, trip sharing, account switching and route editing. [Hosted browser suite](https://github.com/idan-rubin/hayiti/blob/a09a5981be35c7df0c271ba30b93ff71fc7c4a02/test/browser/hosted.test.ts) | Conflicting corrections, captured Watch metrics and web/chat round trips. [Journal acceptance test](https://github.com/idan-rubin/weightomo/blob/9c183bfd5679799c2e88eb6c75a0f221530ad7b9/test/journal-contract.test.ts) |

## Conversation support

Both pinned adapters test account-owned records. Neither exercises a native conversation transcript. Hayiti and weightomo share the [same conversation requirement](conversation-continuity.md), with a map selection in one and a journal context in the other. Standalone two-way conversation continuity remains unverified for both.

## Run the references

Run these commands from the repository root with Node 24.12+ and Git.

```sh
node references/checkout.ts
node --test references/references.test.ts
```

The first command fetches the exact public revisions in [references/pins.ts](../references/pins.ts) into an ignored cache. It reuses clean matching checkouts. The tests use the applications' actual web and MCP handlers with fictional identities, in-memory SQLite for weightomo, and Hayiti's disposable R2 test double. They run entirely on your machine after checkout. Live sign-in, chat app connection and device interactions are separate [hosted checks](skin-contract.md#check-the-hosted-experience).

To upgrade a reference, change its pinned revision, update the revision links here, run the shared scenario and review the corresponding app's own tests. State which behavior changed and whether the other skin needs an update. The README shows a copy of each app's screenshot from `docs/assets/`. Replace the copy when the app's interface changes.

## Review queue

A private review queue illustrates a third use case. A reader saves a proposed reply, asks for a shorter version in chat and reviews the revision on a phone. The two surfaces share one record. A reviewer can suggest a change. Only the reader can approve it.

| Event | What the skin shows | What the assistant can verify |
| --- | --- | --- |
| A reader requests a revision | Queued, with the reader’s feedback | A request exists under a stable ID. |
| The reviewer accepts it | In progress | The reviewer recorded a claim against the current revision. |
| A suggestion arrives | Ready for review | The saved suggestion belongs to the current version of the request. |
| The reader changes the source | Review needed | The earlier approval no longer applies. |
| The reader approves the revision | Ready to copy | Delivery remains unconfirmed. |

Test a delayed retry by correcting the draft on the phone and replaying the original chat write. The correction must survive. Test a cancellation while a reviewer has the older draft open. The late result must leave the cancellation intact. An assignment label alone cannot start an agent, and approval alone cannot prove an external action took place.
