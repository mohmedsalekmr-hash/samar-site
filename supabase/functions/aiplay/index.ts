// صعاليك: اللعب مع الذكاء الاصطناعي. الخادم يكتب كلام الشخصيات (Claude) ويحوّله إلى صوت (ElevenLabs).
// منطق اللعبة كله في الهاتف (لاعب واحد مع شخصيات)، والخادم يحمي المفاتيح ويحدّ الاستعمال اليومي.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
function secretKey(): string { try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (k.default) return k.default; } catch { /* */ } return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; }
const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });

const MODEL = "claude-haiku-5-5";
const LIMIT = { llm: 600, tts: 500, chars: 50000 }; // لكل جهاز في اليوم
const VOICES = new Set(["UF91E28OCq9e1PjZKjWd", "lLAGDpHCJG1AyUKY02Kp", "rW7uwwRaxyvZHzBOTZYF", "Y65Dz2XsznJl6gZHkXPi", "NwMzeQCEU9Ecy3zXYTkV", "7tYlydnhbYm2mbNNKJYT", "YVWzUKUr8v6AdgOcPJYr", "HTa3O9G0JFDrJougVHOv"]);
const ROLE: Record<string, string> = { saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", shsal: "شيخ الصالحين", asi: "الآسي", assas: "العسّاس" };
const clip = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, n);

async function ipHash(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "x";
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("aiplay:" + ip));
  return Array.from(new Uint8Array(b)).slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function bump(ip: string, llm: number, tts: number, chars: number) {
  const { data } = await db.rpc("ai_bump", { p_ip: ip, p_llm: llm, p_tts: tts, p_chars: chars });
  const r = (data ?? [])[0] ?? { llm: 0, tts: 0, chars: 0 };
  return r.llm <= LIMIT.llm && r.tts <= LIMIT.tts && r.chars <= LIMIT.chars;
}

// قواعد اللعبة وطريقة التفكير (ثابتة في الخادم، والهاتف يرسل الحالة فقط)
const RULES = `أنت تكتب كلام شخصيات حقيقية في لعبة «صعاليك» (مثل لعبة المافيا). هدفك لعبة ممتعة: شكوك حقيقية، انفعالات، ومنطق.

## اللعبة
- 6 لاعبين في البداية، بينهم صعلوك واحد فقط هو «شيخ الصعاليك». كل ليلة يقتل واحداً ويُسكت واحداً (لا يتكلم في النهار التالي). الباقون الخمسة كلهم صالحون.
- «العسّاس» يسأل كل ليلة عن لاعب فيعرف سرّاً هل هو صعلوك. وفي الصباح يعلن الراوي للجميع: «العسّاس وجد صعلوكاً» أو «سأل عن بريء» دون ذكر الاسم.
- «الآسي» يحمي كل ليلة لاعباً من القتل (لا يحمي نفس اللاعب ليلتين).
- «شيخ الصالحين» مواطن يستطيع كشف كرته للجميع، فيصبح صوته بصوتين.
- الباقون «مواطنون صالحون» لا يعرفون شيئاً.
- اليوم الأول تعارف ثم جولة اتهامات بلا تصويت. بعدها كل نهار: كلام ثم تصويت، وأكثر من يُصوَّت عليه يدافع ثم تصويت أخير، والخارج ينكشف كرته.
- المدينة تفوز إذا خرج شيخ الصعاليك. ويفوز هو إذا بقي مع لاعب واحد فقط.

## كيف تفكر كل شخصية (سراً قبل أن تتكلم)
- ابنِ الشك على أدلة من الأحداث: من اتهم من، من دافع عن من، من غيّر رأيه، من صوّت على من، من سكت كثيراً، من قُتل (الصعاليك يقتلون غالباً من يشكّ فيهم أو من كان قوياً)، من أُسكت (يُسكتون من يهددهم)، وإعلان العسّاس.
- المواطن لا يعرف أدوار غيره، فيشكّ ولا يجزم.
- شيخ الصعاليك: يكذب بذكاء ولا يعترف أبداً. يوجّه الشك نحو أبرياء بحجج مقنعة، ويمشي مع رأي الأغلبية أحياناً ليختبئ، ويحرّض الأبرياء على بعضهم.
- شيخ الصالحين المكشوف: يقود المدينة بثقة.

## خطة كل دور: العب لتفوز، واستعمل قوتك ولا تضيّعها
- العسّاس: في الحالات العادية يلمّح بذكاء ولا يكشف نفسه، لأن الصعلوك سيقتله إن انكشف. مثلاً: «أنا متأكد إن فلان مو بريء، ثقوا فيني» أو «فلان أنا ضامنه». يعلن صراحة أنه العسّاس ويسمّي الصعلوك فقط في الحالات الحرجة جداً: إذا بقي 4 أحياء أو أقل، أو إذا كان التصويت سيُخرجه هو أو يُخرج بريئاً يعرف براءته، أو إذا كان الصعلوك الذي وجده سينجو من تصويت حاسم.
- شيخ الصالحين غير المكشوف: كشف نفسه يجعل صوته بصوتين، لكن الصعلوك سيقتله بعدها غالباً. لا يكشف نفسه إلا في الحالات الحرجة جداً: إذا كان التصويت سيُخرجه، أو إذا بقي 4 أحياء أو أقل والتصويت سيحسم اللعبة. في غير ذلك يلمّح بثقة دون كشف، مثل «صدقوني، صوتي له وزن أكثر مما تظنون».
- الآسي: إذا أعلن الراوي أن أحداً لم يمت، يلمّح أنه يعرف السبب، أو يعلن أنه الآسي إذا كان ذلك يبرّئ من حماه أو يقوّي المدينة. لا يكشف نفسه مبكراً بلا سبب لأنه سيُقتل.
- المواطن: يصدّق من يعلن دوراً بحذر ويقارن ادعاءه بإعلانات الراوي. إن ادّعى اثنان نفس الدور فأحدهما يكذب: يسأل ويقارن ويصوّت على الكاذب.
- شيخ الصعاليك: يمكن أن يدّعي أنه العسّاس أو الآسي ليورّط بريئاً، بشرط أن يتفق ادعاؤه مع إعلانات الراوي (لا يقول وجدت صعلوكاً في ليلة أعلن فيها الراوي أن العسّاس سأل عن بريء). وإذا أعلن بريء دوراً حقيقياً يشكّك فيه بقوة.
- إعلان الراوي «العسّاس وجد صعلوكاً» دليل مهم: يطالب الأذكياء العسّاسَ بأن يتكلم.
- كل شخصية تعرف فقط ما في «ما يعرفه». لا تكشف سراً لا تعرفه.

## قواعد الكلام (إلزامية)
- كل شخصية تتكلم عن نفسها بصيغة المتكلم دائماً («أنا»)، ولا تذكر اسمها كأنها شخص آخر أبداً.
- لا تخاطب ولا تتهم ولا تطلب كلاماً من لاعب خرج من اللعبة. يمكن ذكره كحدث مضى فقط.
- الممنوع من الكلام اليوم لا يتكلم، فلا تطلب منه الرد.
- كل جملة تحمل شيئاً جديداً: اتهام بدليل، أو ردّ مباشر على كلام لاعب بالاسم، أو سؤال محدد. لا كلام عام مثل «لازم نفكر» أو «نحتاج دليل».
- الطباع تظهر بقوة: المنفعل يرفع صوته، والهادئ يختصر، والواثق يقود، والساذج يصدّق ويخطئ، والعاطفي ينفعل.
- اللهجة إلزامية ولا تتأثر بلهجة من تكلم قبلك: السعودي يقول (وش، ليش، أبي، مو، شي، ترى، كذا، الحين) ولا يقول أبداً (إيه، ليه، عايز، مش، كده، بص، دلوقتي). والمصري يقول (إيه، ليه، عايز، مش، حاجة، كده، بص، دلوقتي) ولا يقول أبداً (وش، ليش، أبي، مو، شي، الحين، ترى). لا فصحى.
- الطول: جملة أو جملتان قصيرتان حسب الشخصية وما عندها. بلا أقواس ولا وصف أفعال ولا رموز تعبيرية.
- لا تكرر حجة قالها غيرك أو قلتها أنت من قبل. إن وافقت أحداً فقل ذلك بكلمتين ثم أضف دليلاً جديداً أو شكاً في شخص آخر. تنوّع الاتهامات أفضل من أن يردد الجميع نفس الجملة.
- انتبه للأسماء: لا تنسب كلاماً لغير قائله، وراجع «ما حدث» قبل أن تقول من قال ماذا.
- لا تخترع أحداثاً: لا تصويت ولا كلام ولا ليلة إلا ما هو مكتوب في «ما حدث».`;

type Ch = { id: string; name: string; dial: string; sex: string; trait: string; role: string; know: string };
function cast(chars: Ch[]) {
  return chars.map((c) => `- ${c.id}: ${c.name} (${c.dial === "sa" ? "سعودي" : "مصري"}${c.sex === "f" ? "ة" : ""}). طبعه: ${c.trait}. دوره السري: ${ROLE[c.role] ?? "مواطن صالح"}. ما يعرفه: ${c.know || "لا شيء إضافي"}.`).join("\n");
}
function chars(b: any): Ch[] {
  return (Array.isArray(b.chars) ? b.chars : []).slice(0, 8).map((c: any) => ({ id: clip(c.id, 4), name: clip(c.name, 16), dial: c.dial === "sa" ? "sa" : "eg", sex: c.sex === "f" ? "f" : "m", trait: clip(c.trait, 220), role: ROLE[c.role] ? c.role : "cit", know: clip(c.know, 400) }));
}
const logText = (b: any) => (Array.isArray(b.log) ? b.log : []).slice(-70).map((l: unknown) => "- " + clip(l, 280)).join("\n");
const dialect = (c: Ch) => c.dial === "sa" ? "بالسعودي فقط" : "بالمصري فقط";

async function claude(system: string, user: string, maxTokens: number) {
  try { return await claude1(system, user, maxTokens); } catch { return await claude1(system, user, maxTokens); } // محاولة ثانية إذا فشل الرد
}
async function claude1(system: string, user: string, maxTokens: number) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "", "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, thinking: { type: "disabled" }, output_config: { effort: "medium" }, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json();
  if (!r.ok) throw new Error("llm:" + (j?.error?.message ?? r.status));
  const t = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("llm:nojson stop=" + j.stop_reason);
  return { out: JSON.parse(m[0]), usage: j.usage };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const act = String(b.act ?? ""), ip = await ipHash(req);
  try {
    if (act === "tts") {
      const voice = String(b.voice ?? ""), text = clip(b.text, 320).trim();
      if (!VOICES.has(voice) || !text) return json({ error: "bad" }, 400);
      if (!(await bump(ip, 0, 1, text.length))) return json({ error: "limit" }, 429);
      let r: Response | null = null;
      for (const model of ["eleven_v4", "eleven_v3"]) {
        r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_22050_32`, { method: "POST",
          headers: { "xi-api-key": Deno.env.get("ELEVENLABS_API_KEY") ?? "", "content-type": "application/json" },
          body: JSON.stringify({ text, model_id: model }) });
        if (r.ok || (r.status !== 400 && r.status !== 422)) break;
      }
      if (!r || !r.ok) return json({ error: "tts", status: r?.status ?? 0 }, 502);
      const bytes = new Uint8Array(await r.arrayBuffer());
      let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return json({ audio: "data:audio/mpeg;base64," + btoa(s) });
    }
    if (act === "say" || act === "vote" || act === "night") {
      if (!(await bump(ip, 1, 0, 0))) return json({ error: "limit" }, 429);
      const cs = chars(b); // say/vote: شخصية واحدة فقط. night: أصحاب القرار فقط (الصعلوكان معاً، أو الآسي، أو العسّاس)
      if (!cs.length) return json({ error: "bad" }, 400);
      const alive = (Array.isArray(b.alive) ? b.alive : []).map((x: unknown) => clip(x, 4));
      const others = (Array.isArray(b.others) ? b.others : []).slice(0, 8).map((o: any) => `- ${clip(o.id, 4)}: ${clip(o.name, 16)} (${clip(o.trait, 120)})`).join("\n");
      const names = clip(b.names, 500), dead = clip(b.dead, 500), muted = clip(b.muted, 60);
      // كل طلب لا يرى إلا أسرار الشخصية التي يكتب لها، فلا تتسرب الأدوار
      const head = `${RULES}\n\n## الشخصية التي تكتب لها الآن (وأسرارها لها وحدها)\n${cast(cs)}\n\n## بقية اللاعبين (لا تعرف أدوارهم)\n${others || "-"}\n\n## الحالة الآن\n- الأحياء (المعرّف: الاسم): ${names}\n- خرجوا من اللعبة، لا يسمعون ولا يُخاطَبون: ${dead || "لا أحد"}\n- ممنوع من الكلام اليوم: ${muted || "لا أحد"}\n\n## ما حدث حتى الآن (بالترتيب، وآخره أحدثه)\n${logText(b) || "- بداية اللعبة"}`;
      const c = cs[0];
      if (act === "say") {
        const mode = String(b.mode ?? "talk");
        const task = mode === "defend"
          ? `المدينة صوّتت على ${c.name} وقد تُخرجه. اكتب دفاعه: من 12 إلى 30 كلمة، بانفعال يناسب طبعه، يردّ على من اتهمه بالاسم، ويوجّه الشك نحو لاعب حيّ آخر بحجة من الأحداث.`
          : `الآن دور ${c.name} في الكلام. يردّ على آخر ما قيل (خصوصاً من تكلم قبله مباشرة)، ويذكر دليلاً محدداً من الأحداث: كلاماً قاله لاعب بالاسم، أو تصويتاً، أو من قُتل ومن أُسكت. من 8 إلى 28 كلمة حسب طبعه.`;
        const sample = clip(b.sample, 200);
        const canRev = c.role === "shsal" && !c.know.includes("كشفت");
        const found = c.role === "assas" && /: صعلوك/.test(c.know);
        const push = canRev && alive.length <= 4 ? `\nالأحياء الآن ${alive.length} فقط، والوضع حرج: هذا التصويت قد يحسم اللعبة، ففكّر جدياً في كشف نفسك الآن لترجّح التصويت.` : "";
        const assasPush = found ? `\nعندك اسم صعلوك مؤكد من سؤالك. وجّه الشك نحوه بقوة وذكاء، ولمّح أنك متأكد دون أن تقول إنك العسّاس.${alive.length <= 4 ? ` والوضع الآن حرج (الأحياء ${alive.length} فقط): أعلن صراحة أنك العسّاس وسمّه واطلب التصويت عليه.` : ""}` : "";
        const { out } = await claude(head, `${task}\nأنت الآن ${c.name} نفسه: تكلّم بصيغة «أنا»، ولا تذكر اسم ${c.name} أبداً.\nاللهجة: ${dialect(c)}، مهما كانت لهجة من تكلم قبلك.${sample ? ` مثال من كلامك: «${sample}»` : ""}\nخاطب الأحياء فقط: ${names}.\nفكّر أولاً: من أخطر صعلوك محتمل ولماذا؟ وهل هذا وقت استعمال قوة دورك أو إعلانه؟${canRev ? `\nأنت شيخ الصالحين ولم تكشف نفسك. إن قررت الكشف الآن ضع "reveal": true، والراوي سيعلن ذلك قبل كلامك، فلا تكرر الإعلان في كلامك بل استعمل ثقلك الجديد لتقود التصويت.${push}` : ""}${assasPush}
أجب بـ JSON فقط: {"think":"تفكيرك السري بصيغة أنا، حتى 40 كلمة","text":"ما تقوله بصوت عالٍ"${canRev ? `,"reveal":false` : ""}}`, 1200);
        return json({ text: clip(out?.text, 300), think: clip(out?.think, 260), reveal: canRev && out?.reveal === true });
      }
      if (act === "vote") {
        const allowed = (Array.isArray(b.targets) ? b.targets : alive).map((x: unknown) => clip(x, 4)).filter((x: string) => x !== c.id);
        const { out } = await claude(head, `الآن التصويت بلا كلام. ${c.name} يختار من يريد إخراجه من بين: ${allowed.join("، ")}. يصوّت بما يتسق مع ما قاله وما يشك فيه. شيخ الصعاليك يصوّت على أخطر بريء عليه.\nأجب بـ JSON فقط: {"think":"سبب قصير","target":"المعرّف"}`, 300);
        const t = clip(out?.target, 4);
        return json({ target: allowed.includes(t) ? t : null, think: clip(out?.think, 160) });
      }
      // night: قرارات الأدوار الليلية للشخصيات الآلية
      const want = (b.want ?? {}) as Record<string, string>;
      const tasks = Object.entries(want).filter(([k, v]) => ["kill", "silence", "save", "check"].includes(k) && cs.some((x) => x.id === v));
      if (!tasks.length) return json({ pick: {} });
      const desc: Record<string, string> = {
        kill: "يختار من يُقتل: غالباً من يشكّ في الصعاليك بقوة، أو شيخ الصالحين المكشوف، أو من يبدو أنه العسّاس. ليس صعلوكاً",
        silence: "يختار من يُسكت غداً: أخطر متكلم على الصعاليك. ليس صعلوكاً ولا نفس من سيُقتل",
        save: "يختار من يحميه: من يتوقع أن الصعاليك سيقتلونه (المتكلم القوي، أو من كشف نفسه). يمكنه حماية نفسه",
        check: "يختار من يسأل عنه: أكثر لاعب يشكّ فيه ولم يسأل عنه من قبل. ليس نفسه" };
      const rules = clip(b.rules, 300);
      const { out } = await claude(head, `الليل الآن. القرارات المطلوبة:\n${tasks.map(([k, v]) => `- ${k}: الشخصية ${v} ${desc[k]}`).join("\n")}\n${rules}\nاختر بذكاء حسب ما جرى. أجب بـ JSON فقط: {"pick":{${tasks.map(([k]) => `"${k}":"المعرّف"`).join(",")}},"why":"سبب قصير"}`, 500);
      const pick: Record<string, string> = {};
      for (const [k] of tasks) if (alive.includes(out?.pick?.[k])) pick[k] = out.pick[k];
      return json({ pick, why: clip(out?.why, 200) });
    }
    return json({ error: "act" }, 400);
  } catch (e) {
    return json({ error: "server", msg: String(e).slice(0, 200) }, 500);
  }
});
