import { userinfoUrl, verifyVosToken, VosAuthError } from "./vos-auth.mjs";

const oauthClientId = "com.ictrek.zcode";

async function renewGrant(refreshToken, fetchImpl, env) {
  const endpoint = new URL("/v1000/oauth2/token", userinfoUrl(env));
  const response = await fetchImpl(endpoint, {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: oauthClientId,
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => undefined);
    if (detail?.error === "invalid_grant") {
      throw new VosAuthError("vos-refresh-revoked", "VOS grant revoked", response.status);
    }
    throw new VosAuthError("vos-refresh-failed", "VOS refresh failed", response.status);
  }

  const tokens = await response.json();
  if (typeof tokens.access_token !== "string" || !tokens.access_token ||
      typeof tokens.refresh_token !== "string" || !tokens.refresh_token ||
      !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) {
    throw new VosAuthError("vos-refresh-invalid", "VOS refresh response was invalid");
  }
  return tokens;
}

// The gateway owns these grants. Browser expiration removes its cookie, not its
// bot authorization. An explicit logout or account change clears both.
export function createVosInferenceAuth({ fetchImpl = fetch, env = process.env, now = Date.now } = {}) {
  const grants = new Map();

  return {
    remember(subject, refreshToken) {
      if (typeof refreshToken !== "string" || !refreshToken.trim()) return;
      const current = grants.get(subject);
      if (current?.refreshToken === refreshToken) return;
      grants.set(subject, { refreshToken, accessToken: undefined, expires: 0, rotated: undefined, pending: undefined });
    },
    clear(subject) {
      grants.delete(subject);
    },
    async tokenFor(subject) {
      const grant = grants.get(subject);
      if (!grant) return;
      if (grant.expires > now()) return grant.accessToken;
      if (!grant.pending) {
        grant.pending = (async () => {
          const tokens = grant.rotated ?? await renewGrant(grant.refreshToken, fetchImpl, env);
          // A logout or a fresh login during rotation invalidates this result.
          if (grants.get(subject) !== grant) return;
          // VOS already rotated the old credential. Retain the new result
          // privately while identity verification is temporarily unavailable.
          grant.rotated = tokens;
          const identity = await verifyVosToken(tokens.access_token, { fetchImpl, env });
          if (grants.get(subject) !== grant) return;
          if (identity.subject !== subject) {
            grants.delete(subject);
            return;
          }
          grant.rotated = undefined;
          grant.refreshToken = tokens.refresh_token;
          grant.accessToken = tokens.access_token;
          grant.expires = now() + Math.max(0, tokens.expires_in - 10) * 1000;
          return grant.accessToken;
        })()
          .catch(error => {
            if (grants.get(subject) !== grant) return;
            if (error instanceof VosAuthError && (error.code === "vos-refresh-revoked" ||
                (error.code === "vos-userinfo-status" && [401, 403].includes(error.status)))) {
              grants.delete(subject);
              return;
            }
            throw error;
          })
          .finally(() => { grant.pending = undefined; });
      }
      return grant.pending;
    },
  };
}
