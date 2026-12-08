import { createReadStream, createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const [method, path, content, filename, payloadType] = process.argv.slice(2);
const { ZCODE_VOS_CAPABILITY: key, ZCODE_VOS_CAPABILITY_URL: origin } = process.env;
const appPaths = /^\/(?:v1\/audio|office|image-studio|album|photocraft|v-lens|gitea|garm)\//;
if (!key || !origin || !path || !appPaths.test(path) ||
    !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
  console.error("Supply an allowed VOS app operation from inside zcode.");
  process.exit(2);
}
const headers = { authorization: `Bearer ${key}` };
let body;
if (content === "upload" && filename) {
  headers["content-type"] = payloadType || "application/octet-stream";
  body = createReadStream(filename);
} else if (content === "json" && filename) {
  headers["content-type"] = "application/json";
  body = JSON.stringify(JSON.parse(filename));
} else if (content === "form" && filename) {
  const data = await import("node:fs/promises").then(fs => fs.readFile(filename));
  body = new FormData();
  body.set("file", new Blob([data]), filename.split("/").at(-1));
} else if (content && content !== "download") {
  console.error("Unknown VOS app input format");
  process.exit(2);
}
const response = await fetch(`${origin}${path}`, {
  method, headers, ...(body ? { body, duplex: "half" } : {}), redirect: "error",
  signal: AbortSignal.timeout(300_000),
});
if (!response.ok) {
  const body = (await response.text()).slice(0, 500);
  console.error(`VOS app returned HTTP ${response.status}: ${body}`);
  process.exit(1);
}
if (response.body && content === "download" && filename) {
  await pipeline(Readable.fromWeb(response.body), createWriteStream(filename, { flags: "wx" }));
  console.log(JSON.stringify({ saved: filename }));
} else {
  process.stdout.write((await response.text()) + "\n");
}
