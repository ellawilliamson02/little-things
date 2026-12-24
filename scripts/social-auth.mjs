import { randomBytes, createHash } from "node:crypto";
export const origin = "https://little-things-neon.vercel.app";
export const resource = origin + "/api/social/mcp";
export const scope = "social";
const random = () => randomBytes(32).toString("base64url");
const digest = (x) => createHash("sha256").update(x).digest("hex");
const callback =
  /^https:\/\/chatgpt\.com\/connector\/oauth\/([a-zA-Z0-9_-]{1,160})$/;
export function clientFor(uri) {
  const id = callback.exec(uri)?.[1];
  if (id) return "https://chatgpt.com/oauth/" + id + "/client.json";
  if (uri === "https://chatgpt.com/connector_platform_oauth_redirect")
    return "https://chatgpt.com/oauth/client.json";
  throw Error("Invalid redirect");
}
export function checkRequest(b) {
  if (
    !b.client_id ||
    clientFor(b.redirect_uri) !== b.client_id ||
    b.response_type !== "code" ||
    b.code_challenge_method !== "S256" ||
    !/^[-_A-Za-z0-9]{43}$/.test(b.code_challenge) ||
    !b.state ||
    b.state.length > 2048 ||
    (b.resource && b.resource !== resource) ||
    (b.scope &&
      !b.scope
        .split(" ")
        .every((x) => ["social", "offline_access"].includes(x)))
  )
    throw Error("Invalid request");
}
export async function consent(db, b, partner) {
  checkRequest(b);
  const code = random();
  await db.query("delete from studio_private.mcp_grants where expires<=now()");
  await db.query(
    "insert into studio_private.mcp_grants values($1,$2,'code',$3,$4,$5,now()+interval '2 minutes')",
    [digest(code), partner, b.client_id, b.redirect_uri, b.code_challenge],
  );
  const dest = new URL(b.redirect_uri);
  dest.searchParams.set("code", code);
  dest.searchParams.set("state", b.state);
  dest.searchParams.set("iss", origin);
  return dest.href;
}
export async function exchange(db, b) {
  const refresh = b.grant_type === "refresh_token";
  if (
    (!refresh && b.grant_type !== "authorization_code") ||
    (b.resource && b.resource !== resource) ||
    !b.client_id
  )
    throw Error("Invalid grant");
  const value = refresh ? b.refresh_token : b.code;
  if (
    !/^[-_a-zA-Z0-9]{43}$/.test(value) ||
    (!refresh && !/^[a-zA-Z0-9._~-]{43,128}$/.test(b.code_verifier))
  )
    throw Error("Invalid code");
  const challenge = refresh
    ? ""
    : createHash("sha256").update(b.code_verifier).digest("base64url");
  const access = random(),
    renew = random();
  const result = await db.query(
    `with prior as (
 delete from studio_private.mcp_grants where digest=$1 and client=$2 and kind=$3 and expires>now()
 and (kind='refresh' or (redirect=$4 and challenge=$5)) returning partner,client,redirect
 )
 insert into studio_private.mcp_grants
 select $6,partner,'access',client,redirect,'',now()+interval '1 hour' from prior
 union all select $7,partner,'refresh',client,redirect,'',now()+interval '30 days' from prior`,
    [
      digest(value),
      b.client_id,
      refresh ? "refresh" : "code",
      b.redirect_uri || "",
      challenge,
      digest(access),
      digest(renew),
    ],
  );
  if (result.rowCount !== 2) throw Error("Invalid grant");
  return {
    access_token: access,
    token_type: "Bearer",
    expires_in: 3600,
    refresh_token: renew,
    scope,
  };
}
export async function allowed(db, header) {
  const token = /^Bearer ([-_a-zA-Z0-9]{43})$/i.exec(header)?.[1];
  if (!token) return false;
  return (
    (
      await db.query(
        "select 1 from studio_private.mcp_grants where kind='access' and digest=$1 and expires>now()",
        [digest(token)],
      )
    ).rowCount === 1
  );
}
