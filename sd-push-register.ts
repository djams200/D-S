// Edge Function جديدة: sd-push-register  (تسجل اشتراكات الاشعارات من الخادم)
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json();
    const who = b.who;
    if (who !== "s" && who !== "d") return out({ error: "who" }, 400);

    // اذا الحساب محمي بكود نطلبو
    const { data: u } = await sb.from("sd_users").select("pin").eq("id", who).single();
    if (u && u.pin && u.pin !== String(b.pin || "")) return out({ error: "pin" }, 403);

    const sub = b.sub || {};
    if (typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) return out({ error: "endpoint" }, 400);

    if (b.action === "unsub") {
      const { error } = await sb.from("sd_push").delete().eq("endpoint", sub.endpoint).eq("who", who);
      if (error) return out({ error: error.message }, 500);
      return out({ ok: true });
    }
    if (!sub.keys || !sub.keys.p256dh || !sub.keys.auth) return out({ error: "keys" }, 400);
    const { error } = await sb.from("sd_push").upsert(
      { endpoint: sub.endpoint, who, sub, ts: Date.now() }, { onConflict: "endpoint" });
    if (error) return out({ error: error.message }, 500);
    return out({ ok: true });
  } catch (e) {
    return out({ error: String(e) }, 500);
  }
});
