import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const appOrigins = {
  office: process.env.VOS_OFFICE_URL ?? "http://v-office-storage:5000",
  "image-studio": process.env.VOS_IMAGE_STUDIO_URL ?? "http://image-studio-backend:5000",
  "v-lens": process.env.VOS_VLENS_URL ?? "http://172.17.0.1:1182/app/com.ictrek.v-lens",
  album: process.env.VOS_ALBUM_URL ?? "http://172.17.0.1:1182/app/com.ictrek.ai-album/api",
  photocraft: process.env.VOS_PHOTOCRAFT_URL ?? "http://172.17.0.1:1182/app/com.ictrek.photocraft/storage",
};

const allowed = {
  office: {
    GET: /^\/api\/v1\/(?:health|me|files(?:\/[^/]+)?|documents\/editor-link)$/,
    PUT: /^\/api\/v1\/files\/[^/]+$/,
    PATCH: /^\/api\/v1\/files\/[^/]+$/,
    DELETE: /^\/api\/v1\/files\/[^/]+$/,
  },
  "image-studio": {
    GET: /^(?:\/health|\/api\/v1\/(?:about|me|models(?:\/[^/]+)?|compute\/placements|jobs(?:\/[^/]+)?|outputs\/[^/]+\/[^/]+))$/,
    POST: /^\/api\/v1\/(?:inputs|generate)$/,
    DELETE: /^\/api\/v1\/jobs\/[^/]+$/,
  },
  "v-lens": {
    GET: /^\/api\/(?:health|invoices\/ocr-models)$/,
    POST: /^\/api\/invoices\/extract$/,
  },
  album: {
    GET: /^\/(?:server\/ping|users\/me|albums(?:\/[^/]+)?|search\/(?:person|explore|cities|places)|assets\/[^/]+(?:\/(?:thumbnail|original))?)$/,
    POST: /^\/(?:search\/(?:smart|metadata)|albums(?:\/[^/]+\/assets)?|assets)$/,
  },
  photocraft: {
    GET: /^\/(?:mcp|volumes|index|download)$/,
    POST: /^\/(?:mcp|upload|new_folder)$/,
    DELETE: /^\/mcp$/,
  },
};

const albumKeyDirectory = "/data/gateway/album-keys";

function albumKeyFile(record) {
  if (!/^[a-f0-9]{40}$/.test(record.namespace)) throw new Error("Invalid VOS account namespace");
  return join(albumKeyDirectory, record.namespace);
}

export async function readAlbumKey(record) {
  try {
    return await readFile(albumKeyFile(record), "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

export async function setAlbumKey(record, key) {
  const path = albumKeyFile(record);
  if (key === null) {
    await rm(path, { force: true });
    return;
  }
  const response = await fetch(appOrigins.album + "/users/me", {
    headers: { "x-api-key": key },
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  }).catch(() => undefined);
  if ([401, 403].includes(response?.status)) return "album_key_rejected";
  if (!response?.ok) return "album_unavailable";
  const account = await response.json().catch(() => undefined);
  if (typeof account?.id !== "string" || !account.id) return "album_unavailable";
  await mkdir(albumKeyDirectory, { recursive: true, mode: 0o700 });
  const temporary = path + "." + randomBytes(8).toString("hex");
  try {
    await writeFile(temporary, key, { flag: "wx", mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function albumCredential(tenant, platformToken) {
  const cached = tenant.albumCredential;
  if (cached?.platformToken === platformToken && cached.expires > Date.now()) return cached.promise;
  const credential = {
    platformToken,
    expires: Date.now() + 300_000,
    promise: (async () => {
      const response = await fetch(`${appOrigins.album}/oauth/vos-exchange`, {
        method: "POST",
        headers: { authorization: `Bearer ${platformToken}` },
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      if ([401, 403].includes(response.status)) return undefined;
      if (response.status === 404 || response.status === 405) return { status: 503, error: "album_exchange_unavailable" };
      if (response.status === 409) return { status: 409, error: "album_account_conflict" };
      if (!response.ok) return { status: 502, error: "album_exchange_failed" };
      const { apiKey } = await response.json();
      return typeof apiKey === "string" && apiKey ? { key: apiKey } : undefined;
    })(),
  };
  tenant.albumCredential = credential;
  try {
    return await credential.promise;
  } finally {
    const key = await credential.promise.catch(() => undefined);
    if (!key?.key && tenant.albumCredential === credential) delete tenant.albumCredential;
  }
}

export async function vosAppTarget(url, method, tenant, platformToken) {
  const [, app, ...parts] = url.pathname.split("/");
  if (!Object.hasOwn(appOrigins, app)) return null;
  const path = "/" + parts.join("/");
  if (!Object.hasOwn(allowed[app], method) || !allowed[app][method].test(path)) return null;
  if (parts.some(part => {
    const decoded = decodeURIComponent(part);
    return decoded === "." || decoded === ".." || /[/\\\x00-\x1f]/.test(decoded);
  })) return null;
  const destination = `${appOrigins[app]}${path}${url.search}`;
  if (app !== "album") {
    return { destination, streamableMcp: app === "photocraft" && path === "/mcp" };
  }
  if (path === "/server/ping") return { destination, usePlatformBearer: false };
  const manualKey = await readAlbumKey(tenant.record);
  if (manualKey) return { destination, albumKey: manualKey, usePlatformBearer: false };
  const credential = await albumCredential(tenant, platformToken);
  if (credential?.error) return credential;
  if (!credential?.key) return { status: 401, error: "album_identity_unavailable" };
  return { destination, albumKey: credential.key, usePlatformBearer: false };
}
