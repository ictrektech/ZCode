import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";

const [file, selection, executor, node, modelId] = process.argv.slice(2);
const { ZCODE_VOS_CAPABILITY_URL: origin, ZCODE_VOS_CAPABILITY: key } = process.env;
if (!origin || !key || (file && [executor, node, modelId].some(Boolean) &&
    ![selection, executor, node, modelId].every(Boolean))) {
  console.error("Use inside a VOS zcode session: voice.mjs [file [model-id | deployment-id executor-id node-id model-id]]");
  process.exit(2);
}
const headers = { authorization: "Bearer " + key };
const request = {
  headers, redirect: "error", signal: AbortSignal.timeout(120_000),
};
async function get(path, options = {}) {
  const response = await fetch(origin + "/v1/audio/" + path, { ...request, ...options });
  if (!response.ok) throw new Error("V-Scheduler audio API returned HTTP " + response.status);
  return response.json();
}

if (!file) {
  const [models, placements] = await Promise.all([get("models"), get("placements")]);
  console.log(JSON.stringify({ models: models.data, placements: placements.items }));
} else {
  if ((await stat(file)).size > 10 * 1024 * 1024) throw new Error("Audio files must be at most 10 MiB");
  const form = new FormData();
  form.set("file", new Blob([await readFile(file)]), basename(file));
  if (executor) {
    const { items } = await get("placements");
    if (!items.some(item => item.deployment_id === selection && item.executor_id === executor &&
        item.node_id === node && item.model_id === modelId)) throw new Error("The selected V-Voice placement is unavailable");
    form.set("deployment_id", selection);
    form.set("executor_id", executor);
  } else {
    const { data } = await get("models");
    const model = selection ? data.find(item => item.id === selection) :
      data.find(item => /sensevoice/i.test(item.id)) ?? data[0];
    if (!model) throw new Error("No authorized V-Scheduler transcription model is available");
    form.set("model", model.id);
    form.set("response_format", "json");
  }
  const response = await get(executor ? "compute/transcriptions" : "transcriptions", { method: "POST", body: form });
  if (executor && (response.deployment_id !== selection || response.executor_id !== executor ||
      response.node_id !== node)) throw new Error("The transcription ran at a different placement");
  const result = executor ? response.transcription : response;
  if (typeof result?.text !== "string") throw new Error("V-Scheduler returned no transcript");
  console.log(JSON.stringify(result));
}
