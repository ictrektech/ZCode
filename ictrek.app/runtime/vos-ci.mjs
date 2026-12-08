const gitea = (process.env.VOS_GITEA_URL ?? "http://gitea:8080/app/com.ictrek.gitea").replace(/\/+$/, "");
const garm = (process.env.VOS_GARM_URL ?? "http://garm:9997/app/com.ictrek.garm").replace(/\/+$/, "");

const slug = "[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,127}";
const repository = `/repos/${slug}/${slug}`;
const giteaReads = new RegExp(
  `^/api/v1(?:/user(?:/repos)?|${repository}(?:/actions/(?:workflows(?:/${slug})?|runs(?:/[0-9]+(?:/jobs|/logs)?)?|runners))?)$`,
);
const giteaWrites = new RegExp(
  `^/api/v1${repository}/actions/(?:workflows/${slug}/dispatches|runs/[0-9]+/(?:rerun|rerun-failed-jobs))$`,
);
const garmReads = new RegExp(`^/api/v1/(?:controller|pools(?:/${slug}(?:/instances)?)?|instances(?:/${slug})?|jobs|repositories)$`);

export function ciRoute(url, method) {
  const [, app, ...parts] = url.pathname.split("/");
  const path = "/" + parts.join("/");
  if (app === "gitea") {
    if (path === "/mcp" && ["GET", "POST", "DELETE"].includes(method)) {
      return { app, path, destination: gitea + path, streamableMcp: true };
    }
    if ((method === "GET" && giteaReads.test(path)) || (method === "POST" && giteaWrites.test(path))) {
      return { app, path, destination: gitea + path + url.search };
    }
  }
  if (app === "garm" && method === "GET" && garmReads.test(path)) {
    return { app, path, destination: garm + path + url.search };
  }
  return undefined;
}

const keys = {
  controller: ["controller_id", "hostname", "agent_url", "metadata_url", "callback_url", "webhook_url"],
  pools: ["id", "repo_name", "org_name", "provider_name", "max_runners", "min_idle_runners", "enabled", "image", "os_arch", "tags"],
  instances: ["id", "name", "pool_id", "provider_name", "status", "runner_status", "os_arch", "created_at", "updated_at"],
  jobs: ["id", "run_id", "name", "repository_owner", "repository_name", "status", "conclusion", "runner_name", "created_at", "updated_at"],
  repositories: ["id", "name", "owner", "pool_manager_running", "forge_type"],
};

function select(record, fields) {
  return Object.fromEntries(fields.flatMap(field => {
    const value = record?.[field];
    if (typeof value === "string") return [[field, value.slice(0, 400)]];
    if (typeof value === "number" || typeof value === "boolean") return [[field, value]];
    if (field === "tags" && Array.isArray(value)) return [[field, value.slice(0, 32).map(tag => select(tag, ["name"]))]];
    return [];
  }));
}

export async function queryGarm(target, vosToken) {
  const exchange = await fetch(garm + "/api/v1/auth/vos", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ access_token: vosToken }),
  });
  if (!exchange.ok) return { status: exchange.status, body: { error: "garm_identity_unavailable" } };
  const { token } = await exchange.json();
  if (typeof token !== "string" || !token) return { status: 502, body: { error: "garm_identity_unavailable" } };
  const response = await fetch(target.destination, {
    headers: { authorization: "Bearer " + token, accept: "application/json" },
    redirect: "error", signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return { status: response.status, body: { error: "garm_diagnostics_failed" } };
  const payload = await response.json();
  const parts = target.path.split("/");
  const resource = parts[3] === "pools" && parts.at(-1) === "instances" ? "instances" : parts[3];
  const fields = keys[resource];
  const rows = Array.isArray(payload) ? payload : [];
  const list = (parts.length === 4 && resource !== "controller") || parts.at(-1) === "instances";
  return {
    status: 200,
    body: list
      ? { items: rows.slice(0, 100).map(item => select(item, fields)), truncated: rows.length > 100 }
      : select(payload, fields),
  };
}
