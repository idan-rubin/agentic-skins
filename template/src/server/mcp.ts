import { entryLimits, isObject, journalDatePattern } from "../domain/entry.ts";
import { JournalError, json, privateHeaders, readJson } from "./http.ts";
import type { Journal } from "./journal.ts";

const version = "2026-07-28";
const serverInfo = { name: "__SKIN_SLUG__", version: "1.0.0" };
const capabilities = { tools: {} };
const date = {
  type: "string",
  format: "date",
  pattern: journalDatePattern.source,
};
const text = { type: "string" };

function object(properties: Record<string, object>) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const tools = [
  {
    name: "get_journal",
    description:
      "Read the signed-in user's entries for an inclusive date range of up to 366 days. Returns journalId, revision and entries.",
    inputSchema: object({ from: date, to: date }),
    annotations: { readOnlyHint: true },
  },
  {
    name: "save_entry",
    description:
      "Create or correct a reading entry. Read the range first, pass its journalId and revision, and keep the same entry id when correcting or retrying. On a conflict reread and reconcile.",
    inputSchema: object({
      journalId: { ...text, minLength: 1 },
      revision: { type: "integer", minimum: 0 },
      entry: object({
        id: {
          ...text,
          minLength: 1,
          maxLength: entryLimits.id,
          pattern: "^[a-zA-Z0-9._-]+$",
        },
        date,
        title: { ...text, minLength: 1, maxLength: entryLimits.title },
        note: { ...text, maxLength: entryLimits.note },
      }),
    }),
  },
];

type Id = string | number | null;

function rpc(id: Id, payload: object, status = 200) {
  return json({ jsonrpc: "2.0", id, ...payload }, status);
}

function failure(id: Id, code: number, message: string, status = 200) {
  return rpc(id, { error: { code, message } }, status);
}

export async function handleMcp(
  request: Request,
  getJournal: () => Journal,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: { ...privateHeaders, Allow: "POST" },
    });
  }
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== new URL(request.url).origin) {
    return failure(null, -32003, "Cross-origin request denied.", 403);
  }

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    return failure(
      null,
      -32700,
      "Invalid JSON request.",
      error instanceof JournalError ? error.status : 400,
    );
  }
  if (
    !isObject(body) ||
    body.jsonrpc !== "2.0" ||
    typeof body.method !== "string" ||
    !(
      body.id === undefined ||
      typeof body.id === "string" ||
      typeof body.id === "number"
    )
  ) {
    return failure(null, -32600, "Invalid JSON-RPC request.", 400);
  }
  if (body.id === undefined)
    return new Response(null, { status: 202, headers: privateHeaders });
  const { id, method, params } = body;
  switch (method) {
    case "server/discover":
      return rpc(id, {
        result: { supportedVersions: [version], capabilities, serverInfo },
      });
    case "initialize": {
      const requested = isObject(params) ? params.protocolVersion : undefined;
      const protocolVersion = requested === "2025-11-25" ? requested : version;
      return rpc(id, { result: { protocolVersion, capabilities, serverInfo } });
    }
    case "ping":
      return rpc(id, { result: {} });
    case "tools/list":
      return rpc(id, { result: { tools } });
    case "tools/call": {
      if (
        !isObject(params) ||
        (params.name !== "get_journal" && params.name !== "save_entry")
      ) {
        return failure(id, -32602, "Choose a listed journal tool.");
      }
      try {
        const journal = getJournal();
        const result =
          params.name === "get_journal"
            ? await journal.read(params.arguments)
            : await journal.save(params.arguments);
        return rpc(id, {
          result: {
            content: [{ type: "text", text: JSON.stringify(result) }],
            structuredContent: result,
          },
        });
      } catch (error) {
        if (error instanceof JournalError && error.status === 401)
          return failure(id, -32001, error.message, 401);
        const status = error instanceof JournalError ? error.status : 503;
        const message =
          error instanceof JournalError
            ? error.message
            : "Journal storage is unavailable.";
        return rpc(id, {
          result: {
            isError: true,
            content: [{ type: "text", text: message }],
            structuredContent: { status, error: message },
          },
        });
      }
    }
    default:
      return failure(id, -32601, "Method not found.");
  }
}
