import type { SocketBotChannel } from "./contract.js";
import { api, listen, object, splitText, string } from "./gateway.js";

const base = "https://discord.com/api/v10/";
const intents = (1 << 0) | (1 << 9) | (1 << 12) | (1 << 15);
const apiCall = (path: string, credential: string, body?: Record<string, unknown>) =>
  api(base + path, "Bot " + credential, body);

export const discordChannel: SocketBotChannel = {
  async name(credential) {
    return string((await apiCall("users/@me", credential)).username);
  },
  async send(credential, channelId, text) {
    if (!/^\d{10,30}$/.test(channelId)) throw new Error("Invalid Discord channel ID");
    for (const content of splitText(text, 2000)) {
      await apiCall("channels/" + channelId + "/messages", credential, {
        content, allowed_mentions: { parse: [] },
      });
    }
  },
  async listen({ botId, credential, signal, connected, receive }) {
    const gateway = await apiCall("gateway/bot", credential);
    const url = new URL(string(gateway.url));
    if (url.origin !== "wss://gateway.discord.gg") throw new Error("Discord gateway URL rejected");
    url.search = "?v=10&encoding=json";
    let ownId = "";
    let sequence: number | null = null;
    let interval = 0;
    let nextHeartbeat = 0;
    let waiting = false;
    await listen(url, signal, (packet, send) => {
      if (typeof packet.s === "number") sequence = packet.s;
      const data = object(packet.d);
      switch (packet.op) {
        case 10:
          interval = Number(data.heartbeat_interval);
          if (!Number.isFinite(interval) || interval < 1000) throw new Error("Invalid heartbeat");
          nextHeartbeat = Date.now() + Math.random() * interval;
          send({ op: 2, d: { token: credential, intents, properties: { os: "linux", browser: "zcode", device: "zcode" } } });
          return;
        case 1:
          send({ op: 1, d: sequence });
          return;
        case 11:
          waiting = false;
          return;
        case 7:
        case 9:
          throw new Error("Discord requested a new connection");
      }
      if (packet.t === "READY") {
        ownId = string(object(data.user).id);
        if (ownId) connected();
      }
      if (packet.t !== "MESSAGE_CREATE" || !ownId) return;
      const user = object(data.author);
      const userId = string(user.id);
      const chatId = string(data.channel_id);
      const messageId = string(data.id);
      const group = Boolean(data.guild_id);
      const mentioned = Array.isArray(data.mentions) && data.mentions.some(item => object(item).id === ownId);
      const text = string(data.content).replaceAll("<@" + ownId + ">", "").replaceAll("<@!" + ownId + ">", "").trim();
      if (!userId || !chatId || !messageId || user.bot || data.webhook_id || !text || (group && !mentioned)) return;
      receive({
        botId, senderType: "user", text, mentionedBot: mentioned,
        actor: { provider: "discord", botId, providerUserId: userId, displayName: string(user.global_name ?? user.username),
          providerMessageId: messageId, chatId, chatType: group ? "group" : "private" },
      });
    }, (send, close) => {
      if (!interval || Date.now() < nextHeartbeat) return;
      if (waiting) return close();
      send({ op: 1, d: sequence });
      waiting = true;
      nextHeartbeat = Date.now() + interval;
    });
  },
};
