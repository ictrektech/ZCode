const routes = { list: "/api/v1/knowledge-bases", search: "/api/v1/knowledge-search" };
const [action, ...args] = process.argv.slice(2);
const path = routes[action];
const { ZCODE_VOS_CAPABILITY: key, ZCODE_VOS_CAPABILITY_URL: origin } = process.env;
if (!path || !key || !origin || (action === "search" && args.length !== 2)) {
  process.stderr.write("Usage: hybrag.mjs list | search <knowledge-base-id> <query>\n");
  process.exit(2);
}
const searching = action === "search";
const response = await fetch(`${origin}/hybrag${path}`, {
  method: searching ? "POST" : "GET",
  headers: { authorization: `Bearer ${key}`, ...(searching ? { "content-type": "application/json" } : {}) },
  ...(searching ? { body: JSON.stringify({ knowledge_base_ids: [args[0]], query: args[1] }) } : {}),
  signal: AbortSignal.timeout(45_000),
});
if (!response.ok) {
  process.stderr.write(`HybRAG returned HTTP ${response.status}\n`);
  process.exit(1);
}
console.log(JSON.stringify(await response.json()));
