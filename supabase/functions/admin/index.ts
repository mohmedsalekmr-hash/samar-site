// يُسر — لوحة الإدارة: عرض الطلبات وتأكيد الدفع. محمية بكلمة سر ADMIN_KEY (سرّ في Supabase).
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, x-admin-key, x-client-info",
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

async function same(a: string, b: string) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

const STATUS = ["new", "called", "delivered", "cancelled"];
const PAY = ["none", "awaiting", "paid", "rejected", "cod"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("ADMIN_KEY") ?? "";
  const given = req.headers.get("x-admin-key") ?? "";
  if (key.length < 6) return json({ error: "not_configured" }, 503);
  // قفل بعد 10 محاولات خاطئة من نفس الجهاز خلال 15 دقيقة (ضد تخمين كلمة السر)
  const ip = await sha("yusr-admin:" + clientIp(req));
  if (await hits("admin_fail", ip, 900, false) >= 10) return json({ error: "locked" }, 429);
  if (!(await same(given, key))) { await hits("admin_fail", ip, 900); await new Promise((r) => setTimeout(r, 800)); return json({ error: "auth" }, 401); }

  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  if (b.action === "list") {
    const { data, error } = await db.from("reservations").select("*").order("created_at", { ascending: false }).limit(1000);
    if (error) return json({ error: "db" }, 500);
    return json({ orders: data, at: new Date().toISOString() });
  }
  // الطلبات الجديدة أو المعدّلة منذ آخر تحديث (للتنبيه الحي في اللوحة، خفيف على القاعدة)
  if (b.action === "since") {
    const t = new Date(String(b.since ?? ""));
    if (isNaN(+t)) return json({ error: "since" }, 400);
    const { data, error } = await db.from("reservations").select("*").gt("created_at", t.toISOString()).order("created_at", { ascending: false }).limit(100);
    if (error) return json({ error: "db" }, 500);
    return json({ orders: data, at: new Date().toISOString() });
  }
  if (b.action === "update") {
    const patch: Record<string, unknown> = {};
    if (b.status !== undefined) { if (!STATUS.includes(b.status)) return json({ error: "status" }, 400); patch.status = b.status; }
    if (b.pay_status !== undefined) { if (!PAY.includes(b.pay_status)) return json({ error: "pay_status" }, 400); patch.pay_status = b.pay_status; patch.paid_at = b.pay_status === "paid" ? new Date().toISOString() : null; }
    if (b.admin_note !== undefined) patch.admin_note = String(b.admin_note).slice(0, 1000) || null;
    if (!Object.keys(patch).length) return json({ error: "empty" }, 400);
    // سجل ما حدث للطلب ومتى (يظهر في صفحة الطلب)
    const { data: old } = await db.from("reservations").select("events").eq("id", b.id).single();
    if (!old) return json({ error: "not_found" }, 404);
    const now = new Date().toISOString();
    const ev = [...(Array.isArray(old.events) ? old.events : [])];
    if (patch.status !== undefined) ev.push({ at: now, what: "status", to: patch.status });
    if (patch.pay_status !== undefined) ev.push({ at: now, what: "pay", to: patch.pay_status });
    if (patch.admin_note !== undefined) ev.push({ at: now, what: "note" });
    patch.events = ev.slice(-60);
    const { data, error } = await db.from("reservations").update(patch).eq("id", b.id).select("*").single();
    if (error) return json({ error: "db" }, 500);
    return json({ order: data });
  }
  if (b.action === "recheck") {
    const { data: r } = await db.from("reservations").select("order_code, receipt_path").eq("id", b.id).single();
    if (!r?.receipt_path || !r.order_code) return json({ error: "none" }, 404);
    await checkReceipt(r.order_code);
    const { data } = await db.from("reservations").select("*").eq("id", b.id).single();
    return json({ order: data });
  }
  if (b.action === "chats") {
    const { data, error } = await db.from("chat_messages").select("session_id, role, content, created_at, tokens_in, tokens_out").order("created_at", { ascending: false }).limit(400);
    if (error) return json({ error: "db" }, 500);
    return json({ messages: data });
  }
  if (b.action === "receipt") {
    const { data: r } = await db.from("reservations").select("receipt_path").eq("id", b.id).single();
    if (!r?.receipt_path) return json({ error: "none" }, 404);
    const { data, error } = await db.storage.from("receipts").createSignedUrl(r.receipt_path, 300);
    if (error) return json({ error: "sign" }, 500);
    return json({ url: data.signedUrl });
  }
  return json({ error: "action" }, 400);
});
