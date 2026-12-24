import { createRemoteJWKSet, jwtVerify } from "jose";
import { database } from "../../scripts/social-db.mjs";
import {
  origin,
  resource,
  scope,
  clientFor,
  checkRequest,
  consent,
  exchange,
} from "../../scripts/social-auth.mjs";
import { url } from "../../src/public-config.js";
const issuer = url + "/auth/v1";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks.json"));
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const { op, ...params } = req.query;
  const endpoint = (k) => origin + "/api/social/" + k;
  const json = (status, v) => res.status(status).json(v);
  try {
    if (req.method === "GET") {
      if (op === "resource")
        return json(200, {
          resource,
          authorization_servers: [origin],
          scopes_supported: [scope],
        });
      if (op === "issuer")
        return json(200, {
          issuer: origin,
          authorization_endpoint: endpoint("authorize"),
          token_endpoint: endpoint("token"),
          registration_endpoint: endpoint("register"),
          client_id_metadata_document_supported: true,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["none"],
          scopes_supported: [scope, "offline_access"],
        });
      if (op === "authorize") {
        checkRequest(params);
        res.setHeader(
          "Location",
          origin + "/#/connect-social?" + new URLSearchParams(params),
        );
        return res.status(302).end();
      }
      if (op === "ready") {
        res.setHeader("Cache-Control", "public, s-maxage=60");
        // Check the real restricted path, without returning any records.
        const { rows } =
          await database.query(`select current_user='lt_social_runner'
 and not has_table_privilege(current_user,'public.planner_items','select')
 and not has_table_privilege(current_user,'public.studio_data','select')
 and (select count(*) from pg_proc where pronamespace='studio_private'::regnamespace and has_function_privilege(current_user,oid,'execute'))=5
 and has_table_privilege(current_user,'studio_private.mcp_grants','select')
 and has_function_privilege(current_user,'studio_private.social_context(date)','execute') as ok`);
        return res.status(rows[0].ok ? 204 : 503).end();
      }
    }
    if (req.method !== "POST") return res.status(405).end();
    const b =
      typeof req.body === "string"
        ? Object.fromEntries(new URLSearchParams(req.body))
        : req.body;
    if (op === "register") {
      if (!Array.isArray(b.redirect_uris) || b.redirect_uris.length !== 1)
        return json(400, { error: "invalid_redirect_uri" });
      return json(201, {
        client_id: clientFor(b.redirect_uris[0]),
        redirect_uris: b.redirect_uris,
        token_endpoint_auth_method: "none",
        response_types: ["code"],
        grant_types: ["authorization_code", "refresh_token"],
        client_name: "ChatGPT",
      });
    }
    if (op === "approve") {
      if (
        req.headers.origin !== origin ||
        !req.headers.authorization?.startsWith("Bearer ")
      )
        return res.status(403).end();
      const { payload } = await jwtVerify(
        req.headers.authorization.slice(7),
        keys,
        {
          algorithms: ["ES256"],
          issuer,
          audience: "authenticated",
          requiredClaims: ["exp", "sub"],
        },
      );
      if (payload.role !== "authenticated") return res.status(403).end();
      // The foreign key enforces current Studio membership and revokes all tokens upon removal.
      return json(200, {
        destination: await consent(database, b, payload.sub),
      });
    }
    if (op === "token") return json(200, await exchange(database, b));
    return res.status(404).end();
  } catch (e) {
    if (op === "ready") return res.status(503).end();
    return json(400, {
      error: op === "token" ? "invalid_grant" : "invalid_request",
    });
  }
}
