// يُسر — الهدية المجانية: يكتب الزائر رقم واتساب فيحصل على رابط تحميل مؤقت (10 دقائق) لملف الهدية،
// ويُحفظ رقمه في جدول leads ليراه صاحب المتجر في لوحة الإدارة. الملف نفسه في مخزن خاص (downloads).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

function secretKey(): string {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (k.default) return k.default; } catch { /* */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });

async function sha(s: string) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(h)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
async function hits(kind: string, key: string, windowS: number, record = true): Promise<number> {
  const { data, error } = await db.rpc("rl_hit", { p_kind: kind, p_key: key, p_window_s: windowS, p_record: record });
  if (error) { console.error("rl_hit", error.message); return 0; }
  return Number(data ?? 0);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  // رقم موريتاني: 8 أرقام يبدأ بـ 2 أو 3 أو 4 (ويُقبل مع 222 في أوله)
  let phone = String(b.phone ?? "").replace(/\D/g, "");
  if (phone.length === 11 && phone.startsWith("222")) phone = phone.slice(3);
  if (!/^[234]\d{7}$/.test(phone)) return json({ error: "phone" }, 400);
  const name = String(b.name ?? "").trim().slice(0, 40) || null;

  // حدود ضد الإغراق: 10 طلبات في الساعة لكل جهاز، و800 في اليوم للموقع كله
  const ip = await sha("yusr-gift:" + clientIp(req));
  if (await hits("gift_ip", ip, 3600) > 10) return json({ error: "limit" }, 429);
  if (await hits("gift_all", "all", 86400) > 800) return json({ error: "limit" }, 429);

  const { data: row } = await db.from("site_content").select("value").eq("key", "gift").maybeSingle();
  let g: any = {}; try { g = JSON.parse(row?.value || "{}"); } catch { /* */ }
  if (!g.on || !/^files\/[0-9a-f-]{36}\.pdf$/.test(String(g.path || ""))) return json({ error: "off" }, 404);

  const { data: old } = await db.from("leads").select("id, downloads").eq("phone", phone).maybeSingle();
  const now = new Date().toISOString();
  const { error: e1 } = old
    ? await db.from("leads").update({ last_at: now, downloads: (old.downloads ?? 0) + 1, ...(name ? { name } : {}) }).eq("id", old.id)
    : await db.from("leads").insert({ phone, name, source: "gift" });
  if (e1) { console.error("lead", e1); return json({ error: "db" }, 500); }

  const fname = (String(g.file_name || "yusr-gift.pdf").replace(/[^\w.\- ؀-ۿ]/g, "") || "yusr-gift.pdf");
  const { data: s, error: e2 } = await db.storage.from("downloads").createSignedUrl(g.path, 600, { download: fname });
  if (e2 || !s) { console.error("sign", e2); return json({ error: "sign" }, 500); }
  return json({ url: s.signedUrl, again: !!old });
});
