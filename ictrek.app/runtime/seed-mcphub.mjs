import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";

const directory = join(homedir(), ".zcode", "cli");
const path = join(directory, "config.json");
const origin = process.env.ZCODE_VOS_CAPABILITY_URL;

async function readIfPresent(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

const upstreamServers = {
  "vos-mcphub": "/mcphub/mcp",
  "vos-gitea": "/gitea/mcp",
};

if (origin) {
  for (const [name, endpoint] of Object.entries(upstreamServers)) {
    try {
      const marker = join(directory, "." + name + "-initialized");
      if (await readIfPresent(marker) !== null) continue;
      const config = JSON.parse((await readIfPresent(path)) ?? "{}");
      const mcp = config.mcp ?? {};
      const servers = mcp.servers ?? {};
      if (!Object.hasOwn(servers, name)) {
        servers[name] = { type: "http", url: origin + endpoint };
        await mkdir(directory, { recursive: true, mode: 0o700 });
        const stage = path + "." + name;
        await writeFile(stage, JSON.stringify({ ...config, mcp: { ...mcp, servers } }, null, 2) + "\n", { mode: 0o600 });
        await rename(stage, path);
      }
      await writeFile(marker, "", { mode: 0o600 });
    } catch {
      console.warn("Could not initialize " + name);
    }
  }
}
