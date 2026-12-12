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

// ===== حدود الطلبات المتكررة (جدول rate_events + دالة rl_hit) =====
async function sha(s: string) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(h)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join(""); }
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
// يعيد عدد أحداث هذا المفتاح في النافذة؛ إن تعطلت القاعدة لا نمنع أحداً (0)
async function hits(kind: string, key: string, windowS: number, record = true): Promise<number> {
  const { data, error } = await db.rpc("rl_hit", { p_kind: kind, p_key: key, p_window_s: windowS, p_record: record });
  if (error) { console.error("rl_hit", error.message); return 0; }
  return Number(data ?? 0);
}


// ===== قارئ الإيصالات بالذكاء الاصطناعي =====
// يقرأ صورة الإيصال ويقارنها بالطلب. لا يؤكد أي دفع وحده: يكتب ملاحظة يراها صاحب المتجر في صفحة الإدارة.
const WALLET_NAMES: Record<string, string> = { bankily: "Bankily / بنكيلي", masrvi: "Masrvi / مصرفي", sedad: "Sedad / السداد" };
const SHOP_NUMBER = "30454777";
async function checkReceipt(code: string) {
  const KEY = Deno.env.get("ANTHROPIC_API_KEY");
  if (!KEY) return;
  const { data: o } = await db.from("reservations").select("id, order_code, amount, pay_method, txn_ref, receipt_path").eq("order_code", code).single();
  if (!o?.receipt_path) return;
  const file = await db.storage.from("receipts").download(o.receipt_path);
  if (file.error || !file.data) return;
  const buf = new Uint8Array(await file.data.arrayBuffer());
  let bin = ""; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  const ext = o.receipt_path.split(".").pop();
  const media = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const prompt = `This is a screenshot or photo a customer uploaded as proof of a mobile-wallet payment in Mauritania (apps like Bankily, Masrvi, Sedad). Amounts are usually in MRU (new ouguiya, "أوقية", "UM").
Extract what is actually visible. Never guess a value you cannot read; use null.
Reply with ONLY a JSON object, no other text:
{"is_receipt": true|false, "wallet": string|null, "status_success": true|false|null, "amount": number|null, "currency": string|null, "transaction_id": string|null, "sender": string|null, "receiver": string|null, "date": string|null, "note_ar": "one short Arabic sentence describing what the image shows"}
- is_receipt: true only if it is a payment/transfer confirmation or transaction detail.
- status_success: whether the transfer is shown as successful/completed.
- receiver / sender: phone numbers or names as shown (keep digits only for numbers).`;
  let ai: any = null, usage: any = null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 500,
        messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: media, data: btoa(bin) } }, { type: "text", text: prompt }] }] }),
    });
    const j = await r.json();
    if (!r.ok) { console.error("receipt ai", r.status, JSON.stringify(j?.error ?? j)); return; }
    usage = j.usage;
    const txt = (j.content ?? []).map((c: any) => c.text ?? "").join("");
    ai = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
  } catch (e) { console.error("receipt parse", e); return; }

  const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
  const flags: string[] = [];
  let verdict = "match";
  if (!ai.is_receipt) { verdict = "not_receipt"; flags.push("الصورة لا تبدو إيصال دفع"); }
  else {
    if (ai.status_success === false) { verdict = "mismatch"; flags.push("العملية لا تظهر ناجحة"); }
    if (ai.amount == null) { if (verdict === "match") verdict = "unclear"; flags.push("لم يُقرأ المبلغ"); }
    else if (Number(ai.amount) !== Number(o.amount)) {
      verdict = "mismatch";
      flags.push(Number(ai.amount) === Number(o.amount) * 10 ? `المبلغ ${ai.amount}: قد يكون بالأوقية القديمة (= ${o.amount} جديدة)` : `المبلغ في الإيصال ${ai.amount} والمطلوب ${o.amount}`);
    }
    const rec = digits(ai.receiver);
    if (rec.length >= 8 && !rec.endsWith(SHOP_NUMBER) && !rec.includes(SHOP_NUMBER)) { verdict = "mismatch"; flags.push(`المستلم ${ai.receiver} وليس رقمك`); }
    else if (!rec) flags.push("رقم المستلم غير ظاهر");
    const tx = String(ai.transaction_id ?? "").trim();
    if (tx && o.txn_ref && digits(tx) && digits(o.txn_ref) && digits(tx) !== digits(o.txn_ref)) flags.push(`رقم العملية المكتوب ${o.txn_ref} يختلف عن الإيصال ${tx}`);
    if (tx) {
      const { data: dup } = await db.from("reservations").select("order_code").neq("order_code", code).eq("ai_check->>transaction_id", tx).limit(1);
      if (dup?.length) { verdict = "mismatch"; flags.push(`نفس رقم العملية استُعمل في الطلب ${dup[0].order_code}`); }
    }
    if (ai.wallet && o.pay_method && !String(ai.wallet).toLowerCase().includes(o.pay_method.slice(0, 4)) && !String(ai.wallet).includes(WALLET_NAMES[o.pay_method]?.split(" / ")[1] ?? "~")) flags.push(`المحفظة في الإيصال: ${ai.wallet}`);
  }
  await db.from("reservations").update({
    ai_check: { verdict, flags, wallet: ai.wallet ?? null, amount: ai.amount ?? null, currency: ai.currency ?? null, transaction_id: ai.transaction_id ?? null,
                sender: ai.sender ?? null, receiver: ai.receiver ?? null, date: ai.date ?? null, note: ai.note_ar ?? null,
                tokens: usage ? (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0) : null },
    ai_checked_at: new Date().toISOString(),
  }).eq("order_code", code);
}

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const clean = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  // حماية من الإغراق: 15 طلباً في الساعة لكل جهاز، و300 طلب في الساعة للموقع كله
  const ip = await sha("yusr-order:" + clientIp(req));
  if (await hits("order_ip", ip, 3600) > 15) return json({ error: "too_many" }, 429);
  if (await hits("order_all", "*", 3600) > 300) return json({ error: "busy" }, 429);

  const name = clean(b.name, 60), phone = digits(b.phone);
  if (name.length < 2) return json({ error: "name" }, 400);
  if (phone.length < 8 || phone.length > 12) return json({ error: "phone" }, 400);
  // حد للطلبات المتكررة: نفس الرقم لا يرسل أكثر من 6 طلبات في الساعة
  {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from("reservations").select("id", { count: "exact", head: true }).eq("phone", phone).gte("created_at", since);
    if ((count ?? 0) >= 6) return json({ error: "too_many" }, 429);
  }

  const row: Record<string, unknown> = { name, phone };
  let amount: number, digital = false;
  if (b.product !== undefined) {
    // منتج من جدول المنتجات (موقع يُسر): السعر من قاعدة البيانات فقط
    const slug = String(b.product);
    if (!/^[a-z0-9-]{2,60}$/.test(slug)) return json({ error: "product" }, 400);
    const { data: p } = await db.from("products").select("id, name, price, kind, status").eq("slug", slug).maybeSingle();
    if (!p || p.status !== "published" || p.price === null) return json({ error: "product" }, 400);
    amount = p.price; digital = p.kind === "digital";
    Object.assign(row, { kind: "product", product_id: p.id, product_name: p.name });
  } else if (b.kind === "merch") {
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

  const free = amount === 0;
  const method = free ? "" : String(b.method ?? "");
  if (!free && !METHODS.includes(method)) return json({ error: "method" }, 400);
  if (digital && method === "cod") return json({ error: "method" }, 400);   // الملف الرقمي لا يُدفع عند الاستلام
  if (!free) row.pay_method = method;

  let receipt: Uint8Array | null = null, ext = "jpg", mime = "image/jpeg";
  if (free) {
    Object.assign(row, { pay_status: "paid", paid_at: new Date().toISOString() });
  } else if (method === "cod") {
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

  // رمز طلب عشوائي من 6 خانات (حروف وأرقام بلا المتشابهة مثل 0/O و1/I): قرابة 900 مليون احتمال، صعب التخمين
  const ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  for (let i = 0; i < 6; i++) {
    const code = "Y-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => ALPHA[x % ALPHA.length]).join("");
    if (receipt) row.receipt_path = `${code}-${Date.now()}.${ext}`;
    row.order_code = code;
    const { error } = await db.from("reservations").insert(row);
    if (!error) {
      if (receipt) {
        const up = await db.storage.from("receipts").upload(row.receipt_path as string, receipt, { contentType: mime });
        if (up.error) await db.from("reservations").update({ receipt_path: null, admin_note: "تعذّر حفظ صورة الإيصال" }).eq("order_code", code);
        // قراءة الإيصال بالذكاء الاصطناعي بحد أقصى 150 إيصالاً في اليوم، حتى لا يُستنزف رصيد الـAPI
        else if (await hits("ai_receipt", "*", 86400) > 150) await db.from("reservations").update({ admin_note: "لم يُقرأ الإيصال تلقائياً (تجاوز الحد اليومي). راجعه يدوياً أو اضغط «أعد قراءة الإيصال»." }).eq("order_code", code);
        else { const job = checkReceipt(code).catch((e) => console.error(e)); try { (globalThis as any).EdgeRuntime?.waitUntil(job); } catch { /* */ } }
      }
      return json({ code, amount, pay_status: row.pay_status });
    }
    if (error.code !== "23505") { console.error(error); return json({ error: "save" }, 500); }
  }
  return json({ error: "code" }, 500);
});
