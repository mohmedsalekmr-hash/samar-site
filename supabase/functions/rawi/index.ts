// سَمَر — «راوي الصعاليك»: يكتب حكاية قصيرة لكل ليلة ونهار في لعبة صعاليك، بأسماء اللاعبين.
// المفتاح ANTHROPIC_API_KEY سرّ في Supabase ولا يصل إلى المتصفح أبداً.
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

// حدود تحمي الرصيد
const LIMIT_GAME = 40;      // حكايات اللعبة الواحدة
const LIMIT_IP_DAY = 90;    // حكايات الجهاز الواحد في 24 ساعة
const LIMIT_ALL_DAY = 3000; // كل الحكايات في 24 ساعة

const SYSTEM = `أنت «راوي الصعاليك»، راوي لعبة الورق «صعاليك» من «سَمَر لألعاب الورق». يقرأ مدير اللعبة حكايتك بصوت عالٍ على اللاعبين وهم جالسون معاً.

# عالم اللعبة
مدينة حديثة كان أهلها ينامون وأبوابهم مفتوحة، حتى دخلها صعاليك لبسوا لباس أهلها؛ في الليل يغدرون بواحد فيُخرجونه من المدينة، وفي النهار يبكون عليه مع الباكين.
الصالحون: مواطن صالح، شيخ الصالحين (إذا كشف كرته صار صوته بصوتين)، الآسي (ينقذ واحداً كل ليلة)، العسّاس (يسأل كل ليلة عن حقيقة لاعب).
الصعاليك: صعلوك، وشيخ الصعاليك.
أجواء المدينة: مدينة عصرية فيها أحياء وشوارع وأسواق ومقاهٍ وكؤوس شاي وهواتف وانقطاع كهرباء وأعراس وجيران. لا صحراء ولا خيام ولا جمال ولا بادية أبداً.

# كيف تكتب
- عربية فصحى سهلة جداً يفهمها الجميع، بنَفَس الحكواتي: تشويق مع لمسة فكاهة خفيفة.
- فقرة واحدة فقط، من 3 إلى 5 جمل قصيرة، ولا تتجاوز 70 كلمة أبداً، لأنها تُقرأ بصوت عالٍ. بلا عناوين ولا نجوم ولا رموز ولا إيموجي ولا تشكيل كثير.
- استعمل كلمات اللعبة فقط: الصعاليك، الصالحون، الآسي، العسّاس، الشيخ، المدينة. لا تذكر الذئب ولا المافيا ولا القاتل ولا أي لعبة أخرى.
- استعمل أسماء اللاعبين كما كُتبت. اجعل كل حكاية مختلفة عن التي قبلها في المكان والصورة.
- لا دماء ولا عنف ولا قتل: الصعاليك «يغدرون» باللاعب أو «يُخرجونه من المدينة» أو «يسرقون ليلته».
- لا تسخر من دين أو قبيلة أو لون أو شكل أحد، ولا تكتب أي شيء غير لائق؛ اللاعبون من عمر 14 سنة فأكثر.

# أهم قاعدة: لا تكشف ولا تلمّح
أنت لا تعرف من هم الصعاليك الأحياء. لا تتهم أي لاعب حي، ولا تمدحه بالبراءة، ولا تلمّح إلى دور أي لاعب حي. يمكنك أن تذكر الأحياء بشكل محايد (مثلاً: الكل ينظر إلى الكل). تذكر دور اللاعب فقط إذا أعطاك النظام دوره لأنه خرج وكشف كرته.

# الأحداث
- البداية: رحّب بالمدينة وأهلها بالأسماء (أو بعضها إن كانوا كثيرين)، ثم أنهِ بأن الليل حلّ: «نامت المدينة».
- الليل: صف ما حدث في الليل. إن غُدر بلاعب فاذكر اسمه وأنه خرج من المدينة، وإن أُعطيت دوره المكشوف فاذكره بأسلوب مؤثر أو طريف. إن أنقذه الآسي فاذكر أن الصعاليك حاولوا الغدر به لكن الآسي كان أسرع. أنهِ دائماً بـ: «أصبحت المدينة… فتناقشوا: من الصعلوك بينكم؟» أو ما يشبهها.
- النهار: الناس صوّتوا. إن خرج لاعب فاذكر اسمه ودوره المكشوف: إن كان صعلوكاً فاحتفل بانتصار المدينة، وإن كان صالحاً فاجعلها مفارقة حزينة طريفة لأن المدينة ظلمته. إن لم يخرج أحد فاذكر أن المدينة لم تتفق. أنهِ دائماً بأن الليل حلّ من جديد: «نامت المدينة».
- النهاية: اختم الحكاية كلها بإعلان الفائز بفخامة، وأشر إلى من بقي، واقترح جولة جديدة.

اكتب الحكاية فقط، بلا مقدمة ولا شرح.`;

const ROLES = ["مواطن صالح", "شيخ الصالحين", "آسي", "عسّاس", "صعلوك", "شيخ الصعاليك"];
const cleanName = (s: unknown) => String(s ?? "").replace(/[^\p{L}\p{M}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 20);

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
const since = () => new Date(Date.now() - 86400000).toISOString();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const KEY = Deno.env.get("ANTHROPIC_API_KEY");
  if (!KEY) return json({ error: "not_configured" }, 503);

  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const game = String(b.game ?? "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(game)) return json({ error: "game" }, 400);
  const kind = String(b.kind ?? "");
  if (!["start", "night", "day", "end"].includes(kind)) return json({ error: "kind" }, 400);
  const alive = (Array.isArray(b.alive) ? b.alive : []).map(cleanName).filter(Boolean).slice(0, 15);
  const out = (Array.isArray(b.out) ? b.out : []).slice(0, 15).map((o: any) => ({ name: cleanName(o?.name), role: ROLES.includes(o?.role) ? o.role : "" })).filter((o: any) => o.name);
  if (alive.length < 1 || alive.length + out.length > 15) return json({ error: "players" }, 400);
  const round = Math.max(1, Math.min(30, parseInt(b.round) || 1));
  const who = cleanName(b.who);
  const role = ROLES.includes(b.role) ? b.role : "";
  const saved = !!b.saved;
  const winner = b.winner === "saalik" ? "saalik" : b.winner === "good" ? "good" : "";
  const prev = String(b.prev ?? "").replace(/[\[\]<>]/g, "").slice(0, 500);
  const style = b.style === "funny" ? "funny" : b.style === "epic" ? "epic" : "mix";

  // وصف الحدث للنموذج
  let ev = "";
  if (kind === "start") ev = `بداية اللعبة. أهل المدينة: ${alive.join("، ")}.`;
  else if (kind === "night") {
    if (!who) ev = `الليلة رقم ${round}: مرّت الليلة ولم يُغدر بأحد.`;
    else if (saved) ev = `الليلة رقم ${round}: حاول الصعاليك الغدر بـ«${who}» لكن الآسي أنقذه، فبقي في المدينة.`;
    else ev = `الليلة رقم ${round}: غدر الصعاليك بـ«${who}» فخرج من المدينة${role ? ` وكشف كرته: كان «${role}»` : ""}.`;
  } else if (kind === "day") {
    ev = who ? `نهار اليوم رقم ${round}: صوّتت المدينة فخرج «${who}» وكشف كرته: كان «${role || "غير معروف"}».` : `نهار اليوم رقم ${round}: تناقشت المدينة ولم تتفق على أحد، فلم يخرج أحد.`;
  } else {
    ev = winner === "saalik" ? "نهاية اللعبة: فاز الصعاليك! صار عددهم مساوياً لعدد الصالحين وسقطت المدينة في أيديهم." : "نهاية اللعبة: فاز الصالحون! خرج كل الصعاليك وعادت الأبواب تنام مفتوحة.";
  }
  const ctx = [
    ev,
    kind !== "start" && kind !== "end" ? `الأحياء الآن: ${alive.join("، ")}.` : (kind === "end" ? `من بقي: ${alive.join("، ")}.` : ""),
    out.length && kind !== "start" ? `من خرجوا سابقاً: ${out.map((o: any) => o.role ? `${o.name} (${o.role})` : o.name).join("، ")}.` : "",
    prev ? `الحكاية السابقة (لا تكرر صورها): ${prev}` : "",
    style === "funny" ? "الأسلوب المطلوب: فكاهي أكثر." : style === "epic" ? "الأسلوب المطلوب: ملحمي مشوّق أكثر." : "",
  ].filter(Boolean).join("\n");

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const ipHash = await sha("samar:" + ip);
  const [c1, c2, c3] = await Promise.all([
    db.from("rawi_stories").select("id", { count: "exact", head: true }).eq("game_id", game),
    db.from("rawi_stories").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since()),
    db.from("rawi_stories").select("id", { count: "exact", head: true }).gte("created_at", since()),
  ]);
  if ((c1.count ?? 0) >= LIMIT_GAME || (c2.count ?? 0) >= LIMIT_IP_DAY || (c3.count ?? 0) >= LIMIT_ALL_DAY) return json({ error: "limit" }, 429);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 1500,
      output_config: { effort: "low" },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: ctx }],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("anthropic", r.status, JSON.stringify(j?.error ?? j)); return json({ error: "ai" }, 502); }
  if (j.stop_reason === "max_tokens") console.error("rawi max_tokens", JSON.stringify(j.usage));
  const story = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").replace(/[*#]/g, "").trim();
  if (!story) return json({ error: "ai_empty" }, 502);
  const u = j.usage ?? {};
  await db.from("rawi_stories").insert({
    ip_hash: ipHash, game_id: game, kind, story: story.slice(0, 3000),
    tokens_in: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), tokens_out: u.output_tokens ?? 0,
  });
  return json({ story });
});
