import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer, request } from "node:http";

if (process.argv[2] === "catalog") {
  const { schedulerModels } = await import("../runtime/scheduler-models.mjs");
  const ollama = { kind: "chat", upstream_id: "v-scheduler/ollama-qa", endpoints: ["chat_completions"] };
  const [toggle, unsupported, levels, legacy] = schedulerModels({ models: [
    { ...ollama, id: "toggle", reasoning_control: { format: "openai", efforts: { off: "none", on: "medium" }, default: "on" } },
    { ...ollama, id: "no-thinking" },
    { id: "levels", kind: "chat", endpoints: ["responses"], reasoning_control: { format: "openai", efforts: { low: "low", high: "xhigh" }, default: "low" } },
    { id: "legacy", kind: "chat", endpoints: ["chat_completions"] },
  ] });
  assert.deepEqual(toggle.reasoningLevel.values, ["off", "on"]);
  assert.match(toggle.reasoningLevel.map, /"reasoning_effort":"medium"/);
  assert.match(toggle.reasoningLevel.map, /"reasoning_effort":"none"/);
  assert.deepEqual(unsupported.reasoningLevel, { values: ["off"], map: "{}" });
  assert.deepEqual(levels.reasoningLevel.values, ["high", "low"]);
  assert.match(levels.reasoningLevel.map, /"reasoning":\{"effort":"xhigh"\}/);
  assert.equal(legacy.reasoningLevel, undefined);
  console.log("V-Scheduler catalog thinking contract passed");
} else if (process.argv[2] === "fixture") {
  // The fixture binds only to the test network. Its data is synthetic.
  createServer(async (req, res) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    const identity = /^[ab]$/.test(token ?? "") ? token : null;
    res.setHeader("content-type", "application/json");
    if (req.url === "/users/me") {
      if (req.headers["x-api-key"] === "test-album-only-for-a") {
        return res.end(JSON.stringify({ id: "synthetic-album-account" }));
      }
      res.statusCode = 401;
      return res.end("{}");
    }
    if (req.url === "/api/v1/auth/vos-token-exchange" && identity) {
      return res.end(JSON.stringify({ token: "hybrag-" + identity }));
    }
    if (token === "hybrag-a" || token === "hybrag-b") {
      const id = token.slice(-1);
      if (req.url === "/api/v1/knowledge-bases") {
        return res.end(JSON.stringify({ success: true, data: [{ id, name: "Catalog " + id, internal: true }] }));
      }
      if (req.url === "/api/v1/knowledge-search" && req.method === "POST") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const input = JSON.parse(Buffer.concat(chunks));
        if (input.knowledge_base_ids.length !== 1 || input.knowledge_base_ids[0] !== id) {
          res.statusCode = 403;
          return res.end("{}");
        }
        if (input.query === "slow synthetic") await new Promise(resolve => setTimeout(resolve, 31_000));
        return res.end(JSON.stringify({ success: true, data: [{ knowledge_title: "Synthetic source", content: input.query }] }));
      }
    }
    if (req.url === "/api/v1/auth/vos") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { access_token } = JSON.parse(Buffer.concat(chunks));
      return res.end(JSON.stringify({ token: "garm-" + access_token }));
    }
    if (req.url === "/api/v1/pools" && token?.startsWith("garm-")) {
      if (token !== "garm-a") {
        res.statusCode = 403;
        return res.end("{}");
      }
      return res.end(JSON.stringify([{ id: "p", enabled: true, provider_name: "synthetic", extra_specs: { authorization: "synthetic-not-public" } }]));
    }
    if (req.url === "/api/v1/user/repos") {
      return res.end(JSON.stringify([{ full_name: identity + "/synthetic" }]));
    }
    if (!identity) {
      res.statusCode = 401;
      return res.end(JSON.stringify({ code: 10001 }));
    }
    if (req.url === "/userinfo") {
      return res.end(JSON.stringify({ sub: `zcode-smoke-${identity}`, preferred_username: `smoke-${identity}` }));
    }
    if (req.url === "/api/v1/models") {
      return res.end(JSON.stringify({
        models: [
          { id: "chat", qualified: `smoke/model-${identity}`, endpoints: ["chat/completions"], kind: "chat" },
          { id: "tts", name: "Synthetic speech synthesis", endpoints: ["audio/speech"] },
          { id: "sensevoice", name: "Synthetic SenseVoice", qualified: "v-voice/sensevoice", upstream_id: "app-v-voice", endpoints: ["/v1/audio/transcriptions"] },
          ...(identity === "a" ? [{ id: "asr-a", name: "Synthetic external ASR", qualified: "external/asr-a", upstream_id: "external", endpoints: ["audio/transcriptions"] }] : []),
        ],
      }));
    }
    if (req.url === "/v1/audio/transcriptions" && req.method === "POST") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString("latin1");
      if (identity === "a" && body.includes('name="model"\r\n\r\nexternal/asr-a\r\n') && body.includes("RIFF")) {
        return res.end(JSON.stringify({ text: "Synthetic external ASR transcript" }));
      }
      res.statusCode = 403;
      return res.end("{}");
    }
    if (req.url === "/v1000/rbac/permission/my") {
      return res.end(JSON.stringify({ code: 0, data: { is_super_admin: identity === "a" } }));
    }
    if (req.url === "/api/v1/me") return res.end(JSON.stringify({ account: identity }));
    res.statusCode = 404;
    res.end("{}");
  }).listen(8082, "0.0.0.0");
} else {
  const origin = process.argv[2];
  assert.ok(origin, "Usage: node runtime-smoke.mjs <origin>");
  const url = `${origin}/app/com.ictrek.zcode/`;
  const get = (path, cookie) => fetch(url + path, {
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(45_000),
  });
  const login = (token, cookie, requestOrigin = origin) => fetch(url + "_vos/session", {
    method: "POST",
    headers: { origin: requestOrigin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ access_token: token }),
    signal: AbortSignal.timeout(15_000),
  });
  const cookie = response => response.headers.get("set-cookie")?.split(";")[0];
  const ops = (path, cookie, body, grant, requestOrigin = origin) => fetch(url + "_vos/ops/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      cookie, "x-vh-ops": "1", ...(grant ? { "x-vh-ops-grant": grant } : {}),
      ...(body ? { "content-type": "application/json", origin: requestOrigin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const album = (cookie, method = "GET", body) => fetch(url + "_vos/album-connection", {
    method,
    headers: { cookie, origin, "x-zcode-vos": "1", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const ci = (path, cookie, method = "GET") => fetch(url + "_vos/ci/" + path, {
    method, headers: { cookie, "x-zcode-vos": "1" },
  });
  const conversation = "conversation?sessionId=test-task";
  assert.deepEqual(await (await get("_vos/health")).json(), { status: "ok" });
  assert.equal((await get("api/server-info")).status, 401);
  assert.equal((await login("x")).status, 401);
  assert.equal((await login("a", undefined, "https://example.invalid")).status, 403);
  const first = await login("a");
  assert.equal(first.status, 200);
  const a = cookie(first);
  const same = await login("a", a);
  assert.equal(cookie(same), a);
  assert.equal((await same.json()).same, true);
  const knowledge = (cookie, body) => fetch(url + "_vos/hybrag/" + (body ? "search" : "knowledge-bases"), {
    method: body ? "POST" : "GET",
    headers: { cookie, "x-zcode-vos": "1", ...(body ? { origin, "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.equal((await get("_vos/hybrag/knowledge-bases")).status, 401);
  assert.equal((await get("_vos/hybrag/knowledge-bases", a)).status, 403);
  assert.deepEqual(await (await knowledge(a)).json(), { data: [{ id: "a", name: "Catalog a" }] });
  const isolated = cookie(await login("b"));
  assert.deepEqual(await (await knowledge(isolated)).json(), { data: [{ id: "b", name: "Catalog b" }] });
  assert.equal((await knowledge(isolated, { ids: ["a"], query: "synthetic" })).status, 403);
  const serviceSearches = await Promise.all([
    knowledge(a, { ids: ["a"], query: "synthetic" }),
    knowledge(a, { ids: ["a"], query: "slow synthetic" }),
  ]);
  for (const [i, result] of serviceSearches.entries()) {
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), {
      data: [{ title: "Synthetic source", content: i === 0 ? "synthetic" : "slow synthetic" }],
    });
  }
  const firstInfo = await get("api/server-info", a);
  assert.equal(firstInfo.status, 200);
  const aWorkspace = (await firstInfo.json()).workspaces[0].path;
  assert.equal((await ops("inventory", a)).status, 403);
  assert.equal((await ops("authorize", a, {}, undefined, "https://example.invalid")).status, 403);
  const authorization = await ops("authorize", a, {});
  assert.equal(authorization.status, 200);
  const { grant, expiresIn } = await authorization.json();
  assert.equal(expiresIn, 900);
  assert.equal((await ops("host-mode", a, undefined, grant)).status, 403);

  assert.equal((await ops(conversation, a, { enabled: true }, undefined, "https://example.invalid")).status, 403);
  assert.deepEqual(await (await ops(conversation, a, { enabled: true })).json(), { enabled: true });
  const containerMode = "host-mode?sessionId=test-task";
  assert.equal((await (await ops(containerMode, a)).json()).enabled, false);
  assert.equal((await (await ops(containerMode, a, { enabled: true })).json()).enabled, true);
  assert.equal((await (await ops(containerMode, a)).json()).enabled, true);
  assert.deepEqual(await (await ops("proposal?sessionId=test-task", a)).json(), { proposal: null });
  assert.equal((await ops("proposal?sessionId=another-task", a)).status, 403);
  assert.deepEqual(await (await ci("gitea/api/v1/user/repos", a)).json(), [{ full_name: "a/synthetic" }]);
  assert.deepEqual(await (await ci("garm/api/v1/pools", a)).json(), {
    items: [{ id: "p", enabled: true, provider_name: "synthetic" }], truncated: false,
  });
  assert.equal((await ci("garm/api/v1/metrics-token", a)).status, 404);
  assert.equal((await ci("gitea/api/v1/user/repos", a, "POST")).status, 405);
  assert.deepEqual(await (await album(a)).json(), { manual: false });
  assert.equal((await album(a, "POST", { apiKey: { trim: "not a method" } })).status, 400);
  assert.equal((await album(a, "POST", { apiKey: "invalid-key-abcdef" })).status, 403);
  assert.deepEqual(await (await album(a, "POST", { apiKey: "test-album-only-for-a" })).json(), { manual: true });

  const second = await login("b", a);
  const b = cookie(second);
  assert.ok(b && b !== a);
  assert.equal((await second.json()).same, false);
  assert.equal((await get("api/server-info", a)).status, 401);
  const secondInfo = await get("api/server-info", b);
  assert.equal(secondInfo.status, 200);
  assert.notEqual((await secondInfo.json()).workspaces[0].path, aWorkspace);
  assert.equal((await ops("inventory", a, undefined, grant)).status, 401);
  assert.equal((await ops("authorize", b, {})).status, 403);
  assert.equal((await ops("inventory", b, undefined, grant)).status, 403);
  assert.equal((await ops(conversation, b, { enabled: true })).status, 403);
  assert.equal((await album(a)).status, 401);
  assert.deepEqual(await (await album(b)).json(), { manual: false });
  assert.deepEqual(await (await ci("gitea/api/v1/user/repos", b)).json(), [{ full_name: "b/synthetic" }]);
  assert.equal((await ci("garm/api/v1/pools", b)).status, 403);
  const aAgain = cookie(await login("a"));
  assert.deepEqual(await (await ops(conversation, aAgain)).json(), { enabled: false });
  assert.equal((await (await ops(containerMode, aAgain)).json()).enabled, false);
  assert.equal((await ops(containerMode, aAgain, { enabled: true })).status, 403);
  assert.deepEqual(await (await album(aAgain)).json(), { manual: true });
  assert.deepEqual(await (await album(aAgain, "DELETE")).json(), { manual: false });

  for (const [forwarded, scheme] of [["ws", "http"], ["wss", "https"]]) {
    await new Promise((resolve, reject) => {
      const upgrade = request(url + "ws", {
        headers: {
          cookie: b,
          origin: `${scheme}://${new URL(origin).host}`,
          "x-forwarded-proto": forwarded,
          connection: "Upgrade",
          upgrade: "websocket",
          "sec-websocket-key": randomBytes(16).toString("base64"),
          "sec-websocket-version": "13",
        },
        signal: AbortSignal.timeout(5_000),
      });
      upgrade.once("upgrade", (response, socket) => {
        socket.destroy();
        if (response.statusCode === 101) resolve();
        else reject(new Error(`Unexpected upgrade status ${response.statusCode}`));
      });
      upgrade.once("response", response => {
        response.resume();
        reject(new Error(`WebSocket upgrade failed with HTTP ${response.statusCode}`));
      });
      upgrade.once("error", reject);
      upgrade.end();
    });
  }
  assert.equal((await get("api/rpc-host-capability", b)).status, 404);
  const endSession = requestOrigin => fetch(url + "_vos/session", {
    method: "DELETE", headers: { origin: requestOrigin, cookie: b },
  });
  assert.equal((await endSession("https://example.invalid")).status, 403);
  assert.equal((await get("api/server-info", b)).status, 200);
  const ended = await endSession(origin);
  assert.equal(ended.status, 204);
  assert.match(ended.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await get("api/server-info", b)).status, 401);
  console.log("ZCode VOS gateway smoke passed");
}
