import { useEffect, useState } from "react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { Button } from "@/components/ui/button.js";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog.js";
import { Input } from "@/components/ui/input.js";

const endpoint = "/app/com.ictrek.zcode/_vos/album-connection";
const headers = { "x-zcode-vos": "1", "content-type": "application/json" };

export function VosAlbumConnectionDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useZCodeIntl();
  const zh = locale === "zh-CN";
  const [manual, setManual] = useState<boolean>();
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { headers, signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error("AI Album connection unavailable");
      const data = await response.json();
      if (!controller.signal.aborted) setManual(data.manual === true);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, []);

  async function change(remove: boolean) {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch(endpoint, {
        method: remove ? "DELETE" : "POST",
        headers,
        ...(remove ? {} : { body: JSON.stringify({ apiKey }) }),
      });
      if (!response.ok) throw new Error("AI Album connection failed");
      setManual((await response.json()).manual === true);
      setApiKey("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogTitle>{zh ? "连接 AI 相册" : "Connect AI Album"}</DialogTitle>
        <DialogDescription>
          {zh
            ? "默认使用当前 VOS 账户。如果 AI 相册未开放 zcode 自动授权，可在 AI 相册的账户设置中创建 API Key，并在这里连接。"
            : "zcode uses the current VOS account by default. If automatic access is unavailable, create an API key in your AI Album account settings and connect it here."}
        </DialogDescription>
        <p className="text-sm text-muted-foreground">
          {zh ? "浏览和搜索需要 user.read、album.read 和 asset.read 权限。" : "Browsing and search require user.read, album.read, and asset.read."}
        </p>
        {manual !== undefined && <p role="status" className="text-sm">
          {manual
            ? (zh ? "当前账户已保存 API Key" : "An API key is saved for this account")
            : (zh ? "当前使用 VOS 自动授权" : "Using VOS authorization")}
        </p>}
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (!busy && apiKey.trim()) void change(false); }}>
          <label className="block space-y-1">
            <span className="text-sm">AI Album API Key</span>
            <Input type="password" autoComplete="new-password" value={apiKey} onChange={event => setApiKey(event.target.value)} />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">
            {zh ? "无法连接。请检查 AI 相册是否运行、API Key 是否有效，以及是否授予 user.read 权限。" : "Connection failed. Check that AI Album is running and the key is valid with user.read permission."}
          </p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !apiKey.trim()}>{zh ? "验证并保存" : "Verify and save"}</Button>
            {manual && <Button type="button" variant="outline" disabled={busy} onClick={() => void change(true)}>{zh ? "移除已保存的 Key" : "Remove saved key"}</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
