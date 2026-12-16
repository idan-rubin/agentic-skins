# The skin contract

A skin gives a conversation and a website access to the same account-owned records. The chat app interprets the request and saves through the skin. The website lets the user inspect and correct what was saved. A new app chooses its own records, units, visual design and storage.

The record round trip below is available in the reference apps. [Conversation continuity](conversation-continuity.md) defines the additional behavior needed to see and continue one native thread from either surface.

## Observable behavior

| When someone… | The skin must… |
| --- | --- |
| Opens the public site | Offer a useful guest entry point. Keep private records behind authenticated reads. An optional device-local draft belongs to the guest until they choose what to do with it. |
| Returns with a valid site session | Open the requested journal without asking for sign-in again. Keep saved account records accessible even if a device draft is unreadable. |
| Asks the chat to save something | Give the chat a named, described way to read and write. A ChatGPT skin exposes MCP tools. A Claude skin documents its artifact database in the operator skill. Use the host's verified identity and one account-owned store for both the chat and the website. Confirm a save from the stored result. |
| Retries after a lost reply | Reuse a stable record ID or source reference. Read back the record and reconcile any edits before deciding whether another write is needed. |
| Adds or corrects a record on the website | Make the change visible on the next chat read. An edit based on stale data or opened under another account must surface a conflict so the client can reread and reconcile. |
| Opens a fresh journal or has a missing measurement | Show a truthful first action or the data actually recorded. Keep unknown values distinct from recorded zeroes and completed logs. |

A chat history import is an explicit operation. The operator skill should say which conversation or source to use, what fields it can support, and what stays unknown. Site sign-in establishes who owns the records.

## Providers

The contract names no chat app. A skin is created for one provider, ChatGPT or Claude, and borrows its hosting, sign-in and storage. The behavior above is the same for both. How it is checked differs, because a ChatGPT skin has request handlers of its own and a Claude skin does not.

## Executable acceptance test

The [shared scenario](../contract/verify.ts) discovers the MCP read and write tools, checks that anonymous web and chat reads return 401 with private cache controls, then exercises two disposable users. Bob opens an empty journal and prepares his first entry. Submitting that edit after switching to Alice must leave both journals empty. Back in Bob’s account, the same edit succeeds and chat reads it back. Alice records an item with the same ID twice through chat. Her website shows one copy. Switching accounts also invalidates a pending edit to an existing record. Alice corrects her item on the website and chat reads the new value. A stale web write returns 409 and both accounts retain their own values. The public response contains neither private value.

Supply a `SkinAdapter` for the new domain. Pass real HTTP requests to the production handlers and supply disposable storage at the host boundary. Translate the domain record into one editable value for comparison. A travel stop's name and a weight journal note's text are both valid projections. Keep the test snapshot intact to exercise the stale-write case.

The [reference adapters](../references/) run exactly this scenario against [Hayiti and weightomo](reference-apps.md). A generated ChatGPT skin receives its own copy. A Claude skin has no handlers to drive: Claude's artifact database is its back end. Its tests cover the record rules, concurrent corrections and the packaged skill, and its round trip is a hosted check. When a shared behavior evolves, update the scenario, run it against the starter and both references, and identify any peer that needs a follow-up.

### Delayed chat retries

If the first chat save succeeds but its reply is lost, a retry can arrive after the user corrects the record on the website. Return a replay function from `createInChat` to test that case. Capture the original arguments before the first call and reuse them unchanged. The adapter checks the expected outcome for its storage model. Hayiti skips an existing source reference, while weightomo and the ChatGPT starter reject a stale revision. The scenario checks that both surfaces still show just the corrected record.

## Check the hosted experience

The executable scenario verifies handlers and storage. On a real installation, open the site signed out, sign in, and revisit the journal with the same session. For a Claude skin, open the artifact page signed in. Save a record through the connected app, open it on the website, edit it, and have chat read it back. On a phone, check the first action, account menu, and a partially populated view. Check the same states in a wide desktop window, where the skin should use the width. Keep public PR screenshots and examples synthetic.
