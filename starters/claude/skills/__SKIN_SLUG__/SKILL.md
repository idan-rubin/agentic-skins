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

Read each base field together with its live `edit_<field>_<uuid>` markers. Ignore null markers and malformed marker names or values. Each value and base must satisfy that field’s entry rules. A chat marker is a string saved alongside the base field. A page marker is an object such as `{"base":"40 pages","value":"42 pages"}`. The page saves the base value it saw so a simultaneous chat edit survives.

- With only chat markers, use the base field. If two chat markers have different values, include the base field and those values as choices.
- With any page markers, use their distinct `value`s. Also include the base field if any marker’s `base` differs from it or a chat marker is live. Include live chat marker values too.
- One distinct choice is the effective field value. If several remain, show the choices and ask which to keep. For a date range, include the entry once if any date choice falls in range. Flag the unresolved date before counting it or summarizing it as final.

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
6. Use the effective fields above for every lookup and summary. Bring prior conversation history into the journal only when the user requests that transfer.
