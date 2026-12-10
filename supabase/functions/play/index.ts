// سَمَر — «صعاليك على الهاتف»: منطق اللعبة كله في الخادم، فلا يرى أحد كرت غيره.
// اللعب بلا راوٍ: الكل يمسك هاتفه في الليل ويختار اسماً (لكل دور مهمة)، والنهار كلام مفتوح، والتصويت مكشوف.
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

const MIN = 3, MAX = 15, NIGHT_S = 30, VOTE_S = 30, EXTRA_S = 10, AUTO_S = 9, ROOMS_PER_HOUR = 15;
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

type P = { id: string; name: string; seat: number; is_host: boolean; is_bot: boolean; alive: boolean; role: string | null; last_role: string | null; ready: boolean; night: any; vote: any; log: any[]; seen_at?: string };
type Room = { id: string; code: string; version: number; phase: string; pub: any; priv: any; solo: boolean };

async function loadRoom(id: string) {
  const [{ data: room }, { data: players }] = await Promise.all([
    db.from("play_rooms").select("id,code,version,phase,pub,priv,solo").eq("id", id).single(),
    db.from("play_players").select("id,name,seat,is_host,is_bot,alive,role,last_role,ready,night,vote,log,seen_at").eq("room_id", id).order("seat"),
  ]);
  return { room: room as Room, players: (players ?? []) as P[] };
}
const later = (p: PromiseLike<unknown>) => { const q = Promise.resolve(p); try { (globalThis as any).EdgeRuntime?.waitUntil(q); } catch { /* */ } };
// يحفظ الغرفة فقط إذا لم يغيّرها أحد في نفس اللحظة
async function saveRoom(room: Room, patch: Partial<Room>) {
  const { data } = await db.from("play_rooms").update({ ...patch, version: room.version + 1, updated_at: new Date().toISOString() })
    .eq("id", room.id).eq("version", room.version).select("id");
  return !!data?.length;
}

function rolesFor(n: number) {
  // الأعداد الصغيرة: صعلوك واحد يغدر ويُسكت معاً
  if (n === 3) return ["saal", "cit", "cit"];
  if (n === 4) return ["saal", "asi", "cit", "cit"];
  if (n === 5) return ["saal", "asi", "assas", "cit", "cit"];
  const bad = n <= 8 ? 2 : n <= 12 ? 3 : 4;
  const r = ["shsaal", ...Array(bad - 1).fill("saal"), "asi", "assas", "shsal"];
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

// مهمة كل لاعب في الليل. الصعلوك يغدر والشيخ يُسكت. إذا خرج الشيخ ورث الإسكاتَ أقدمُ صعلوك (إن بقي اثنان أو أكثر)،
// وإذا بقي صعلوك واحد أو الشيخ وحده فمهمته الغدر فقط. وظهور الشيخ صالحاً للعسّاس لا يُورث.
function tasks(players: P[]) {
  const alive = players.filter((p) => p.alive), t: Record<string, string> = {};
  const saal = alive.filter((p) => p.role === "saal").sort((a, b) => a.seat - b.seat), sh = alive.find((p) => p.role === "shsaal");
  for (const p of alive) t[p.id] = p.role === "asi" ? "save" : p.role === "assas" ? "check" : p.role === "saal" ? "kill" : p.role === "shsaal" ? "mute" : "doubt";
  if (sh && !saal.length) t[sh.id] = "kill";
  if (!sh && saal.length >= 2) t[saal[0].id] = "mute";
  if (!sh && saal.length === 1 && !players.some((p) => p.role === "shsaal")) t[saal[0].id] = "killmute"; // لعبة صغيرة
  return t;
}

// ===== الانتقالات =====
async function startCards(room: Room, players: P[]) {
  const roles = deal(players);
  const base = { day: 0, game: (room.pub.game ?? 0) + 1, solo: room.solo, hist: [], ready: [], muted: [] };
  if (!(await saveRoom(room, { phase: "cards", pub: { ...base, dealing: true }, priv: {} }))) return false;
  await Promise.all(players.map((p, i) => db.from("play_players").update({ role: roles[i], last_role: p.role ?? p.last_role, alive: true, ready: p.is_bot, night: null, vote: null, log: [] }).eq("id", p.id)));
  await db.from("play_rooms").update({ pub: base, version: room.version + 2 }).eq("id", room.id).eq("version", room.version + 1);
  return true;
}
const toDay = (room: Room) => saveRoom(room, { phase: "day", pub: { ...room.pub, kickNote: null, day: (room.pub.day ?? 0) + 1, ready: [], vote: null, out: null, since: now(), deadline: null } });
// التصويت: 30 ثانية للجميع، ومن تأخر نُنبّهه ونعطيه 10 ثوانٍ. لا خيار «لا أحد».
// من عليه أكثر الأصوات يبرّر (إن لم يبرّر من قبل، والمُسكَت لا يبرّر)، ثم يصوّت الجميع من جديد.
// إذا تعادل من برّروا كلهم: «قفل» بينهم فقط، وهم لا يصوّتون. وإذا تعادلوا في القفل لا يخرج أحد.
async function startVote(room: Room, stage: string, cands: string[] | null, J: string[]) {
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id);
  const timed = stage !== "def", defs = (room.pub.vote?.defs ?? 0) + (stage === "def" ? 1 : 0);
  return saveRoom(room, { phase: "vote", pub: { ...room.pub, ready: [], vote: { stage, cands, J, defs: room.phase === "vote" ? defs : (stage === "def" ? 1 : 0) }, since: now(), deadline: timed ? now() + VOTE_S * 1000 : null } });
}
const voters = (room: Room, players: P[]) => players.filter((p) => p.alive && !(room.pub.vote?.stage === "lock" && room.pub.vote.cands.includes(p.id)));
function tally(room: Room, players: P[]) {
  const c = new Map<string, number>();
  for (const p of voters(room, players)) if (p.vote) c.set(p.vote, (c.get(p.vote) ?? 0) + (p.role === "shsal" && room.pub.shsalShown === p.id ? 2 : 1));
  const max = c.size ? Math.max(...c.values()) : 0;
  return [...c.entries()].filter(([, n]) => n === max).map(([k]) => k);
}
const ballots = (players: P[]) => Object.fromEntries(players.filter((p) => p.alive && p.vote).map((p) => [p.id, p.vote]));
async function afterBallots(room: Room, players: P[]) {
  const v = room.pub.vote, top = tally(room, players), prev = ballots(players);
  const selfers = players.filter((p) => p.alive && p.vote === p.id).map((p) => p.id);
  if (selfers.length) { const priv = { ...(room.priv ?? {}) }; priv.selfUsed = { ...(priv.selfUsed ?? {}), ...Object.fromEntries(selfers.map((id) => [id, true])) }; room.priv = priv; await db.from("play_rooms").update({ priv }).eq("id", room.id); }
  room.pub = { ...room.pub, prev };
  const nobody = () => saveRoom(room, { phase: "out", pub: { ...room.pub, vote: null, out: null, since: now(), deadline: now() + AUTO_S * 1000 } });
  if (!top.length) return nobody();
  if (top.length === 1 && (v.stage === "lock" || (v.J ?? []).includes(top[0]))) return exitPlayer(room, players, players.find((p) => p.id === top[0])!, "vote", prev);
  if (v.stage === "lock") return nobody();
  const justified = new Set([...(v.J ?? []), ...(room.pub.muted ?? [])]);
  const fresh = top.filter((id) => !justified.has(id));
  if (fresh.length && (v.defs ?? 0) < 2) return startVote(room, "def", fresh, [...(v.J ?? []), ...fresh]);
  if (top.length === 1) return exitPlayer(room, players, players.find((p) => p.id === top[0])!, "vote", prev);
  return startVote(room, "lock", top, v.J ?? []);
}
async function exitPlayer(room: Room, players: P[], who: P, how: string, prev: Record<string, string> = {}) {
  who.alive = false;
  const voters = Object.entries(prev).filter(([, t]) => t === who.id).map(([id]) => nm(players, id));
  const out = { id: who.id, name: who.name, role: who.role, how, voters };
  const h = hist(room.pub, { day: room.pub.day, kind: "out", name: who.name, role: who.role, how });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", pub: { ...room.pub, out, hist: h, vote: null, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "out", pub: { ...room.pub, out, hist: h, vote: null, since: now(), deadline: now() + AUTO_S * 1000 } });
  if (ok) await db.from("play_players").update({ alive: false }).eq("id", who.id);
  return ok;
}
async function startNight(room: Room) {
  await db.from("play_players").update({ night: null, vote: null }).eq("room_id", room.id);
  return saveRoom(room, { phase: "night", pub: { ...room.pub, ready: [], vote: null, out: null, news: null, muted: [], prev: null, kickNote: null, since: now(), deadline: now() + NIGHT_S * 1000 } });
}
function topOf(ids: (string | null | undefined)[]) {
  const c = new Map<string, number>(); ids.forEach((v) => v && c.set(v, (c.get(v) ?? 0) + 1));
  if (!c.size) return { id: null as string | null, n: 0 };
  const max = Math.max(...c.values()), top = [...c.entries()].filter(([, n]) => n === max).map(([k]) => k);
  return { id: pick(top), n: max };
}
async function resolveNight(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive), T = tasks(players), priv = { ...(room.priv ?? {}) };
  const by = (task: string) => [...alive.filter((p) => T[p.id] === task).map((p) => p.night?.t), ...(task === "kill" || task === "mute" ? alive.filter((p) => T[p.id] === "killmute").map((p) => task === "kill" ? p.night?.t : p.night?.m) : [])];
  const kill = topOf(by("kill")).id, saveRaw = by("save")[0] ?? null;
  const save = saveRaw && saveRaw !== priv.lastSave ? saveRaw : null; // لا ينقذ نفس الشخص ليلتين
  const victimId = kill && kill !== save ? kill : null;
  let mute = topOf(by("mute")).id; if (mute === victimId || mute === priv.lastMute) mute = null;
  const doubt = topOf(by("doubt"));
  const misses = { ...(priv.misses ?? {}) }, penal: string[] = [], expelled: P[] = [];
  for (const p of alive) {
    if (p.night) continue;
    misses[p.id] = (misses[p.id] ?? 0) + 1;
    if (misses[p.id] >= 2) expelled.push(p); else penal.push(p.id);
  }
  const dead = [victimId ? players.find((p) => p.id === victimId)! : null, ...expelled].filter(Boolean) as P[];
  dead.forEach((p) => (p.alive = false));
  const mutedAll = [...new Set([mute, ...penal].filter((x) => x && !dead.some((d) => d.id === x)))] as string[];
  const news = {
    victim: victimId ? { id: victimId, name: nm(players, victimId), role: players.find((p) => p.id === victimId)!.role } : null,
    expelled: expelled.map((p) => ({ id: p.id, name: p.name, role: p.role })),
    muted: mutedAll.map((id) => ({ id, name: nm(players, id), penalty: penal.includes(id) })),
    doubt: doubt.id && players.find((p) => p.id === doubt.id)?.alive ? { id: doubt.id, name: nm(players, doubt.id), n: doubt.n } : null,
  };
  Object.assign(priv, { lastMute: mute, lastSave: saveRaw, misses });
  const h = hist(room.pub, { day: room.pub.day, kind: "night", victim: news.victim?.name ?? null, role: news.victim?.role ?? null });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", priv, pub: { ...room.pub, news, hist: h, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "dawn", priv, pub: { ...room.pub, news, hist: h, muted: mutedAll, since: now(), deadline: now() + AUTO_S * 1000 } });
  if (ok && dead.length) await Promise.all(dead.map((p) => db.from("play_players").update({ alive: false }).eq("id", p.id)));
  return ok;
}
// يتقدّم وحده إذا اكتمل شيء (مثلاً خرج لاعب فصار الباقون كلهم جاهزين)
async function advance(room: Room, players: P[]): Promise<boolean | null> {
  const alive = players.filter((p) => p.alive), ph = room.phase, pub = room.pub, late = pub.deadline && now() > pub.deadline;
  if (ph === "cards" && players.every((p) => p.ready)) return toDay(room);
  if (ph === "day" && alive.every((p) => (pub.ready ?? []).includes(p.id))) return startVote(room, "vote", null, []);
  if (ph === "vote" && pub.vote && pub.vote.stage !== "def") {
    if (voters(room, players).every((p) => p.vote)) return afterBallots(room, players);
    if (late && !pub.vote.warn) return saveRoom(room, { pub: { ...pub, vote: { ...pub.vote, warn: true }, deadline: now() + EXTRA_S * 1000 } });
    if (late) {
      // التصويت إجباري: من لم يصوّت يُحسب صوته على نفسه (مرة واحدة في اللعبة)، ومن استعملها ننتظره 10 ثوانٍ أخرى
      const priv = { ...(room.priv ?? {}) }, used = { ...(priv.selfUsed ?? {}) }, missing = voters(room, players).filter((p) => !p.vote);
      const canSelf = (p: P) => !used[p.id] && (pub.vote.stage !== "lock");
      const auto = missing.filter(canSelf), still = missing.filter((p) => !canSelf(p));
      for (const p of auto) { p.vote = p.id; used[p.id] = true; await db.from("play_players").update({ vote: p.id }).eq("id", p.id); }
      priv.selfUsed = used;
      if (still.length) return saveRoom(room, { priv, pub: { ...pub, vote: { ...pub.vote, warn: true, auto: auto.map((p) => p.id) }, deadline: now() + EXTRA_S * 1000 } });
      room.priv = priv; await db.from("play_rooms").update({ priv }).eq("id", room.id);
      return afterBallots(room, players);
    }
  }
  if (ph === "night" && (late || alive.every((p) => p.night))) return resolveNight(room, players);
  if (ph === "out" && late) return startNight(room);
  if (ph === "dawn" && late) return toDay(room);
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
  // إذا كان صوت أحد عليه نلغيه
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id).eq("vote", t.id);
  players.forEach((p) => { if (p.vote === t.id) p.vote = null; });
  room.pub = { ...p0, hist: hist(pub, { day: p0.day, kind: "kicked", name: t.name, role: t.role }), ready: (p0.ready ?? []).filter((x: string) => x !== t.id), left: [...(p0.left ?? []), { name: t.name, role: t.role, kicked: true }],
    vote: p0.vote ? { ...p0.vote, cands: p0.vote.cands ? p0.vote.cands.filter((x: string) => x !== t.id) : p0.vote.cands } : p0.vote };
  const w = winner(players);
  if (w) ok = await saveRoom(room, { phase: "end", pub: { ...room.pub, winner: w, deadline: null } });
  else if (room.pub.vote?.stage === "def" && !room.pub.vote.cands.length) ok = await startVote(room, "vote", null, room.pub.vote.J ?? []);
  else if (room.pub.vote?.stage === "lock" && room.pub.vote.cands.length < 2) ok = room.pub.vote.cands.length ? await exitPlayer(room, players, players.find((p) => p.id === room.pub.vote.cands[0])!, "vote", {}) : await startVote(room, "vote", null, room.pub.vote.J ?? []);
  else ok = (await advance(room, players)) ?? await saveRoom(room, { pub: room.pub });
  return ok;
}

// ===== الآليون (في وضع التجربة فقط): يلعبون بصمت وبشكل عشوائي =====
async function botTick(room: Room, players: P[]): Promise<boolean> {
  const pub = room.pub, el = now() - (pub.since ?? 0), alive = players.filter((p) => p.alive), bots = alive.filter((p) => p.is_bot);
  if (!bots.length) return false;
  if (pub.kickReq) { const k = pub.kickReq, add = bots.filter((b) => b.id !== k.id && !k.yes.includes(b.id) && !k.no.includes(b.id)).map((b) => b.id); if (add.length) { room.pub = { ...pub, kickReq: { ...k, yes: [...k.yes, ...add] } }; return (await settleKick(room, players)) ?? saveRoom(room, { pub: room.pub }); } }
  if (room.phase === "day" && el > 3000) {
    const add = bots.filter((b) => !(pub.ready ?? []).includes(b.id)).map((b) => b.id);
    if (add.length) { room.pub = { ...pub, ready: [...(pub.ready ?? []), ...add] }; return (await advance(room, players)) ?? saveRoom(room, { pub: room.pub }); }
  }
  if (room.phase === "vote" && el > 2500) {
    const v = pub.vote;
    if (v.stage === "def") return el > 5000 && v.cands.every((id: string) => players.find((p) => p.id === id)?.is_bot || (v.done ?? []).includes(id)) ? startVote(room, "vote", null, v.J) : false;
    const todo = voters(room, players).filter((b) => b.is_bot && !b.vote);
    if (!todo.length) return false;
    for (const b of todo) {
      const pool = v.stage === "lock" ? v.cands.map((id: string) => players.find((p) => p.id === id)!) : alive;
      const opts = pool.filter((p: P) => p.id !== b.id && !(BAD(b.role) && BAD(p.role)));
      b.vote = (opts.length ? pick(opts) : pick(pool.filter((p: P) => p.id !== b.id)))?.id ?? null;
      if (b.vote) await db.from("play_players").update({ vote: b.vote }).eq("id", b.id);
    }
    return (await advance(room, players)) ?? saveRoom(room, {});
  }
  if (room.phase === "night" && el > 2500) {
    const todo = bots.filter((b) => !b.night);
    if (!todo.length) return false;
    const T = tasks(players), mate = alive.find((p) => BAD(p.role) && T[p.id] === "kill" && p.night)?.night?.t;
    const goods = alive.filter((p) => !BAD(p.role));
    for (const b of todo) {
      const others = alive.filter((p) => p.id !== b.id);
      const t = T[b.id] === "kill" || T[b.id] === "killmute" ? (mate ?? pick(goods).id) : T[b.id] === "mute" ? pick(goods).id : pick(T[b.id] === "save" ? alive : others).id;
      b.night = { t };
      if (T[b.id] === "check") { const x = players.find((p) => p.id === t)!; await db.from("play_players").update({ log: [...(b.log ?? []), { day: pub.day, name: x.name, ans: x.role === "saal" ? "صعلوك" : "صالح" }] }).eq("id", b.id); }
      await db.from("play_players").update({ night: b.night }).eq("id", b.id);
    }
    return (await advance(room, players)) ?? saveRoom(room, {});
  }
  if ((room.phase === "out" || room.phase === "dawn") && el > 6000 && !alive.some((p) => !p.is_bot)) return room.phase === "out" ? startNight(room) : toDay(room);
  return false;
}

// ===== ما يراه كل لاعب =====
const ROLE_AR: Record<string, string> = { cit: "مواطن صالح", shsal: "شيخ الصالحين", asi: "آسي", assas: "عسّاس", saal: "صعلوك", shsaal: "شيخ الصعاليك" };
function view(room: Room, players: P[], me: P) {
  const end = room.phase === "end", T = tasks(players);
  const list = players.map((p) => ({
    id: p.id, name: p.name, seat: p.seat, host: p.is_host, bot: p.is_bot, alive: p.alive,
    role: end || !p.alive || (p.role === "shsal" && room.pub.shsalShown === p.id) ? p.role : null,
    ready: room.phase === "cards" ? p.ready : undefined,
    done: room.phase === "night" ? !!p.night : undefined,
    v: room.phase === "vote" ? p.vote : undefined,
  }));
  const mine: any = { id: me.id, name: me.name, host: me.is_host, alive: me.alive, role: me.role, roleAr: me.role ? ROLE_AR[me.role] : null, night: me.night, log: me.log, vote: me.vote, task: me.alive ? T[me.id] : null };
  if (BAD(me.role)) mine.team = players.filter((p) => BAD(p.role) && p.id !== me.id).map((p) => ({ id: p.id, name: p.name, alive: p.alive, role: p.role, task: T[p.id], t: room.phase === "night" ? p.night?.t ?? null : null }));
  if (me.role === "asi") mine.lastSave = room.priv?.lastSave ?? null;
  mine.selfUsed = !!(room.priv?.selfUsed ?? {})[me.id];
  return { code: room.code, version: room.version, phase: room.phase, solo: room.solo, pub: room.pub, players: list, me: mine, now: now() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const act = String(b.act ?? "");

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
        const { data, error } = await db.from("play_rooms").insert({ code, phase: "lobby", solo: act === "solo", creator_ip: ip, pub: { day: 0, game: 0, solo: act === "solo" } }).select("id,code,version,phase,pub,priv,solo").single();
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
    const token = newToken(), hash = await sha(token);
    const same = players.find((p) => p.name === name && !p.is_bot);
    if (same) {
      // نفس الاسم: إذا لم يظهر صاحبه منذ 25 ثانية، نعيد له مقعده
      if (now() - new Date(same.seen_at ?? 0).getTime() < 25000) return json({ error: room.phase === "lobby" ? "name_taken" : "seat_busy" }, 409);
      await db.from("play_players").update({ token_hash: hash, seen_at: new Date().toISOString() }).eq("id", same.id);
      await saveRoom(room, {});
      return json({ token, code: room.code, room: room.id, rejoined: true });
    }
    if (room.phase !== "lobby") return json({ error: "started" }, 409);
    if (players.length >= MAX) return json({ error: "full" }, 409);
    const seat = players.length ? Math.max(...players.map((p) => p.seat)) + 1 : 1;
    const { error } = await db.from("play_players").insert({ room_id: room.id, token_hash: hash, name, seat, is_host: act !== "join", seen_at: new Date().toISOString() });
    if (error) return json({ error: "db" }, 500);
    if (act === "solo") {
      const n = Math.max(5, Math.min(9, parseInt(b.bots) || 6));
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
    if (attempt === 0) firstPhase = room.phase;
    else if (act !== "state" && room.phase !== firstPhase) return json(view(room, players, me));
    const alive = players.filter((p) => p.alive);
    const isAlive = (id: unknown) => typeof id === "string" && alive.some((p) => p.id === id);
    const ph = room.phase, pub = room.pub ?? {};
    let ok: boolean | null = true;
    const fresh = async () => { const a = await loadRoom(meRow.room_id); return json(view(a.room, a.players, a.players.find((p) => p.id === me.id)!)); };

    switch (act) {
      case "state": {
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
        ok = await startCards(room, players); break;
      }
      case "ready": {
        if (ph !== "cards") return json({ error: "phase" }, 409);
        await db.from("play_players").update({ ready: true }).eq("id", me.id); me.ready = true;
        ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
      }
      case "readyvote": {
        // «جاهز للتصويت»: ضغطة ثانية تلغيه
        if (ph !== "day" || !me.alive) return json({ error: "phase" }, 409);
        const r = new Set(pub.ready ?? []); r.has(me.id) ? r.delete(me.id) : r.add(me.id);
        room.pub = { ...pub, ready: [...r] };
        ok = (await advance(room, players)) ?? await saveRoom(room, { pub: room.pub }); break;
      }
      case "forcevote": {
        if (ph !== "day" || !me.is_host || (pub.ready ?? []).length * 2 <= alive.length) return json({ error: "phase" }, 409);
        ok = await startVote(room, "vote", null, []); break;
      }
      case "ballot": {
        // صوت مكشوف، ويمكن تغييره أو إلغاؤه حتى ينتهي الوقت
        const v = pub.vote;
        if (ph !== "vote" || !me.alive || !v || v.stage === "def") return json({ error: "phase" }, 409);
        if (v.stage === "lock" && v.cands.includes(me.id)) return json({ error: "locked" }, 409);
        const selfOk = !(room.priv?.selfUsed ?? {})[me.id] && v.stage === "vote";
        const t = b.v === null || b.v === me.vote ? null : isAlive(b.v) && (b.v !== me.id || selfOk) && (v.stage === "vote" || v.cands.includes(b.v)) ? b.v : undefined;
        if (t === undefined) return json({ error: "ballot" }, 400);
        await db.from("play_players").update({ vote: t }).eq("id", me.id); me.vote = t;
        ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
      }
      case "defdone": {
        const v = pub.vote;
        if (ph !== "vote" || v?.stage !== "def" || !me.alive) return json({ error: "phase" }, 409);
        const mine = v.cands.includes(me.id), hostLate = me.is_host && now() - (pub.since ?? 0) > 60000;
        if (!mine && !hostLate) return json({ error: "not_you" }, 403);
        const done = [...new Set([...(v.done ?? []), me.id])];
        if (hostLate || v.cands.every((id: string) => done.includes(id) || !alive.some((p) => p.id === id) || (room.solo && players.find((p) => p.id === id)?.is_bot))) ok = await startVote(room, "vote", null, v.J ?? []);
        else ok = await saveRoom(room, { pub: { ...pub, vote: { ...v, done } } });
        break;
      }
      case "tonight": {
        if (ph !== "out" || !me.alive) return json({ error: "phase" }, 409);
        ok = await startNight(room); break;
      }
      case "today": {
        if (ph !== "dawn" || !me.alive) return json({ error: "phase" }, 409);
        ok = await toDay(room); break;
      }
      case "night": {
        if (ph !== "night" || !me.alive) return json({ error: "phase" }, 409);
        const T = tasks(players)[me.id];
        if (!isAlive(b.t) || (b.t === me.id && T !== "save")) return json({ error: "pick" }, 400);
        if (T === "killmute") {
          const m = isAlive(b.m) && b.m !== me.id && b.m !== b.t ? b.m : null;
          await db.from("play_players").update({ night: { t: b.t, m } }).eq("id", me.id); me.night = { t: b.t, m };
          ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
        }
        if (T === "check" && me.night?.t) return json(view(room, players, me)); // العسّاس لا يغيّر بعد أن يرى الجواب
        if (T === "check") { const x = players.find((p) => p.id === b.t)!; await db.from("play_players").update({ log: [...(me.log ?? []), { day: pub.day, name: x.name, ans: x.role === "saal" ? "صعلوك" : "صالح" }] }).eq("id", me.id); }
        await db.from("play_players").update({ night: { t: b.t } }).eq("id", me.id); me.night = { t: b.t };
        ok = (await advance(room, players)) ?? await saveRoom(room, {}); break;
      }
      case "reveal_shsal": {
        if (me.role !== "shsal" || !me.alive || !["day", "vote"].includes(ph)) return json({ error: "no" }, 403);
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
