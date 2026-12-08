export type JsonObject = Record<string, unknown>;

export function object(value: unknown): JsonObject {
  return typeof value === "object" && value !== null ? value as JsonObject : {};
}

export function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function api(url: string, authorization: string, data?: JsonObject, post = false) {
  const response = await fetch(url, {
    method: data ? "POST" : post ? "POST" : "GET",
    headers: { authorization, ...(data ? { "content-type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Provider API rejected the request (HTTP " + response.status + ")");
  const result = object(await response.json());
  if (result.ok === false) throw new Error("Provider API rejected the request");
  return result;
}

export async function listen(
  url: URL,
  signal: AbortSignal,
  process: (packet: JsonObject, send: (data: JsonObject) => void) => void,
  heartbeat?: (send: (data: JsonObject) => void, close: () => void) => void,
) {
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(url);
    const send = (data: JsonObject) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
    };
    const close = () => socket.close();
    const readiness = setTimeout(close, 20_000);
    const timer = heartbeat ? setInterval(() => heartbeat(send, close), 1000) : undefined;
    const abort = () => close();
    socket.addEventListener("open", () => clearTimeout(readiness), { once: true });
    socket.addEventListener("message", event => {
      if (typeof event.data !== "string") return;
      try {
        process(object(JSON.parse(event.data)), send);
      } catch {
        close();
      }
    });
    socket.addEventListener("error", close, { once: true });
    socket.addEventListener("close", event => {
      clearTimeout(readiness);
      clearInterval(timer);
      signal.removeEventListener("abort", abort);
      if (signal.aborted) resolve();
      else reject(new Error("Provider socket disconnected (code " + event.code + ")"));
    }, { once: true });
    signal.addEventListener("abort", abort, { once: true });
  });
}

export function splitText(text: string, limit: number): string[] {
  const result: string[] = [];
  let chunk = "";
  for (const character of text) {
    if (chunk.length + character.length > limit) {
      result.push(chunk);
      chunk = "";
    }
    chunk += character;
  }
  if (chunk) result.push(chunk);
  return result;
}
