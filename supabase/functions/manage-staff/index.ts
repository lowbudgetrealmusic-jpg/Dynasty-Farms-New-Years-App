// Deploy this file as the Supabase Edge Function named manage-staff.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-supabase-api-version","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  if (req.method !== "POST") return reply({error:"Use POST for staff management."},405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return reply({error:"Edge Function secrets are missing. Check SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY."},500);
    const authHeader = req.headers.get("Authorization") || "";
    const admin = createClient(url, service);
    const callerClient = createClient(url, anon, {global:{headers:{Authorization:authHeader}}});
    const {data:{user},error:userErr} = await callerClient.auth.getUser();
    if (userErr || !user) return reply({error:"Sign in required. Sign out and back in, then try again."},401);
    const {data:caller,error:callerErr} = await admin.from("dfc_staff_profiles").select("role").eq("id",user.id).maybeSingle();
    if (callerErr) return reply({error:"Could not check your staff permissions: "+callerErr.message},500);
    if (!caller || !["owner","manager"].includes(caller.role)) return reply({error:"You do not have permission to manage staff."},403);
    const body = await req.json();
    const action = String(body.action || "create");
    const username = String(body.username||"").trim().toLowerCase();
    const role = String(body.role||"staff");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return reply({error:"Username must be 3–24 letters, numbers or underscores."},400);
    if (!["staff","manager","owner"].includes(role)) return reply({error:"Invalid role."},400);
    if (role !== "staff" && caller.role !== "owner") return reply({error:"Only Owners can assign Owner or Manager roles."},403);
    if (action === "connect-existing") {
      const userId = String(body.userId||"").trim();
      const title = String(body.title||"").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) return reply({error:"Enter a valid Supabase Auth user UID."},400);
      if (!title) return reply({error:"Enter the staff title."},400);
      const {data:authUser,error:authErr} = await admin.auth.admin.getUserById(userId);
      if (authErr || !authUser.user) return reply({error:"No Supabase Authentication user was found for that UID."},404);
      const {error:upsertErr} = await admin.from("dfc_staff_profiles").upsert({id:userId,username,role,title},{onConflict:"id"});
      if (upsertErr) return reply({error:"Could not connect the existing account: "+upsertErr.message},400);
      return reply({ok:true,message:"Existing Auth account connected successfully.",username,role});
    }
    if (action !== "create") return reply({error:"Unknown staff action."},400);
    const password = String(body.password||"");
    if (password.length < 10) return reply({error:"Temporary password must be at least 10 characters."},400);
    const email = `${username}@staff.dfc.invalid`;
    const {data:created,error:createErr} = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{dfc_username:username}});
    if (createErr || !created.user) return reply({error:createErr?.message||"Account creation failed."},400);
    const title = username === "roc" ? "Chief Operating Officer" : username === "haydz" ? "Executive Director" : role === "owner" ? "Owner" : role === "manager" ? "Manager" : "Staff";
    const {error:profileErr} = await admin.from("dfc_staff_profiles").insert({id:created.user.id,username,role,title});
    if (profileErr) { await admin.auth.admin.deleteUser(created.user.id); return reply({error:profileErr.message},400); }
    return reply({ok:true,message:"Staff account created successfully.",username,role});
  } catch (e) { return reply({error:String(e?.message||e)},500); }
});
function reply(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}})}
