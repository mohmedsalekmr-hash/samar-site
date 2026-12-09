// سَمَر — لوحة الإدارة: عرض الطلبات وتأكيد الدفع. محمية بكلمة سر ADMIN_KEY (سرّ في Supabase).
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
  if (!(await same(given, key))) { await new Promise((r) => setTimeout(r, 800)); return json({ error: "auth" }, 401); }

  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }

  if (b.action === "list") {
    const { data, error } = await db.from("reservations").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) return json({ error: "db" }, 500);
    return json({ orders: data });
  }
  if (b.action === "update") {
    const patch: Record<string, unknown> = {};
    if (b.status !== undefined) { if (!STATUS.includes(b.status)) return json({ error: "status" }, 400); patch.status = b.status; }
    if (b.pay_status !== undefined) { if (!PAY.includes(b.pay_status)) return json({ error: "pay_status" }, 400); patch.pay_status = b.pay_status; patch.paid_at = b.pay_status === "paid" ? new Date().toISOString() : null; }
    if (b.admin_note !== undefined) patch.admin_note = String(b.admin_note).slice(0, 300) || null;
    if (!Object.keys(patch).length) return json({ error: "empty" }, 400);
    const { data, error } = await db.from("reservations").update(patch).eq("id", b.id).select("*").single();
    if (error) return json({ error: "db" }, 500);
    return json({ order: data });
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
