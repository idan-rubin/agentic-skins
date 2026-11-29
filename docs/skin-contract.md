# The skin contract

A skin gives a conversation and a website access to the same account-owned records. The chat app interprets the request and calls the skin's tools. The website lets the user inspect and correct what was saved. A new app chooses its own records, units, visual design and storage.

## Observable behavior

| When someone… | The skin must… |
| --- | --- |
| Opens the public site | Offer a useful guest entry point. Keep private records behind authenticated reads. An optional device-local draft belongs to the guest until they choose what to do with it. |
| Returns with a valid site session | Open the requested journal without asking for sign-in again. Keep saved account records accessible even if a device draft is unreadable. |
| Asks the chat to save something | Expose named, schema-described MCP tools. Use the host's verified identity and one account-owned store for both the tool and the website. Confirm a save from the server result. |
| Retries after a lost reply | Reuse a stable record ID or source reference. Read back the record and reconcile any edits before deciding whether another write is needed. |
| Corrects a record on the website | Make the change visible on the next chat read. An edit based on stale data must surface a conflict so the client can reread and reconcile. |
| Opens a fresh journal or has a missing measurement | Show a truthful first action or the data actually recorded. Keep unknown values distinct from recorded zeroes and completed logs. |

A chat history import is an explicit operation. The operator skill should say which conversation or source to use, what fields it can support, and what stays unknown. Site sign-in establishes who owns the records.

## Providers and hosts

The contract names no chat app. A skin is created for one provider, such as ChatGPT or Claude, which sets its wording and picks its host. The host is the only part of a skin that knows how people are identified. Whatever the host, it gives the website and the chat the same account for the same person, treats everyone else as a guest, and sends sign-in back to a page on the skin's own site.

## Executable acceptance test

The [shared scenario](../contract/verify.ts) discovers the MCP read and write tools, checks that anonymous web and chat reads return 401 with private cache controls, then exercises two disposable users. Alice records the same item twice through chat. The website shows one copy. Bob can reuse the ID in his own account. Submitting Alice’s pending edit after switching to Bob must fail. Alice corrects her item on the website and chat reads the new value. A stale web write returns 409 and both accounts retain their own values. The public response contains neither private value.

Supply a `SkinAdapter` for the new domain. Pass real HTTP requests to the production handlers and supply disposable storage at the host boundary. Translate the domain record into one editable value for comparison. A travel stop's name and a weight journal note's text are both valid projections. Keep the test snapshot intact to exercise the stale-write case.

The [reference adapters](../references/) run exactly this scenario against [Hayiti and weightomo](reference-apps.md). The generated project receives its own copy and runs it once for each host it ships. When a shared behavior evolves, update the scenario, run it against the starter and both references, and identify any peer that needs a follow-up.

## Check the hosted experience

The executable scenario verifies handlers and storage. On a real installation, open the site signed out, sign in, and revisit the journal with the same session. Save a record through the connected app, open it on the website, edit it, and have chat read it back. On a phone, check the first action, account menu, and a partially populated view. Keep public PR screenshots and examples synthetic.
