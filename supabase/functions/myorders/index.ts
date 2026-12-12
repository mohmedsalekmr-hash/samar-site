// يُسر — «طلباتي»: الزبون يكتب رقم هاتفه ورقم أحد طلباته، فيرى طلباته وحالتها.
// المنتج الرقمي المدفوع يحصل على رابط تحميل مؤقت (10 دقائق). لا يكفي رقم الهاتف وحده.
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

// ===== حدود الطلبات المتكررة (جدول rate_events + دالة rl_hit) =====
async function sha(s: string) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(h)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
// يعيد عدد أحداث هذا المفتاح في النافذة؛ إن تعطلت القاعدة لا نمنع أحداً (0)
async function hits(kind: string, key: string, windowS: number, record = true): Promise<number> {
  const { data, error } = await db.rpc("rl_hit", { p_kind: kind, p_key: key, p_window_s: windowS, p_record: record });
  if (error) { console.error("rl_hit", error.message); return 0; }
  return Number(data ?? 0);
}

const GAME: Record<string, string> = { saalik: "لعبة صعاليك", quran: "لعبة خمّن السورة" };
const ITEM: Record<string, string> = { tee: "تيشيرت", hoodie: "هودي" };
const MAX_FAILS = 8;          // محاولات خاطئة لكل رقم هاتف في الساعة
const LINK_SECONDS = 600;     // عمر رابط التحميل

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  const phone = String(b.phone ?? "").replace(/\D/g, "");
  // يقبل الرقم القديم S-1234 والجديد Y-4K7Q2M، بشرطة أو بدونها
  const raw = String(b.code ?? "").toUpperCase().replace(/\s/g, "");
  const code = /^S-?\d{4}$/.test(raw) ? "S-" + raw.slice(-4) : /^Y-?[2-9A-HJKMNP-Z]{6}$/.test(raw) ? "Y-" + raw.slice(-6) : "";
  if (phone.length < 8 || phone.length > 12) return json({ error: "phone" }, 400);
  if (!code) return json({ error: "code" }, 400);

  // 40 بحثاً في الساعة لكل جهاز، مهما تغيّر رقم الهاتف
  if (await hits("lookup_ip", await sha("yusr-lookup:" + clientIp(req)), 3600) > 40) return json({ error: "too_many" }, 429);
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count: fails } = await db.from("order_lookups").select("id", { count: "exact", head: true }).eq("phone", phone).gte("created_at", since);
  if ((fails ?? 0) >= MAX_FAILS) return json({ error: "too_many" }, 429);

  const { data: hit } = await db.from("reservations").select("id").eq("phone", phone).eq("order_code", code).maybeSingle();
  if (!hit) {
    await db.from("order_lookups").insert({ phone });
    // تنظيف خفيف للمحاولات القديمة
    db.from("order_lookups").delete().lt("created_at", new Date(Date.now() - 86400_000).toISOString()).then(() => {}, () => {});
    return json({ error: "not_found" }, 404);
  }

  const { data: rows, error } = await db.from("reservations")
    .select("order_code, created_at, kind, game, item, size, product_id, product_name, amount, pay_method, pay_status, status")
    .eq("phone", phone).not("order_code", "is", null).order("created_at", { ascending: false }).limit(20);
  if (error) { console.error("myorders", error); return json({ error: "db" }, 500); }

  // الملفات الرقمية للطلبات المدفوعة فقط
  const paidIds = [...new Set((rows ?? []).filter((r) => r.pay_status === "paid" && r.product_id).map((r) => r.product_id as string))];
  const allIds = [...new Set((rows ?? []).filter((r) => r.product_id).map((r) => r.product_id as string))];
  const kinds = new Map<string, string>(), links = new Map<string, string>();
  if (allIds.length) {
    const { data: ps } = await db.from("products").select("id, kind").in("id", allIds);
    for (const p of ps ?? []) kinds.set(p.id, p.kind);
  }
  if (paidIds.length) {
    const { data: files } = await db.from("product_files").select("product_id, path, file_name").in("product_id", paidIds);
    for (const f of files ?? []) {
      const { data } = await db.storage.from("downloads").createSignedUrl(f.path, LINK_SECONDS, { download: f.file_name || true });
      if (data?.signedUrl) links.set(f.product_id, data.signedUrl);
    }
  }

  const orders = (rows ?? []).map((r) => {
    const digital = !!r.product_id && kinds.get(r.product_id) === "digital";
    return {
      code: r.order_code, created_at: r.created_at,
      title: r.kind === "product" ? r.product_name : r.kind === "merch" ? `${ITEM[r.item] ?? "قطعة"} ${r.size ?? ""}`.trim() : (GAME[r.game] ?? "لعبة"),
      amount: r.amount, pay_method: r.pay_method, pay_status: r.pay_status, status: r.status, digital,
      download: digital && r.pay_status === "paid" ? (links.get(r.product_id) ?? null) : null,
    };
  });
  return json({ orders, link_minutes: LINK_SECONDS / 60 });
});
