const routes = { list: "files", whoami: "me", health: "health" };
const route = routes[process.argv[2]];
const { ZCODE_VOS_CAPABILITY: key, ZCODE_VOS_CAPABILITY_URL: origin } = process.env;
if (!route || !key || !origin) {
  console.error("Usage: office.mjs list|whoami|health within a VOS ZCode session");
  process.exit(2);
}
const response = await fetch(`${origin}/office/api/v1/${route}`, {
  headers: { authorization: `Bearer ${key}` },
  signal: AbortSignal.timeout(15_000),
});
if (!response.ok) {
  console.error(`V-Office returned HTTP ${response.status}`);
  process.exit(1);
}
console.log(JSON.stringify(await response.json()));
