const appOrigins = {
  office: process.env.VOS_OFFICE_URL ?? "http://v-office-storage:5000",
  "image-studio": process.env.VOS_IMAGE_STUDIO_URL ?? "http://image-studio-backend:5000",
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
      if (!response.ok) throw new Error("AI Album token exchange failed");
      const { apiKey } = await response.json();
      return typeof apiKey === "string" && apiKey ? apiKey : undefined;
    })(),
  };
  tenant.albumCredential = credential;
  try {
    return await credential.promise;
  } finally {
    const key = await credential.promise.catch(() => undefined);
    if (!key && tenant.albumCredential === credential) delete tenant.albumCredential;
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
  const key = path === "/server/ping" ? undefined : await albumCredential(tenant, platformToken);
  if (!key && path !== "/server/ping") return { status: 401, error: "album_identity_unavailable" };
  return { destination, albumKey: key, usePlatformBearer: false };
}
