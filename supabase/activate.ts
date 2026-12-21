import { createClient } from "npm:@supabase/supabase-js@2.100.0";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  const fail = () =>
    Response.json(
      {
        error:
          "Check your invitation and email, or sign in if already activated.",
      },
      { status: 403, headers },
    );
  if (req.method !== "POST") return fail();
  try {
    const { email, password, invitation } = await req.json();
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 72 ||
      typeof invitation !== "string" ||
      invitation.length !== 36
    )
      return fail();
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data } = await admin.rpc("invited_email", { invitation });
    if (!data || data !== email.trim().toLowerCase()) return fail();
    const { error } = await admin.auth.admin.createUser({
      email: data,
      password,
      email_confirm: true,
      app_metadata: { little_things_owner: true },
    });
    if (error) return fail();
    return Response.json({ ok: true }, { headers });
  } catch {
    return fail();
  }
});
