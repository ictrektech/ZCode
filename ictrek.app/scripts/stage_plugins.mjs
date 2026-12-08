import { cp, mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { officialSeaPlugins } from "../../apps/zcode-cli/packages/cli/scripts/sea-official-plugin-assets.mjs";

const target = process.argv[2];
if (!target) throw new Error("Plugin staging directory is required");

const packages = new Set([
  "browser-use", "design", "documents", "image-search", "node-repl-host", "pdf",
  "plugin-creator", "presentations", "skill-creator", "spreadsheets", "visualize", "zcode-guide",
  "zcode-site",
]);
await mkdir(target, { recursive: true });
for (const plugin of officialSeaPlugins.filter(item => packages.has(item.name))) {
  const source = resolve("apps/zcode-cli", plugin.rootPath);
  for (const path of [".zcode-plugin/plugin.json", ...plugin.requiredSeedPaths ?? [], ...plugin.requiredRuntimePaths ?? []]) {
    if (!(await stat(join(source, path))).isFile()) {
      throw new Error(`Missing ${plugin.name} plugin asset: ${path}`);
    }
  }
  await cp(source, join(target, plugin.rootPath.split("/").at(-1)), {
    recursive: true,
    filter: path => path === source || !path.slice(source.length).split("/").some(segment =>
      ["node_modules", "src", "tests", "test", ".cache"].includes(segment)),
  });
  packages.delete(plugin.name);
}
if (packages.size) throw new Error(`Unknown ZCode plugins: ${[...packages].join(", ")}`);
await cp("apps/zcode-cli/packages/bundled-skills", join(target, "bundled-skills"), {
  recursive: true,
  filter: path => !path.split("/").includes("node_modules"),
});
