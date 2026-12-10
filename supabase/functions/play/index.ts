// سَمَر — «صعاليك على الهاتف»: منطق اللعبة كله في الخادم، فلا يرى أحد كرت غيره.
// وفيه «اللعب وحدك»: لاعبون آليون يلعبون أدوارهم، ويتكلمون بمساعدة Claude.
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

const MIN = 6, MAX = 15;
const NIGHT_S = 75, MORNING_S = 25, REVEAL_S = 15;
const ROOMS_PER_HOUR = 15, AI_PER_ROOM = 220;
const BOT_NAMES = ["أحمد", "فاطمة", "سالم", "عيشة", "مريم", "يحيى", "خديجة", "إبراهيم", "زينب", "المختار", "آمنة", "الشيخ"];
const BAD = (r?: string | null) => r === "saal" || r === "shsaal";
const now = () => Date.now();
const cleanName = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
const cleanText = (s: unknown) => String(s ?? "").replace(/[<>\[\]{}]/g, "").replace(/\s+/g, " ").trim().slice(0, 280);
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
  const bad = n <= 8 ? 2 : n <= 12 ? 3 : 4;
  const r = ["shsaal", ...Array(bad - 1).fill("saal"), "asi", "assas", "shsal"];
  while (r.length < n) r.push("cit");
  return r;
}
function deal(players: P[]) {
  for (let t = 0; t < 60; t++) {
    const r = shuffle(rolesFor(players.length));
    const repeat = players.filter((p, i) => BAD(p.last_role) && BAD(r[i])).length;
    const sameSpecial = players.filter((p, i) => p.last_role && p.last_role !== "cit" && p.last_role === r[i]).length;
    if ((repeat === 0 && sameSpecial === 0) || t === 59) return r;
  }
  return shuffle(rolesFor(players.length));
}
function winner(players: P[]) {
  const alive = players.filter((p) => p.alive);
  const bad = alive.filter((p) => BAD(p.role)).length;
  if (bad === 0) return "good";
  if (bad >= alive.length - bad) return "saalik";
  return "";
}
function talkOrder(players: P[], day: number, muted: string | null) {
  const list = players.filter((p) => p.alive && p.id !== muted).sort((a, b) => a.seat - b.seat).map((p) => p.id);
  if (!list.length) return list;
  const k = (day - 1) % list.length;
  return [...list.slice(k), ...list.slice(0, k)];
}
const majority = (players: P[]) => Math.floor(players.filter((p) => p.alive).length / 2) + 1;
const addStat = (pub: any, id: string, ms: number) => { const s = { ...(pub.stats ?? {}) }; s[id] = (s[id] ?? 0) + Math.max(0, Math.min(ms, 15 * 60000)); return s; };
// سجل الكلام لكل جولة: من تكلّم، في أي يوم وجولة، وكم ثانية
const addTimes = (pub: any, id: string, ms: number, day: number, round: number) => [...(pub.times ?? []), { id, day, round, s: Math.round(Math.max(0, Math.min(ms, 15 * 60000)) / 1000) }].slice(-200);
const hist = (pub: any, e: any) => [...(pub.hist ?? []), e].slice(-40);
const addLog = (pub: any, e: any) => [...(pub.log ?? []), e].slice(-80);

// ===== انتقالات اللعبة =====
// كل انتقال يحجز الغرفة أولاً (بفحص النسخة)، ثم يغيّر اللاعبين. هكذا لا يحدث الانتقال مرتين إذا ضغط هاتفان معاً
async function startCards(room: Room, players: P[]) {
  const roles = deal(players);
  const base = { day: 0, game: (room.pub.game ?? 0) + 1, solo: room.solo, stats: {}, times: [], hist: [], log: [], ai: room.pub.ai ?? 0 };
  if (!(await saveRoom(room, { phase: "cards", pub: { ...base, dealing: true }, priv: {} }))) return false;
  await Promise.all(players.map((p, i) => db.from("play_players").update({ role: roles[i], last_role: p.role ?? p.last_role, alive: true, ready: p.is_bot, night: null, vote: null, log: [] }).eq("id", p.id)));
  await db.from("play_rooms").update({ pub: base, version: room.version + 2 }).eq("id", room.id).eq("version", room.version + 1);
  return true;
}
async function startNight(room: Room) {
  await db.from("play_players").update({ night: null, vote: null }).eq("room_id", room.id);
  const day = (room.pub.day ?? 0) + 1;
  return saveRoom(room, { phase: "night", pub: { ...room.pub, day, since: now(), deadline: now() + NIGHT_S * 1000, news: null, out: null, talk: null, vote: null, muted: null, writing: null } });
}
function pickTop(votes: (string | null)[], tieBreak: string | null) {
  const c = new Map<string, number>();
  votes.forEach((v) => v && c.set(v, (c.get(v) ?? 0) + 1));
  if (!c.size) return null;
  const max = Math.max(...c.values());
  const top = [...c.entries()].filter(([, n]) => n === max).map(([k]) => k);
  if (top.length === 1) return top[0];
  return tieBreak && top.includes(tieBreak) ? tieBreak : top[rand(top.length)];
}
async function resolveNight(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive);
  const bad = alive.filter((p) => BAD(p.role));
  const sh = bad.find((p) => p.role === "shsaal") ?? bad[0];
  const kill = pickTop(bad.map((p) => p.night?.kill ?? null), sh?.night?.kill ?? null);
  let mute = pickTop(bad.map((p) => p.night?.mute ?? null), sh?.night?.mute ?? null);
  const asi = alive.find((p) => p.role === "asi");
  const save = asi?.night?.save ?? null;
  const saved = !!kill && kill === save;
  if (mute === kill && !saved) mute = null;
  if (mute && mute === room.priv.lastMute) mute = null;
  let victim: P | undefined;
  if (kill && !saved) { victim = players.find((p) => p.id === kill); if (victim) victim.alive = false; }
  const w = winner(players);
  const savedName = saved ? players.find((p) => p.id === kill)?.name : null;
  const news = { victim: victim ? { id: victim.id, name: victim.name, role: victim.role } : null, saved, savedName };
  const h = hist(room.pub, { day: room.pub.day, kind: "night", victim: victim?.name ?? null, role: victim?.role ?? null, saved: savedName, muted: mute ? players.find((p) => p.id === mute)?.name : null });
  const priv = { ...room.priv, lastMute: mute, lastSave: save };
  const ok = w ? await saveRoom(room, { phase: "end", priv, pub: { ...room.pub, news, hist: h, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "morning", priv, pub: { ...room.pub, news, hist: h, muted: mute, since: now(), deadline: now() + (room.solo ? 9000 : MORNING_S * 1000) } });
  if (ok && victim) await db.from("play_players").update({ alive: false }).eq("id", victim.id);
  return ok;
}
async function startTalk(room: Room, players: P[], round: number, pubIn?: any) {
  const pub = pubIn ?? room.pub;
  const order = talkOrder(players, pub.day ?? 1, pub.muted);
  return saveRoom(room, { phase: "talk", pub: { ...pub, talk: { round, order, idx: 0, since: now() }, since: now(), deadline: null } });
}
// الكلام مفتوح بلا وقت: نسجّل فقط كم تكلّم كل واحد في كل جولة
async function nextSpeaker(room: Room, players: P[]) {
  const t = room.pub.talk, who = t.order[t.idx], ms = now() - t.since;
  const pub = { ...room.pub, stats: addStat(room.pub, who, ms), times: addTimes(room.pub, who, ms, room.pub.day, t.round) };
  const alive = new Set(players.filter((p) => p.alive).map((p) => p.id));
  let idx = t.idx + 1;
  while (idx < t.order.length && !alive.has(t.order[idx])) idx++;
  if (idx < t.order.length) return saveRoom(room, { pub: { ...pub, talk: { round: t.round, order: t.order, idx, since: now() } } });
  if (t.round < 2) return startTalk(room, players, t.round + 1, pub);
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id);
  return saveRoom(room, { phase: "vote", pub: { ...pub, talk: null, deadline: null, since: now(), vote: room.solo ? { stage: 1, cands: null, def: null } : null } });
}
async function exitPlayer(room: Room, players: P[], who: P, how: string) {
  who.alive = false;
  const out = { id: who.id, name: who.name, role: who.role, how };
  const h = hist(room.pub, { day: room.pub.day, kind: "out", name: who.name, role: who.role });
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", pub: { ...room.pub, out, hist: h, vote: null, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "reveal", pub: { ...room.pub, out, hist: h, vote: null, since: now(), deadline: now() + (room.solo ? 8000 : REVEAL_S * 1000) } });
  if (ok) await db.from("play_players").update({ alive: false }).eq("id", who.id);
  return ok;
}

// ===== التصويت داخل التطبيق (اللعب وحدك) =====
// الجولة 1: الكل يصوّت ← أصحاب أكثر الأصوات يبررون ← الجولة 2: التصويت بينهم فقط (أو «لا أحد»)
function tally(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive);
  const c = new Map<string, number>();
  for (const p of alive) {
    if (!p.vote) continue;
    const w = p.role === "shsal" && room.pub.shsalShown === p.id ? 2 : 1;
    c.set(p.vote, (c.get(p.vote) ?? 0) + w);
  }
  const max = c.size ? Math.max(...c.values()) : 0;
  return { counts: Object.fromEntries(c), top: [...c.entries()].filter(([, n]) => n === max).map(([k]) => k) };
}
async function afterBallots(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive);
  if (!alive.every((p) => p.vote)) return saveRoom(room, {});
  const v = room.pub.vote, { counts, top } = tally(room, players);
  const nm = (k: string) => k === "none" ? "لا أحد" : players.find((p) => p.id === k)?.name ?? "؟";
  const last = { stage: v.stage, counts: Object.fromEntries(Object.entries(counts).map(([k, n]) => [nm(k), n])), who: Object.fromEntries(alive.map((p) => [p.name, nm(p.vote)])) };
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id);
  if (v.stage === 1) {
    const cands = top.filter((x) => x !== "none");
    const order = cands.filter((id) => id !== room.pub.muted);
    if (!cands.length) return saveRoom(room, { phase: "reveal", pub: { ...room.pub, vote: null, out: null, last, since: now(), deadline: now() + 7000 } });
    if (!order.length) return saveRoom(room, { pub: { ...room.pub, vote: { stage: 2, cands, def: null }, last, since: now() } });
    return saveRoom(room, { pub: { ...room.pub, vote: { stage: "def", cands, def: { order, idx: 0, since: now() } }, last, since: now() } });
  }
  const real = top.filter((x) => x !== "none");
  if (top.length === 1 && real.length === 1) {
    const who = players.find((p) => p.id === real[0])!;
    room.pub = { ...room.pub, last };
    return exitPlayer(room, players, who, "vote");
  }
  return saveRoom(room, { phase: "reveal", pub: { ...room.pub, vote: null, out: null, last, since: now(), deadline: now() + 7000 } });
}
async function nextDefender(room: Room) {
  const v = room.pub.vote, d = v.def, who = d.order[d.idx], ms = now() - d.since;
  const pub = { ...room.pub, stats: addStat(room.pub, who, ms), times: addTimes(room.pub, who, ms, room.pub.day, 9) };
  if (d.idx + 1 < d.order.length) return saveRoom(room, { pub: { ...pub, vote: { ...v, def: { order: d.order, idx: d.idx + 1, since: now() } } } });
  return saveRoom(room, { pub: { ...pub, vote: { stage: 2, cands: v.cands, def: null }, since: now() } });
}

// ===== اللاعبون الآليون =====
const ROLE_AR: Record<string, string> = { cit: "مواطن صالح", shsal: "شيخ الصالحين", asi: "آسي", assas: "عسّاس", saal: "صعلوك", shsaal: "شيخ الصعاليك" };
const RULES = `لعبة «صعاليك» (مثل لعبة المافيا) في مدينة حديثة. الأدوار: مواطن صالح (يصوّت فقط)، شيخ الصالحين (إذا كشف كرته صار صوته بصوتين)، الآسي (ينقذ لاعباً كل ليلة)، العسّاس (يسأل كل ليلة عن لاعب فيعرف هل هو صالح أم صعلوك، وشيخ الصعاليك يظهر له صالحاً). الصعاليك: صعلوك وشيخ الصعاليك، يعرفون بعضهم، وكل ليلة يغدرون بلاعب ويُسكتون آخر (المُسكَت لا يتكلم ولا يبرر في النهار). يفوز الصالحون بإخراج كل الصعاليك، ويفوز الصعاليك إذا صار عددهم مثل عدد الصالحين. في النهار يتكلم كل لاعب بدوره، ثم يصوّتون، وأصحاب أكثر الأصوات يبررون، ثم تصويت أخير.`;
const SAY_SYS = `${RULES}

أنت تلعب دور لاعب في هذه اللعبة مع أصدقاء في جلسة. تكتب ما يقوله اللاعب في دوره.
- عربية فصحى بسيطة قريبة من كلام الناس في موريتانيا. لا تستعمل أبداً كلمات خليجية أو شامية أو مصرية (مثل: وش، ليش، لين الحين، شو، إيش، كويس، خلّونا). جملة أو جملتان فقط، أقل من 30 كلمة. بلا إيموجي ولا علامات تنصيص.
- تكلّم كإنسان: شك، دفاع، اتهام، مزاح خفيف. أشر إلى لاعبين بأسمائهم وإلى ما قالوه.
- إذا كنت صعلوكاً: لا تعترف أبداً، تظاهر بأنك صالح، ووجّه الشك بذكاء إلى صالح، ولا تتهم رفاقك إلا نادراً للتمويه.
- إذا كنت العسّاس: قد تكشف ما عرفته إذا رأيت أنه يفيد المدينة، خاصة إذا وجدت صعلوكاً.
- إذا كنت صالحاً: حلّل ما حدث وما قيل، واتهم من يبدو مريباً.
- لا تقل أبداً إنك آلة أو برنامج. اكتب كلام اللاعب فقط.`;
const VOTE_SYS = `${RULES}

أنت تقرر أصوات عدة لاعبين آليين في جولة تصويت. كل لاعب يصوّت حسب دوره وما يعرفه هو وحده وما قيل في النقاش.
- الصالحون: يصوّتون على من يبدو أكثر ريبة، والعسّاس يصوّت على من عرف أنه صعلوك.
- الصعاليك: لا يصوّتون على رفاقهم، ويصوّتون على صالح خطير (مثل من يشكّ فيهم بقوة) مع محاولة عدم لفت الانتباه.
أجب بـ JSON فقط بهذا الشكل: {"votes":{"اسم اللاعب الآلي":"اسم من يصوّت عليه"}}. استعمل الأسماء كما هي من القائمة المسموحة.`;

async function claude(system: string, user: string): Promise<string> {
  const KEY = Deno.env.get("ANTHROPIC_API_KEY");
  if (!KEY) return "";
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 14000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: ctl.signal,
      headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 3000, output_config: { effort: "low" }, system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: user }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error("claude", r.status, JSON.stringify(j?.error ?? j).slice(0, 300)); return ""; }
    const txt = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
    return j.stop_reason === "max_tokens" ? "" : txt; // جملة مقطوعة: نستعمل جملة جاهزة بدلها
  } catch (e) { console.error("claude fail", String(e)); return ""; } finally { clearTimeout(t); }
}
function facts(room: Room, players: P[]) {
  const pub = room.pub, name = (id: string) => players.find((p) => p.id === id)?.name ?? "";
  const L: string[] = [];
  L.push(`اليوم رقم ${pub.day}. الأحياء: ${players.filter((p) => p.alive).map((p) => p.name).join("، ")}.`);
  for (const h of pub.hist ?? []) {
    if (h.kind === "night") L.push(`ليلة ${h.day}: ${h.victim ? `غدر الصعاليك بـ${h.victim} وكان ${ROLE_AR[h.role] ?? ""}` : h.saved ? `حاولوا الغدر بـ${h.saved} لكن الآسي أنقذه` : "لم يُغدر بأحد"}${h.muted ? `، وأُسكت ${h.muted}` : ""}.`);
    else L.push(`نهار ${h.day}: أخرجت المدينة ${h.name} وكان ${ROLE_AR[h.role] ?? ""}.`);
  }
  if (pub.shsalShown) L.push(`${name(pub.shsalShown)} كشف أنه شيخ الصالحين.`);
  if (pub.last?.who) L.push(`آخر تصويت (من صوّت على من): ${Object.entries(pub.last.who).map(([k, v]) => `${k}←${v}`).join("، ")}.`);
  const today = (pub.log ?? []).filter((e: any) => e.day === pub.day);
  if (today.length) L.push("ما قيل اليوم:\n" + today.map((e: any) => `- ${e.name}${e.kind === "def" ? " (يبرر)" : ""}: ${e.text}`).join("\n"));
  return L.join("\n");
}
function secretOf(bot: P, players: P[]) {
  const s = [`أنت ${bot.name}، ودورك: ${ROLE_AR[bot.role!]}.`];
  if (BAD(bot.role)) s.push(`رفاقك الصعاليك: ${players.filter((p) => BAD(p.role) && p.id !== bot.id).map((p) => `${p.name}${p.alive ? "" : " (خرج)"}`).join("، ") || "لا أحد"}.`);
  if (bot.role === "assas" && bot.log?.length) s.push(`ما عرفته في الليالي: ${bot.log.map((l: any) => `${l.name} ${l.ans}`).join("، ")}.`);
  return s.join(" ");
}
const CANNED = ["لا أعرف بعد، لكن أراقب من يتكلم كثيراً بلا سبب.", "أنا صالح، وأشكّ في من سكت طول الوقت.", "كلام البعض اليوم غريب، سأصوّت بعقلي.", "لنركّز: من استفاد من ليلة البارحة؟", "أنا مع الأغلبية حتى يتضح شيء."];
async function botSay(room: Room, players: P[], bot: P, kind: string) {
  if ((room.pub.ai ?? 0) >= AI_PER_ROOM) return pick(CANNED);
  const ask = kind === "def" ? "الأصوات عليك الآن، وهذا وقت تبريرك. دافع عن نفسك في جملة أو جملتين." : `جاء دورك في الكلام (الجولة ${room.pub.talk?.round ?? 1} من 2). ماذا تقول؟`;
  const out = await claude(SAY_SYS, `${facts(room, players)}\n\n${secretOf(bot, players)}\n\n${ask}`);
  return cleanText(out.replace(/^["«]|["»]$/g, "")) || pick(CANNED);
}
async function botVotes(room: Room, players: P[]) {
  const alive = players.filter((p) => p.alive), bots = alive.filter((p) => p.is_bot && !p.vote);
  const v = room.pub.vote, allowed = v.stage === 2 ? [...v.cands.map((id: string) => players.find((p) => p.id === id)!.name), "لا أحد"] : alive.map((p) => p.name);
  const res: Record<string, string> = {};
  let parsed: any = null;
  if ((room.pub.ai ?? 0) < AI_PER_ROOM) {
    const who = bots.map((b) => `- ${secretOf(b, players)}`).join("\n");
    const out = await claude(VOTE_SYS, `${facts(room, players)}\n\nالتصويت ${v.stage === 2 ? `الأخير بين: ${allowed.join("، ")}` : "الأول، على أي لاعب حي"}.\nالأسماء المسموحة: ${allowed.join("، ")}.\n\nاللاعبون الآليون الذين يصوّتون الآن:\n${who}`);
    try { parsed = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)).votes; } catch { /* */ }
  }
  for (const b of bots) {
    let target = parsed?.[b.name];
    const team = new Set(players.filter((p) => BAD(b.role) && BAD(p.role)).map((p) => p.name));
    const ok = (n: string) => allowed.includes(n) && n !== b.name && !(BAD(b.role) && team.has(n));
    if (!ok(target)) {
      const options = allowed.filter((n) => n !== b.name && n !== "لا أحد" && !team.has(n));
      target = options.length ? pick(options) : "لا أحد";
    }
    if (target === "لا أحد" && v.stage !== 2) target = pick(allowed.filter((n) => n !== b.name && !team.has(n)));
    res[b.id] = target === "لا أحد" ? "none" : players.find((p) => p.name === target)!.id;
  }
  return res;
}
// خطوة واحدة للآليين في كل سؤال عن الحالة. تعيد true إذا غيّرت شيئاً
async function botTick(room: Room, players: P[]): Promise<boolean> {
  const pub = room.pub, el = now() - (pub.since ?? 0), alive = players.filter((p) => p.alive);
  const bots = alive.filter((p) => p.is_bot);
  if (room.phase === "night") {
    const todo = bots.filter((b) => !b.night);
    if (!todo.length || el < 2500) return false;
    const lastMute = room.priv?.lastMute, lastSave = room.priv?.lastSave;
    const teamKill = alive.find((p) => BAD(p.role) && p.night?.kill)?.night?.kill;
    const goods = alive.filter((p) => !BAD(p.role));
    const k = teamKill ?? pick(goods).id;
    const teamMute = alive.find((p) => BAD(p.role) && p.night)?.night?.mute;
    const muteOpts = goods.filter((p) => p.id !== k && p.id !== lastMute);
    const m = teamMute !== undefined ? teamMute : muteOpts.length && rand(10) < 6 ? pick(muteOpts).id : null;
    for (const b of todo) {
      let n: any;
      if (BAD(b.role)) n = { kill: k, mute: m };
      else if (b.role === "asi") { const o = alive.filter((p) => p.id !== lastSave); n = { save: (rand(10) < 3 && b.id !== lastSave ? b : pick(o)).id }; }
      else if (b.role === "assas") {
        const asked = new Set((b.log ?? []).map((l: any) => l.name));
        const o = alive.filter((p) => p.id !== b.id && !asked.has(p.name)); const t = pick(o.length ? o : alive.filter((p) => p.id !== b.id));
        n = { check: t.id };
        await db.from("play_players").update({ log: [...(b.log ?? []), { day: pub.day, name: t.name, ans: t.role === "saal" ? "صعلوك" : "صالح" }] }).eq("id", b.id);
      } else n = { doubt: pick(alive.filter((p) => p.id !== b.id)).id };
      b.night = n;
      await db.from("play_players").update({ night: n }).eq("id", b.id);
    }
    if (alive.every((p) => p.night)) return resolveNight(room, players);
    return saveRoom(room, {});
  }
  if (room.phase === "morning") return el > 7000 ? startTalk(room, players, 1) : false;
  if (room.phase === "reveal") return el > 6000 ? startNight(room) : false;
  // من يتكلم الآن: في النقاش أو في التبرير
  let cur: string | undefined, kind = "", round = 0;
  if (room.phase === "talk" && pub.talk) { cur = pub.talk.order[pub.talk.idx]; kind = "say"; round = pub.talk.round; }
  if (room.phase === "vote" && pub.vote?.stage === "def") { cur = pub.vote.def.order[pub.vote.def.idx]; kind = "def"; round = 9; }
  if (cur) {
    const bot = bots.find((b) => b.id === cur);
    if (!bot) return false;
    const said = (pub.log ?? []).find((e: any) => e.day === pub.day && e.id === bot.id && e.round === round);
    if (!said) {
      if (pub.writing && now() - pub.writing < 20000) return false;
      // نحجز الدور أولاً حتى لا يكتب سؤالان في نفس الوقت
      if (!(await saveRoom(room, { pub: { ...pub, writing: now() } }))) return false;
      const text = await botSay({ ...room, pub }, players, bot, kind);
      const fresh = (await loadRoom(room.id)).room;
      return saveRoom(fresh, { pub: { ...fresh.pub, writing: null, ai: (fresh.pub.ai ?? 0) + 1, log: addLog(fresh.pub, { day: pub.day, round, kind, id: bot.id, name: bot.name, text, at: now() }) } });
    }
    const readMs = Math.min(8000, 2000 + said.text.length * 40);
    if (now() - said.at < readMs) return false;
    return kind === "def" ? nextDefender(room) : nextSpeaker(room, players);
  }
  if (room.phase === "vote" && (pub.vote?.stage === 1 || pub.vote?.stage === 2)) {
    const todo = bots.filter((b) => !b.vote);
    if (!todo.length || el < 2000 || (pub.writing && now() - pub.writing < 20000)) return false;
    if (!(await saveRoom(room, { pub: { ...pub, writing: now() } }))) return false;
    const votes = await botVotes({ ...room, pub }, players);
    await Promise.all(Object.entries(votes).map(([id, v]) => db.from("play_players").update({ vote: v }).eq("id", id)));
    const fresh = await loadRoom(room.id);
    fresh.room.pub = { ...fresh.room.pub, writing: null, ai: (fresh.room.pub.ai ?? 0) + 1 };
    if (fresh.players.filter((p) => p.alive).every((p) => p.vote)) {
      // نحفظ «writing:null» ثم نكمل التصويت
      if (!(await saveRoom(fresh.room, { pub: fresh.room.pub }))) return true;
      fresh.room.version += 1;
      return afterBallots(fresh.room, fresh.players);
    }
    return saveRoom(fresh.room, { pub: fresh.room.pub });
  }
  return false;
}

// ===== ما يراه كل لاعب =====
function view(room: Room, players: P[], me: P) {
  const end = room.phase === "end";
  const pub = { ...(room.pub ?? {}) };
  const list = players.map((p) => ({
    id: p.id, name: p.name, seat: p.seat, host: p.is_host, bot: p.is_bot, alive: p.alive,
    role: end || !p.alive || (p.role === "shsal" && pub.shsalShown === p.id) ? p.role : null,
    ready: room.phase === "cards" ? p.ready : undefined,
    done: room.phase === "night" ? !!p.night : undefined,
    v: room.phase === "vote" ? (room.solo ? !!p.vote : p.vote) : undefined,
  }));
  const mine: any = { id: me.id, name: me.name, host: me.is_host, alive: me.alive, role: me.role, roleAr: me.role ? ROLE_AR[me.role] : null, night: me.night, log: me.log, vote: me.vote };
  if (BAD(me.role)) {
    mine.team = players.filter((p) => BAD(p.role) && p.id !== me.id).map((p) => ({ id: p.id, name: p.name, alive: p.alive, role: p.role, night: room.phase === "night" ? p.night : null }));
  }
  if (me.role === "asi") mine.lastSave = room.priv?.lastSave ?? null;
  mine.lastMute = BAD(me.role) ? room.priv?.lastMute ?? null : null;
  return { code: room.code, version: room.version, phase: room.phase, solo: room.solo, pub, players: list, me: mine, now: now() };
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
      later(db.from("play_rooms").delete().lt("updated_at", new Date(now() - 24 * 3600000).toISOString())); // تنظيف الغرف القديمة
      for (let i = 0; i < 8 && !room; i++) {
        const code = String(1000 + rand(9000));
        const { data, error } = await db.from("play_rooms").insert({ code, phase: "lobby", solo: act === "solo", creator_ip: ip, pub: { day: 0, game: 0, solo: act === "solo" } }).select("id,code,version,phase,pub,priv,solo").single();
        if (!error) room = data as Room;
      }
      if (!room) return json({ error: "busy" }, 503);
    } else {
      const code = String(b.code ?? "").replace(/\D/g, "").slice(0, 4);
      const { data } = await db.from("play_rooms").select("id,code,version,phase,pub,priv,solo").eq("code", code).maybeSingle();
      if (!data) return json({ error: "no_room" }, 404);
      room = data as Room;
      if (room.solo) return json({ error: "no_room" }, 404);
    }
    const { players } = await loadRoom(room.id);
    const token = newToken(), hash = await sha(token);
    const same = players.find((p) => p.name === name && !p.is_bot);
    if (same) {
      // نفس الاسم: إذا لم يظهر صاحبه منذ 25 ثانية، نعيد له مقعده (مثلاً انتقل من سفاري إلى التطبيق)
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
    const late = pub.deadline && now() > pub.deadline;
    let ok = true;

    switch (act) {
      case "state": {
        if (room.solo && await botTick(room, players)) { const again = await loadRoom(meRow.room_id); return json(view(again.room, again.players, again.players.find((p) => p.id === me.id)!)); }
        if (late) {
          if (ph === "night") ok = await resolveNight(room, players);
          else if (ph === "morning") ok = await startTalk(room, players, 1);
          else if (ph === "reveal") ok = await startNight(room);
          if (!ok) continue;
          const again = await loadRoom(meRow.room_id);
          return json(view(again.room, again.players, again.players.find((p) => p.id === me.id)!));
        }
        return json(view(room, players, me));
      }
      case "start": {
        if (!me.is_host) return json({ error: "host_only" }, 403);
        if (ph !== "lobby" && ph !== "end") return json({ error: "phase" }, 409);
        if (players.length < MIN) return json({ error: "min", min: MIN }, 409);
        ok = await startCards(room, players); break;
      }
      case "ready": {
        if (ph !== "cards") return json({ error: "phase" }, 409);
        await db.from("play_players").update({ ready: true }).eq("id", me.id);
        me.ready = true;
        if (players.every((p) => p.ready)) ok = await startNight(room); else ok = await saveRoom(room, {});
        break;
      }
      case "night": {
        if (ph !== "night" || !me.alive) return json({ error: "phase" }, 409);
        const n: any = {};
        if (BAD(me.role)) {
          if (!isAlive(b.kill) || players.find((p) => p.id === b.kill && BAD(p.role))) return json({ error: "kill" }, 400);
          n.kill = b.kill;
          n.mute = isAlive(b.mute) && b.mute !== b.kill && b.mute !== room.priv?.lastMute ? b.mute : null;
        } else if (me.role === "asi") {
          if (!isAlive(b.save) || b.save === room.priv?.lastSave) return json({ error: "save" }, 400);
          n.save = b.save;
        } else if (me.role === "assas") {
          if (!isAlive(b.check) || b.check === me.id) return json({ error: "check" }, 400);
          if (me.night?.check) n.check = me.night.check;
          else {
            const t = players.find((p) => p.id === b.check)!;
            n.check = t.id;
            await db.from("play_players").update({ log: [...(me.log ?? []), { day: pub.day, name: t.name, ans: t.role === "saal" ? "صعلوك" : "صالح" }] }).eq("id", me.id);
          }
        } else {
          n.doubt = isAlive(b.doubt) ? b.doubt : null;
        }
        await db.from("play_players").update({ night: n }).eq("id", me.id);
        me.night = n;
        if (alive.every((p) => p.night)) ok = await resolveNight(room, players); else ok = await saveRoom(room, {});
        break;
      }
      case "talk": {
        if (!me.is_host) return json({ error: "host_only" }, 403);
        if (ph !== "morning") return json({ error: "phase" }, 409);
        ok = await startTalk(room, players, 1); break;
      }
      case "say": {
        // ما يكتبه اللاعب في دوره (اللعب وحدك): يقرؤه الآليون
        const text = cleanText(b.text);
        const inTalk = ph === "talk" && pub.talk?.order?.[pub.talk.idx] === me.id;
        const inDef = ph === "vote" && pub.vote?.stage === "def" && pub.vote.def.order[pub.vote.def.idx] === me.id;
        if (!room.solo || !text || (!inTalk && !inDef)) return json({ error: "phase" }, 409);
        const round = inDef ? 9 : pub.talk.round;
        if ((pub.log ?? []).some((e: any) => e.day === pub.day && e.id === me.id && e.round === round)) return json({ error: "said" }, 409);
        ok = await saveRoom(room, { pub: { ...pub, log: addLog(pub, { day: pub.day, round, kind: inDef ? "def" : "say", id: me.id, name: me.name, text, at: now() }) } }); break;
      }
      case "done": {
        if (ph === "vote" && pub.vote?.stage === "def") {
          if (pub.vote.def.order[pub.vote.def.idx] !== me.id) return json({ error: "not_you" }, 403);
          ok = await nextDefender(room); break;
        }
        if (ph !== "talk") return json({ error: "phase" }, 409);
        const cur = pub.talk?.order?.[pub.talk.idx];
        if (cur !== me.id && !me.is_host) return json({ error: "not_you" }, 403);
        if (room.solo && cur !== me.id) return json({ error: "not_you" }, 403);
        ok = await nextSpeaker(room, players); break;
      }
      case "reveal_shsal": {
        if (me.role !== "shsal" || !me.alive || !["morning", "talk", "vote"].includes(ph)) return json({ error: "no" }, 403);
        ok = await saveRoom(room, { pub: { ...pub, shsalShown: me.id } }); break;
      }
      case "ballot": {
        // تصويت داخل التطبيق (اللعب وحدك)
        const v = pub.vote;
        if (!room.solo || ph !== "vote" || !me.alive || !(v?.stage === 1 || v?.stage === 2) || me.vote) return json({ error: "phase" }, 409);
        const target = b.v === "none" && v.stage === 2 ? "none" : isAlive(b.v) && b.v !== me.id && (v.stage === 1 || v.cands.includes(b.v)) ? b.v : null;
        if (!target) return json({ error: "ballot" }, 400);
        await db.from("play_players").update({ vote: target }).eq("id", me.id);
        me.vote = target;
        ok = await afterBallots(room, players); break;
      }
      case "exit": {
        if (room.solo || ph !== "vote" || !me.alive) return json({ error: "phase" }, 409);
        ok = await exitPlayer(room, players, me, "self"); break;
      }
      case "vote": {
        if (room.solo || ph !== "vote" || !me.alive) return json({ error: "phase" }, 409);
        const v = b.v === "none" ? "none" : isAlive(b.v) && b.v !== me.id ? b.v : null;
        await db.from("play_players").update({ vote: v }).eq("id", me.id);
        me.vote = v;
        const need = majority(players);
        const count = (x: string) => alive.filter((p) => p.vote === x).length;
        if (v === "none" && count("none") >= need) { await db.from("play_players").update({ vote: null }).eq("room_id", room.id); ok = await saveRoom(room, { phase: "reveal", pub: { ...pub, out: null, since: now(), deadline: now() + 8000 } }); }
        else if (v && v !== "none" && count(v) >= need) ok = await exitPlayer(room, players, players.find((p) => p.id === v)!, "forced");
        else ok = await saveRoom(room, {});
        break;
      }
      case "night_now": {
        if (!me.is_host || ph !== "reveal") return json({ error: "phase" }, 409);
        ok = await startNight(room); break;
      }
      case "kick": {
        if (!me.is_host || ph !== "lobby") return json({ error: "phase" }, 409);
        const t = players.find((p) => p.id === b.id && !p.is_host);
        if (t) await db.from("play_players").delete().eq("id", t.id);
        ok = await saveRoom(room, {}); break;
      }
      case "leave": {
        if (ph !== "lobby" || me.is_host) return json({ error: "phase" }, 409);
        await db.from("play_players").delete().eq("id", me.id);
        await saveRoom(room, {});
        return json({ left: true });
      }
      default: return json({ error: "act" }, 400);
    }
    if (!ok) continue;
    const again = await loadRoom(meRow.room_id);
    return json(view(again.room, again.players, again.players.find((p) => p.id === me.id)!));
  }
  return json({ error: "busy" }, 503);
});
