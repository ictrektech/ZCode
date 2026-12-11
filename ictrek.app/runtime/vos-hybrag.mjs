const knowledgeId = /^[a-zA-Z0-9_-]{1,128}$/;
const maxSources = 6;
const maxKnowledgeBases = 5;
const maxQueryLength = 4000;

export async function queryHybragMention(base, bearer, input) {
  const idList = input?.ids;
  const query = typeof input?.query === "string" ? input.query.trim() : "";
  const search = input !== undefined;
  if (search && (!Array.isArray(idList) || idList.length < 1 ||
      idList.length > maxKnowledgeBases || idList.some(id => typeof id !== "string" || !knowledgeId.test(id)) ||
      !query || query.length > maxQueryLength)) {
    return { status: 400, body: { error: "invalid_hybrag_query" } };
  }
  const response = await fetch(base + (search ? "/api/v1/knowledge-search" : "/api/v1/knowledge-bases"), {
    method: search ? "POST" : "GET",
    headers: {
      authorization: "Bearer " + bearer,
      accept: "application/json",
      ...(search ? { "content-type": "application/json" } : {}),
    },
    ...(search ? { body: JSON.stringify({ knowledge_base_ids: [...new Set(idList)], query, match_count: maxSources }) } : {}),
    redirect: "error",
    // 实装的 HybRAG 检索可能略超 30 秒。为上游返回的结果留出时间。
    signal: AbortSignal.timeout(search ? 60_000 : 30_000),
  });
  if (!response.ok) {
    const status = [401, 403, 404, 429].includes(response.status) ? response.status : 502;
    return { status, body: { error: "hybrag_request_failed" } };
  }
  const payload = await response.json();
  if (payload.success !== true || (payload.data != null && !Array.isArray(payload.data))) {
    return { status: 502, body: { error: "hybrag_request_failed" } };
  }
  const rows = payload.data ?? [];
  const data = search
    ? rows.filter(row => typeof row?.content === "string" && row.content.trim()).slice(0, maxSources).map(row => ({
        title: typeof row.knowledge_title === "string" ? row.knowledge_title.slice(0, 200) : "",
        content: row.content.slice(0, 1000),
      }))
    : rows.filter(row => typeof row?.id === "string" && knowledgeId.test(row.id) &&
        typeof row.name === "string" && row.name.trim()).map(row => ({
        id: row.id,
        name: row.name.replace(/[\r\n]/g, " ").slice(0, 160),
      }));
  return { status: 200, body: { data } };
}
