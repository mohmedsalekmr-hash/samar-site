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

const TALK_S = 60, COUNT_MS = 3500;
const MIN = 3, MAX = 15, NIGHT_S = 30, VOTE_S = 30, EXTRA_S = 10, AUTO_S = 15, ROOMS_PER_HOUR = 15;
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
// سجل «ماذا حدث في الليل» وأرقام كل لاعب: سرّية حتى نهاية اللعبة
const tlPush = (room: Room, e: any) => { room.priv = { ...(room.priv ?? {}) }; room.priv.tl = [...(room.priv.tl ?? []), e].slice(-80); };
const stAdd = (room: Room, id: string, k: string, n = 1) => { room.priv = { ...(room.priv ?? {}) }; const st = { ...(room.priv.st ?? {}) }; st[id] = { ...(st[id] ?? {}) }; st[id][k] = (st[id][k] ?? 0) + n; room.priv.st = st; };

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
  const base = { day: 0, game: (room.pub.game ?? 0) + 1, solo: room.solo, hist: [], ready: [], muted: [], cfg: room.pub.cfg ?? null };
  if (!(await saveRoom(room, { phase: "cards", pub: { ...base, dealing: true }, priv: {} }))) return false;
  await Promise.all(players.map((p, i) => db.from("play_players").update({ role: roles[i], last_role: p.role ?? p.last_role, alive: true, ready: p.is_bot, night: null, vote: null, log: [] }).eq("id", p.id)));
  await db.from("play_rooms").update({ pub: base, version: room.version + 2 }).eq("id", room.id).eq("version", room.version + 1);
  return true;
}
// ترتيب الكلام: يرتّبه المضيف مرة في غرفة الانتظار، وإلا فبترتيب الدخول. وكل نهار يبدأ من الذي بعد من بدأ أمس
function talkPlan(room: Room, players: P[]) {
  const cfgO: string[] = room.pub.cfg?.order ?? [], bySeat = players.slice().sort((a, b) => a.seat - b.seat).map((p) => p.id);
  const full = [...cfgO.filter((id) => bySeat.includes(id)), ...bySeat.filter((id) => !cfgO.includes(id))];
  const isAlive = (id: string) => players.some((p) => p.id === id && p.alive);
  let start = 0;
  const prev = room.pub.talkFrom;
  if (prev && room.pub.cfg?.rotate !== false) { const k = full.indexOf(prev); if (k >= 0) for (let j = 1; j <= full.length; j++) { const id = full[(k + j) % full.length]; if (isAlive(id)) { start = (k + j) % full.length; break; } } }
  const o = [...full.slice(start), ...full.slice(0, start)].filter(isAlive);
  const at = now() + COUNT_MS;
  return { o, i: 0, at, until: at + TALK_S * 1000 };
}
const toDay = (room: Room, players: P[]) => { const talk = talkPlan(room, players); return saveRoom(room, { phase: "day", pub: { ...room.pub, kickNote: null, day: (room.pub.day ?? 0) + 1, ready: [], vote: null, out: null, noms: [], noNoms: false, ynRes: null, since: now(), deadline: null, talk, talkFrom: talk.o[0] ?? null } }); };
// ينتقل الكلام إلى الذي بعده، وبعد آخر واحد: تصويت مباشرة أو نقاش حر حتى يضغط الجميع «جاهز» (كما يختار المضيف)
async function nextTalk(room: Room, players: P[]) {
  const t = room.pub.talk; if (!t || t.done) return null;
  let i = t.i + 1;
  while (i < t.o.length && !players.some((p) => p.id === t.o[i] && p.alive)) i++;
  if (i >= t.o.length) {
    room.pub = { ...room.pub, talk: { ...t, i, done: true } };
    if (room.pub.cfg?.after === "vote") return openVote(room, players);
    return saveRoom(room, { pub: { ...room.pub, since: now() } });
  }
  return saveRoom(room, { pub: { ...room.pub, talk: { ...t, i, until: now() + TALK_S * 1000 } } });
}
// التصويت: 30 ثانية للجميع، ومن تأخر نُنبّهه ونعطيه 10 ثوانٍ. لا خيار «لا أحد».
// من عليه أكثر الأصوات يبرّر (إن لم يبرّر من قبل، والمُسكَت لا يبرّر)، ثم يصوّت الجميع من جديد.
// إذا تعادل من برّروا كلهم: «قفل» بينهم فقط، وهم لا يصوّتون. وإذا تعادلوا في القفل لا يخرج أحد.
async function startVote(room: Room, stage: string, cands: string[] | null, J: string[], back: any = null) {
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id);
  const timed = stage !== "def", defs = (room.pub.vote?.defs ?? 0) + (stage === "def" ? 1 : 0);
  return saveRoom(room, { phase: "vote", pub: { ...room.pub, ready: [], vote: { stage, cands, J, back, defs: room.phase === "vote" ? defs : (stage === "def" ? 1 : 0) }, since: now(), deadline: timed ? now() + VOTE_S * 1000 : null } });
}
// أول تصويت في النهار: على الجميع، أو (إذا اختار المضيف الترشيح) على المرشَّحين فقط.
// لا مرشَّح: لا تصويت ولا خروج. مرشَّح واحد: «يخرج أم يبقى؟». أكثر من واحد: التصويت بينهم.
async function openVote(room: Room, players: P[]) {
  if (room.pub.cfg?.nominate === false) return startVote(room, "vote", null, []);
  const noms = [...new Set((room.pub.noms ?? []).map((n: any) => n.t))].filter((id) => players.some((p) => p.id === id && p.alive)) as string[];
  if (!noms.length) return saveRoom(room, { phase: "out", pub: { ...room.pub, vote: null, out: null, noNoms: true, since: now(), deadline: now() + AUTO_S * 1000 } });
  return startVote(room, noms.length === 1 ? "yn" : "vote", noms, []);
}
// بعد التبرير نرجع إلى نفس التصويت الذي كنا فيه
const backVote = (room: Room) => { const v = room.pub.vote ?? {}, b = v.back ?? { stage: "vote", cands: null }; return startVote(room, b.stage, b.cands, v.J ?? []); };
const voters = (room: Room, players: P[]) => players.filter((p) => p.alive && !(["lock", "yn"].includes(room.pub.vote?.stage) && room.pub.vote.cands.includes(p.id)));
function tally(room: Room, players: P[]) {
  const c = new Map<string, number>();
  for (const p of voters(room, players)) if (p.vote) c.set(p.vote, (c.get(p.vote) ?? 0) + (p.role === "shsal" && room.pub.shsalShown === p.id ? 2 : 1));
  const max = c.size ? Math.max(...c.values()) : 0;
  return [...c.entries()].filter(([, n]) => n === max).map(([k]) => k);
}
const ballots = (players: P[]) => Object.fromEntries(players.filter((p) => p.alive && p.vote).map((p) => [p.id, p.vote]));
async function afterBallots(room: Room, players: P[]) {
  const v = room.pub.vote, defOn = room.pub.cfg?.def !== false;
  const who2 = (id: string) => { const p = players.find((x) => x.id === id); return { id, name: p?.name ?? "", role: p?.role ?? null }; };
  const nobody = () => saveRoom(room, { phase: "out", pub: { ...room.pub, vote: null, out: null, since: now(), deadline: now() + AUTO_S * 1000 } });
  if (v.stage === "yn") {
    const nom = v.cands[0], wt = (p: P) => (p.role === "shsal" && room.pub.shsalShown === p.id ? 2 : 1);
    let y = 0, n = 0; for (const p of voters(room, players)) { if (p.vote === "y") y += wt(p); else if (p.vote === "n") n += wt(p); }
    const yesB = Object.fromEntries(players.filter((p) => p.alive && p.vote === "y").map((p) => [p.id, nom]));
    for (const vid of Object.keys(yesB)) { stAdd(room, vid, "votes"); if (BAD(players.find((p) => p.id === nom)?.role)) stAdd(room, vid, "votesBad"); }
    tlPush(room, { k: "votes", n: room.pub.day ?? 0, stage: "yn", y, no: n, b: Object.keys(yesB).map((vid) => ({ by: who2(vid), t: who2(nom) })), nb: players.filter((p) => p.alive && p.vote === "n").map((p) => who2(p.id)) });
    room.pub = { ...room.pub, prev: yesB, ynRes: { y, n, id: nom } };
    await db.from("play_rooms").update({ priv: room.priv }).eq("id", room.id);
    if (y <= n) return nobody();
    const justified = new Set([...(v.J ?? []), ...(room.pub.muted ?? [])]);
    if (defOn && !justified.has(nom)) return startVote(room, "def", [nom], [...(v.J ?? []), nom], { stage: "yn", cands: [nom] });
    return exitPlayer(room, players, players.find((p) => p.id === nom)!, "vote", yesB);
  }
  const top = tally(room, players), prev = ballots(players);
  const selfers = players.filter((p) => p.alive && p.vote === p.id).map((p) => p.id);
  if (selfers.length) { const priv = { ...(room.priv ?? {}) }; priv.selfUsed = { ...(priv.selfUsed ?? {}), ...Object.fromEntries(selfers.map((id) => [id, true])) }; room.priv = priv; await db.from("play_rooms").update({ priv }).eq("id", room.id); }
  room.pub = { ...room.pub, prev };
  for (const [vid, tid] of Object.entries(prev)) { stAdd(room, vid, "votes"); if (BAD(players.find((p) => p.id === tid)?.role)) stAdd(room, vid, "votesBad"); }
  tlPush(room, { k: "votes", n: room.pub.day ?? 0, stage: v.stage, b: Object.entries(prev).map(([vid, tid]) => ({ by: who2(vid), t: who2(tid as string) })) });
  await db.from("play_rooms").update({ priv: room.priv }).eq("id", room.id);
  if (!top.length) return nobody();
  // من برّر مرة (أو مُسكَت) ثم جاءته أكثر الأصوات يخرج مباشرة. من لم يبرّر بعد يبرّر أولاً ثم نعيد التصويت
  const justified = defOn ? new Set([...(v.J ?? []), ...(room.pub.muted ?? [])]) : new Set(players.map((p) => p.id));
  if (top.length === 1 && (v.stage === "lock" || justified.has(top[0]))) return exitPlayer(room, players, players.find((p) => p.id === top[0])!, "vote", prev);
  if (v.stage === "lock") return nobody();
  const fresh = top.filter((id) => !justified.has(id));
  if (fresh.length) return startVote(room, "def", fresh, [...(v.J ?? []), ...fresh], { stage: "vote", cands: v.cands ?? null });
  return startVote(room, "lock", top, v.J ?? []);
}
async function exitPlayer(room: Room, players: P[], who: P, how: string, prev: Record<string, string> = {}) {
  who.alive = false;
  const voters = Object.entries(prev).filter(([, t]) => t === who.id).map(([id]) => nm(players, id));
  const out = { id: who.id, name: who.name, role: who.role, how, voters };
  const h = hist(room.pub, { day: room.pub.day, kind: "out", name: who.name, role: who.role, how });
  tlPush(room, { k: "out", n: room.pub.day ?? 0, id: who.id, name: who.name, role: who.role, how, votes: voters.length });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", priv: room.priv, pub: { ...room.pub, out, hist: h, vote: null, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "out", priv: room.priv, pub: { ...room.pub, out, hist: h, vote: null, since: now(), deadline: now() + AUTO_S * 1000 } });
  if (ok) await db.from("play_players").update({ alive: false }).eq("id", who.id);
  return ok;
}
async function startNight(room: Room, players?: P[]) {
  await db.from("play_players").update({ night: null, vote: null }).eq("room_id", room.id);
  if (players) for (const p of players) if (p.alive && BAD(p.role)) stAdd(room, p.id, "daysBad");
  return saveRoom(room, { phase: "night", priv: room.priv ?? {}, pub: { ...room.pub, ready: [], vote: null, out: null, news: null, muted: [], prev: null, kickNote: null, since: now(), deadline: now() + NIGHT_S * 1000 } });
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
  room.priv = priv;
  const N = room.pub.day ?? 0, who = (id: string | null | undefined) => (id ? { id, name: nm(players, id), role: players.find((p) => p.id === id)?.role ?? null } : null);
  const killers = alive.filter((p) => (T[p.id] === "kill" || T[p.id] === "killmute") && p.night?.t === kill);
  const asi = alive.find((p) => T[p.id] === "save"), checks = alive.filter((p) => T[p.id] === "check" && p.night?.t);
  const muter = alive.find((p) => (T[p.id] === "mute" && p.night?.t === mute) || (T[p.id] === "killmute" && p.night?.m === mute));
  tlPush(room, { k: "night", n: N,
    kill: kill ? { ...who(kill), by: killers.map((p) => ({ id: p.id, name: p.name, role: p.role })), died: !!victimId } : null,
    save: asi && saveRaw ? { by: who(asi.id), t: who(saveRaw), ok: !!kill && saveRaw === kill && !!save } : null,
    checks: checks.map((c) => { const t = players.find((p) => p.id === c.night.t); return { by: who(c.id), t: who(c.night.t), bad: !!t && BAD(t.role) && t.role !== "shsaal" }; }),
    mute: mute ? { by: muter ? who(muter.id) : null, t: who(mute) } : null,
    doubts: alive.filter((p) => T[p.id] === "doubt" && p.night?.t).map((p) => ({ by: who(p.id), t: who(p.night.t) })),
    expelled: expelled.map((p) => who(p.id)) });
  if (victimId) { killers.forEach((p) => stAdd(room, p.id, "kills")); if (N <= 1) stAdd(room, victimId, "fnk"); }
  if (asi && kill && saveRaw === kill && save) stAdd(room, asi.id, "saves");
  for (const c of checks) { const t = players.find((p) => p.id === c.night.t); if (t && BAD(t.role) && t.role !== "shsaal") stAdd(room, c.id, "checksBad"); }
  Object.assign(priv, room.priv);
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
  if (ph === "cards" && players.every((p) => p.ready)) return toDay(room, players);
  if (ph === "day" && pub.talk && !pub.talk.done) {
    const cur = pub.talk.o[pub.talk.i];
    if (now() > pub.talk.until || (now() > pub.talk.at && !alive.some((p) => p.id === cur))) return nextTalk(room, players);
    return null;
  }
  if (ph === "day" && alive.every((p) => (pub.ready ?? []).includes(p.id))) return openVote(room, players);
  if (ph === "vote" && pub.vote && pub.vote.stage !== "def") {
    if (voters(room, players).every((p) => p.vote)) return afterBallots(room, players);
    if (late && !pub.vote.warn) return saveRoom(room, { pub: { ...pub, vote: { ...pub.vote, warn: true }, deadline: now() + EXTRA_S * 1000 } });
    if (late) {
      // التصويت إجباري: من لم يصوّت يُحسب صوته على نفسه (مرة واحدة في اللعبة)، ومن استعملها ننتظره 10 ثوانٍ أخرى
      const priv = { ...(room.priv ?? {}) }, used = { ...(priv.selfUsed ?? {}) }, missing = voters(room, players).filter((p) => !p.vote);
      if (pub.vote.stage === "yn") return afterBallots(room, players); // من لم يجب في «يخرج أم يبقى؟» يُحسب ممتنعاً
      const canSelf = (p: P) => !used[p.id] && pub.vote.stage === "vote" && (!pub.vote.cands || pub.vote.cands.includes(p.id));
      const auto = missing.filter(canSelf), still = missing.filter((p) => !canSelf(p));
      for (const p of auto) { p.vote = p.id; used[p.id] = true; await db.from("play_players").update({ vote: p.id }).eq("id", p.id); }
      priv.selfUsed = used;
      if (still.length) return saveRoom(room, { priv, pub: { ...pub, vote: { ...pub.vote, warn: true, auto: auto.map((p) => p.id) }, deadline: now() + EXTRA_S * 1000 } });
      room.priv = priv; await db.from("play_rooms").update({ priv }).eq("id", room.id);
      return afterBallots(room, players);
    }
  }
  if (ph === "night" && (late || alive.every((p) => p.night))) return resolveNight(room, players);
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
  // إذا كان صوت أحد عليه نلغيه
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id).eq("vote", t.id);
  players.forEach((p) => { if (p.vote === t.id) p.vote = null; });
  room.pub = { ...p0, hist: hist(pub, { day: p0.day, kind: "kicked", name: t.name, role: t.role }), ready: (p0.ready ?? []).filter((x: string) => x !== t.id), left: [...(p0.left ?? []), { name: t.name, role: t.role, kicked: true }],
    vote: p0.vote ? { ...p0.vote, cands: p0.vote.cands ? p0.vote.cands.filter((x: string) => x !== t.id) : p0.vote.cands } : p0.vote };
  const w = winner(players);
  if (w) ok = await saveRoom(room, { phase: "end", pub: { ...room.pub, winner: w, deadline: null } });
  else if (room.pub.vote?.stage === "def" && !room.pub.vote.cands.length) ok = await backVote(room);
  else if (room.pub.vote?.stage === "yn" && !room.pub.vote.cands.length) ok = await saveRoom(room, { phase: "out", pub: { ...room.pub, vote: null, out: null, since: now(), deadline: now() + AUTO_S * 1000 } });
  else if (room.pub.vote?.stage === "lock" && room.pub.vote.cands.length < 2) ok = room.pub.vote.cands.length ? await exitPlayer(room, players, players.find((p) => p.id === room.pub.vote.cands[0])!, "vote", {}) : await startVote(room, "vote", null, room.pub.vote.J ?? []);
  else ok = (await advance(room, players)) ?? await saveRoom(room, { pub: room.pub });
  return ok;
}

// ===== الآليون (في وضع التجربة فقط): يلعبون بصمت وبشكل عشوائي =====
async function botTick(room: Room, players: P[]): Promise<boolean> {
  const pub = room.pub, el = now() - (pub.since ?? 0), alive = players.filter((p) => p.alive), bots = alive.filter((p) => p.is_bot);
  if (!bots.length) return false;
  if (pub.kickReq) { const k = pub.kickReq, add = bots.filter((b) => b.id !== k.id && !k.yes.includes(b.id) && !k.no.includes(b.id)).map((b) => b.id); if (add.length) { room.pub = { ...pub, kickReq: { ...k, yes: [...k.yes, ...add] } }; return (await settleKick(room, players)) ?? saveRoom(room, { pub: room.pub }); } }
  if (room.phase === "day" && pub.talk && !pub.talk.done) {
    const cur = players.find((p) => p.id === pub.talk.o[pub.talk.i]);
    if (cur?.is_bot && now() > pub.talk.at + 2500 && now() > pub.talk.until - TALK_S * 1000 + 2500) {
      const noms = pub.noms ?? [];
      if (pub.cfg?.nominate !== false && rand(10) < 6) { const opts = alive.filter((p) => p.id !== cur.id && !noms.some((n: any) => n.t === p.id) && !(BAD(cur.role) && BAD(p.role))); if (opts.length) room.pub = { ...pub, noms: [...noms, { t: pick(opts).id, by: cur.id }] }; }
      return !!(await nextTalk(room, players));
    }
    return false;
  }
  if (room.phase === "day" && el > 3000) {
    const add = bots.filter((b) => !(pub.ready ?? []).includes(b.id)).map((b) => b.id);
    if (add.length) { room.pub = { ...pub, ready: [...(pub.ready ?? []), ...add] }; return (await advance(room, players)) ?? saveRoom(room, { pub: room.pub }); }
  }
  if (room.phase === "vote" && el > 2500) {
    const v = pub.vote;
    if (v.stage === "def") return el > 5000 && v.cands.every((id: string) => players.find((p) => p.id === id)?.is_bot || (v.done ?? []).includes(id)) ? backVote(room) : false;
    const todo = voters(room, players).filter((b) => b.is_bot && !b.vote);
    if (!todo.length) return false;
    for (const b of todo) {
      if (v.stage === "yn") { const nb = players.find((p) => p.id === v.cands[0]); b.vote = BAD(b.role) ? (BAD(nb?.role) ? "n" : "y") : rand(2) ? "y" : "n"; await db.from("play_players").update({ vote: b.vote }).eq("id", b.id); continue; }
      const pool = v.cands ? v.cands.map((id: string) => players.find((p) => p.id === id)!).filter(Boolean) : alive;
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
  if ((room.phase === "out" || room.phase === "dawn") && el > 6000 && !alive.some((p) => !p.is_bot)) return room.phase === "out" ? startNight(room, players) : toDay(room, players);
  return false;
}

// ===== ما يراه كل لاعب =====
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
    done: room.phase === "night" ? !!p.night : undefined,
    v: room.phase === "vote" ? (room.pub.cfg?.secret !== false && room.pub.vote?.stage !== "def" && p.id !== me.id ? (p.vote ? "x" : null) : p.vote) : undefined,
  }));
  const mine: any = { id: me.id, name: me.name, host: me.is_host, alive: me.alive, role: me.role, roleAr: me.role ? ROLE_AR[me.role] : null, night: me.night, log: me.log, vote: me.vote, task: me.alive ? T[me.id] : null };
  if (BAD(me.role)) mine.team = players.filter((p) => BAD(p.role) && p.id !== me.id).map((p) => ({ id: p.id, name: p.name, alive: p.alive, role: p.role, task: T[p.id], t: room.phase === "night" ? p.night?.t ?? null : null }));
  if (me.role === "asi") mine.lastSave = room.priv?.lastSave ?? null;
  mine.selfUsed = !!(room.priv?.selfUsed ?? {})[me.id];
  if (!me.alive && !BAD(me.role) && !end) { mine.guess = room.priv?.guess?.[me.id]?.t ?? null; mine.guessNeed = players.filter((p) => p.alive && BAD(p.role)).length; }
  return { code: room.code, version: room.version, phase: room.phase, solo: room.solo, pub: room.pub, players: list, me: mine, now: now(), tl: end ? room.priv?.tl ?? [] : undefined, guesses: end ? guessList(room, players) : undefined };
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
        ok = await openVote(room, players); break;
      }
      case "ballot": {
        // صوت مكشوف، ويمكن تغييره أو إلغاؤه حتى ينتهي الوقت
        const v = pub.vote;
        if (ph !== "vote" || !me.alive || !v || v.stage === "def") return json({ error: "phase" }, 409);
        if ((v.stage === "lock" || v.stage === "yn") && v.cands.includes(me.id)) return json({ error: "locked" }, 409);
        const selfOk = !(room.priv?.selfUsed ?? {})[me.id] && v.stage === "vote";
        const t = b.v === null || b.v === me.vote ? null : v.stage === "yn" ? (b.v === "y" || b.v === "n" ? b.v : undefined) : isAlive(b.v) && (b.v !== me.id || selfOk) && (!v.cands || v.cands.includes(b.v)) ? b.v : undefined;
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
        if (hostLate || v.cands.every((id: string) => done.includes(id) || !alive.some((p) => p.id === id) || (room.solo && players.find((p) => p.id === id)?.is_bot))) ok = await backVote(room);
        else ok = await saveRoom(room, { pub: { ...pub, vote: { ...v, done } } });
        break;
      }
      case "tonight": {
        if (ph !== "out" || !me.alive) return json({ error: "phase" }, 409);
        ok = await startNight(room, players); break;
      }
      case "today": {
        if (ph !== "dawn" || !me.alive) return json({ error: "phase" }, 409);
        ok = await toDay(room, players); break;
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
      case "talkdone": {
        // من عليه الدور يمرّر الكلام، والمضيف يستطيع أن يمرّره عن الغائب
        const t = pub.talk;
        if (ph !== "day" || !t || t.done || now() < t.at) return json({ error: "phase" }, 409);
        if (t.o[t.i] !== me.id && !me.is_host) return json({ error: "not_you" }, 403);
        ok = (await nextTalk(room, players)) ?? true; break;
      }
      case "nominate": {
        // الترشيح: أثناء دورك في الكلام فقط، شخص واحد في النهار، ولا يُرشَّح نفس الشخص مرتين
        const t = pub.talk, noms = pub.noms ?? [];
        if (ph !== "day" || pub.cfg?.nominate === false || !t || t.done || now() < t.at) return json({ error: "phase" }, 409);
        if (t.o[t.i] !== me.id) return json({ error: "not_you" }, 403);
        if (noms.some((n: any) => n.by === me.id)) return json({ error: "nom_done" }, 409);
        if (!isAlive(b.t) || b.t === me.id || noms.some((n: any) => n.t === b.t)) return json({ error: "pick" }, 400);
        ok = await saveRoom(room, { pub: { ...pub, noms: [...noms, { t: b.t, by: me.id }] } }); break;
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
        if (me.alive || BAD(me.role) || !["day", "vote", "night", "out", "dawn"].includes(ph)) return json({ error: "phase" }, 409);
        if (room.priv?.guess?.[me.id]) return json({ error: "done" }, 409);
        const need = alive.filter((p) => BAD(p.role)).length, t = [...new Set(Array.isArray(b.t) ? b.t : [])].filter(isAlive) as string[];
        if (!need || t.length !== need) return json({ error: "pick" }, 400);
        const priv = { ...(room.priv ?? {}) }; priv.guess = { ...(priv.guess ?? {}), [me.id]: { t, n: pub.day ?? 0, need } };
        ok = await saveRoom(room, { priv }); break;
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
