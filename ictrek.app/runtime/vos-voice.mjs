const origin = (process.env.V_SCHEDULER_URL ?? "http://v-scheduler:8080").replace(/\/+$/, "");
const lookup = {
  "/v1/audio/models": "/api/v1/models",
  "/v1/audio/placements": "/api/v1/voice/compute/placements",
};
const transcriptions = {
  "/v1/audio/transcriptions": "/v1/audio/transcriptions",
  "/v1/audio/compute/transcriptions": "/api/v1/voice/compute/transcriptions",
};

export async function discoverVoice(path, token) {
  if (!Object.hasOwn(lookup, path)) return;
  const reply = await fetch(origin + lookup[path], {
    headers: { authorization: "Bearer " + token },
    redirect: "error", signal: AbortSignal.timeout(15_000),
  });
  if (path === "/v1/audio/placements" && reply.status === 404) return { status: 200, body: { items: [] } };
  if (!reply.ok) return { status: reply.status, body: { error: "voice_discovery_failed" } };
  const payload = await reply.json();
  if (path === "/v1/audio/models") {
    const data = (payload.models ?? []).filter(model => model.upstream_id === "app-v-voice" &&
      typeof model.id === "string" && model.endpoints?.some?.(endpoint =>
        typeof endpoint === "string" && endpoint.replace(/^\/?(?:v1\/)?/, "") === "audio/transcriptions",
      )).map(model => ({ id: model.qualified ?? model.id, name: model.name ?? model.id }));
    return { status: 200, body: { data } };
  }
  const identityFields = ["deployment_id", "executor_id", "node_id", "model_id"];
  const items = (payload.items ?? []).filter(item => item.task_type === "voice.transcribe" &&
    identityFields.every(field => typeof item[field] === "string" && item[field].length > 0 && item[field].length <= 256))
    .map(item => Object.fromEntries(identityFields.map(field => [field, item[field]])));
  return { status: 200, body: { items } };
}

export function voiceTranscriptionTarget(path, headers) {
  if (!Object.hasOwn(transcriptions, path)) return;
  if (!headers["content-type"]?.startsWith("multipart/form-data;")) {
    return { status: 415, error: "voice_multipart_required" };
  }
  const length = Number(headers["content-length"]);
  if (!Number.isSafeInteger(length) || length < 1) return { status: 411, error: "content_length_required" };
  if (length > 12 * 1024 * 1024) return { status: 413, error: "voice_audio_too_large" };
  return { destination: origin + transcriptions[path] };
}
