import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { VOS_OPERATIONS_BASE } from "./contract.js";

type Proposal = {
  action: string;
  targetId?: string;
  targetIds?: string[];
  target?: unknown;
  targets?: unknown[];
  confirmation: string;
};

export function VosConversationOps({ taskId }: { taskId: string }) {
  const { locale } = useZCodeIntl();
  const zh = locale === "zh-CN";
  const [enabled, setEnabled] = useState(false);
  const [containersEnabled, setContainersEnabled] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ sessionId: taskId });
    const get = (path: string) => fetch(VOS_OPERATIONS_BASE + path + "?" + query, {
      headers: { "x-vh-ops": "1" },
      signal: controller.signal,
    });
    async function refresh() {
      try {
        const status = await get("conversation");
        const active = status.ok && (await status.json()).enabled === true;
        if (!controller.signal.aborted) setEnabled(active);
        const [reply, mode] = active ? await Promise.all([get("proposal"), get("host-mode")]) : [];
        const next = reply?.ok ? (await reply.json()).proposal : null;
        const containers = mode?.ok === true && (await mode.json()).enabled === true;
        if (!controller.signal.aborted) {
          setProposal(next);
          setContainersEnabled(containers);
        }
      } catch {
        if (!controller.signal.aborted) setProposal(null);
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 4000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [taskId]);

  async function post(path: string, payload: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(VOS_OPERATIONS_BASE + path + "?" +
        new URLSearchParams({ sessionId: taskId }), {
        method: "POST",
        headers: { "x-vh-ops": "1", "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setMessage(zh ? "请使用有权限的 VOS 系统管理员账户。" : "Use an authorized VOS system administrator account.");
        } else if (response.status === 409) {
          setMessage(zh ? "授权或提议已变化，请刷新面板后重试。" : "The grant or proposal changed. Refresh this panel and try again.");
        } else {
          setMessage(zh ? "请求失败，请检查 VOS 服务状态。" : "The request failed. Check the VOS service status.");
        }
        return;
      }
      if (path === "conversation") {
        setEnabled((await response.json()).enabled === true);
        setContainersEnabled(false);
      }
      if (path === "host-mode") setContainersEnabled((await response.json()).enabled === true);
      if (path === "confirm-proposal") {
        const result = await response.json();
        setMessage(result.cancelled
          ? (zh ? "提议已取消。" : "Proposal cancelled.")
          : (zh ? "操作已提交，请查看诊断清单了解结果。" : "Operation submitted. Check diagnostics for the result."));
      }
      setProposal(null);
    } catch {
      setMessage(zh ? "暂时无法连接 VOS。" : "VOS is temporarily unreachable.");
    } finally {
      setBusy(false);
    }
  }

  function resolve(approved: boolean) {
    if (!proposal) return;
    const { confirmation, targetId, targetIds } = proposal;
    return post("confirm-proposal", { confirmation, targetId, targetIds, approved });
  }

  return (
    <section className="mb-5 space-y-2 rounded-lg border p-3">
      <h3 className="font-semibold">{zh ? "当前会话的 VOS 运维" : "VOS operations for this conversation"}</h3>
      <p className="text-sm text-muted-foreground">
        {zh
          ? "授权 15 分钟后，在当前对话中请 Agent 诊断 VOS。修复提议会显示在这里，由你核对并确认。"
          : "Grant 15-minute access, then ask the agent to diagnose VOS in this conversation. Review and confirm repair proposals here."}
      </p>
      <Button type="button" size="sm" disabled={busy} onClick={() => void post("conversation", { enabled: !enabled })}>
        {enabled
          ? (zh ? "结束会话运维授权" : "End conversation access")
          : (zh ? "授权当前会话诊断" : "Authorize this conversation")}
      </Button>
      {enabled && (
        <div className="space-y-1">
          <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => void post("host-mode", { enabled: !containersEnabled })}>
            {containersEnabled
              ? (zh ? "结束本机应用容器诊断" : "End local application container access")
              : (zh ? "授权诊断本机应用容器" : "Authorize local application containers")}
          </Button>
          <p className="text-xs text-muted-foreground">
            {zh ? "Agent 可查看 VOS 应用容器和日志。容器变更仍需逐次确认。"
                : "The agent can inspect VOS application containers and logs. Each change still requires confirmation."}
          </p>
        </div>
      )}
      {proposal && (
        <div className="space-y-2 rounded-md border p-2">
          <p className="font-medium">{zh ? "待确认修复" : "Repair awaiting confirmation"} · {proposal.action}</p>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all text-xs">
            {JSON.stringify(proposal.targets ?? proposal.target ?? proposal.targetIds ?? proposal.targetId, null, 2)}
          </pre>
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => void resolve(true)}>{zh ? "确认执行" : "Confirm repair"}</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void resolve(false)}>{zh ? "拒绝" : "Reject"}</Button>
          </div>
        </div>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
