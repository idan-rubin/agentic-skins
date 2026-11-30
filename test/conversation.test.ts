import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyConversation, type ConversationAdapter, type ConversationTurn } from "../contract/conversation.ts";
import type { TestUser } from "../contract/verify.ts";

function fixture(): ConversationAdapter {
  const threads = new Map<string, { owner: TestUser; turns: ConversationTurn[]; requests: Set<string> }>();
  return {
    async createNativeThread(owner) {
      const id = `thread-${threads.size + 1}`;
      threads.set(id, { owner, turns: [], requests: new Set() });
      return id;
    },
    async reopen(user, _surface, threadId) {
      const thread = threads.get(threadId);
      if (!thread || thread.owner !== user) return null;
      return { threadId, turns: structuredClone(thread.turns) };
    },
    async send(user, _surface, id, requestId, text) {
      const thread = threads.get(id);
      if (!thread || thread.owner !== user) return "denied";
      if (!thread.requests.has(requestId)) {
        thread.turns.push({ role: "user", text }, { role: "assistant", text: `Reply to “${text}”` });
        thread.requests.add(requestId);
      }
      return "accepted";
    },
  };
}

test("the optional scenario accepts a conversation continued in both directions", async () => {
  await verifyConversation(fixture());
});

test("a skin cannot substitute a separate thread with a copy of the history", async () => {
  const app = fixture();
  await assert.rejects(verifyConversation({
    ...app,
    async reopen(user, surface, id) {
      const original = await app.reopen(user, surface, id);
      return surface === "skin" && original ? { ...original, threadId: "standalone" } : original;
    },
  }), /opens the original provider thread/);
});

test("a summary cannot stand in for original messages", async () => {
  const app = fixture();
  await assert.rejects(verifyConversation({
    ...app,
    async reopen(user, surface, id) {
      const original = await app.reopen(user, surface, id);
      if (surface !== "skin" || !original?.turns.length) return original;
      return { ...original, turns: [{ role: "assistant", text: "You talked about a book." }] };
    },
  }), /opens with the original native exchange/);
});

test("a skin-only follow-up fails even if it initially imported the original exchange", async () => {
  const app = fixture();
  await assert.rejects(verifyConversation({
    ...app,
    async reopen(user, surface, id) {
      const original = await app.reopen(user, surface, id);
      if (surface !== "native" || !original) return original;
      return { ...original, turns: original.turns.slice(0, 2) };
    },
  }), /native conversation contains the skin exchange/);
});

test("duplicating a message or its reply after a retry fails the scenario", async () => {
  const app = fixture();
  let attempt = 0;
  await assert.rejects(verifyConversation({
    ...app,
    send: (user, surface, id, requestId, text) => app.send(user, surface, id, requestId + ++attempt, text),
  }), /preserves a single exchange/);
});

test("returning the owner's history to another account fails the scenario", async () => {
  const app = fixture();
  await assert.rejects(verifyConversation({
    ...app,
    async reopen(user, surface, id) {
      return await app.reopen(user, surface, id) ?? await app.reopen("alice", surface, id);
    },
  }), /cannot open Alice's conversation/);
});
