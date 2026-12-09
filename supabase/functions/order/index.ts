// سَمَر — استقبال الطلبات والدفع بالمحفظة (المرحلة الأولى: تحقق يدوي)
// يحسب المبلغ على الخادم، ويولّد رمز الطلب، ويحفظ صورة الإيصال في مخزن خاص.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

// الأسعار بالأوقية — المصدر الوحيد الموثوق للمبلغ
const GAME_PRICE: Record<string, number> = { saalik: 400, quran: 500 };
const MERCH_PRICE: Record<string, number> = { tee: 600, hoodie: 1200 };
const METHODS = ["bankily", "masrvi", "sedad", "cod"];

function secretKey(): string {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (k.default) return k.default; } catch { /* */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  const name = clean(b.name, 60), phone = digits(b.phone);
  if (name.length < 2) return json({ error: "name" }, 400);
  if (phone.length < 8 || phone.length > 12) return json({ error: "phone" }, 400);
  const method = String(b.method ?? "");
  if (!METHODS.includes(method)) return json({ error: "method" }, 400);

  const row: Record<string, unknown> = { name, phone, pay_method: method };
  let amount: number;
  if (b.kind === "merch") {
    const item = String(b.item), design = String(b.design), color = String(b.color), size = String(b.size);
    if (!(item in MERCH_PRICE) || !["shsaal", "shsal"].includes(design) || !["black", "white"].includes(color) || !["S", "M", "L", "XL", "XXL"].includes(size)) return json({ error: "item" }, 400);
    amount = MERCH_PRICE[item];
    Object.assign(row, { game: "saalik", kind: "merch", item, design, color, size });
  } else {
    const game = String(b.game);
    if (!(game in GAME_PRICE)) return json({ error: "game" }, 400);
    amount = GAME_PRICE[game];
    Object.assign(row, { game, kind: "game" });
  }
  row.amount = amount;

  let receipt: Uint8Array | null = null, ext = "jpg", mime = "image/jpeg";
  if (method === "cod") {
    row.pay_status = "cod";
  } else {
    const payer = digits(b.payer_phone), ref = clean(b.txn_ref, 60);
    if (payer && (payer.length < 8 || payer.length > 12)) return json({ error: "payer_phone" }, 400);
    if (typeof b.receipt === "string" && b.receipt.startsWith("data:image/")) {
      const m = b.receipt.match(/^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return json({ error: "receipt" }, 400);
      mime = m[1]; ext = m[2] === "jpeg" ? "jpg" : m[2];
      const bin = atob(m[3]); if (bin.length > 3_000_000) return json({ error: "receipt_size" }, 400);
      receipt = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    }
    if (!ref && !receipt) return json({ error: "proof" }, 400);
    Object.assign(row, { pay_status: "awaiting", payer_phone: payer || phone, txn_ref: ref || null });
  }

  // رمز طلب قصير وسهل القراءة، مع إعادة المحاولة عند التكرار
  for (let i = 0; i < 6; i++) {
    const code = "S-" + (1000 + Math.floor(Math.random() * 9000));
    if (receipt) row.receipt_path = `${code}-${Date.now()}.${ext}`;
    row.order_code = code;
    const { error } = await db.from("reservations").insert(row);
    if (!error) {
      if (receipt) {
        const up = await db.storage.from("receipts").upload(row.receipt_path as string, receipt, { contentType: mime });
        if (up.error) await db.from("reservations").update({ receipt_path: null, admin_note: "تعذّر حفظ صورة الإيصال" }).eq("order_code", code);
      }
      return json({ code, amount, pay_status: row.pay_status });
    }
    if (error.code !== "23505") { console.error(error); return json({ error: "save" }, 500); }
  }
  return json({ error: "code" }, 500);
});
