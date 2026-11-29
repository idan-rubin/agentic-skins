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

### Corrections

The three fields always hold the latest saved value. Use them for every lookup, date filter and summary.

Each correction also leaves a marker on the same document: a field named `edit_<field>_<uuid>` that holds the corrected value. A null marker has been replaced. Markers keep both sides when the page and chat correct one field at the same moment. If a field has two or more non-null markers with different values, show those values and ask which to keep before treating one as final.

A correction that changes the note to “42 pages” is this update:

```json
{ "note": "42 pages", "edit_note_7b2e94d0-1c3a-4f58-9a67-2d8c5e1f4a90": "42 pages" }
```

## Read, save and correct

1. Read the collection before writing. If the read fails, say the journal could not be read.
2. For a new entry, choose a stable ID and keep it through retries. If the date or intended book is ambiguous, resolve it from the conversation or ask.
3. For a correction, select the existing entry and reuse its ID. If several entries match, ask which one the user means.
4. Correct an existing entry with one field update pinned to the document version you read. For each field you change, set the field to the agreed value, set every non-null marker you saw for that field to null, and add a marker with a fresh UUID that holds the same value. Leave every other field as it is. Reuse the marker's name on retry. If the write is refused, reread and reconcile.
5. After a successful write, read the entry and verify its contents before confirming the save. If a reply is lost, reread before retrying. A matching entry or your marker means the write landed. If your marker is null, a later edit replaced it. Report the current value before deciding whether another change is needed.
6. For summaries, read the entries and describe what the journal actually contains. Bring prior conversation history into the journal only when the user requests that transfer.
