// DFC staff account manager. Keep the service-role key ONLY in Edge Function secrets.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": [
    "authorization", "x-client-info", "apikey", "content-type",
    "x-supabase-api-version", "x-supabase-client-platform",
    "x-supabase-client-platform-version", "x-supabase-client-runtime",
    "x-supabase-client-runtime-version", "x-retry-count",
  ].join(", "),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Use POST for staff management." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) {
      console.error("Missing required Edge Function environment setting(s). Check Supabase function secrets.");
      return reply({ error: "The manage-staff function is missing a required Supabase setting. Check its secrets and logs." }, 500);
    }

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return reply({ error: "Sign in with your DFC Owner or Manager account first." }, 401);

    const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const callerClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !user) return reply({ error: "Your login could not be verified. Sign out and sign in again." }, 401);

    const { data: caller, error: callerErr } = await admin
      .from("dfc_staff_profiles").select("role").eq("id", user.id).maybeSingle();
    if (callerErr) {
      console.error("Could not read caller staff profile:", callerErr.message);
      return reply({ error: "Could not verify your DFC staff role. Check dfc_staff_profiles permissions and profile ID." }, 500);
    }
    if (!caller || !["owner", "manager"].includes(caller.role)) {
      return reply({ error: "You do not have permission to manage staff." }, 403);
    }

    const body = await req.json();
    const action = String(body.action || "create");
    const username = String(body.username || "").trim().toLowerCase();
    const role = String(body.role || "staff");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return reply({ error: "Username must be 3–24 letters, numbers or underscores." }, 400);
    }
    if (!["staff", "manager", "owner"].includes(role)) return reply({ error: "Invalid staff role." }, 400);
    if (role !== "staff" && caller.role !== "owner") {
      return reply({ error: "Only Owners can assign Manager or Owner roles." }, 403);
    }

    if (action === "link_existing") {
      const userId = String(body.userId || "").trim();
      const title = String(body.title || "Staff").trim().slice(0, 80);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
        return reply({ error: "Enter the exact Supabase Authentication User UID." }, 400);
      }
      const { data: target, error: targetErr } = await admin.auth.admin.getUserById(userId);
      if (targetErr || !target.user) return reply({ error: "No Supabase Authentication user was found for that UID." }, 404);
      const { data: existingName, error: nameErr } = await admin.from("dfc_staff_profiles")
        .select("id").eq("username", username).maybeSingle();
      if (nameErr) return reply({ error: "Could not check for a duplicate username: " + nameErr.message }, 500);
      if (existingName && existingName.id !== userId) return reply({ error: "That DFC username is already assigned to another account." }, 409);
      const { error: profileErr } = await admin.from("dfc_staff_profiles").upsert({ id: userId, username, role, title }, { onConflict: "id" });
      if (profileErr) return reply({ error: "Auth user found, but the DFC profile could not be saved: " + profileErr.message }, 400);
      return reply({ ok: true, message: `${username} is now connected as ${title} (${role}).`, username, role, userId });
    }

    if (action !== "create") return reply({ error: "Unknown staff-management action." }, 400);
    const password = String(body.password || "");
    if (password.length < 10) return reply({ error: "Password must be at least 10 characters." }, 400);
    const { data: duplicate } = await admin.from("dfc_staff_profiles").select("id").eq("username", username).maybeSingle();
    if (duplicate) return reply({ error: "That DFC username is already in use." }, 409);
    const email = `${username}@staff.dfc.invalid`;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { dfc_username: username },
    });
    if (createErr || !created.user) return reply({ error: createErr?.message || "Account creation failed." }, 400);
    const title = username === "roc" ? "Chief Operating Officer"
      : username === "haydz" ? "Direct Executive"
      : role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Staff";
    const { error: profileErr } = await admin.from("dfc_staff_profiles").insert({ id: created.user.id, username, role, title });
    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply({ error: "Account was not saved to the DFC staff list: " + profileErr.message }, 400);
    }
    return reply({ ok: true, message: `${username} staff account created.`, username, role, userId: created.user.id });
  } catch (e) {
    console.error("manage-staff failed:", e);
    return reply({ error: String(e?.message || e || "Unexpected staff-management error.") }, 500);
  }
});
