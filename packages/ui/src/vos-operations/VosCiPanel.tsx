import { useEffect, useState } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { Button } from "@/components/ui/button.js";

const base = "/app/com.ictrek.zcode/_vos/ci/";
type Row = Record<string, string | boolean | number | null>;
type Query = { data: Row[] } | { status: number };

function useInventory(path: string | undefined, revision: number) {
  const requestKey = path + ":" + revision;
  const [result, setResult] = useState<{ requestKey: string; value: Query }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void fetch(base + path, {
      headers: { "x-zcode-vos": "1" },
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return { status: response.status };
      const body = await response.json();
      return { data: Array.isArray(body) ? body : body.workflow_runs ?? body.items ?? [] };
    }).catch(() => ({ status: 502 })).then(value => {
      if (!controller.signal.aborted) setResult({ requestKey, value });
    });
    return () => controller.abort();
  }, [path, requestKey]);
  return result?.requestKey === requestKey ? result.value : undefined;
}

export function VosCiPanel() {
  const { locale } = useZCodeIntl();
  const zh = locale === "zh-CN";
  const [revision, setRevision] = useState(0);
  const [repo, setRepo] = useState("");
  const [page, setPage] = useState(1);
  const [garmView, setGarmView] = useState<"pools" | "instances" | "jobs">("pools");
  const repositories = useInventory("gitea/api/v1/user/repos?limit=50&page=" + page, revision);
  const runs = useInventory(repo ? "gitea/api/v1/repos/" +
    repo.split("/").map(encodeURIComponent).join("/") + "/actions/runs?limit=20" : undefined, revision);
  const garm = useInventory("garm/api/v1/" + garmView, revision);
  const repoNames = repositories && "data" in repositories
    ? repositories.data.map(row => String(row.full_name ?? "")).filter(name => name.includes("/"))
    : [];

  function status(result: Query | undefined) {
    if (!result) return zh ? "正在加载…" : "Loading…";
    if ("data" in result) return result.data.length ? undefined : (zh ? "暂无记录" : "No records");
    if (result.status === 401 || result.status === 403) {
      return zh ? "当前账户没有查看权限，或 VOS 会话已过期。" : "Access denied or the VOS session expired.";
    }
    return zh ? "服务暂不可用。请检查对应 VOS 应用是否已安装并运行。" : "Check that the corresponding VOS app is installed and running.";
  }

  function rows(result: Query | undefined, label: (row: Row) => string, detail: (row: Row) => string) {
    const message = status(result);
    if (message || !result || !("data" in result)) return <p role="status" className="text-sm text-muted-foreground">{message}</p>;
    return <ul className="divide-y rounded-md border">
      {result.data.map((row, index) => (
        <li key={String(row.id ?? index)} className="grid gap-1 px-3 py-2 sm:grid-cols-2">
          <span className="break-words text-sm font-medium">{label(row)}</span>
          <span className="break-words text-sm text-muted-foreground">{detail(row)}</span>
        </li>
      ))}
    </ul>;
  }

  return (
    <div className="space-y-5">
      <Button variant="outline" size="sm" onClick={() => setRevision(value => value + 1)}>{zh ? "刷新" : "Refresh"}</Button>
      <section className="space-y-2">
        <h3 className="font-semibold">Gitea Actions</h3>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span>{zh ? "仓库" : "Repository"}</span>
            <select className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1" value={repo} onChange={event => setRepo(event.target.value)}>
              <option value="">{zh ? "选择仓库" : "Choose a repository"}</option>
              {repoNames.map(name => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <Button size="sm" variant="ghost" disabled={page === 1} onClick={() => { setRepo(""); setPage(page - 1); }}>{zh ? "上一页" : "Previous"}</Button>
          <Button size="sm" variant="ghost" disabled={repoNames.length < 50} onClick={() => { setRepo(""); setPage(page + 1); }}>{zh ? "下一页" : "Next"}</Button>
        </div>
        {repo
          ? rows(runs, row => [row.id ? "#" + row.id : "", row.display_title ?? row.name].filter(Boolean).join(" "),
              row => [row.head_branch, row.status, row.conclusion].filter(Boolean).join(" · "))
          : status(repositories) && <p role="status" className="text-sm text-muted-foreground">{status(repositories)}</p>}
      </section>
      <section className="space-y-2">
        <h3 className="font-semibold">GARM</h3>
        <div className="flex gap-2">
          {(["pools", "instances", "jobs"] as const).map(view =>
            <Button key={view} size="sm" variant={view === garmView ? "default" : "outline"} onClick={() => setGarmView(view)}>
              {zh ? { pools: "Runner 池", instances: "实例", jobs: "作业" }[view] : { pools: "Runner pools", instances: "Instances", jobs: "Jobs" }[view]}
            </Button>,
          )}
        </div>
        {rows(garm,
          row => String(row.name ?? row.repo_name ?? row.org_name ?? row.id ?? ""),
          row => [row.provider_name, row.status ?? (garmView === "pools" ? (row.enabled ? (zh ? "已启用" : "Enabled") : (zh ? "已禁用" : "Disabled")) : ""), row.runner_status, row.conclusion, row.os_arch].filter(Boolean).join(" · "))}
      </section>
    </div>
  );
}
