import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleRequest } from "./.upstream/hayiti/src/server/app.ts";
import { cleanTrip, type Trip } from "./.upstream/hayiti/src/domain/core.ts";
import { MemoryBucket } from "./.upstream/hayiti/test/memory-bucket.ts";
import type { SkinAdapter } from "../contract/verify.ts";
import { chatTools, request, type Dispatch } from "./http.ts";

interface Snapshot {
  trips: Trip[];
  rev: string;
  journalId: string;
  schemaVersion: number;
}

export function hayiti(): SkinAdapter<Snapshot> {
  const origin = "https://reference.example";
  const env = { BUCKET: new MemoryBucket(), PUBLISHER_ORIGIN: origin };
  const html = readFileSync(new URL("./.upstream/hayiti/public/journal.html", import.meta.url), "utf8");
  const dispatch: Dispatch = (user, path, method, body) =>
    handleRequest(request(origin, path, method, body), env, user, async asset =>
      new URL(asset.url).pathname === "/journal.html"
        ? new Response(html, { headers: { "Content-Type": "text/html" } })
        : new Response(null, { status: 404 }));
  const chat = chatTools(dispatch);
  const tripId = "test-trip";
  const stopId = "test-stop";
  const date = "2024-04-18";
  const tripDetails = { title: "Synthetic trip", start: date, end: date };
  const stop = (name: string) => ({ id: stopId, name, date, sources: ["manual"], refs: ["test-ref"] });
  const readTool = "get_day";
  const writeTool = "add_trip_stops";

  return {
    async publicPage() {
      const redirect = await dispatch(null, "/");
      assert.equal(redirect.status, 302);
      const location = new URL(redirect.headers.get("location") ?? "", origin);
      assert.equal(location.origin, origin);
      return dispatch(null, location.pathname + location.search);
    },
    guestRead: channel => channel === "web"
      ? dispatch(null, "/api/journal") : chat.call(null, readTool, { tripId, date }),
    listedTools: chat.listedTools,
    readTool,
    writeTool,
    async createInChat(user, text) {
      const args = { tripId, ...tripDetails, stops: [stop(text)] };
      const write = async () => { await chat.result(await chat.call(user, writeTool, args)); };
      await write();
      return write;
    },
    async readInChat(user) {
      const day = await chat.result<{ stops: { name: string }[] }>(
        await chat.call(user, readTool, { tripId, date }));
      return day.stops.map(stop => stop.name);
    },
    async readOnWeb(user) {
      const response = await dispatch(user, "/api/journal");
      assert.ok(response.ok);
      return response.json() as Promise<Snapshot>;
    },
    recordTexts: snapshot => snapshot.trips.flatMap(trip => trip.stops.map(stop => stop.name)),
    editOnWeb(user, snapshot, text) {
      const trips = structuredClone(snapshot.trips);
      if (trips.length === 0) {
        trips.push(cleanTrip({ id: tripId, ...tripDetails, stops: [stop(text)] }));
      } else {
        const savedStop = trips.find(trip => trip.id === tripId)?.stops.find(item => item.id === stopId);
        assert.ok(savedStop, "The chat-created stop must be editable on the web");
        savedStop.name = text;
      }
      return dispatch(user, "/api/journal", "POST", { ...snapshot, trips });
    },
  };
}
