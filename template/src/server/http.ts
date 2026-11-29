export class JournalError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};

export function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: privateHeaders });
}

/** Bound streamed JSON even when a client omits Content-Length. */
export async function readJson(request: Request): Promise<unknown> {
  const limit = 32 * 1024;
  if (Number(request.headers.get("Content-Length")) > limit)
    throw new JournalError(413, "Request is too large.");
  if (!request.body) throw new JournalError(400, "Send a JSON document.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        void reader.cancel().catch(() => {});
        throw new JournalError(413, "Request is too large.");
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof JournalError) throw error;
    throw new JournalError(400, "Send valid UTF-8 JSON.");
  } finally {
    reader.releaseLock();
  }
}
