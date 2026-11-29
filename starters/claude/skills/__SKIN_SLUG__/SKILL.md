---
name: "__SKIN_SLUG__"
description: Use the __SKIN_NAME__ journal to record reading, correct a previously saved entry, or recall the user's reading notes for a date range.
---

# Operate __SKIN_NAME__

__SKIN_NAME__ is an artifact page with a private database. The page and this conversation read and write the same entries. When asked for the journal, give the user the page's link.

## Find or publish the page

Look among the user's artifacts for one titled "__SKIN_NAME__". If there is none, publish `journal.html` from this skill's folder as an artifact and declare the `db` and `user` capabilities. The page is private to the user until they share it. If artifacts or their database are unavailable in this conversation, say the journal could not be opened.

## Entries

Each entry is one document in the collection `data/users/me/journal/entries` of the artifact's database. `me` is the signed-in user, so each person has their own journal. The document ID is the entry's stable ID. Use lowercase letters, digits and hyphens.

```json
{ "date": "2026-01-18", "title": "Dune", "note": "40 pages" }
```

`date` is the user's local date in `YYYY-MM-DD` format. `title` has 1 to 200 characters. `note` has up to 2,000 characters. Use an empty note if none was given.

### Read corrections

The three fields above hold the base entry. Both the page and chat save corrections as extra fields on the same document, so two writers can both keep their changes. Read these fields on every lookup, including date filtering and summaries.

For each of `title`, `date`, and `note`, collect the non-null `edit_<field>_<uuid>` objects. Each has a `base` (the original stored field when read) and a `value` (the user's correction).

- With no active corrections, use the stored field.
- Otherwise collect their distinct `value`s. Include the stored field as another choice if any correction's `base` differs from the stored field.
- A single choice is the effective value. For example, a stored note of “40 pages” with a correction from “40 pages” to “42 pages” now reads “42 pages”. Different fields merge independently. If a field has several choices, show them and ask which to keep before treating one as final.

## Read, save and correct

1. Read the collection before writing. If the read fails, say the journal could not be read.
2. For a new entry, choose a stable ID and keep it through retries. If the date or intended book is ambiguous, resolve it from the conversation or ask.
3. For a correction, select the existing entry, reuse its ID, and preserve every field outside the requested change. If several entries match, ask which one the user means.
4. Correct an existing entry with one field update pinned to the document version you read. For each field you change, set the active correction keys you saw for that field to null, then add a fresh `edit_<field>_<uuid>` key containing the original stored field as `base` and the agreed `value`. For example, changing the base note “40 pages” to “42 pages” adds `{"base":"40 pages","value":"42 pages"}` under the fresh note key. Keep the three base fields and unrelated metadata intact. Reuse the correction key on retry. If the write is refused, reread and reconcile.
5. After a successful write, read the entry and verify its contents before confirming the save. If a reply is lost, reread before retrying. A matching entry or an existing correction key means the write landed. A null correction key means a later edit replaced it. Report the current value before deciding whether another change is needed.
6. For summaries, read the entries and describe what the journal actually contains. Bring prior conversation history into the journal only when the user requests that transfer.
