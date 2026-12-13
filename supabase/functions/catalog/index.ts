// يُسر — إدارة المنتجات ومحتوى الموقع. محمية بكلمة سر ADMIN_KEY (سرّ في Supabase).
// الزوار يقرؤون المنتجات والمحتوى مباشرة من قاعدة البيانات بصلاحية القراءة فقط؛ كل تعديل يمر من هنا.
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

async function same(a: string, b: string) {
  const e = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", e.encode(a)), crypto.subtle.digest("SHA-256", e.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

const CATS = ["play", "organize", "learn", "islamic", "create"];
const KIND = ["print", "digital"];
const STATUS = ["draft", "soon", "published"];
const CONTENT_KEYS = ["hero_title", "hero_text", "band_title", "band_text", "about_title", "about_text", "whatsapp", "notice", "notice_link", "reviews"];
const IMG = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>;
const DOC = { "application/pdf": "pdf", "application/zip": "zip" } as Record<string, string>;
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const publicUrl = (path: string) => `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/catalog/${path}`;


// قالب لعبة الكروت: ننظّف كل حقل ونحدّ طوله قبل الحفظ
const url = (v: unknown) => { const u = str(v, 400); return u.startsWith("/") || u.startsWith("https://") ? u : ""; };
const color = (v: unknown, d: string) => /^#[0-9a-fA-F]{6}$/.test(String(v ?? "")) ? String(v) : d;
function cleanGame(g: any) {
  if (!g || typeof g !== "object") return null;
  const pairs = (a: unknown, n: number) => (Array.isArray(a) ? a : []).slice(0, n)
    .map((x: any) => ({ title: str(x?.title, 80), text: str(x?.text, 300) })).filter((x) => x.title);
  return {
    theme: { bg: color(g.theme?.bg, "#0b0a0a"), fg: color(g.theme?.fg, "#f1ebe0"), accent: color(g.theme?.accent, "#d7261e") },
    tagline: str(g.tagline, 120), badge: str(g.badge, 300),
    facts: (Array.isArray(g.facts) ? g.facts : []).slice(0, 4).map((f: any) => [str(f?.[0], 12), str(f?.[1], 30)]).filter((f: string[]) => f[0]),
    shots: (Array.isArray(g.shots) ? g.shots : []).map(url).filter(Boolean).slice(0, 8),
    cards_title: str(g.cards_title, 80), cards_text: str(g.cards_text, 500),
    back: url(g.back),
    cards: (Array.isArray(g.cards) ? g.cards : []).slice(0, 60)
      .map((c: any) => ({ img: url(c?.img), back: url(c?.back), name: str(c?.name, 60), group: str(c?.group, 60) })).filter((c: { img: string }) => c.img),
    how: pairs(g.how, 8), box_title: str(g.box_title, 120), box: pairs(g.box, 8),
  };
}

// معلومات سريعة تظهر في بطاقة المنتج: عدد اللاعبين، العمر، المدة، وشارة اختيارية
const BADGES = ["", "new", "best", "limited"];
function cleanMeta(m: any) {
  if (!m || typeof m !== "object") return {};
  const o: Record<string, string> = {};
  for (const k of ["players", "age", "time"]) { const v = str(m[k], 16); if (v) o[k] = v; }
  if (BADGES.includes(m.badge) && m.badge) o.badge = m.badge;
  return o;
}

// آراء الزبائن: يضيفها صاحب المتجر من لوحة الإدارة، وتُحفظ نصاً JSON منظّفاً (حتى 30 رأياً)
function cleanReviews(v: unknown) {
  let a: any = v;
  if (typeof v === "string") { try { a = JSON.parse(v || "[]"); } catch { a = []; } }
  if (!Array.isArray(a)) a = [];
  const out = a.slice(0, 30).map((r: any) => ({
    name: str(r?.name, 40), city: str(r?.city, 40), text: str(r?.text, 400),
    stars: Math.min(5, Math.max(1, Math.round(Number(r?.stars) || 5))), img: url(r?.img), product: str(r?.product, 60).toLowerCase().replace(/[^a-z0-9-]/g, ""),
    on: r?.on !== false,
  })).filter((r: { name: string; text: string }) => r.name && r.text);
  return JSON.stringify(out);
}

// ===== الهدايا والعروض =====
const OFFER_TYPES = ["file", "code"];
const dt = (v: unknown) => { const t = str(v, 40); if (!t) return null; const d = new Date(t); return isNaN(+d) ? null : d.toISOString(); };
function cleanOffer(o: any) {
  const path = str(o.path, 200);
  const qty = o.qty === null || o.qty === "" || o.qty === undefined ? null : Math.max(0, Math.min(100000, Math.floor(Number(o.qty)) || 0));
  return {
    title: str(o.title, 80), text: str(o.text, 400), badge: str(o.badge, 30), btn: str(o.btn, 30),
    type: OFFER_TYPES.includes(o.type) ? o.type : "file",
    imgs: (Array.isArray(o.imgs) ? o.imgs : []).map(url).filter(Boolean).slice(0, 4),
    path: /^files\/[0-9a-f-]{36}\.(pdf|zip)$/.test(path) ? path : null, file_name: str(o.file_name, 120) || null,
    code: str(o.code, 40) || null, code_note: str(o.code_note, 200) || null,
    product_slug: /^[a-z0-9-]{2,60}$/.test(str(o.product_slug, 60)) ? str(o.product_slug, 60) : null,
    qty, show_left: o.show_left === true, starts_at: dt(o.starts_at), ends_at: dt(o.ends_at),
    is_on: o.is_on === true, updated_at: new Date().toISOString(),
  };
}
// ما يراه الزائر فقط: لا مسار الملف ولا الكود
function pubOffers(list: any[]) {
  const now = Date.now();
  return list.filter((o) => (o.type === "code" ? !!o.code : !!o.path) && !(o.ends_at && +new Date(o.ends_at) < now))
    .map((o) => {
      const left = o.qty === null ? null : Math.max(0, o.qty - o.claimed);
      return { id: o.id, title: o.title, text: o.text, badge: o.badge, btn: o.btn, type: o.type, imgs: o.imgs, product_slug: o.product_slug,
        starts_at: o.starts_at, ends_at: o.ends_at, soldout: left === 0, left: o.show_left ? left : null };
    });
}

// لقطة ثابتة للموقع في المخزن العام: الصفحة تقرؤها بدل قاعدة البيانات، فلا يضغط الزوار على القاعدة،
// ويبقى الموقع يعمل إن تعطلت القاعدة. تُحدَّث بعد كل حفظ أو حذف أو تعديل نصوص.
async function writeSnapshot() {
  const [{ data: products, error }, { data: content }, { data: offs }] = await Promise.all([
    db.from("products").select("*").in("status", ["published", "soon"]).order("sort").order("created_at"),
    db.from("site_content").select("key, value"),
    db.from("gift_offers").select("*").eq("is_on", true).order("sort").order("created_at"),
  ]);
  if (error || !products) { console.error("snapshot", error); return false; }
  const body = JSON.stringify({ at: new Date().toISOString(), products, offers: pubOffers(offs ?? []), content: Object.fromEntries((content ?? []).filter((r) => r.key !== "gift").map((r) => [r.key, r.value])) });
  const { error: e2 } = await db.storage.from("catalog").upload("snapshot/site.json", new Blob([body], { type: "application/json" }), { upsert: true, contentType: "application/json", cacheControl: "60" });
  if (e2) { console.error("snapshot upload", e2); return false; }
  return true;
}

async function listProducts() {
  const [{ data: products, error }, { data: files }] = await Promise.all([
    db.from("products").select("*").order("sort").order("created_at"),
    db.from("product_files").select("product_id, file_name, size_bytes, updated_at"),
  ]);
  if (error) return null;
  const byId = new Map((files ?? []).map((f) => [f.product_id, f]));
  return (products ?? []).map((p) => ({ ...p, file: byId.get(p.id) ?? null }));
}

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

  // ===== المنتجات =====
  if (b.action === "p_list") {
    const products = await listProducts();
    return products ? json({ products }) : json({ error: "db" }, 500);
  }

  if (b.action === "p_save") {
    const p = b.product ?? {};
    const slug = str(p.slug, 60).toLowerCase();
    if (!/^[a-z0-9-]{2,60}$/.test(slug)) return json({ error: "slug", message: "الرابط المختصر: حروف إنجليزية صغيرة وأرقام وشرطة فقط." }, 400);
    const name = str(p.name, 120);
    if (!name) return json({ error: "name", message: "اكتب اسم المنتج." }, 400);
    const kind = KIND.includes(p.kind) ? p.kind : "print";
    const status = STATUS.includes(p.status) ? p.status : "draft";
    const categories = Array.isArray(p.categories) ? [...new Set(p.categories.filter((c: string) => CATS.includes(c)))] : [];
    if (!categories.length) return json({ error: "categories", message: "اختر قسماً واحداً على الأقل." }, 400);
    const images = Array.isArray(p.images) ? p.images.map((u: unknown) => str(u, 400)).filter((u: string) => u.startsWith("/") || u.startsWith("https://")).slice(0, 10) : [];
    let price: number | null = null;
    if (p.price !== null && p.price !== undefined && p.price !== "") {
      price = Math.round(Number(p.price));
      if (!Number.isFinite(price) || price < 0 || price > 10_000_000) return json({ error: "price", message: "السعر غير صحيح." }, 400);
    }
    if (status === "published" && price === null) return json({ error: "price", message: "المنتج المنشور يحتاج سعراً (اكتب 0 للمجاني)." }, 400);
    const page = str(p.page_url, 300);
    const row = {
      slug, name, summary: str(p.summary, 200), description: str(p.description, 6000), price, kind, status, categories, images,
      page_url: page && (page.startsWith("/") || page.startsWith("https://")) ? page : null,
      sort: Number.isFinite(Number(p.sort)) ? Math.round(Number(p.sort)) : 100,
      card_bg: ["saalik", "khammin"].includes(p.card_bg) ? p.card_bg : null,
      game: cleanGame(p.game),
      meta: cleanMeta(p.meta),
      updated_at: new Date().toISOString(),
    };
    const q = p.id ? db.from("products").update(row).eq("id", p.id) : db.from("products").insert(row);
    const { data, error } = await q.select("*").single();
    if (error) {
      if (error.code === "23505") return json({ error: "slug_taken", message: "هذا الرابط المختصر مستعمل في منتج آخر." }, 409);
      console.error("p_save", error); return json({ error: "db" }, 500);
    }
    await writeSnapshot();
    return json({ product: data });
  }

  if (b.action === "p_delete") {
    const { data: f } = await db.from("product_files").select("path").eq("product_id", b.id).maybeSingle();
    const { error } = await db.from("products").delete().eq("id", b.id);
    if (error) return json({ error: "db" }, 500);
    if (f?.path) await db.storage.from("downloads").remove([f.path]);
    await writeSnapshot();
    return json({ ok: true });
  }

  // ===== الرفع: رابط رفع موقَّع يستعمله المتصفح مرة واحدة =====
  if (b.action === "upload") {
    const isFile = b.kind === "file";
    const ext = (isFile ? DOC : IMG)[String(b.mime)];
    if (!ext) return json({ error: "type", message: isFile ? "الملف يجب أن يكون PDF أو ZIP." : "الصورة يجب أن تكون JPG أو PNG أو WEBP." }, 400);
    const path = `${isFile ? "files" : "img"}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await db.storage.from(isFile ? "downloads" : "catalog").createSignedUploadUrl(path);
    if (error || !data) { console.error("upload", error); return json({ error: "sign" }, 500); }
    return json({ path, token: data.token, signedUrl: data.signedUrl, publicUrl: isFile ? null : publicUrl(path) });
  }

  if (b.action === "file_set") {
    const path = str(b.path, 200);
    if (!/^files\/[0-9a-f-]{36}\.(pdf|zip)$/.test(path)) return json({ error: "path" }, 400);
    const { data: old } = await db.from("product_files").select("path").eq("product_id", b.id).maybeSingle();
    const { error } = await db.from("product_files").upsert({ product_id: b.id, path, file_name: str(b.file_name, 150) || null, size_bytes: Number(b.size_bytes) || null, updated_at: new Date().toISOString() });
    if (error) { console.error("file_set", error); return json({ error: "db" }, 500); }
    if (old?.path && old.path !== path) await db.storage.from("downloads").remove([old.path]);
    return json({ ok: true });
  }

  if (b.action === "file_link") {
    const { data: f } = await db.from("product_files").select("path").eq("product_id", b.id).maybeSingle();
    if (!f?.path) return json({ error: "none" }, 404);
    const { data, error } = await db.storage.from("downloads").createSignedUrl(f.path, 300);
    if (error) return json({ error: "sign" }, 500);
    return json({ url: data.signedUrl });
  }

  // ===== محتوى الموقع =====
  if (b.action === "c_get") {
    const { data, error } = await db.from("site_content").select("key, value, updated_at");
    if (error) return json({ error: "db" }, 500);
    const at = (data ?? []).reduce((m, r) => (r.updated_at && r.updated_at > m ? r.updated_at : m), "");
    return json({ content: Object.fromEntries((data ?? []).map((r) => [r.key, r.value])), updated_at: at || null });
  }

  if (b.action === "c_set") {
    const rows = Object.entries(b.content ?? {}).filter(([k]) => CONTENT_KEYS.includes(k))
      .map(([k, v]) => ({ key: k, value: k === "reviews" ? cleanReviews(v) : str(v, 2000), updated_at: new Date().toISOString() }));
    if (!rows.length) return json({ error: "empty" }, 400);
    const { error } = await db.from("site_content").upsert(rows);
    if (error) { console.error("c_set", error); return json({ error: "db" }, 500); }
    await writeSnapshot();
    return json({ ok: true });
  }

  // ===== الهدايا والعروض =====
  if (b.action === "o_list") {
    const [{ data: offers, error }, { data: claims }] = await Promise.all([
      db.from("gift_offers").select("*").order("sort").order("created_at"),
      db.from("lead_claims").select("offer_id, created_at").gte("created_at", new Date(Date.now() - 7 * 864e5).toISOString()),
    ]);
    if (error) return json({ error: "db" }, 500);
    const week: Record<string, number> = {};
    (claims ?? []).forEach((c) => { week[c.offer_id] = (week[c.offer_id] ?? 0) + 1; });
    return json({ offers: (offers ?? []).map((o) => ({ ...o, week: week[o.id] ?? 0 })) });
  }
  if (b.action === "o_save") {
    const o = cleanOffer(b.offer ?? {});
    if (!o.title) return json({ error: "title", message: "اكتب عنوان العرض." }, 400);
    if (o.is_on && o.type === "file" && !o.path) return json({ error: "file", message: "ارفع ملف الهدية قبل تشغيل العرض." }, 400);
    if (o.is_on && o.type === "code" && !o.code) return json({ error: "code", message: "اكتب كود الخصم قبل تشغيل العرض." }, 400);
    if (o.starts_at && o.ends_at && o.ends_at <= o.starts_at) return json({ error: "dates", message: "تاريخ النهاية يجب أن يكون بعد البداية." }, 400);
    const id = str(b.offer?.id, 40);
    if (id && !/^[0-9a-f-]{36}$/.test(id)) return json({ error: "id" }, 400);
    let row; let old: any = null;
    if (id) {
      ({ data: old } = await db.from("gift_offers").select("path").eq("id", id).maybeSingle());
      ({ data: row } = await db.from("gift_offers").update(o).eq("id", id).select().maybeSingle());
    } else {
      const { data: last } = await db.from("gift_offers").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
      ({ data: row } = await db.from("gift_offers").insert({ ...o, sort: (last?.sort ?? 0) + 1 }).select().maybeSingle());
    }
    if (!row) return json({ error: "db" }, 500);
    if (old?.path && old.path !== row.path) await db.storage.from("downloads").remove([old.path]);
    await writeSnapshot();
    return json({ offer: row });
  }
  if (b.action === "o_del") {
    const { data: old } = await db.from("gift_offers").select("path").eq("id", b.id).maybeSingle();
    const { error } = await db.from("gift_offers").delete().eq("id", b.id);
    if (error) return json({ error: "db" }, 500);
    if (old?.path) await db.storage.from("downloads").remove([old.path]);
    await writeSnapshot();
    return json({ ok: true });
  }
  if (b.action === "o_sort") {
    const ids: string[] = Array.isArray(b.ids) ? b.ids.slice(0, 200) : [];
    await Promise.all(ids.map((id, i) => db.from("gift_offers").update({ sort: i + 1 }).eq("id", id)));
    await writeSnapshot();
    return json({ ok: true });
  }
  if (b.action === "o_link") {
    const { data: o } = await db.from("gift_offers").select("path").eq("id", b.id).maybeSingle();
    if (!o?.path) return json({ error: "none" }, 404);
    const { data, error } = await db.storage.from("downloads").createSignedUrl(o.path, 300);
    if (error) return json({ error: "sign" }, 500);
    return json({ url: data.signedUrl });
  }

  // ===== المهتمون (من أخذوا هدية أو عرضاً) =====
  if (b.action === "leads") {
    const [{ data, error }, { data: claims }] = await Promise.all([
      db.from("leads").select("id, created_at, last_at, phone, name, source, downloads").order("created_at", { ascending: false }).limit(2000),
      db.from("lead_claims").select("offer_id, phone, created_at, downloads").order("created_at", { ascending: false }).limit(5000),
    ]);
    if (error) return json({ error: "db" }, 500);
    return json({ leads: data, claims: claims ?? [] });
  }
  if (b.action === "lead_del") {
    const { error } = await db.from("leads").delete().eq("id", b.id);
    if (error) return json({ error: "db" }, 500);
    return json({ ok: true });
  }
  if (b.action === "snap") return (await writeSnapshot()) ? json({ ok: true }) : json({ error: "snapshot" }, 500);

  return json({ error: "action" }, 400);
});
