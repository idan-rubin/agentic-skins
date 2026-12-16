---
name: "__SKIN_SLUG__"
description: Use the __SKIN_NAME__ companion app to record reading, correct a previously saved entry, or recall the user's reading notes for a date range.
---

# Operate __SKIN_NAME__

Use the connected __SKIN_NAME__ app in the tracking conversation. The website and the app tools share one account journal. When asked for the web view, use the verified installation's `/journal` link.

1. Read the relevant dates with `get_journal`. Supply `from` and `to` as inclusive local dates in `YYYY-MM-DD` format, up to 366 days per call. If the tools are unavailable or access fails, say the journal could not be read.
2. For a new entry, choose a stable ID and keep it through retries. Pass the book title and the user's note to `save_entry`; use an empty note if none was given. Send the user's date with the entry and supply `journalId` and `revision` from the read. If the date or intended book is ambiguous, resolve it from the conversation or ask.
3. For a correction, select the existing entry, reuse its ID, and preserve every field outside the requested change. If several entries match, ask which one the user means.
4. After a successful write, read the affected date and verify the ID and contents before confirming the save. If a reply is lost or a write conflicts, reread before retrying. A matching record means the write already landed. Preserve intervening web edits and clarify conflicting changes. Stop a pending write if the returned journal identity changes.
5. For summaries, read the requested range and describe what the journal actually contains. Bring prior conversation history into the journal only when the user requests that transfer.

An entry can move to another date while a save is in flight. If the first save lost its reply and the original date now looks empty, look up the same ID across the plausible dates. If you find a later correction, keep it. If you cannot tell what happened, ask before rewriting. Never pair the original payload with a fresh revision just to make a retry succeed.
