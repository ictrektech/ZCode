import type { WSClient } from "@wecom/aibot-node-sdk";
import type { SocketBotChannel } from "./contract.js";
import { object, splitText, string } from "./gateway.js";
import { credentials, emitText, loadSocketSdk, runSdk } from "./sdk.js";

const clients = new Map<string, WSClient>();

export const wecomChannel: SocketBotChannel = {
  async send(_credential, target, text, botId) {
    const client = clients.get(botId);
    if (!client) throw new Error("WeCom bot is disconnected");
    for (const content of splitText(text, 5500)) {
      await client.sendMessage(target, { msgtype: "markdown", markdown: { content } });
    }
  },
  async listen(connection) {
    const { WSClient } = await loadSocketSdk<typeof import("@wecom/aibot-node-sdk")>("@wecom/aibot-node-sdk");
    const [botId, secret] = credentials(connection.credential);
    const client = new WSClient({
      botId, secret, maxReconnectAttempts: 0,
      logger: { error() {}, warn() {}, info() {}, debug() {} },
    });
    clients.set(connection.botId, client);
    try {
      await runSdk(connection.signal, (ready, failed) => {
        client.on("authenticated", () => { ready(); connection.connected(); });
        client.on("error", failed);
        client.on("disconnected", failed);
        client.on("message", input => {
          const body = object(object(input).body);
          if (body.msgtype !== "text" || !["single", "group"].includes(string(body.chattype))) return;
          const sender = string(object(body.from).userid);
          const group = body.chattype === "group";
          emitText(connection, "wecom", {
            sender, channel: group ? string(body.chatid) : sender, group,
            id: string(body.msgid), text: string(object(body.text).content),
          });
        });
        client.connect();
      }, () => { client.disconnect(); });
    } finally {
      if (clients.get(connection.botId) === client) clients.delete(connection.botId);
    }
  },
};
