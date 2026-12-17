// صعاليك على الهاتف: منطق اللعبة كله في الخادم، فلا يرى أحد كرت غيره.
// النسخة البسيطة: الليل في التطبيق (الكل يختار في نفس الوقت)، والنهار والتصويت وجهاً لوجه،
// ومن يخرج بالتصويت يضغط بنفسه فتنكشف كرته للجميع.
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

const MIN = 3, MAX = 15, ROOMS_PER_HOUR = 15;
const BOT_NAMES = ["أحمد", "فاطمة", "سالم", "عيشة", "مريم", "يحيى", "خديجة", "إبراهيم", "زينب", "المختار", "آمنة", "الشيخ"];
const BAD = (r?: string | null) => r === "saal" || r === "shsaal";
const now = () => Date.now();
const cleanName = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("samar-play:" + s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const pick = <T>(a: T[]) => a[rand(a.length)];
function shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((x) => x.toString(16).padStart(2, "0")).join("");

type P = { id: string; user_id?: string | null; name: string; seat: number; is_host: boolean; is_bot: boolean; alive: boolean; role: string | null; last_role: string | null; ready: boolean; night: any; vote: any; log: any[]; seen_at?: string };
type Room = { id: string; code: string; version: number; phase: string; pub: any; priv: any; solo: boolean };

async function loadRoom(id: string) {
  const [{ data: room }, { data: players }] = await Promise.all([
    db.from("play_rooms").select("id,code,version,phase,pub,priv,solo").eq("id", id).single(),
    db.from("play_players").select("id,user_id,name,seat,is_host,is_bot,alive,role,last_role,ready,night,vote,log,seen_at").eq("room_id", id).order("seat"),
  ]);
  const ps = (players ?? []) as P[];
  // ثلاثة لاعبين: الليلة الأولى بلا اغتيال، الصعلوك يُسكت فقط (ويستطيع أن يُسكت نفسه)
  (ps as any).nk = ((room as Room)?.pub?.day ?? 0) <= 1; // الليلة الأولى بلا قتل في كل الأعداد (للتوازن): الشيخ يمنع من الكلام فقط
  return { room: room as Room, players: ps };
}
const later = (p: PromiseLike<unknown>) => { const q = Promise.resolve(p); try { (globalThis as any).EdgeRuntime?.waitUntil(q); } catch { /* */ } };
// يحفظ الغرفة فقط إذا لم يغيّرها أحد في نفس اللحظة
async function saveRoom(room: Room, patch: Partial<Room>) {
  const { data } = await db.from("play_rooms").update({ ...patch, version: room.version + 1, updated_at: new Date().toISOString() })
    .eq("id", room.id).eq("version", room.version).select("id");
  return !!data?.length;
}

function rolesFor(n: number) {
  // توازن جديد: صعاليك أقل (6: واحد، 7-10: اثنان، 11-14: ثلاثة، 15: أربعة)
  if (n === 3) return ["saal", "cit", "cit"];
  if (n === 4) return ["saal", "asi", "cit", "cit"];
  if (n <= 6) { const r = ["saal", "asi", "assas"]; while (r.length < n) r.push("cit"); return r; }
  const bad = n <= 10 ? 2 : n <= 14 ? 3 : 4;
  const r = ["shsaal", ...Array(bad - 1).fill("saal"), "asi", "assas"];
  while (r.length < n) r.push("cit");
  return r;
}
function deal(players: P[]) {
  for (let t = 0; t < 60; t++) {
    const r = shuffle(rolesFor(players.length));
    const repeat = players.filter((p, i) => BAD(p.last_role) && BAD(r[i])).length;
    const same = players.filter((p, i) => p.last_role && p.last_role !== "cit" && p.last_role === r[i]).length;
    if ((repeat === 0 && same === 0) || t === 59) return r;
  }
  return shuffle(rolesFor(players.length));
}
function winner(players: P[]) {
  const alive = players.filter((p) => p.alive), bad = alive.filter((p) => BAD(p.role)).length;
  if (bad === 0) return "good";
  if (bad >= alive.length - bad) return "saalik";
  return "";
}
const hist = (pub: any, e: any) => [...(pub.hist ?? []), e].slice(-40);
const nm = (players: P[], id: string | null) => players.find((p) => p.id === id)?.name ?? "";
// سجل «ماذا حدث في الليل» وأرقام كل لاعب: سرّية حتى نهاية اللعبة
const tlPush = (room: Room, e: any) => { room.priv = { ...(room.priv ?? {}) }; room.priv.tl = [...(room.priv.tl ?? []), e].slice(-80); };
const stAdd = (room: Room, id: string, k: string, n = 1) => { room.priv = { ...(room.priv ?? {}) }; const st = { ...(room.priv.st ?? {}) }; st[id] = { ...(st[id] ?? {}) }; st[id][k] = (st[id][k] ?? 0) + n; room.priv.st = st; };

// مهمة كل لاعب في الليل. الصعاليك: الصعلوك يغتال وشيخ الصعاليك يُسكت. إن بقي صعلوك واحد فعليه الأمران.
// وإن خرج الشيخ انتقل التسكيت إلى أول صعلوك (مع اغتياله).
function tasks(players: P[]) {
  const t: Record<string, string> = {}, alive = players.filter((p) => p.alive);
  const bad = alive.filter((p) => BAD(p.role)).sort((a, b) => a.seat - b.seat), sh = bad.find((p) => p.role === "shsaal");
  const silencer = bad.length <= 1 ? bad[0] : sh ?? bad[0];
  for (const p of alive) {
    if (BAD(p.role)) t[p.id] = (players as any).nk ? (p.id === silencer?.id ? "silence" : "doubt") : bad.length === 1 ? "both" : p.id === silencer?.id ? (sh ? "silence" : "both") : "kill";
    else t[p.id] = p.role === "asi" ? "save" : p.role === "assas" ? "check" : "doubt";
  }
  return t;
}
const KILLS = ["kill", "both"], SILS = ["silence", "both"];
// انقطع: لاعب حقيقي لم يتصل بالخادم منذ 30 ثانية (الهاتف يتصل كل بضع ثوانٍ ما دام التطبيق مفتوحاً)
const OFF_MS = 30000;
const off = (p: P) => !p.is_bot && now() - new Date(p.seen_at ?? 0).getTime() > OFF_MS;
// هدف الاغتيال: يُحسم حين يختار كل من عليه الاغتيال (والاختيار لا يُغيَّر). التعادل يُحسم بثبات
function killInfo(players: P[]) {
  const T = tasks(players), all = players.filter((p) => p.alive && KILLS.includes(T[p.id]));
  const ks = all.filter((p) => !!p.night?.t || !off(p)); // من انقطع ولم يختر لا يُنتظر
  if (!ks.length && ((players as any).nk || all.length)) return { ready: true, t: null as string | null }; // ليلة بلا اغتيال
  const ready = ks.length > 0 && ks.every((p) => !!p.night?.t);
  if (!ready) return { ready, t: null as string | null };
  const c = new Map<string, number>(); ks.forEach((p) => c.set(p.night.t, (c.get(p.night.t) ?? 0) + 1));
  // الأكثرية، وعند التعادل يُعتمد اختيار أول من اختار
  const max = Math.max(...c.values()), top = [...c.entries()].filter(([, n]) => n === max).map(([k]) => k);
  const first = ks.filter((p) => top.includes(p.night.t)).sort((a, b) => (a.night.at ?? 0) - (b.night.at ?? 0))[0];
  return { ready, t: first.night.t as string };
}
// ينتهي الليل حين يغتال الصعاليك ويُسكتون، ويحمي الآسي، ويسأل العسّاس. الشك اختياري.
// وإن أُسكت كل الباقين من قبل، يسقط التسكيت.
const canSilence = (players: P[], priv: any, killT: string | null) => players.some((p) => p.alive && p.id !== killT && !(priv?.silenced ?? []).includes(p.id));
const allDone = (players: P[], priv?: any) => { const T = tasks(players), kt = killInfo(players).t, sil = canSilence(players, priv, kt);
  return players.filter((p) => p.alive).every((p) => { const k = T[p.id], n = p.night ?? {};
  if (off(p)) return true; // انقطع: يكمل الليل من دونه
  return k === "doubt" ? true : k === "silence" ? !!n.s || (!!kt && !sil) : k === "both" ? !!n.t && (!!n.s || !sil) : !!n.t; }); };
// ما أُنجز في الليل حتى الآن (للعرض على كل الهواتف بلا أسماء). null = الدور غير موجود
function progOf(players: P[], priv: any) {
  const T = tasks(players), alive = players.filter((p) => p.alive), k = killInfo(players);
  const sl = alive.find((p) => SILS.includes(T[p.id])), as = alive.find((p) => T[p.id] === "check"), asi = alive.find((p) => T[p.id] === "save");
  // off: صاحب دور انقطع قبل أن ينهي مهمته (يظهر للجميع بلا اسم)
  const offSkip = alive.some((p) => off(p) && T[p.id] !== "doubt" && (KILLS.includes(T[p.id]) ? !p.night?.t : SILS.includes(T[p.id]) ? !p.night?.s : !p.night?.t));
  return { n: alive.filter((p) => !!p.night?.t || !!p.night?.s).length, of: alive.length, off: offSkip, kill: k.ready, sil: !sl ? null : k.ready && (!!sl.night?.s || !canSilence(players, priv, k.t)), check: as ? !!as.night?.t : null, save: asi ? !!asi.night?.t : null };
}
const hostOut = (players: P[]) => { const h = players.find((p) => p.is_host); return !h || !h.alive || h.is_bot || off(h); };
// المشرف هو المضيف دائماً، حتى بعد خروجه من اللعبة (يتابع ويدير). وإن انقطع، فأول لاعب باقٍ متصل
const leaderId = (players: P[]) => wakerId(players);
// من يوقظ المدينة: المضيف دائماً (حتى لو خرج من اللعبة فهو يتابع). وإن انقطع، فأول لاعب باقٍ متصل
const wakerId = (players: P[]) => { const h = players.find((p) => p.is_host); if (h && !h.is_bot && !off(h)) return h.id;
  const hs = players.filter((p) => p.alive && !p.is_bot).sort((a, b) => a.seat - b.seat); return hs.find((p) => !off(p))?.id ?? h?.id ?? null; };
const AUTO_OUT_S = 22, AUTO_WAKE_S = 5;
const DAWN_S = 3; // الصباح يُعرض على الهواتف، ثم يبدأ النهار مباشرة (شاشة واحدة بدل اثنتين)

// ===== الانتقالات =====
// الكروت على الطاولة: كل كرت مقلوب فيه دور حقيقي، ومن يأخذ كرتاً يُرفع من أمام الباقين
async function startCards(room: Room, players: P[]) {
  const roles = shuffle(rolesFor(players.length)), free = shuffle(roles.map((_, i) => i)), taken: number[] = [], got: Record<string, string> = {};
  if (!room.solo) for (const b of players.filter((p) => p.is_bot)) { const i = free.pop()!; taken.push(i); got[b.id] = roles[i]; } // في التجربة يختار اللاعب أولاً، ثم يأخذ الآليون الباقي
  const base = { day: 0, game: (room.pub.game ?? 0) + 1, solo: room.solo, hist: [], ready: [], muted: [], cfg: room.pub.cfg ?? null, city: room.pub.city ?? null, deckN: roles.length, taken };
  if (!(await saveRoom(room, { phase: "cards", pub: { ...base, dealing: true }, priv: { deck: roles } }))) return false;
  await Promise.all(players.map((p) => db.from("play_players").update({ role: got[p.id] ?? null, last_role: p.role ?? p.last_role, alive: true, ready: p.is_bot, night: null, vote: null, log: [] }).eq("id", p.id)));
  await db.from("play_rooms").update({ pub: base, version: room.version + 2 }).eq("id", room.id).eq("version", room.version + 1);
  return true;
}
const toDay = (room: Room, _players: P[]) => saveRoom(room, { phase: "day", pub: { ...room.pub, kickNote: null, day: (room.pub.day ?? 0) + 1, ready: [], vote: null, out: null, talk: null, since: now(), deadline: null } });
async function exitPlayer(room: Room, players: P[], who: P, how: string, prev: Record<string, string> = {}) {
  who.alive = false;
  const voters = Object.entries(prev).filter(([, t]) => t === who.id).map(([id]) => nm(players, id));
  const out = { id: who.id, name: who.name, role: who.role, how, voters };
  const h = hist(room.pub, { day: room.pub.day, kind: "out", name: who.name, role: who.role, how });
  tlPush(room, { k: "out", n: room.pub.day ?? 0, id: who.id, name: who.name, role: who.role, how, votes: voters.length });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", priv: room.priv, pub: { ...room.pub, out, hist: h, vote: null, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "out", priv: room.priv, pub: { ...room.pub, out, hist: h, vote: null, since: now(), deadline: null } }); // المشرف يبدأ الليل بنفسه
  if (ok) await db.from("play_players").update({ alive: false }).eq("id", who.id);
  return ok;
}
async function startNight(room: Room, players?: P[]) {
  await db.from("play_players").update({ night: null, vote: null }).eq("room_id", room.id);
  if (players) for (const p of players) if (p.alive && BAD(p.role)) stAdd(room, p.id, "daysBad");
  if (players) players.forEach((p) => (p.night = null));
  return saveRoom(room, { phase: "night", priv: room.priv ?? {}, pub: { ...room.pub, ready: [], vote: null, out: null, news: null, muted: [], prev: null, kickNote: null, allDone: false, prog: null, since: now(), deadline: null } });
}
async function resolveNight(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive), T = tasks(players), priv = { ...(room.priv ?? {}) };
  const by = (task: string) => alive.filter((p) => T[p.id] === task).map((p) => p.night?.t);
  const kill = killInfo(players).t, saveRaw = by("save")[0] ?? null;
  const silencer = alive.find((p) => SILS.includes(T[p.id])), silT = silencer?.night?.s ?? null;
  const save = saveRaw && saveRaw !== priv.lastSave ? saveRaw : null; // لا يحمي نفس الشخص ليلتين
  const victimId = kill && kill !== save ? kill : null;
  // أكثر من شُكّ فيه: يراه صاحبه وحده (وإن تعادلوا يراه كل المتعادلين)
  const dc = new Map<string, number>(); by("doubt").forEach((v) => v && dc.set(v, (dc.get(v) ?? 0) + 1));
  const dmax = dc.size ? Math.max(...dc.values()) : 0;
  const doubted = [...dc.entries()].filter(([id, n]) => n === dmax && id !== victimId).map(([id]) => id);
  const muted = silT && silT !== victimId ? silT : null;
  const asker = alive.find((p) => T[p.id] === "check" && p.night?.t), asked = asker ? players.find((p) => p.id === asker.night.t) : null;
  const dead = victimId ? [players.find((p) => p.id === victimId)!] : [];
  dead.forEach((p) => (p.alive = false));
  // الصباح نفسه عند الجميع: لا أسماء غير الضحية، ولا يُذكر من حمى ولا من سأل عنه العسّاس
  const news = {
    victim: victimId ? { id: victimId, name: nm(players, victimId), role: players.find((p) => p.id === victimId)!.role } : null,
    saved: !!kill && !victimId,
    check: asked ? { ok: BAD(asked.role) } : null, // للجميع: أصاب أم أخطأ، بلا اسم
    doubted: doubted.slice(0, 2).map((id) => ({ id, name: nm(players, id), n: dmax })), // صوت المدينة: للجميع مع عدد الأصوات
    muted: muted ? { id: muted, name: nm(players, muted) } : null,
    nokill: !!(players as any).nk,
  };
  Object.assign(priv, { lastSave: saveRaw, doubted, silenced: [...(priv.silenced ?? []), ...(silT ? [silT] : [])] });
  room.priv = priv;
  const N = room.pub.day ?? 0, who = (id: string | null | undefined) => (id ? { id, name: nm(players, id), role: players.find((p) => p.id === id)?.role ?? null } : null);
  const killers = alive.filter((p) => KILLS.includes(T[p.id]) && p.night?.t === kill);
  const asi = alive.find((p) => T[p.id] === "save"), checks = alive.filter((p) => T[p.id] === "check" && p.night?.t);
  tlPush(room, { k: "night", n: N,
    kill: kill ? { ...who(kill), by: killers.map((p) => ({ id: p.id, name: p.name, role: p.role })), died: !!victimId } : null,
    save: asi && saveRaw ? { by: who(asi.id), t: who(saveRaw), ok: !!kill && saveRaw === kill && !!save } : null,
    checks: checks.map((c) => { const t = players.find((p) => p.id === c.night.t); return { by: who(c.id), t: who(c.night.t), bad: !!t && BAD(t.role) }; }),
    mute: silT ? { by: who(silencer!.id), t: who(silT) } : null,
    doubts: alive.filter((p) => T[p.id] === "doubt" && p.night?.t).map((p) => ({ by: who(p.id), t: who(p.night.t) })),
    expelled: [] });
  if (victimId) { killers.forEach((p) => stAdd(room, p.id, "kills")); if (N <= 1) stAdd(room, victimId, "fnk"); }
  if (asi && kill && saveRaw === kill && save) stAdd(room, asi.id, "saves");
  for (const c of checks) { const t = players.find((p) => p.id === c.night.t); if (t && BAD(t.role)) stAdd(room, c.id, "checksBad"); }
  Object.assign(priv, room.priv);
  const h = hist(room.pub, { day: room.pub.day, kind: "night", victim: news.victim?.name ?? null, role: news.victim?.role ?? null });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", priv, pub: { ...room.pub, news, hist: h, winner: w, allDone: false, deadline: null } })
    : await saveRoom(room, { phase: "dawn", priv, pub: { ...room.pub, news, hist: h, muted: muted ? [muted] : [], allDone: false, since: now(), deadline: null } }); // الصباح يبقى حتى يضغط المشرف «ابدأ النهار»
  if (ok && dead.length) await Promise.all(dead.map((p) => db.from("play_players").update({ alive: false }).eq("id", p.id)));
  return ok;
}
// يتقدّم وحده إذا اكتمل شيء (مثلاً خرج لاعب فصار الباقون كلهم جاهزين)
async function advance(room: Room, players: P[]): Promise<boolean | null> {
  const ph = room.phase, pub = room.pub, late = pub.deadline && now() > pub.deadline;
  // بعد اختيار الكروت: كل لاعب يضغط «جاهز»، ثم يبدأ المضيف اللعبة (act "begin")
  if (ph === "night") {
    // لا تستيقظ المدينة وحدها أبداً: المضيف يضغط «أيقِظ المدينة» حين ينتهي الجميع
    const done = allDone(players, room.priv), prog = progOf(players, room.priv), pch = JSON.stringify(pub.prog ?? null) !== JSON.stringify(prog);
    if (!!pub.allDone !== done || pch) return saveRoom(room, { pub: { ...pub, allDone: done, prog, deadline: null } });
    return null;
  }
  if (ph === "out" && late) return startNight(room, players);
  if (ph === "dawn" && late) return toDay(room, players);
  return null;
}

// طلب الإخراج: يخرج اللاعب إذا وافق نصف الباقين على الأقل، ويُلغى إذا رفض أكثرهم أو مرّت دقيقة
async function settleKick(room: Room, players: P[]): Promise<boolean | null> {
  const pub = room.pub, k = pub.kickReq; if (!k) return null;
  const t = players.find((p) => p.id === k.id && p.alive);
  const elig = players.filter((p) => p.alive && p.id !== k.id), need = Math.max(1, Math.ceil(elig.length / 2));
  if (!t || k.no.length > elig.length - need || now() > k.until) return saveRoom(room, { pub: { ...pub, kickReq: null, kickNote: t ? { name: k.name, ok: false } : null } });
  if (k.yes.length < need) return null;
  let ok: boolean | null = true;
  room.pub = { ...pub, kickReq: null, kickNote: { name: k.name, ok: true } };
  const p0 = room.pub;
  t.alive = false;
  await db.from("play_players").update({ alive: false, vote: null }).eq("id", t.id);
  room.pub = { ...p0, hist: hist(pub, { day: p0.day, kind: "kicked", name: t.name, role: t.role }), ready: (p0.ready ?? []).filter((x: string) => x !== t.id), left: [...(p0.left ?? []), { name: t.name, role: t.role, kicked: true }] };
  const w = winner(players);
  if (w) ok = await saveRoom(room, { phase: "end", pub: { ...room.pub, winner: w, deadline: null } });
  else ok = (await advance(room, players)) ?? await saveRoom(room, { pub: room.pub });
  return ok;
}

// ===== الآليون (في وضع التجربة فقط): يلعبون بصمت وبشكل عشوائي =====
async function botTick(room: Room, players: P[]): Promise<boolean> {
  const pub = room.pub, el = now() - (pub.since ?? 0), alive = players.filter((p) => p.alive), bots = alive.filter((p) => p.is_bot);
  if (!bots.length) return false;
  if (pub.kickReq) { const k = pub.kickReq, add = bots.filter((b) => b.id !== k.id && !k.yes.includes(b.id) && !k.no.includes(b.id)).map((b) => b.id); if (add.length) { room.pub = { ...pub, kickReq: { ...k, yes: [...k.yes, ...add] } }; return (await settleKick(room, players)) ?? saveRoom(room, { pub: room.pub }); } }
  if (room.phase === "night" && el > 2500) {
    const T = tasks(players), goods = alive.filter((p) => !BAD(p.role));
    let moved = false;
    for (const b of bots.filter((b) => !b.night?.t && T[b.id] !== "silence")) {
      const mate = alive.find((p) => KILLS.includes(T[p.id]) && p.night?.t)?.night?.t;
      const t = KILLS.includes(T[b.id]) ? (mate ?? pick(goods).id) : pick(T[b.id] === "save" ? alive.filter((p) => p.id !== room.priv?.lastSave) : alive.filter((p) => p.id !== b.id)).id;
      b.night = { ...(b.night ?? {}), t, at: now() };
      if (T[b.id] === "check") { const x = players.find((p) => p.id === t)!; b.log = [...(b.log ?? []), { day: pub.day, id: x.id, name: x.name, ans: BAD(x.role) ? "صعلوك" : "صالح" }]; await db.from("play_players").update({ log: b.log }).eq("id", b.id); }
      await db.from("play_players").update({ night: b.night }).eq("id", b.id); moved = true;
    }
    const k = killInfo(players);
    if (k.ready) for (const b of bots.filter((b) => SILS.includes(T[b.id]) && !b.night?.s)) {
      const opts = alive.filter((p) => p.id !== k.t && !(room.priv?.silenced ?? []).includes(p.id));
      if (!opts.length) continue;
      b.night = { ...(b.night ?? {}), s: pick(opts).id };
      await db.from("play_players").update({ night: b.night }).eq("id", b.id); moved = true;
    }
    if (!moved && !allDone(players, room.priv)) return false;
    return (await advance(room, players)) ?? (moved ? saveRoom(room, {}) : false);
  }
  if ((room.phase === "out" || room.phase === "dawn") && el > 6000 && !alive.some((p) => !p.is_bot)) return room.phase === "out" ? startNight(room, players) : toDay(room, players);
  return false;
}

// ===== الحسابات والترتيب =====
function pubKey(): string {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}"); if (k.default) return k.default; } catch { /* */ }
  return Deno.env.get("SUPABASE_ANON_KEY")!;
}
const PUBK = pubKey(), SB_URL = Deno.env.get("SUPABASE_URL")!;
const AVATARS = ["cit", "shsal", "asi", "assas", "rawi", "saal", "shsaal"];
const phoneOf = (v: unknown) => { let d = String(v ?? "").replace(/\D/g, ""); if (d.length === 11 && d.startsWith("222")) d = d.slice(3); return /^[234]\d{7}$/.test(d) ? d : null; };
const mailOf = (phone: string) => `p222${phone}@players.samar-play.app`;
async function pinPass(phone: string, pin: string) {
  // كلمة السر الحقيقية في Supabase مشتقة من الرمز بمفتاح سري في الخادم: فلا يمكن تخمينها من خارج اللعبة
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secretKey()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`samar:${phone}:${pin}`));
  return "S1" + Array.from(new Uint8Array(sig)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 48);
}
async function grant(email: string, password: string) {
  const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: PUBK, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
  if (!r.ok) return null;
  const j = await r.json(); return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at };
}
async function userOf(jwt: unknown) {
  if (typeof jwt !== "string" || jwt.length < 20) return null;
  const { data } = await db.auth.getUser(jwt); return data?.user?.id ?? null;
}
const weekStart = () => { const d = new Date(); const day = (d.getUTCDay() + 6) % 7; d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - day); return d; };
const monthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const RANK_MIN_ACCOUNTS = 5, GLOBAL_MIN_GAMES = 10;
async function rankList(period: string) {
  const since = period === "week" ? weekStart() : period === "month" ? monthStart() : new Date(0);
  const { data } = await db.rpc("play_rank", { since: since.toISOString(), min_games: period === "all" ? GLOBAL_MIN_GAMES : 0 });
  return (data ?? []) as any[];
}
async function recordResults(room: Room, players: P[]) {
  if (room.phase !== "end" || room.pub.recorded) return false;
  if (!(await saveRoom(room, { pub: { ...room.pub, recorded: true } }))) return false;
  const humans = players.filter((p) => p.user_id && !p.is_bot), accounts = humans.length;
  if (!accounts) return true;
  const ranked = !room.solo && accounts >= RANK_MIN_ACCOUNTS, w = room.pub.winner, st = room.priv?.st ?? {};
  const G = guessList(room, players);
  const rows = humans.map((p) => {
    const won = w === "saalik" ? BAD(p.role) : !BAD(p.role), s = st[p.id] ?? {}, gOk = !!G.find((g) => g.id === p.id)?.ok;
    return { user_id: p.user_id, room_id: room.id, game_no: room.pub.game ?? 0, role: p.role, bad: BAD(p.role), won, alive_end: p.alive, players_n: players.length, accounts_n: accounts, ranked,
      points: ranked ? (won ? 20 : -5) + (gOk ? 5 : 0) : 0, guess_ok: gOk, nights: room.pub.day ?? 0, votes: s.votes ?? 0, votes_bad: s.votesBad ?? 0, first_night_killed: !!s.fnk, saves: s.saves ?? 0, checks_bad: s.checksBad ?? 0, kills: s.kills ?? 0, days_bad: s.daysBad ?? 0 };
  });
  await db.from("play_results").upsert(rows, { onConflict: "user_id,room_id,game_no", ignoreDuplicates: true });
  return true;
}
// تخمين من خرج من الصالحين: من بقي من الصعاليك؟ يُكشف في النهاية
function guessList(room: Room, players: P[]) {
  const g = room.priv?.guess ?? {};
  return Object.entries(g).map(([id, x]: [string, any]) => {
    const p = players.find((q) => q.id === id), t = (x.t ?? []).map((tid: string) => { const q = players.find((y) => y.id === tid); return { id: tid, name: q?.name ?? "", role: q?.role ?? null }; });
    const hits = t.filter((q: any) => BAD(q.role)).length;
    return { id, name: p?.name ?? "", role: p?.role ?? null, n: x.n ?? 0, need: x.need ?? t.length, t, hits, ok: hits === t.length && t.length === (x.need ?? t.length) };
  }).filter((x) => x.name);
}
// الوصايا للجميع: من كتب ومتى، والمذكور لا يظهر حتى ينكشف (يخرج) أو تنتهي اللعبة
function willsPub(room: Room, players: P[], end: boolean) {
  const g = room.priv?.guess ?? {};
  return Object.entries(g).map(([id, x]: [string, any]) => {
    const p = players.find((q) => q.id === id), tid = (x.t ?? [])[0], t = players.find((q) => q.id === tid), open = end || !t || !t.alive;
    return { id, name: p?.name ?? "", n: x.n ?? 0, open, t: open && t ? { id: t.id, name: t.name, role: t.role } : null, ok: open && t ? BAD(t.role) : null };
  }).filter((w) => w.name);
}
const BADGES = [
  { id: "kill", name: "أول غدر", ok: (a: any) => a.kills >= 1 },
  { id: "assas", name: "عسّاس لا يخطئ", ok: (a: any) => a.checksBad >= 3 },
  { id: "save", name: "المنقذ", ok: (a: any) => a.saves >= 1 },
  { id: "eye", name: "عين الصقر", ok: (a: any) => a.votes >= 20 && a.votesBad / a.votes >= 0.6 },
  { id: "streak", name: "7 انتصارات", ok: (a: any) => a.best >= 7 },
  { id: "ghost", name: "شيخ لم يُكشف", ok: (a: any) => a.ghost },
  { id: "survive", name: "3 أيام كصعلوك", ok: (a: any) => a.daysBad >= 3 },
  { id: "hunt", name: "صائد الصعاليك", ok: (a: any) => a.hunts >= 1 },
  { id: "hundred", name: "100 لعبة", ok: (a: any) => a.games >= 100 },
];
async function meData(uid: string) {
  const [{ data: prof }, { data: rs }] = await Promise.all([
    db.from("play_profiles").select("id,name,avatar,email,phone").eq("id", uid).maybeSingle(),
    db.from("play_results").select("guess_ok,role,bad,won,alive_end,players_n,ranked,points,nights,votes,votes_bad,first_night_killed,saves,checks_bad,kills,days_bad,played_at").eq("user_id", uid).order("played_at", { ascending: true }).limit(2000),
  ]);
  if (!prof) return null;
  const R = (rs ?? []) as any[];
  let cur = 0, best = 0; for (const r of R) { cur = r.won ? cur + 1 : 0; best = Math.max(best, cur); }
  const sum = (k: string) => R.reduce((a, r) => a + (typeof r[k] === "boolean" ? (r[k] ? 1 : 0) : r[k] ?? 0), 0);
  const agg = { games: R.length, wins: sum("won"), votes: sum("votes"), votesBad: sum("votes_bad"), fnk: sum("first_night_killed"), saves: sum("saves"), checksBad: sum("checks_bad"), kills: sum("kills"), daysBad: sum("days_bad"), hunts: sum("guess_ok"), best, ghost: R.some((r) => r.role === "shsaal" && r.won && r.alive_end) };
  const roles = ["saal", "shsaal", "assas", "asi", "shsal", "cit"].map((role) => { const x = R.filter((r) => r.role === role); return { role, games: x.length, wins: x.filter((r) => r.won).length }; });
  const pos = async (period: string) => { const l = await rankList(period); const i = l.findIndex((r) => r.user_id === uid); return i < 0 ? null : { pos: i + 1, points: Number(l[i].points), of: l.length }; };
  const [week, all] = await Promise.all([pos("week"), pos("all")]);
  const ws = weekStart(); const daysLeft = Math.ceil((ws.getTime() + 7 * 86400000 - now()) / 86400000);
  return { profile: { name: prof.name, avatar: prof.avatar, email: prof.email ?? "", phone: prof.phone ? "+222 " + prof.phone : "" }, stats: { ...agg, losses: agg.games - agg.wins }, roles,
    badges: BADGES.map((b) => ({ id: b.id, name: b.name, on: !!b.ok(agg) })), history: R.slice(-15).reverse(), rank: { week, all, daysLeft } };
}
async function accountAct(act: string, b: any): Promise<Response | null> {
  if (act === "auth") {
    const phone = phoneOf(b.phone), pin = String(b.pin ?? "");
    if (!phone) return json({ error: "phone" }, 400);
    if (!/^\d{6}$/.test(pin)) return json({ error: "pin" }, 400);
    const { data: lock } = await db.from("play_login_attempts").select("fails,locked_until").eq("phone", phone).maybeSingle();
    if (lock?.locked_until && new Date(lock.locked_until).getTime() > now()) return json({ error: "locked", until: lock.locked_until }, 429);
    const { data: prof } = await db.from("play_profiles").select("id,name,avatar").eq("phone", phone).maybeSingle();
    const email = mailOf(phone), password = await pinPass(phone, pin);
    if (b.mode === "signup") {
      if (prof) return json({ error: "exists" }, 409);
      const name = cleanName(b.name); if (name.length < 2) return json({ error: "name" }, 400);
      const avatar = AVATARS.includes(b.avatar) ? b.avatar : "cit";
      const { data: cu, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { phone } });
      if (error || !cu?.user) return json({ error: /already/i.test(error?.message ?? "") ? "exists" : "signup" }, 409);
      const em = String(b.email ?? "").trim().slice(0, 120);
      await db.from("play_profiles").insert({ id: cu.user.id, phone, name, avatar, email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) ? em : null });
      const session = await grant(email, password);
      return json({ session, profile: { name, avatar } });
    }
    if (!prof) return json({ error: "no_account" }, 404);
    const session = await grant(email, password);
    if (!session) {
      const fails = (lock?.fails ?? 0) + 1, locked = fails >= 5;
      await db.from("play_login_attempts").upsert({ phone, fails: locked ? 0 : fails, locked_until: locked ? new Date(now() + 15 * 60000).toISOString() : null });
      return json({ error: locked ? "locked" : "bad_pin", left: locked ? 0 : 5 - fails }, 401);
    }
    if (lock) await db.from("play_login_attempts").delete().eq("phone", phone);
    return json({ session, profile: { name: prof.name, avatar: prof.avatar } });
  }
  if (act === "me" || act === "profile" || act === "rank") {
    const uid = await userOf(b.jwt); if (!uid) return json({ error: "auth" }, 401);
    if (act === "profile") {
      const patch: any = {};
      if (b.name !== undefined) { const n = cleanName(b.name); if (n.length < 2) return json({ error: "name" }, 400); patch.name = n; }
      if (b.avatar !== undefined && AVATARS.includes(b.avatar)) patch.avatar = b.avatar;
      if (b.email !== undefined) { const em = String(b.email).trim().slice(0, 120); patch.email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em) ? em : null; }
      await db.from("play_profiles").update(patch).eq("id", uid);
    }
    if (act === "rank") {
      const period = ["week", "month", "all"].includes(b.period) ? b.period : "week";
      const l = await rankList(period), i = l.findIndex((r) => r.user_id === uid);
      return json({ period, list: l.slice(0, 50).map((r, k) => ({ pos: k + 1, name: r.name, avatar: r.avatar, points: Number(r.points), games: Number(r.games), wins: Number(r.wins), me: r.user_id === uid })), me: i < 0 ? null : { pos: i + 1, points: Number(l[i].points) }, minGames: period === "all" ? GLOBAL_MIN_GAMES : 0 });
    }
    const d = await meData(uid); if (!d) return json({ error: "no_profile" }, 404);
    return json(d);
  }
  return null;
}

const ROLE_AR: Record<string, string> = { cit: "مواطن صالح", shsal: "شيخ الصالحين", asi: "آسي", assas: "عسّاس", saal: "صعلوك", shsaal: "شيخ الصعاليك" };
function view(room: Room, players: P[], me: P) {
  const end = room.phase === "end", T = tasks(players);
  const list = players.map((p) => ({
    id: p.id, name: p.name, seat: p.seat, host: p.is_host, bot: p.is_bot, alive: p.alive,
    role: end || !p.alive || (p.role === "shsal" && room.pub.shsalShown === p.id) ? p.role : null,
    ready: room.phase === "cards" ? p.ready : undefined,
    done: undefined,
  }));
  const mine: any = { id: me.id, name: me.name, host: me.is_host, alive: me.alive, role: me.role, roleAr: me.role ? ROLE_AR[me.role] : null, night: me.night, log: me.log, vote: me.vote, task: me.alive ? T[me.id] : null };
  if (BAD(me.role)) {
    mine.team = players.filter((p) => BAD(p.role) && p.id !== me.id).map((p) => ({ id: p.id, name: p.name, alive: p.alive, role: p.role, task: T[p.id], t: room.phase === "night" ? p.night?.t ?? null : null }));
    if (room.phase === "night") { const k = killInfo(players); mine.kill = k.ready ? { id: k.t, name: nm(players, k.t) } : null; }
    mine.silenced = room.priv?.silenced ?? [];
    if (room.phase === "night") mine.canSil = canSilence(players, room.priv, mine.kill?.id ?? null);
  }
  // سؤال العسّاس الليلة: لا يظهر جوابه إلا في الصباح
  if (me.role === "assas" && room.phase === "night") mine.log = (me.log ?? []).map((l: any) => (l.day === room.pub.day ? { ...l, ans: null, wait: true } : l));
  if (me.role === "assas" && room.phase === "dawn") mine.asked = (me.log ?? []).find((l: any) => l.day === room.pub.day) ?? null;
  mine.leader = leaderId(players) === me.id;
  mine.waker = wakerId(players) === me.id;
  if (me.role === "asi") mine.lastSave = room.priv?.lastSave ?? null;
  mine.selfUsed = !!(room.priv?.selfUsed ?? {})[me.id];
  if (room.phase === "dawn" || (room.phase === "end" && room.pub.news)) mine.doubted = (room.priv?.doubted ?? []).includes(me.id);
  if (!me.alive && !BAD(me.role) && !end) { mine.guess = room.priv?.guess?.[me.id]?.t ?? null; mine.guessNeed = players.some((p) => p.alive && BAD(p.role)) ? 1 : 0; }
  return { wills: willsPub(room, players, end), code: room.code, version: room.version, phase: room.phase, solo: room.solo, pub: room.pub, players: list, me: mine, now: now(), tl: end ? room.priv?.tl ?? [] : undefined, guesses: end ? guessList(room, players) : undefined };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const act = String(b.act ?? "");
  const accRes = await accountAct(act, b); if (accRes) return accRes;

  // إنشاء غرفة، أو الدخول إليها، أو الرجوع إلى مقعدك
  if (act === "create" || act === "join" || act === "solo") {
    const name = cleanName(b.name);
    if (name.length < 2) return json({ error: "name" }, 400);
    let room: Room | null = null;
    if (act !== "join") {
      const ip = await sha("ip:" + ((req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "x"));
      const { count } = await db.from("play_rooms").select("id", { count: "exact", head: true }).eq("creator_ip", ip).gte("created_at", new Date(now() - 3600000).toISOString());
      if ((count ?? 0) >= ROOMS_PER_HOUR) return json({ error: "too_many" }, 429);
      later(db.from("play_rooms").delete().lt("updated_at", new Date(now() - 24 * 3600000).toISOString()));
      for (let i = 0; i < 8 && !room; i++) {
        const code = String(1000 + rand(9000));
        const { data, error } = await db.from("play_rooms").insert({ code, phase: "lobby", solo: act === "solo", creator_ip: ip, pub: { day: 0, game: 0, solo: act === "solo", city: String(b.city ?? "").replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 22) || null } }).select("id,code,version,phase,pub,priv,solo").single();
        if (!error) room = data as Room;
      }
      if (!room) return json({ error: "busy" }, 503);
    } else {
      const code = String(b.code ?? "").replace(/\D/g, "").slice(0, 4);
      const { data } = await db.from("play_rooms").select("id,code,version,phase,pub,priv,solo").eq("code", code).maybeSingle();
      if (!data || (data as Room).solo) return json({ error: "no_room" }, 404);
      room = data as Room;
    }
    const { players } = await loadRoom(room.id);
    const token = newToken(), hash = await sha(token), uid = await userOf(b.jwt);
    const mineSeat = uid ? players.find((p) => p.user_id === uid) : null;
    if (mineSeat) {
      // نفس الحساب: يرجع إلى مقعده مباشرة
      await db.from("play_players").update({ token_hash: hash, seen_at: new Date().toISOString() }).eq("id", mineSeat.id);
      await saveRoom(room, {});
      return json({ token, code: room.code, room: room.id, rejoined: true });
    }
    const same = players.find((p) => p.name === name && !p.is_bot);
    if (same) {
      // نفس الاسم: إذا لم يظهر صاحبه منذ 25 ثانية، نعيد له مقعده
      if (now() - new Date(same.seen_at ?? 0).getTime() < 25000) return json({ error: room.phase === "lobby" ? "name_taken" : "seat_busy" }, 409);
      await db.from("play_players").update({ token_hash: hash, seen_at: new Date().toISOString() }).eq("id", same.id);
      await saveRoom(room, {});
      return json({ token, code: room.code, room: room.id, rejoined: true });
    }
    if (room.phase !== "lobby") return json({ error: "started" }, 409);
    if (room.pub?.closed) return json({ error: "closed" }, 409);
    if (players.length >= MAX) return json({ error: "full" }, 409);
    const seat = players.length ? Math.max(...players.map((p) => p.seat)) + 1 : 1;
    const { error } = await db.from("play_players").insert({ room_id: room.id, token_hash: hash, name, seat, is_host: act !== "join", user_id: uid, seen_at: new Date().toISOString() });
    if (error) return json({ error: "db" }, 500);
    if (act === "solo") {
      const n = Math.max(2, Math.min(9, parseInt(b.bots) || 5)); // عدد اللاعبين الآليين (المجموع = n + أنت)
      const names = shuffle(BOT_NAMES.filter((x) => x !== name)).slice(0, n);
      await db.from("play_players").insert(names.map((bn, i) => ({ room_id: room!.id, token_hash: "bot:" + newToken(), name: bn, seat: i + 2, is_bot: true, ready: true })));
      const fresh = await loadRoom(room.id);
      await startCards(fresh.room, fresh.players);
    } else await saveRoom(room, {});
    return json({ token, code: room.code, room: room.id });
  }

  const token = String(b.token ?? "");
  if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: "token" }, 401);
  const { data: meRow } = await db.from("play_players").select("id,room_id").eq("token_hash", await sha(token)).maybeSingle();
  if (!meRow) return json({ error: "token" }, 401);
  later(db.from("play_players").update({ seen_at: new Date().toISOString() }).eq("id", meRow.id));

  let firstPhase = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const { room, players } = await loadRoom(meRow.room_id);
    const me = players.find((p) => p.id === meRow.id)!;
    me.seen_at = new Date().toISOString(); // من يطلب الآن متصل
    if (attempt === 0) firstPhase = room.phase;
    else if (act !== "state" && room.phase !== firstPhase) return json(view(room, players, me));
    const alive = players.filter((p) => p.alive);
    const isAlive = (id: unknown) => typeof id === "string" && alive.some((p) => p.id === id);
    const ph = room.phase, pub = room.pub ?? {};
    let ok: boolean | null = true;
    const fresh = async () => { const a = await loadRoom(meRow.room_id); return json(view(a.room, a.players, a.players.find((p) => p.id === me.id)!)); };

    switch (act) {
      case "state": {
        if (ph === "end" && !pub.recorded) { await recordResults(room, players); return fresh(); }
        if (pub.kickReq && now() > pub.kickReq.until) { await settleKick(room, players); return fresh(); }
        if (room.solo && await botTick(room, players)) return fresh();
        const r = await advance(room, players);
        if (r === false) continue;
        return r ? fresh() : json(view(room, players, me));
      }
      case "start": {
        if (!me.is_host) return json({ error: "host_only" }, 403);
        if (ph !== "lobby" && ph !== "end") return json({ error: "phase" }, 409);
        if (players.length < MIN) return json({ error: "min", min: MIN }, 409);
        if (ph === "end" && !pub.recorded) { await recordResults(room, players); continue; }
        ok = await startCards(room, players); break;
      }
      case "pick": {
        // يختار كرتاً من الكروت المتبقية على الطاولة
        if (ph !== "cards") return json({ error: "phase" }, 409);
        if (me.role) return json(view(room, players, me));
        const i = Number(b.i), deck: string[] = room.priv?.deck ?? [];
        if (!Number.isInteger(i) || i < 0 || i >= deck.length) return json({ error: "pick" }, 400);
        if ((pub.taken ?? []).includes(i)) return json({ error: "taken" }, 409);
        if (!(await saveRoom(room, { pub: { ...pub, taken: [...(pub.taken ?? []), i] } }))) continue;
        await db.from("play_players").update({ role: deck[i] }).eq("id", me.id);
        if (room.solo) { const left = shuffle(deck.map((_, k) => k).filter((k) => k !== i && !(pub.taken ?? []).includes(k)));
          await Promise.all(players.filter((p) => p.is_bot && !p.role).map((p, k) => db.from("play_players").update({ role: deck[left[k]] }).eq("id", p.id))); }
        return fresh();
      }
      case "ready": {
        if (ph !== "cards") return json({ error: "phase" }, 409);
        if (!me.role) return json({ error: "pick" }, 409);
        await db.from("play_players").update({ ready: true }).eq("id", me.id); me.ready = true;
        ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
      }
      case "begin": {
        // المضيف يبدأ اللعبة بعد أن يضغط الجميع «جاهز»
        if (me.id !== leaderId(players) || ph !== "cards") return json({ error: "phase" }, 409);
        if (!players.every((p) => p.ready && p.role)) return json({ error: "not_ready" }, 409);
        ok = await toDay(room, players); break;
      }
      case "votedout": {
        // خرجت بالتصويت وجهاً لوجه: اللاعب نفسه يضغط، فتنكشف كرته عند الجميع
        if (ph !== "day" || !me.alive) return json({ error: "phase" }, 409);
        if ((pub.day ?? 0) <= 1) return json({ error: "first_day" }, 409); // النهار الأول للتعارف: لا تصويت
        ok = await exitPlayer(room, players, me, "vote"); break;
      }
      case "voteout": {
        // المضيف يُخرج من نال أكثر الأصوات (إن لم يضغط اللاعب بنفسه)
        if (me.id !== leaderId(players) || ph !== "day") return json({ error: "phase" }, 409); // المضيف ما دام في اللعبة، وإن خرج فأول لاعب باقٍ
        if ((pub.day ?? 0) <= 1) return json({ error: "first_day" }, 409);
        const t = players.find((p) => p.id === b.id && p.alive);
        if (!t) return json({ error: "pick" }, 400);
        ok = await exitPlayer(room, players, t, "vote"); break;
      }
      case "sleep": {
        // المضيف ينهي النهار (لم يخرج أحد، أو بعد الخروج)
        if (me.id !== leaderId(players) || (ph !== "day" && ph !== "out")) return json({ error: "phase" }, 409);
        ok = await startNight(room, players); break;
      }
      case "daystart": {
        // المشرف يبدأ النهار بعد أن يقرأ الجميع ما حدث في الليل
        if (me.id !== leaderId(players) || ph !== "dawn") return json({ error: "phase" }, 409);
        ok = await toDay(room, players); break;
      }
      case "wake": {
        // المضيف يوقظ المدينة حين ينتهي أصحاب الأدوار
        if (me.id !== wakerId(players) || ph !== "night") return json({ error: "phase" }, 409);
        if (!allDone(players, room.priv)) return json({ error: "not_done" }, 409);
        ok = await resolveNight(room, players); break;
      }
      case "night": {
        if (ph !== "night" || !me.alive) return json({ error: "phase" }, 409);
        const T = tasks(players)[me.id];
        if (b.s !== undefined) {
          // التسكيت: بعد أن يُحسم الاغتيال، ولا يُسكت من سيُغتال، ولا من أُسكت من قبل
          if (!SILS.includes(T)) return json({ error: "pick" }, 400);
          const k = killInfo(players);
          if (!k.ready) return json({ error: "wait_kill" }, 409);
          if (!isAlive(b.s) || b.s === k.t) return json({ error: "sil_kill" }, 409);
          if ((room.priv?.silenced ?? []).includes(b.s)) return json({ error: "sil_twice" }, 409);
          const n = { ...(me.night ?? {}), s: b.s };
          await db.from("play_players").update({ night: n }).eq("id", me.id); me.night = n;
          ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
        }
        if (!isAlive(b.t) || (b.t === me.id && T !== "save")) return json({ error: "pick" }, 400);
        if (KILLS.includes(T) && me.night?.t) return json(view(room, players, me)); // الاغتيال لا يُغيَّر بعد اختياره
        if (T === "save" && b.t === room.priv?.lastSave) return json({ error: "save" }, 409);
        if (KILLS.includes(T) && BAD(players.find((p) => p.id === b.t)?.role)) return json({ error: "pick" }, 400); // لا يغدر الصعلوك برفيقه
        if (T === "check" && me.night?.t) return json(view(room, players, me)); // العسّاس لا يغيّر بعد أن يرى الجواب
        if (T === "check") { const x = players.find((p) => p.id === b.t)!; me.log = [...(me.log ?? []), { day: pub.day, name: x.name, id: x.id, ans: BAD(x.role) ? "صعلوك" : "صالح" }]; await db.from("play_players").update({ log: me.log }).eq("id", me.id); }
        const n2 = { ...(me.night ?? {}), t: b.t, at: now() };
        await db.from("play_players").update({ night: n2 }).eq("id", me.id); me.night = n2;
        ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
      }
      case "lockroom": {
        if (!me.is_host || ph !== "lobby") return json({ error: "phase" }, 409);
        ok = await saveRoom(room, { pub: { ...pub, closed: !pub.closed } }); break;
      }
      case "cfg": {
        if (!me.is_host || (ph !== "lobby" && ph !== "end" && !room.solo)) return json({ error: "phase" }, 409);
        const ids = players.map((p) => p.id), cfg = { ...(pub.cfg ?? {}) };
        if (Array.isArray(b.order)) cfg.order = [...new Set(b.order.filter((x: unknown) => typeof x === "string" && ids.includes(x as string)))];
        if (typeof b.rotate === "boolean") cfg.rotate = b.rotate;
        if (b.after === "vote" || b.after === "ready") cfg.after = b.after;
        for (const k of ["nominate", "secret", "def"]) if (typeof b[k] === "boolean") cfg[k] = b[k];
        ok = await saveRoom(room, { pub: { ...pub, cfg } }); break;
      }
      case "guess": {
        // الوصية: من خرج من الصالحين يختار شخصاً واحداً يظنه صعلوكاً. تبقى مختومة حتى ينكشف أو تنتهي اللعبة
        if (me.alive || BAD(me.role) || !["day", "vote", "night", "out", "dawn"].includes(ph)) return json({ error: "phase" }, 409);
        if (room.priv?.guess?.[me.id]) return json({ error: "done" }, 409);
        if (!alive.some((p) => BAD(p.role))) return json({ error: "pick" }, 400);
        const t = [...new Set(Array.isArray(b.t) ? b.t : [])].filter((x) => isAlive(x) && x !== me.id) as string[];
        if (t.length !== 1) return json({ error: "pick" }, 400);
        const priv = { ...(room.priv ?? {}) }; priv.guess = { ...(priv.guess ?? {}), [me.id]: { t, n: pub.day ?? 0, need: 1 } };
        ok = await saveRoom(room, { priv }); break;
      }
      case "reveal_shsal": {
        if (me.role !== "shsal" || !me.alive || ph !== "day" || pub.shsalShown) return json({ error: "no" }, 403);
        ok = await saveRoom(room, { pub: { ...pub, shsalShown: me.id } }); break;
      }
      case "kick": {
        // المضيف يقترح إخراج لاعب (مثلاً انقطع عنه الإنترنت)، ولا يخرج إلا إذا وافق نصف اللاعبين على الأقل
        if (!me.is_host) return json({ error: "host_only" }, 403);
        const t = players.find((p) => p.id === b.id && p.id !== me.id);
        if (!t) return json({ error: "no" }, 404);
        if (ph === "lobby") { await db.from("play_players").delete().eq("id", t.id); ok = await saveRoom(room, {}); break; }
        if (!t.alive || ph === "end") return json({ error: "phase" }, 409);
        room.pub = { ...pub, kickReq: { id: t.id, name: t.name, yes: [me.id], no: [], until: now() + 60000 } };
        ok = (await settleKick(room, players)) ?? await saveRoom(room, { pub: room.pub }); break;
      }
      case "kickvote": {
        const k = pub.kickReq;
        if (!k || !me.alive || me.id === k.id) return json({ error: "phase" }, 409);
        const yes = new Set(k.yes), no = new Set(k.no); yes.delete(me.id); no.delete(me.id); (b.yes ? yes : no).add(me.id);
        room.pub = { ...pub, kickReq: { ...k, yes: [...yes], no: [...no] } };
        ok = (await settleKick(room, players)) ?? await saveRoom(room, { pub: room.pub }); break;
      }
      case "leave": {
        // الخروج من الغرفة في أي وقت. في وسط اللعبة يخرج اللاعب ويُكشف كرته
        if (ph === "lobby" || ph === "end" || !me.alive) {
          if (ph === "lobby" && !me.is_host) await db.from("play_players").delete().eq("id", me.id);
          await saveRoom(room, {}); return json({ left: true });
        }
        me.alive = false;
        await db.from("play_players").update({ alive: false, vote: null }).eq("id", me.id);
        room.pub = { ...pub, hist: hist(pub, { day: pub.day, kind: "left", name: me.name, role: me.role }), ready: (pub.ready ?? []).filter((x: string) => x !== me.id), left: [...(pub.left ?? []), { name: me.name, role: me.role }] };
        const w = winner(players);
        if (w) await saveRoom(room, { phase: "end", pub: { ...room.pub, winner: w, deadline: null } });
        else if ((await advance(room, players)) === null) await saveRoom(room, { pub: room.pub });
        return json({ left: true });
      }
      default: return json({ error: "act" }, 400);
    }
    if (!ok) continue;
    return fresh();
  }
  return json({ error: "busy" }, 503);
});
