import type { SocketBotConnection, SocketBotProvider } from "./contract.js";

export function credentials(value: string): [id: string, secret: string] {
  const [id, secret, extra] = value.trim().split(/\s+/);
  if (!id || !secret || extra) throw new Error("An application ID and secret are required");
  return [id, secret];
}

export function emitText(connection: SocketBotConnection, provider: SocketBotProvider, incoming: {
  sender: string;
  channel: string;
  id: string;
  text: string;
  group: boolean;
  displayName?: string;
}) {
  const { sender, channel, id, text, group, displayName } = incoming;
  if (connection.signal.aborted || !sender || !channel || !id || !text.trim()) return;
  connection.receive({
    botId: connection.botId, text: text.trim(), senderType: "user", mentionedBot: group,
    actor: {
      provider, botId: connection.botId, providerUserId: sender,
      chatId: channel, chatType: group ? "group" : "private", providerMessageId: id,
      ...(displayName ? { displayName } : {}),
    },
  });
}

export async function runSdk(
  signal: AbortSignal,
  start: (ready: () => void, failed: () => void) => void | Promise<unknown>,
  stop: () => void | Promise<unknown>,
) {
  signal.throwIfAborted();
  let abort: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      abort = () => resolve();
      signal.addEventListener("abort", abort, { once: true });
      const fail = () => reject(new Error("Provider connection failed"));
      timer = setTimeout(fail, 30_000);
      void Promise.resolve().then(() => start(() => clearTimeout(timer), fail)).catch(fail);
    });
  } finally {
    clearTimeout(timer);
    if (abort) signal.removeEventListener("abort", abort);
    await stop();
  }
}

// The VOS distribution stages these platform packages. Standalone clients
// never import them or depend on their native modules at startup.
export function loadSocketSdk<T>(name: string): Promise<T> {
  return import(name) as Promise<T>;
}
