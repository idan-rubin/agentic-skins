import assert from "node:assert/strict";
import type { TestUser } from "./verify.ts";

export type ConversationSurface = "native" | "skin";
export interface ConversationTurn {
  role: "user" | "assistant";
  text: string;
}

export interface ConversationHistory {
  /** The provider thread represented by the opened surface. */
  threadId: string;
  turns: readonly ConversationTurn[];
}

/**
 * Run against disposable accounts with a provider-supported conversation bridge.
 * Read the turns visible after reopening the named surface. Preserve their original
 * text and order, excluding host controls and internal tool messages. A null read
 * or denied send means the host refused access; unexpected errors should throw.
 */
export interface ConversationAdapter {
  createNativeThread(user: TestUser): Promise<string>;
  reopen(user: TestUser, surface: ConversationSurface, threadId: string): Promise<ConversationHistory | null>;
  /** Wait for the assistant's reply. Reusing a request ID retries the same send. */
  send(user: TestUser, surface: ConversationSurface, threadId: string, requestId: string, text: string): Promise<"accepted" | "denied">;
}

export async function verifyConversation(app: ConversationAdapter): Promise<void> {
  const thread = await app.createNativeThread("alice");
  const otherThread = await app.createNativeThread("alice");
  const bobThread = await app.createNativeThread("bob");
  assert.notEqual(otherThread, thread, "Two conversations in the same account have distinct identities");
  const expected: ConversationTurn[] = [];

  async function reopen(surface: ConversationSurface): Promise<readonly ConversationTurn[]> {
    const history = await app.reopen("alice", surface, thread);
    assert.ok(history, `The owner can reopen the conversation in ${surface}`);
    assert.equal(history.threadId, thread, `${surface} opens the original provider thread`);
    return history.turns;
  }

  async function exchange(surface: ConversationSurface, requestId: string, text: string) {
    assert.equal(await app.send("alice", surface, thread, requestId, text), "accepted");
    const turns = await reopen(surface);
    assert.equal(turns.length, expected.length + 2, "A completed exchange adds one user turn and one reply");
    const question = { role: "user" as const, text };
    assert.deepEqual(turns.slice(0, -1), [...expected, question], "Earlier turns and the user's original words survive");
    const reply = turns.at(-1)!;
    assert.equal(reply.role, "assistant", "The provider reply keeps its speaker");
    assert.ok(reply.text.trim(), "The assistant produces a visible reply");
    expected.push(question, { role: "assistant", text: reply.text });
  }

  // Capture real reply text from the surface that produced it. Model output may vary.
  await exchange("native", "native-first", "I have two books for the train. Help me choose.");
  assert.deepEqual(await reopen("skin"), expected, "The skin opens with the original native exchange");
  const question = "The first book fits in my pocket. Which would you take?";
  await exchange("skin", "skin-follow-up", question);
  assert.deepEqual(await reopen("native"), expected, "The native conversation contains the skin exchange");
  assert.equal(await app.send("alice", "skin", thread, "skin-follow-up", question), "accepted");
  assert.deepEqual(await reopen("skin"), expected, "Retrying a skin send preserves a single exchange");
  await exchange("native", "native-follow-up", "What did we just decide?");
  assert.deepEqual(await reopen("skin"), expected, "The skin reopens with the native follow-up in order");

  for (const surface of ["native", "skin"] as const) {
    assert.deepEqual((await app.reopen("alice", surface, otherThread))?.turns, [], "The other conversation stays separate");
    assert.deepEqual((await app.reopen("bob", surface, bobThread))?.turns, [], "Bob's conversation stays separate");
    assert.equal(await app.reopen("bob", surface, thread), null, "Bob cannot open Alice's conversation");
    assert.equal(await app.send("bob", surface, thread, "wrong-owner", "This must stay out."), "denied");
    assert.deepEqual(await reopen(surface), expected, "An unauthorized send leaves the conversation intact");
  }
}
