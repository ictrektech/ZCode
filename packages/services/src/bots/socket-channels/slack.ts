import type { SocketBotChannel } from "./contract.js";
import { api, listen, object, splitText, string } from "./gateway.js";

const base = "https://slack.com/api/";
function tokens(credential: string) {
  const [botToken, appToken, extra] = credential.trim().split(/\s+/);
  if (!botToken?.startsWith("xoxb-") || !appToken?.startsWith("xapp-") || extra) {
    throw new Error("Slack needs a bot token and a Socket Mode app token");
  }
  return { botToken, appToken };
}

export const slackChannel: SocketBotChannel = {
  async name(credential) {
    const { botToken } = tokens(credential);
    const info = await api(base + "auth.test", "Bearer " + botToken, undefined, true);
    return string(info.user);
  },
  async send(credential, channelId, text) {
    if (!/^[A-Z0-9]{2,40}$/.test(channelId)) throw new Error("Invalid Slack channel ID");
    const { botToken } = tokens(credential);
    for (const chunk of splitText(text, 3500)) {
      await api(base + "chat.postMessage", "Bearer " + botToken, {
        channel: channelId, text: chunk, mrkdwn: false, unfurl_links: false, unfurl_media: false,
      });
    }
  },
  async listen({ botId, credential, signal, connected, receive }) {
    const { botToken, appToken } = tokens(credential);
    const identity = await api(base + "auth.test", "Bearer " + botToken, undefined, true);
    const ownId = string(identity.user_id);
    const teamId = string(identity.team_id);
    if (!ownId || !teamId) throw new Error("Slack returned no bot identity");
    const socket = await api(base + "apps.connections.open", "Bearer " + appToken, undefined, true);
    const url = new URL(string(socket.url));
    if (!/^wss:\/\/wss(?:-[a-z0-9]+)?\.slack\.com$/.test(url.origin)) throw new Error("Slack socket URL rejected");
    await listen(url, signal, (packet, send) => {
      if (packet.type === "hello") connected();
      if (packet.type === "disconnect") throw new Error("Slack requested reconnect");
      if (typeof packet.envelope_id === "string") send({ envelope_id: packet.envelope_id });
      if (packet.type !== "events_api") return;
      const payload = object(packet.payload);
      const event = object(payload.event);
      if (payload.team_id && payload.team_id !== teamId) return;
      const userId = string(event.user);
      const chatId = string(event.channel);
      const messageId = string(event.ts);
      const direct = event.type === "message" && event.channel_type === "im";
      const groupMention = event.type === "app_mention";
      const text = string(event.text).replaceAll("<@" + ownId + ">", "").trim();
      if (!userId || userId === ownId || !chatId || !messageId || !text ||
          event.bot_id || event.subtype || (!direct && !groupMention)) return;
      receive({
        botId, senderType: "user", text, mentionedBot: groupMention,
        actor: { provider: "slack", botId, providerUserId: userId,
          providerMessageId: messageId, chatId, chatType: direct ? "private" : "group" },
      });
    });
  },
};
