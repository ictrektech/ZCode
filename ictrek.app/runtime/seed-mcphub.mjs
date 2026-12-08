import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";

const directory = join(homedir(), ".zcode", "cli");
const path = join(directory, "config.json");
const marker = join(directory, ".vos-mcphub-initialized");
const origin = process.env.ZCODE_VOS_CAPABILITY_URL;

async function readIfPresent(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

if (origin && await readIfPresent(marker) === null) {
  try {
    const config = JSON.parse((await readIfPresent(path)) ?? "{}");
    const mcp = config.mcp ?? {};
    const servers = mcp.servers ?? {};
    if (!Object.hasOwn(servers, "vos-mcphub")) {
      servers["vos-mcphub"] = { type: "http", url: `${origin}/mcphub/mcp` };
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const stage = path + ".vos-mcphub";
      await writeFile(stage, JSON.stringify({ ...config, mcp: { ...mcp, servers } }, null, 2) + "\n", { mode: 0o600 });
      await rename(stage, path);
    }
    await writeFile(marker, "", { mode: 0o600 });
  } catch {
    // A malformed or unwritable user config must not keep the workspace down.
    console.warn("Could not initialize the VOS MCPHub entry");
  }
}
