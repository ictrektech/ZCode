const [route, action, id] = process.argv.slice(2);
const {
  ZCODE_SESSION_ID: taskId, ZCODE_VOS_CAPABILITY_URL: origin, ZCODE_VOS_CAPABILITY: key,
} = process.env;

if (!taskId || !origin || !key || !route || !/^[a-z-]+(?:\/[a-z-]+)?(?:\?.*)?$/.test(route) ||
    (route === "proposal" ? !action || !id : Boolean(action))) {
  console.error("Open an authorized zcode conversation and specify a VOS diagnostic route or proposal.");
  process.exit(2);
}
const proposal = route === "proposal";
const response = await fetch(origin + "/ops-agent/" + route, {
  method: proposal ? "POST" : "GET",
  headers: {
    authorization: "Bearer " + key,
    "x-zcode-session": taskId,
    ...(proposal ? { "content-type": "application/json" } : {}),
  },
  ...(proposal ? { body: JSON.stringify({ action, id }) } : {}),
  redirect: "error",
  signal: AbortSignal.timeout(45_000),
});
process.stdout.write((await response.text()) + "\n");
if (!response.ok) process.exitCode = 1;
