import { getVercelOidcTokenSync } from "@vercel/oidc";
import { randomBytes, createHash, hkdfSync } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { origin } from "../../scripts/social-auth.mjs";
import { database } from "../../scripts/social-db.mjs";
import { socialTools } from "../../scripts/social-tools.mjs";
import { url, publishable } from "../../src/public-config.js";
import { resource, refreshMetrics } from "../../scripts/live-metricool.mjs";
import { refill } from "../../scripts/fresh-ideas.mjs";
const callback = origin + "/api/social/refresh",
  base = "https://app.metricool.com/oauth/";
const random = () => randomBytes(32).toString("base64url");
const tools = socialTools(database);
async function exchange(params) {
  const r = await fetch(base + "token", {
    method: "POST",
    body: new URLSearchParams({ ...params, resource }),
    redirect: "error",
  });
  const b = await r.json();
  if (!r.ok || !b.access_token || b.scope?.includes("write"))
    throw Error("Reconnect");
  return {
    access: b.access_token,
    refresh: b.refresh_token,
    until: Date.now() + 1000 * (b.expires_in || 1800),
  };
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  const done = (tag) => res.redirect(303, origin + "/#/social/posts/" + tag);
  const key = new Uint8Array(
    hkdfSync(
      "sha256",
      process.env.LT_SOCIAL_PASSWORD,
      "little-things",
      "metricool-oauth-v1",
      32,
    ),
  );
  async function read(name) {
    try {
      return (await jwtDecrypt(req.cookies[name], key, { audience: name }))
        .payload;
    } catch {
      return null;
    }
  }
  async function save(name, obj, ttl) {
    const value = await new EncryptJWT(obj)
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setAudience(name)
      .setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
      .encrypt(key);
    if (value.length > 3950) throw Error("Cookie too large");
    res.setHeader(
      "Set-Cookie",
      name +
        "=" +
        value +
        "; Max-Age=" +
        ttl +
        "; Path=/api/social/refresh; Secure; HttpOnly; SameSite=Lax",
    );
  }
  try {
    if (req.method === "GET") {
      const auth = await read("ltStart");
      if (!auth || !req.query.code || auth.state !== req.query.state)
        return done("connection-failed");
      const { client_id, uid, verifier } = auth;
      const tokens = await exchange({
        client_id,
        code: req.query.code,
        code_verifier: verifier,
        redirect_uri: callback,
        grant_type: "authorization_code",
      });
      await save("ltMetrics", { uid, client_id, ...tokens }, 2592000);
      return done("connected");
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      !req.headers.authorization?.startsWith("Bearer ")
    )
      return res.status(403).end();
    const member = await fetch(
      url + "/rest/v1/studio_members?select=user_id&limit=1",
      {
        headers: {
          apikey: publishable,
          Authorization: req.headers.authorization,
        },
      },
    );
    const uid = member.ok && (await member.json())[0]?.user_id;
    if (!uid) return res.status(403).end();
    const action = req.body?.action;
    if (action === "ideas") {
      let token = process.env.AI_GATEWAY_API_KEY;
      if (!token)
        try {
          token = getVercelOidcTokenSync();
        } catch {
          /* Use studio prompts when Gateway is unavailable. */
        }
      return res.json(await refill(tools, token));
    }
    if (action === "connect") {
      const registration = await fetch(base + "register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Little Things",
          redirect_uris: [callback],
          token_endpoint_auth_method: "none",
          grant_types: ["authorization_code", "refresh_token"],
          response_types: ["code"],
          scope: "mcp:read",
        }),
      });
      const { client_id } = await registration.json();
      if (!registration.ok || !client_id) throw Error("Registration failed");
      const state = random(),
        verifier = random();
      await save("ltStart", { client_id, state, verifier, uid }, 600);
      return res.json({
        link:
          base +
          "authorize?" +
          new URLSearchParams({
            client_id,
            redirect_uri: callback,
            response_type: "code",
            scope: "mcp:read",
            resource,
            state,
            code_challenge_method: "S256",
            code_challenge: createHash("sha256")
              .update(verifier)
              .digest("base64url"),
          }),
      });
    }
    if (action !== "metrics") return res.status(400).end();
    let auth = await read("ltMetrics");
    if (!auth || auth.uid !== uid) return res.json({ connect: true });
    if (auth.until < Date.now() + 60000) {
      if (!auth.refresh) return res.json({ connect: true });
      const tokens = await exchange({
        grant_type: "refresh_token",
        client_id: auth.client_id,
        refresh_token: auth.refresh,
      });
      auth = { ...auth, ...tokens, refresh: tokens.refresh || auth.refresh };
      await save("ltMetrics", auth, 2592000);
    }
    return res.json(await refreshMetrics(auth.access, tools));
  } catch {
    if (req.method === "GET") return done("connection-failed");
    return res.status(502).json({ failed: true });
  }
}
