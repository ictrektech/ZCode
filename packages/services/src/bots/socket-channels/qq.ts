import type { QQBot } from "@tencent-connect/qqbot-nodejs";
import type { SocketBotChannel } from "./contract.js";
import { object, splitText, string } from "./gateway.js";
import { credentials, emitText, loadSocketSdk, runSdk } from "./sdk.js";

const connections = new Map<string, {
  client: QQBot;
  routes: Map<string, Parameters<QQBot["sendText"]>[0]>;
}>();

export const qqChannel: SocketBotChannel = {
  async send(_credential, target, text, botId) {
    const connection = connections.get(botId);
    const route = connection?.routes.get(target);
    if (!connection || !route) throw new Error("QQ reply address unavailable");
    for (const content of splitText(text, 1500)) await connection.client.sendText(route, content);
  },
  async listen(connection) {
    const { QQBot } = await loadSocketSdk<typeof import("@tencent-connect/qqbot-nodejs")>("@tencent-connect/qqbot-nodejs");
    const [appId, appSecret] = credentials(connection.credential);
    const client = new QQBot({
      appId, appSecret, accountId: connection.botId,
      transport: "websocket", tokenPrefetch: "sync", markdownSupport: false,
      logger: { error() {}, warn() {}, info() {}, debug() {} },
    });
    const active = { client, routes: new Map<string, Parameters<QQBot["sendText"]>[0]>() };
    connections.set(connection.botId, active);
    try {
      await runSdk(connection.signal, (ready, failed) => {
        const onReady = () => { ready(); connection.connected(); };
        client.on("ready", onReady);
        client.on("resumed", onReady);
        client.on("error", failed);
        client.on("message", (_context, input) => {
          const message = object(input);
          const group = message.kind === "group";
          const sender = string(message.senderId);
          const target = group ? string(message.groupOpenid) : sender;
          const state = message.replyTarget;
          if (!target || !state || message.senderIsBot === true) return;
          active.routes.set(target, state as Parameters<QQBot["sendText"]>[0]);
          if (active.routes.size > 256) {
            const oldest = active.routes.keys().next().value;
            if (oldest !== undefined) active.routes.delete(oldest);
          }
          emitText(connection, "qq", {
            sender, channel: target, group,
            id: string(message.id ?? message.messageId), text: string(message.content ?? message.text),
          });
        });
        return client.start(connection.signal);
      }, () => client.stop());
    } finally {
      if (connections.get(connection.botId) === active) connections.delete(connection.botId);
    }
  },
};
