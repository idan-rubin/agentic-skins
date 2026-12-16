import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSiteWorker } from "./.upstream/weightomo/src/server/worker.ts";
import type { Days } from "./.upstream/weightomo/src/domain/model.ts";
import { database } from "./.upstream/weightomo/test/helpers/journal-database.ts";
import type { SkinAdapter } from "../contract/verify.ts";
import { chatTools, request, type Dispatch } from "./http.ts";

interface Snapshot {
  days: Days;
  revision: number;
  journalId: string;
}

export function weightomo(): SkinAdapter<Snapshot> {
  const origin = "https://reference.example.chatgpt.site";
  const date = "2024-04-18";
  const range = { from: date, to: date };
  const api = "/api/journal";
  const read = api + "?" + new URLSearchParams(range);
  const readTool = "get_journal";
  const writeTool = "update_journal_day";
  const home = readFileSync(new URL("./.upstream/weightomo/public/home.html", import.meta.url), "utf8");
  const worker = createSiteWorker({ "/home.html": ["text/html", home] });
  const env = { DB: database() };
  const dispatch: Dispatch = (user, path, method, body) => {
    const req = request(origin, path, method, body);
    if (user !== null) {
      req.headers.set("oai-authenticated-user-id", user);
      req.headers.set("oai-authenticated-user-email", user + "@example.invalid");
    }
    return worker.fetch(req, env);
  };
  const chat = chatTools(dispatch);
  const notes = (text: string) => [{ id: "note-1", theme: "Journal", time: "", text }];
  const texts = (snapshot: Snapshot) => snapshot.days[date]?.notes?.map(note => note.text) ?? [];
  return {
    publicPage: () => dispatch(null, "/"),
    guestRead: channel => channel === "web" ? dispatch(null, read) : chat.call(null, readTool, range),
    listedTools: chat.listedTools,
    readTool,
    writeTool,
    async createInChat(user, text) {
      const before = await chat.result<Snapshot>(await chat.call(user, readTool, range));
      const args = { revision: before.revision, journalId: before.journalId, date, patch: { notes: notes(text) } };
      await chat.result(await chat.call(user, writeTool, args));
      return async () => {
        const response = await chat.call(user, writeTool, args);
        assert.ok(response.ok);
        const { result } = await response.json();
        assert.equal(result.isError, true);
        assert.match(result.content[0].text, /journal changed/i);
      };
    },
    async readInChat(user) {
      return texts(await chat.result<Snapshot>(await chat.call(user, readTool, range)));
    },
    async readOnWeb(user) {
      const response = await dispatch(user, read);
      assert.ok(response.ok);
      return response.json() as Promise<Snapshot>;
    },
    recordTexts: texts,
    editOnWeb(user, snapshot, text) {
      return dispatch(user, api, "PUT", {
        revision: snapshot.revision, journalId: snapshot.journalId, date,
        day: { ...snapshot.days[date], notes: notes(text) },
      });
    },
  };
}
