import type { SocketBotConnection } from "./contract.js";

export const socketBotConnectionExample: SocketBotConnection = {
  botId: "example",
  credential: "example-token",
  signal: new AbortController().signal,
  connected() {},
  pairing() {},
  receive() {},
};
