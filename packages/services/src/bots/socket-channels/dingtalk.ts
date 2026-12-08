import type { SocketBotChannel } from "./contract.js";
import { object, splitText, string } from "./gateway.js";
import { credentials, emitText, loadSocketSdk, runSdk } from "./sdk.js";

const routes = new Map<string, Map<string, URL>>();
const base = "https://api.dingtalk.com/";

export const dingtalkChannel: SocketBotChannel = {
  async send(credential, target, text, botId) {
    const url = routes.get(botId)?.get(target);
    if (!url) throw new Error("DingTalk reply address unavailable");
    const [appKey, appSecret] = credentials(credential);
    const token = await fetch(base + "v1.0/oauth2/accessToken", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appKey, appSecret }),
      signal: AbortSignal.timeout(12_000),
      redirect: "error",
    });
    const accessToken = token.ok ? string(object(await token.json()).accessToken) : "";
    if (!accessToken) throw new Error("DingTalk authentication failed");
    for (const content of splitText(text, 3500)) {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-acs-dingtalk-access-token": accessToken },
        body: JSON.stringify({ msgtype: "text", text: { content } }),
        signal: AbortSignal.timeout(12_000),
        redirect: "error",
      });
      const result = object(await response.json());
      if (!response.ok || (result.errcode !== undefined && result.errcode !== 0)) {
        throw new Error("DingTalk rejected a reply");
      }
    }
  },
  async listen(connection) {
    const { DWClient, TOPIC_ROBOT } = await loadSocketSdk<typeof import("dingtalk-stream")>("dingtalk-stream");
    const [clientId, clientSecret] = credentials(connection.credential);
    const options = { clientId, clientSecret, endpoint: base.slice(0, -1), autoReconnect: false, keepAlive: true, debug: false };
    const client = new DWClient(options);
    const active = new Map<string, URL>();
    routes.set(connection.botId, active);
    let monitor: ReturnType<typeof setInterval> | undefined;
    try {
      await runSdk(connection.signal, async (ready, failed) => {
        client.registerCallbackListener(TOPIC_ROBOT, packet => {
          try {
            const packetId = packet.headers?.messageId;
            if (packetId) client.socketCallBackResponse(packetId, { success: true });
            const message = object(typeof packet.data === "string" ? JSON.parse(packet.data) : packet.data);
            const sender = string(message.senderStaffId ?? message.senderId);
            const conversation = string(message.conversationId);
            if (!conversation || message.msgtype !== "text" || connection.signal.aborted) return;
            const url = new URL(string(message.sessionWebhook));
            if (url.origin !== "https://oapi.dingtalk.com" && url.origin !== "https://api.dingtalk.com") return;
            if (!/^\/robot\/sendBySession$/.test(url.pathname)) return;
            active.set(conversation, url);
            if (active.size > 256) {
              const oldest = active.keys().next().value;
              if (oldest !== undefined) active.delete(oldest);
            }
            emitText(connection, "dingding", {
              sender, channel: conversation, id: string(message.msgId ?? packetId),
              group: String(message.conversationType) === "2",
              text: string(object(message.text).content),
            });
          } catch {
            // Drop malformed messages without disclosing credentials or reply addresses.
          }
        });
        await client.connect();
        if (connection.signal.aborted) { client.disconnect(); return; }
        let observed = false;
        monitor = setInterval(() => {
          if (client.connected) {
            if (!observed) {
              observed = true;
              ready();
              connection.connected();
            }
          } else if (observed) failed();
        }, 250);
      }, () => { clearInterval(monitor); return client.disconnect(); });
    } finally {
      if (routes.get(connection.botId) === active) routes.delete(connection.botId);
    }
  },
};
