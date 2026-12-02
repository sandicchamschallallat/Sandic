// Edge Function: إنشاء كلمة مرور جديدة لحساب.
// السانديك ونائبه: لحسابات الملاك فقط. المسؤول: لأي حساب. وتُسجَّل العملية في Journal.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(token);
    if (!user) return json({ error: "غير مسجل الدخول" }, 401);

    const { data: me } = await admin.from("profiles").select("role,full_name").eq("id", user.id).maybeSingle();
    if (!me || !["syndic", "deputy", "admin"].includes(me.role)) return json({ error: "غير مسموح" }, 403);

    const { flat_id, user_id } = await req.json();
    let q = admin.from("profiles").select("id,role,full_name,flat_id");
    q = flat_id ? q.eq("flat_id", flat_id) : q.eq("id", user_id);
    const { data: p } = await q.maybeSingle();
    if (!p) return json({ error: "لا يوجد حساب" }, 404);
    if (me.role !== "admin" && p.role !== "owner") return json({ error: "غير مسموح" }, 403);

    let label = p.full_name || p.role;
    if (p.role === "owner" && p.flat_id) {
      const { data: f } = await admin.from("flats").select("building,number").eq("id", p.flat_id).maybeSingle();
      if (f) label = "الشقة " + f.building + f.number;
    }

    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const password = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, "x");
    const { error } = await admin.auth.admin.updateUserById(p.id, { password });
    if (error) return json({ error: error.message }, 400);

    await admin.from("journal").insert({
      actor_id: user.id, actor_role: me.role, actor_name: me.full_name || null,
      action: "إعادة تعيين كلمة مرور " + label,
    });
    return json({ password });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
