// يُسر — الهدايا والعروض: يكتب الزائر رقم واتساب فيحصل على ملف (رابط مؤقت 10 دقائق) أو كود خصم،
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

  // العرض المطلوب: نحجز نسخة ذرّياً (الكمية لا تُتجاوز، ونفس الرقم لا يستهلك نسخة ثانية)
  const offer = String(b.offer ?? "");
  if (!/^[0-9a-f-]{36}$/.test(offer)) return json({ error: "offer" }, 400);
  const { data: r, error: e1 } = await db.rpc("claim_offer", { p_offer: offer, p_phone: phone, p_name: name });
  if (e1 || !r) { console.error("claim", e1); return json({ error: "db" }, 500); }
  if (r.error) return json({ error: r.error }, r.error === "soldout" ? 410 : 404);

  const { data: o } = await db.from("gift_offers").select("type, path, file_name, code, code_note").eq("id", offer).maybeSingle();
  if (!o) return json({ error: "off" }, 404);
  if (o.type === "code") return json({ code: o.code || "", note: o.code_note || "", again: !!r.again });
  if (!/^files\/[0-9a-f-]{36}\.(pdf|zip)$/.test(String(o.path || ""))) return json({ error: "off" }, 404);
  const fname = (String(o.file_name || "yusr-gift.pdf").replace(/[^\w.\- \u0600-\u06FF]/g, "") || "yusr-gift.pdf");
  const { data: s, error: e2 } = await db.storage.from("downloads").createSignedUrl(o.path, 600, { download: fname });
  if (e2 || !s) { console.error("sign", e2); return json({ error: "sign" }, 500); }
  return json({ url: s.signedUrl, again: !!r.again });
});
