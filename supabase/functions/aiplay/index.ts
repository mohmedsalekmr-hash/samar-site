// صعاليك: اللعب مع الذكاء الاصطناعي. الخادم يكتب كلام الشخصيات (Claude) ويحوّله إلى صوت (ElevenLabs).
// منطق اللعبة كله في الهاتف (لاعب واحد مع شخصيات)، والخادم يحمي المفاتيح ويحدّ الاستعمال اليومي.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "apikey, authorization, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
function secretKey(): string { try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); if (k.default) return k.default; } catch { /* */ } return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; }
const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false } });

const MODEL = "claude-haiku-5-5";
const LIMIT = { llm: 250, tts: 400, chars: 40000 }; // لكل جهاز في اليوم
// الأصوات المسموحة فقط (الشخصيات والراوي)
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

// وصف اللعبة والشخصيات (ثابت في الخادم، والهاتف يرسل الحالة فقط)
const RULES = `أنت تكتب كلام شخصيات في لعبة «صعاليك» (مثل لعبة المافيا) في مدينة صغيرة.
الأدوار: صعلوكان (أحدهما «شيخ الصعاليك») يغتالان واحداً كل ليلة ويمنعان واحداً من الكلام، و«العسّاس» يسأل كل ليلة عن واحد فيعرف هل هو صعلوك، و«الآسي» يحمي واحداً من الاغتيال، و«شيخ الصالحين» مواطن يستطيع كشف كرته فيصبح صوته بصوتين، والباقون «مواطنون صالحون». العسّاس يعلن كل صباح هل وجد صعلوكاً أم سأل عن بريء، دون ذكر الاسم.
في النهار يتكلم كل واحد بدوره ليتهم أو يدافع، ثم يصوّتون، ومن نال أكثر الأصوات يخرج.
قواعد صارمة:
- كل شخصية لا تعرف إلا ما يُذكر في «ما تعرفه». لا تكشف أي شخصية سراً لا تعرفه، ولا تذكر أدوار غيرها إلا ظناً.
- الصعلوك يكذب ويدافع عن نفسه وعن رفيقه بذكاء، ويتهم الأبرياء، ولا يعترف أبداً.
- المواطن يحلّل الكلام والتصويت ويشكّ بمنطق.
- العسّاس قد يلمّح لما عرفه أو يكشفه إذا رأى ذلك مفيداً.
- اللهجة إلزامية لكل شخصية حسب جنسيتها، ولا تخلط بينهما أبداً: السعودي بعامية سعودية فقط (مثل: وش، ليش، أبي، مو، يا رجال، كذا، ترى)، والمصري بعامية مصرية فقط (مثل: إيه، ليه، عايز، مش، يا عم، كده، بص). لا فصحى.
- الطول حسب ما عند الشخصية: قل من تشك فيه ودليلك باختصار. إن كان عندها دليل قوي فجملتان (حتى 30 كلمة)، وإن لم يكن عندها جديد فجملة قصيرة (6 إلى 12 كلمة). بلا وصف أفعال ولا أقواس ولا رموز تعبيرية. تذكر الأسماء.
- لا تكرر ما قالته الشخصيات الأخرى حرفياً، وردّ على كلامهم.`;

type Ch = { id: string; name: string; dial: string; sex: string; trait: string; role: string; know: string };
function cast(chars: Ch[]) {
  return chars.map((c) => `- ${c.id}: ${c.name} (${c.dial === "sa" ? "سعودي" : "مصري"}${c.sex === "f" ? "ة" : ""}، ${c.trait}). دوره السري: ${ROLE[c.role] ?? "مواطن صالح"}. ما تعرفه: ${c.know || "لا شيء إضافي"}.`).join("\n");
}
function chars(b: any): Ch[] {
  return (Array.isArray(b.chars) ? b.chars : []).slice(0, 8).map((c: any) => ({ id: clip(c.id, 4), name: clip(c.name, 16), dial: c.dial === "sa" ? "sa" : "eg", sex: c.sex === "f" ? "f" : "m", trait: clip(c.trait, 60), role: ROLE[c.role] ? c.role : "cit", know: clip(c.know, 300) }));
}
const logText = (b: any) => (Array.isArray(b.log) ? b.log : []).slice(-60).map((l: unknown) => "- " + clip(l, 260)).join("\n");

async function claude(system: string, user: string, maxTokens: number) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") ?? "", "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, thinking: { type: "disabled" }, output_config: { effort: "low" }, system, messages: [{ role: "user", content: user }] }) });
  const j = await r.json();
  if (!r.ok) throw new Error("llm:" + (j?.error?.message ?? r.status));
  const t = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("llm:nojson stop=" + j.stop_reason + " types=" + (j.content ?? []).map((c: any) => c.type).join("/") + " text=" + t.slice(0, 120) + " usage=" + JSON.stringify(j.usage));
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
    if (act === "talk" || act === "vote" || act === "night" || act === "defend") {
      if (!(await bump(ip, 1, 0, 0))) return json({ error: "limit" }, 429);
      const cs = chars(b), ids = (Array.isArray(b.ask) ? b.ask : []).map((x: unknown) => clip(x, 4)).filter((x: string) => cs.some((c) => c.id === x));
      const alive = (Array.isArray(b.alive) ? b.alive : []).map((x: unknown) => clip(x, 4));
      const names = clip(b.names, 400); // «id: الاسم» لكل الأحياء (مع اللاعب الحقيقي)
      const head = `${RULES}\n\nالشخصيات (يكتب لها الذكاء الاصطناعي):\n${cast(cs)}\n\nكل الأحياء الآن (المعرّف: الاسم): ${names}\n\nما حدث في اللعبة حتى الآن:\n${logText(b) || "- بداية اللعبة"}`;
      if (act === "talk" || act === "defend") {
        const task = act === "defend"
          ? `الآن المدينة تشكّ في هذه الشخصية وقد تُخرجها. اكتب دفاعها عن نفسها (من 15 إلى 30 كلمة)، بلهجتها، وتحاول أن تقنع الجميع ببراءتها.`
          : `الآن دور هذه الشخصيات في النقاش بهذا الترتيب. كل واحدة تقول جملتها، وتردّ على ما قيل قبلها (ومنه كلام اللاعب الحقيقي إن وُجد).`;
        const who = ids.map((id: string) => { const c = cs.find((x) => x.id === id)!; return `- ${id} ${c.name}: يتكلم ${c.dial === "sa" ? "بالسعودي فقط (وش، ليش، أبي، مو، ترى، كذا)" : "بالمصري فقط (إيه، ليه، عايز، مش، كده، بص)"}`; }).join("\n");
        const { out } = await claude(head, `${task}\nالترتيب واللهجة (إلزامي، راجع لهجة كل سطر قبل الإجابة):\n${who}\nأجب بـ JSON فقط بهذا الشكل: {"lines":[{"id":"…","text":"…"}]}`, 1500);
        const lines = (out.lines ?? []).filter((l: any) => ids.includes(l.id)).map((l: any) => ({ id: l.id, text: clip(l.text, 300) }));
        return json({ lines });
      }
      if (act === "vote") {
        const allowed = (Array.isArray(b.targets) ? b.targets : alive).map((x: unknown) => clip(x, 4));
        const { out } = await claude(head, `الآن التصويت بلا كلام. كل شخصية من هذه تختار واحداً تريد إخراجه من بين: ${allowed.join("، ")} (ولا تختار نفسها، والصعلوك لا يصوّت على رفيقه إلا للتمويه النادر).\nالشخصيات: ${ids.join("، ")}\nأجب بـ JSON فقط: {"votes":[{"id":"…","target":"…"}]}`, 800);
        const votes = (out.votes ?? []).filter((v: any) => ids.includes(v.id) && allowed.includes(v.target) && v.target !== v.id).map((v: any) => ({ id: v.id, target: v.target }));
        return json({ votes });
      }
      // night: قرارات الأدوار الليلية للشخصيات الآلية
      const want = (b.want ?? {}) as Record<string, string>; // مثال: {kill:"c3", silence:"c5", save:"c2", check:"c6"} = من يقرر كل مهمة
      const tasks = Object.entries(want).filter(([k, v]) => ["kill", "silence", "save", "check"].includes(k) && cs.some((c) => c.id === v));
      if (!tasks.length) return json({ pick: {} });
      const desc: Record<string, string> = { kill: "يختار من يُغتال (ليس صعلوكاً)", silence: "يختار من يُمنع من الكلام غداً (ليس رفيقه، ولا نفس ضحية الاغتيال)", save: "يختار من يحميه من الاغتيال (يمكنه حماية نفسه)", check: "يختار من يسأل عنه (ليس نفسه، ويفضّل من لم يسأل عنه)" };
      const rules = clip(b.rules, 300);
      const { out } = await claude(head, `الليل الآن. القرارات المطلوبة:\n${tasks.map(([k, v]) => `- ${k}: الشخصية ${v} ${desc[k]}`).join("\n")}\n${rules}\nاختر بذكاء حسب دور كل شخصية وما تعرفه. أجب بـ JSON فقط: {"pick":{${tasks.map(([k]) => `"${k}":"المعرّف"`).join(",")}}}`, 600);
      const pick: Record<string, string> = {};
      for (const [k] of tasks) if (alive.includes(out?.pick?.[k])) pick[k] = out.pick[k];
      return json({ pick });
    }
    return json({ error: "act" }, 400);
  } catch (e) {
    return json({ error: "server", msg: String(e).slice(0, 400) }, 500);
  }
});
