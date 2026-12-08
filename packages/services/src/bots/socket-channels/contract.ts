import type { BotInboundMessage, BotProvider } from "@zcode/shared";

export type SocketBotProvider = Extract<BotProvider, "discord" | "slack" | "dingding" | "qq" | "wecom" | "whatsapp">;

export interface SocketBotChannel {
  name?(credential: string): Promise<string>;
  send(credential: string, channelId: string, text: string, botId: string): Promise<void>;
  listen(connection: SocketBotConnection): Promise<void>;
  clear?(botId: string): Promise<void>;
}

export interface SocketBotConnection {
  botId: string;
  credential: string;
  signal: AbortSignal;
  connected(): void;
  pairing(rawQr: string): void;
  receive(message: BotInboundMessage): void;
}
