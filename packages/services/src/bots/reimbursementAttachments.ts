import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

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
): Promise<Array<{ path: string; name: string }>> {
  if (!text.includes("reimbursements/")) return [];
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
    if (!info?.isFile() || info.size === 0 || info.size > MAX_FILE_BYTES) continue;
    const manifestPath = join(root, directory, report, "manifest.json");
    if (await realpath(manifestPath).catch(() => "") !== manifestPath) continue;
    const manifest: { status?: string; exports?: Array<{ path?: string }> } | null =
      await readFile(manifestPath, "utf8").then(JSON.parse).catch(() => null);
    if (manifest?.status !== "filled") continue;
    if (/\.xlsx$/iu.test(name) && !manifest.exports?.some((entry) => entry.path === `out/${name}`)) {
      continue;
    }
    selectedReport = report;
    accepted.set(path, { path, name });
    if (accepted.size === 2) break;
  }
  return [...accepted.values()];
}
