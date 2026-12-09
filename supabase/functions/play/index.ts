// سَمَر — «صعاليك على الهاتف»: منطق اللعبة كله في الخادم، فلا يرى أحد كرت غيره.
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
const NIGHT_S = 75, TALK_S = 90, MORNING_S = 25, REVEAL_S = 15;
const BAD = (r?: string | null) => r === "saal" || r === "shsaal";
const now = () => Date.now();
const cleanName = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("samar-play:" + s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
const rand = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
function shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((x) => x.toString(16).padStart(2, "0")).join("");

type P = { id: string; name: string; seat: number; is_host: boolean; alive: boolean; role: string | null; last_role: string | null; ready: boolean; night: any; vote: any; log: any[] };
type Room = { id: string; code: string; version: number; phase: string; pub: any; priv: any };

async function loadRoom(id: string) {
  const [{ data: room }, { data: players }] = await Promise.all([
    db.from("play_rooms").select("*").eq("id", id).single(),
    db.from("play_players").select("id,name,seat,is_host,alive,role,last_role,ready,night,vote,log").eq("room_id", id).order("seat"),
  ]);
  return { room: room as Room, players: (players ?? []) as P[] };
}
// عمل في الخلفية لا ينتظره اللاعب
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
// توزيع عشوائي، ومن كان صعلوكاً في الجولة السابقة لا يكون صعلوكاً الآن إن أمكن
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

// ===== انتقالات اللعبة =====
// كل انتقال يحجز الغرفة أولاً (بفحص النسخة)، ثم يغيّر اللاعبين. هكذا لا يحدث الانتقال مرتين إذا ضغط هاتفان معاً
async function startCards(room: Room, players: P[]) {
  const roles = deal(players);
  if (!(await saveRoom(room, { phase: "cards", pub: { day: 0, game: (room.pub.game ?? 0) + 1, dealing: true }, priv: {} }))) return false;
  await Promise.all(players.map((p, i) => db.from("play_players").update({ role: roles[i], last_role: p.role ?? p.last_role, alive: true, ready: false, night: null, vote: null, log: [] }).eq("id", p.id)));
  await db.from("play_rooms").update({ pub: { day: 0, game: (room.pub.game ?? 0) + 1 }, version: room.version + 2 }).eq("id", room.id).eq("version", room.version + 1);
  return true;
}
async function startNight(room: Room, players: P[]) {
  await db.from("play_players").update({ night: null, vote: null }).eq("room_id", room.id);
  const day = (room.pub.day ?? 0) + 1;
  return saveRoom(room, { phase: "night", pub: { ...room.pub, day, deadline: now() + NIGHT_S * 1000, news: null, out: null, talk: null, shsalShown: room.pub.shsalShown ?? null, muted: null } });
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
  if (mute === kill && !saved) mute = null; // من خرج لا يُسكَت
  if (mute && mute === room.priv.lastMute) mute = null;
  let victim: P | undefined;
  if (kill && !saved) { victim = players.find((p) => p.id === kill); if (victim) victim.alive = false; }
  const w = winner(players);
  const news = { victim: victim ? { id: victim.id, name: victim.name, role: victim.role } : null, saved, savedName: saved ? players.find((p) => p.id === kill)?.name : null };
  const priv = { ...room.priv, lastMute: mute, lastSave: save };
  const ok = w ? await saveRoom(room, { phase: "end", priv, pub: { ...room.pub, news, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "morning", priv, pub: { ...room.pub, news, muted: mute, deadline: now() + MORNING_S * 1000 } });
  if (ok && victim) await db.from("play_players").update({ alive: false }).eq("id", victim.id);
  return ok;
}
async function startTalk(room: Room, players: P[], round: number) {
  const order = talkOrder(players, room.pub.day ?? 1, room.pub.muted);
  return saveRoom(room, { phase: "talk", pub: { ...room.pub, talk: { round, order, idx: 0, since: now() }, deadline: now() + TALK_S * 1000 } });
}
async function nextSpeaker(room: Room, players: P[]) {
  const t = room.pub.talk;
  const alive = new Set(players.filter((p) => p.alive).map((p) => p.id));
  let idx = t.idx + 1;
  while (idx < t.order.length && !alive.has(t.order[idx])) idx++;
  if (idx < t.order.length) return saveRoom(room, { pub: { ...room.pub, talk: { ...t, idx, since: now() }, deadline: now() + TALK_S * 1000 } });
  if (t.round < 2) return startTalk(room, players, t.round + 1);
  await db.from("play_players").update({ vote: null }).eq("room_id", room.id);
  return saveRoom(room, { phase: "vote", pub: { ...room.pub, talk: null, deadline: null } });
}
async function exitPlayer(room: Room, players: P[], who: P, how: string) {
  who.alive = false;
  const out = { id: who.id, name: who.name, role: who.role, how };
  const w = winner(players);
  const ok = w ? await saveRoom(room, { phase: "end", pub: { ...room.pub, out, winner: w, deadline: null } })
    : await saveRoom(room, { phase: "reveal", pub: { ...room.pub, out, deadline: now() + REVEAL_S * 1000 } });
  if (ok) await db.from("play_players").update({ alive: false }).eq("id", who.id);
  return ok;
}

// ===== ما يراه كل لاعب =====
const ROLE_AR: Record<string, string> = { cit: "مواطن صالح", shsal: "شيخ الصالحين", asi: "آسي", assas: "عسّاس", saal: "صعلوك", shsaal: "شيخ الصعاليك" };
function view(room: Room, players: P[], me: P) {
  const end = room.phase === "end";
  const pub = room.pub ?? {};
  const list = players.map((p) => ({
    id: p.id, name: p.name, seat: p.seat, host: p.is_host, alive: p.alive,
    role: end || !p.alive || (p.role === "shsal" && pub.shsalShown === p.id) ? p.role : null,
    ready: room.phase === "cards" ? p.ready : undefined,
    done: room.phase === "night" ? !!p.night : undefined,
    v: room.phase === "vote" ? p.vote : undefined,
  }));
  const mine: any = { id: me.id, name: me.name, host: me.is_host, alive: me.alive, role: me.role, roleAr: me.role ? ROLE_AR[me.role] : null, night: me.night, log: me.log };
  if (BAD(me.role)) {
    mine.team = players.filter((p) => BAD(p.role) && p.id !== me.id).map((p) => ({ id: p.id, name: p.name, alive: p.alive, role: p.role, night: room.phase === "night" ? p.night : null }));
  }
  if (me.role === "asi") mine.lastSave = room.priv?.lastSave ?? null;
  mine.lastMute = BAD(me.role) ? room.priv?.lastMute ?? null : null;
  return { code: room.code, version: room.version, phase: room.phase, pub, players: list, me: mine, now: now() };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const act = String(b.act ?? "");

  // إنشاء غرفة
  if (act === "create" || act === "join") {
    const name = cleanName(b.name);
    if (name.length < 2) return json({ error: "name" }, 400);
    let room: Room | null = null;
    if (act === "create") {
      for (let i = 0; i < 8 && !room; i++) {
        const code = String(1000 + rand(9000));
        const { data, error } = await db.from("play_rooms").insert({ code, phase: "lobby", pub: { day: 0, game: 0 } }).select("*").single();
        if (!error) room = data as Room;
      }
      if (!room) return json({ error: "busy" }, 503);
    } else {
      const code = String(b.code ?? "").replace(/\D/g, "").slice(0, 4);
      const { data } = await db.from("play_rooms").select("*").eq("code", code).maybeSingle();
      if (!data) return json({ error: "no_room" }, 404);
      room = data as Room;
      if (room.phase !== "lobby") return json({ error: "started" }, 409);
    }
    const { players } = await loadRoom(room.id);
    if (players.length >= MAX) return json({ error: "full" }, 409);
    if (players.some((p) => p.name === name)) return json({ error: "name_taken" }, 409);
    const token = newToken();
    const seat = players.length ? Math.max(...players.map((p) => p.seat)) + 1 : 1;
    const { error } = await db.from("play_players").insert({ room_id: room.id, token_hash: await sha(token), name, seat, is_host: act === "create" });
    if (error) return json({ error: "db" }, 500);
    await saveRoom(room, {});
    return json({ token, code: room.code, room: room.id });
  }

  // كل ما بعد ذلك يحتاج رمز اللاعب
  const token = String(b.token ?? "");
  if (!/^[0-9a-f]{48}$/.test(token)) return json({ error: "token" }, 401);
  const { data: meRow } = await db.from("play_players").select("id,room_id").eq("token_hash", await sha(token)).maybeSingle();
  if (!meRow) return json({ error: "token" }, 401);
  later(db.from("play_players").update({ seen_at: new Date().toISOString() }).eq("id", meRow.id));

  let firstPhase = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const { room, players } = await loadRoom(meRow.room_id);
    const me = players.find((p) => p.id === meRow.id)!;
    // هاتف آخر حرّك اللعبة في نفس اللحظة: نعيد الحالة الجديدة بدل رسالة خطأ
    if (attempt === 0) firstPhase = room.phase;
    else if (act !== "state" && room.phase !== firstPhase) return json(view(room, players, me));
    const alive = players.filter((p) => p.alive);
    const isAlive = (id: unknown) => typeof id === "string" && alive.some((p) => p.id === id);
    const ph = room.phase, pub = room.pub ?? {};
    const late = pub.deadline && now() > pub.deadline;
    let ok = true;

    switch (act) {
      case "state": {
        // المؤقتات: أي هاتف يسأل بعد انتهاء الوقت يحرّك اللعبة
        if (late) {
          if (ph === "night") ok = await resolveNight(room, players);
          else if (ph === "morning") ok = await startTalk(room, players, 1);
          else if (ph === "talk") ok = await nextSpeaker(room, players);
          else if (ph === "reveal") ok = await startNight(room, players);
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
        if (players.every((p) => p.ready)) ok = await startNight(room, players); else ok = await saveRoom(room, {});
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
          if (me.night?.check) n.check = me.night.check; // سؤال واحد في الليلة
          else {
            const t = players.find((p) => p.id === b.check)!;
            n.check = t.id;
            const ans = t.role === "saal" ? "صعلوك" : "صالح";
            await db.from("play_players").update({ log: [...(me.log ?? []), { day: pub.day, name: t.name, ans }] }).eq("id", me.id);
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
      case "done": {
        if (ph !== "talk") return json({ error: "phase" }, 409);
        const cur = pub.talk?.order?.[pub.talk.idx];
        if (cur !== me.id && !me.is_host) return json({ error: "not_you" }, 403);
        ok = await nextSpeaker(room, players); break;
      }
      case "reveal_shsal": {
        if (me.role !== "shsal" || !me.alive || !["morning", "talk", "vote"].includes(ph)) return json({ error: "no" }, 403);
        ok = await saveRoom(room, { pub: { ...pub, shsalShown: me.id } }); break;
      }
      case "exit": {
        if (ph !== "vote" || !me.alive) return json({ error: "phase" }, 409);
        ok = await exitPlayer(room, players, me, "self"); break;
      }
      case "vote": {
        // نوعان فقط: «لا أحد يخرج اليوم» أو «أخرجوا فلاناً» عندما يرفض الخروج. كلاهما يحتاج أغلبية الأحياء
        if (ph !== "vote" || !me.alive) return json({ error: "phase" }, 409);
        const v = b.v === "none" ? "none" : isAlive(b.v) && b.v !== me.id ? b.v : null;
        await db.from("play_players").update({ vote: v }).eq("id", me.id);
        me.vote = v;
        const need = majority(players);
        const count = (x: string) => alive.filter((p) => p.vote === x).length;
        if (v === "none" && count("none") >= need) { await db.from("play_players").update({ vote: null }).eq("room_id", room.id); ok = await saveRoom(room, { phase: "reveal", pub: { ...pub, out: null, deadline: now() + 8000 } }); }
        else if (v && v !== "none" && count(v) >= need) ok = await exitPlayer(room, players, players.find((p) => p.id === v)!, "forced");
        else ok = await saveRoom(room, {});
        break;
      }
      case "night_now": {
        if (!me.is_host || ph !== "reveal") return json({ error: "phase" }, 409);
        ok = await startNight(room, players); break;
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
