import assert from "node:assert/strict";
import { test } from "node:test";
import { createVosInferenceAuth } from "../runtime/vos-inference-auth.mjs";

function fixture({ identity = "owner", prepare = async () => {}, userinfo = async () => {} } = {}) {
  let now = 0;
  const exchanges = [];
  const auth = createVosInferenceAuth({
    now: () => now,
    env: { VOS_OIDC_USERINFO_URL: "http://vos.test/v1000/oauth2/userinfo" },
    async fetchImpl(url, options) {
      if (new URL(url).pathname.endsWith("/userinfo")) {
        await userinfo();
        return Response.json({ sub: identity, preferred_username: "fixture" });
      }
      assert.equal(new URL(url).pathname, "/v1000/oauth2/token");
      assert.equal(options.body.get("client_id"), "com.ictrek.zcode");
      assert.equal(options.body.get("grant_type"), "refresh_token");
      exchanges.push(options.body.get("refresh_token"));
      await prepare();
      return Response.json({
        access_token: `access-${exchanges.length}`,
        refresh_token: `refresh-${exchanges.length}`,
        expires_in: 60,
      });
    },
  });
  return { auth, exchanges, advance: ms => { now += ms; } };
}

test("renews one account without a browser and coalesces concurrent rotation", async () => {
  const { auth, exchanges, advance } = fixture();
  auth.remember("owner", "initial");
  assert.equal(await auth.tokenFor("other"), undefined);
  assert.deepEqual(await Promise.all([auth.tokenFor("owner"), auth.tokenFor("owner")]), ["access-1", "access-1"]);
  assert.equal(await auth.tokenFor("owner"), "access-1");
  advance(51_000);
  assert.equal(await auth.tokenFor("owner"), "access-2");
  assert.deepEqual(exchanges, ["initial", "refresh-1"]);
});

test("logout during rotation cannot restore a grant", async () => {
  let exchangeResolve;
  const exchange = new Promise(resolve => { exchangeResolve = resolve; });
  const { auth } = fixture({ prepare: () => exchange });
  auth.remember("owner", "initial");
  const result = auth.tokenFor("owner");
  auth.clear("owner");
  exchangeResolve();
  assert.equal(await result, undefined);
  assert.equal(await auth.tokenFor("owner"), undefined);
});

test("a token for another VOS identity is never forwarded", async () => {
  const { auth, exchanges } = fixture({ identity: "other" });
  auth.remember("owner", "initial");
  assert.equal(await auth.tokenFor("owner"), undefined);
  assert.equal(await auth.tokenFor("owner"), undefined);
  assert.deepEqual(exchanges, ["initial"]);
});

test("a temporary renewal failure preserves the grant for retry", async () => {
  let first = true;
  const { auth, exchanges } = fixture({
    prepare: async () => {
      if (first) {
        first = false;
        throw new Error("temporary outage");
      }
    },
  });
  auth.remember("owner", "initial");
  await assert.rejects(auth.tokenFor("owner"), /temporary outage/);
  assert.equal(await auth.tokenFor("owner"), "access-2");
  assert.deepEqual(exchanges, ["initial", "initial"]);
});

test("userinfo downtime after rotation does not reuse the retired refresh credential", async () => {
  let first = true;
  const { auth, exchanges } = fixture({
    userinfo: async () => {
      if (first) {
        first = false;
        throw new Error("userinfo outage");
      }
    },
  });
  auth.remember("owner", "initial");
  await assert.rejects(auth.tokenFor("owner"), { code: "vos-userinfo-unreachable" });
  assert.equal(await auth.tokenFor("owner"), "access-1");
  assert.deepEqual(exchanges, ["initial"]);
});
