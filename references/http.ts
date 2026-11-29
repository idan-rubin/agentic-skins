import assert from "node:assert/strict";
import type { TestUser } from "../contract/verify.ts";

export type User = TestUser | null;
export type Dispatch = (user: User, path: string, method?: string, body?: unknown) => Promise<Response>;

export function request(origin: string, path: string, method = "GET", body?: unknown): Request {
  return new Request(new URL(path, origin), {
    method,
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function chatTools(dispatch: Dispatch) {
  function rpc(user: User, method: string, params: object) {
    return dispatch(user, "/mcp", "POST", { jsonrpc: "2.0", id: 1, method, params });
  }
  function call(user: User, name: string, args: object) {
    return rpc(user, "tools/call", { name, arguments: args });
  }
  async function listedTools() {
    const response = await rpc(null, "tools/list", {});
    assert.ok(response.ok);
    const payload = await response.json();
    return payload.result.tools.map((tool: { name: string }) => tool.name) as string[];
  }
  async function result<T>(response: Response): Promise<T> {
    assert.ok(response.ok, `MCP transport returned HTTP ${response.status}`);
    const payload = await response.json();
    assert.ok(!payload.error && !payload.result?.isError, JSON.stringify(payload));
    return payload.result.structuredContent ?? JSON.parse(payload.result.content[0].text);
  }
  return { call, listedTools, result };
}
