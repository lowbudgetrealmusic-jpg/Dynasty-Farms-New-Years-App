// Supabase Edge Function: create staff accounts without exposing service_role in the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const admin = createClient(url, service);
    const callerClient = createClient(url, anon, {global:{headers:{Authorization:authHeader}}});
    const {data:{user},error:userErr} = await callerClient.auth.getUser();
    if (userErr || !user) return reply({error:"Sign in required."},401);
    const {data:caller} = await admin.from("dfc_staff_profiles").select("role").eq("id",user.id).maybeSingle();
    if (!caller || !["owner","manager"].includes(caller.role)) return reply({error:"You do not have permission to add staff."},403);
    const body = await req.json();
    const username = String(body.username||"").trim().toLowerCase();
    const password = String(body.password||"");
    const role = String(body.role||"staff");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return reply({error:"Username must be 3–24 letters, numbers or underscores."},400);
    if (password.length < 10) return reply({error:"Password must be at least 10 characters."},400);
    if (!["staff","manager","owner"].includes(role)) return reply({error:"Invalid role."},400);
    if (role !== "staff" && caller.role !== "owner") return reply({error:"Only Owners can assign Owner or Manager roles."},403);
    const email = `${username}@staff.dfc.invalid`;
    const {data:created,error:createErr} = await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{dfc_username:username}});
    if (createErr || !created.user) return reply({error:createErr?.message||"Account creation failed."},400);
    const title = username === "roc" ? "Chief Operating Officer"
      : username === "haydz" ? "Direct Executive"
      : role === "owner" ? "Owner"
      : role === "manager" ? "Manager" : "Staff";
    const {error:profileErr} = await admin.from("dfc_staff_profiles").insert({id:created.user.id,username,role,title});
    if (profileErr) { await admin.auth.admin.deleteUser(created.user.id); return reply({error:profileErr.message},400); }
    return reply({ok:true,username,role});
  } catch (e) { return reply({error:String(e?.message||e)},500); }
});
function reply(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}})}
