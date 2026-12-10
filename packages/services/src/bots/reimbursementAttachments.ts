import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function confirmsReimbursement(text: string): boolean {
  return /^(?:确认出单|確認出單|confirm export)[\s。.!！]*$/iu.test(text.trim());
}

export async function vosReimbursementAppLink(): Promise<string | undefined> {
  const capability = process.env.ZCODE_VOS_CAPABILITY_URL;
  const credential = process.env.ZCODE_VOS_CAPABILITY;
  if (!capability || !credential) return;
  const response = await fetch(new URL("/reimbursement/app-link", capability), {
    headers: { Authorization: `Bearer ${credential}` },
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) return;
  const result = await response.json() as { url?: unknown };
  return typeof result.url === "string" ? result.url : undefined;
}

function linkedPath(raw: string): string {
  const target = raw.startsWith("<") ? raw.slice(1, -1) : raw;
  try {
    return target.startsWith("file://") ? fileURLToPath(target) : decodeURIComponent(target);
  } catch {
    return "";
  }
}

/** Only completed reimbursement output links can leave the currently bound project. */
export async function getReimbursementAttachments(
  text: string,
  workspace: string,
): Promise<{ files: Array<{ path: string; name: string }>; oversized: string[] }> {
  const oversized: string[] = [];
  if (!text.includes("reimbursements/")) return { files: [], oversized };
  const root = await realpath(workspace);
  const accepted = new Map<string, { path: string; name: string }>();
  let selectedReport: string | undefined;
  for (const match of text.matchAll(/\]\(\s*(<[^>\r\n]+>|[^)\r\n]+?)\s*\)/gu)) {
    const target = linkedPath(match[1] ?? "");
    if (!target || (/^[a-z][a-z\d+.-]*:/iu.test(target) && !isAbsolute(target))) continue;
    const logical = resolve(workspace, target);
    const [directory, report, out, name, extra] = relative(workspace, logical).split(sep);
    if (
      directory !== "reimbursements" || !report || report.startsWith(".") ||
      out !== "out" || !name || extra !== undefined || !/\.(xlsx|zip)$/iu.test(name) ||
      (selectedReport && report !== selectedReport)
    ) continue;
    const path = join(root, directory, report, out, name);
    if (await realpath(path).catch(() => "") !== path) continue;
    const info = await stat(path).catch(() => null);
    if (!info?.isFile() || info.size === 0) continue;
    const manifestPath = join(root, directory, report, "manifest.json");
    if (await realpath(manifestPath).catch(() => "") !== manifestPath) continue;
    const manifest: { status?: string; exports?: Array<{ path?: string; zip_path?: string }> } | null =
      await readFile(manifestPath, "utf8").then(JSON.parse).catch(() => null);
    if (manifest?.status !== "filled") continue;
    const output = `out/${name}`;
    if (!manifest.exports?.some((entry) => entry.path === output || entry.zip_path === output)) continue;
    selectedReport = report;
    if (info.size > MAX_FILE_BYTES) {
      if (!oversized.includes(name)) oversized.push(name);
    } else {
      accepted.set(path, { path, name });
    }
    if (accepted.size + oversized.length === 2) break;
  }
  return { files: [...accepted.values()], oversized };
}
