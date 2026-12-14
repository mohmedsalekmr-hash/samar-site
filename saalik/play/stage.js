/* صعاليك · مسرح اللعبة
   كل ما يحدث داخل اللعبة يُرسم هنا: كرتك، اختيار الليل، الصباح، الخروج، كشف شيخ الصالحين، والنهاية.
   الصفحة الأساسية (index.html) تبقى للبداية وغرفة الانتظار والحسابات والإحصائيات. */
(() => {
  const q = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const BACK = "/img/c-back.webp?v=2";
  const img = r => (IMG[r]) || BACK;
  const ROLE_LINE = {saal: ["صعلوك", 1], shsaal: ["شيخ الصعاليك", 1], cit: ["بريء · مواطن صالح", 0], asi: ["بريء · الآسي", 0], assas: ["بريء · العسّاس", 0], shsal: ["بريء · شيخ الصالحين", 0]};
  // عدد الأصوات بعربية صحيحة
  const votesAr = n => !n ? "" : n === 1 ? "صوت واحد" : n === 2 ? "صوتان" : n <= 10 ? n + " أصوات" : n + " صوتاً";
  const ROLE_NAME = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", asi: "الآسي", assas: "العسّاس", shsal: "شيخ الصالحين"};
  const PHASES = ["cards", "day", "night", "out", "dawn"];
  // يوم التعارف (بلا تصويت) فقط من 4 لاعبين فأكثر. مع 3 يبدأ التصويت من النهار الأول
  const intro = () => (S.pub.day || 1) <= 1;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nm = id => id === S.me.id ? "أنت" : (S.players.find(p => p.id === id)?.name || "");
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  /* ---------- صفحة التعليمات: قبل اختيار الكرت، وفي زر «القواعد» ---------- */
  const RL = {cit: "صوته وعقله فقط. في الليل يختار من يتّهمه.", shsal: "إذا كشف نفسه للجميع صار صوته بصوتين.", asi: "كل ليلة يحمي لاعباً من الاغتيال.", assas: "كل ليلة يسأل عن لاعب: هل هو صعلوك؟", saal: "يعرف رفاقه، ويغتال لاعباً كل ليلة.", shsaal: "رئيس الصعاليك: يُسكت لاعباً كل ليلة. العسّاس يراه صعلوكاً."};
  const rolesFor = n => { if (n <= 3) return ["saal", "cit", "cit"]; if (n === 4) return ["saal", "asi", "cit", "cit"]; if (n === 5) return ["saal", "asi", "assas", "cit", "cit"];
    const bad = n <= 8 ? 2 : n <= 12 ? 3 : 4, r = ["shsaal", ...Array(bad - 1).fill("saal"), "asi", "assas", "shsal"]; while (r.length < n) r.push("cit"); return r; };
  function rulesHTML(full, n){
    const roles = full ? ["cit", "shsal", "asi", "assas", "saal", "shsaal"] : [...new Set(rolesFor(n || 6))], cnt = full ? {} : rolesFor(n || 6).reduce((a, r) => (a[r] = (a[r] || 0) + 1, a), {});
    const steps = [["الليل", "كل واحد يختار لاعباً على هاتفه بحسب كرته."], ["الصباح", "تنكشف كروت ما حدث في الليل على كل الهواتف."], ["النهار", "تكلّموا، ثم صوّتوا بأيديكم على من تتّهمونه."], ["الخروج", "المشرف يختار على هاتفه من خرج بالتصويت، فتنكشف كرته للجميع."]];
    return `<div class="rs"><p class="r1">بينكم <em>صعاليك</em> مختبئون. في الليل يغدرون، وفي النهار تكشفونهم بالتصويت.</p>
      ${steps.map((s, i) => `<div class="rstep"><i>${"١٢٣٤"[i]}</i><div><b>${s[0]}</b><span>${s[1]}</span></div></div>`).join("")}
      <div class="rlbl">${full ? "الكروت" : "الكروت في هذه اللعبة"} · المس كرتاً لتعرفه</div>
      <div class="rgrid">${roles.map(r => `<button class="rk" data-rr="${r}"><img src="${img(r)}" alt=""><b>${ROLE_NAME[r]}${cnt[r] > 1 ? ` ×${cnt[r]}` : ""}</b></button>`).join("")}</div>
      <div class="rwin"><div><b class="g">الصالحون</b> يفوزون حين يخرج آخر صعلوك.</div><div><b class="r">الصعاليك</b> يفوزون حين يصير عددهم مثل عدد الصالحين.</div></div>
      ${full ? `<div class="rx"><b>المُسكَت</b><span>لا يتكلم ولا يبرّر يومها، ويحقّ له أن يصوّت.</span></div>
      <div class="rx"><b>الوصية</b><span>من يخرج من الصالحين يمكنه أن يختار من يظنه صعلوكاً. تبقى مختومة حتى يُكشف كرت المذكور أو تنتهي اللعبة. وهي اختيارية.</span></div>
      <div class="rx"><b>النهار الأول</b><span>للتعارف فقط، بلا تصويت.</span></div>
      <div class="rx"><b>عدد الكروت</b><span>3 لاعبين: صعلوك ومواطنان. 4: ويُضاف الآسي. 5: ويُضاف العسّاس. من 6 إلى 8: صعلوكان مع الأدوار الخاصة. من 9 إلى 12: 3 صعاليك. من 13: 4 صعاليك.</span></div>` : ""}</div>`;
  }
  function wireRules(root){ (root || document).querySelectorAll("[data-rr]").forEach(k => k.onclick = e => { e.stopPropagation(); const r = k.dataset.rr;
    const z = document.createElement("div"); z.className = "rzoom"; z.innerHTML = `<img src="${img(r)}" alt=""><b>${ROLE_NAME[r]}</b><span>${RL[r]}</span><small>المس للإغلاق</small>`;
    document.body.appendChild(z); requestAnimationFrame(() => z.classList.add("in")); z.onclick = () => { z.classList.remove("in"); setTimeout(() => z.remove(), 250); }; }); }
  const rulesKey = () => "srl:" + S.code + ":" + S.pub.game;
  function showRules(){
    if (el.querySelector(".srules")) return;
    const d = document.createElement("div"); d.className = "srules";
    d.innerHTML = `<div class="srin"><h3>صعاليك</h3>${rulesHTML(false, S.pub.deckN || S.players.length)}</div><button class="sbtn iv srgo" id="sRulesGo">فهمت · اختر كرتك</button>`;
    el.appendChild(d); wireRules(d); requestAnimationFrame(() => d.classList.add("in"));
    q("sRulesGo").onclick = () => { try { localStorage.setItem(rulesKey(), "1"); } catch {} d.classList.remove("in"); setTimeout(() => d.remove(), 300); startDeal(); };
  }
  const rulesOk = () => { try { return !!localStorage.getItem(rulesKey()); } catch { return true; } };

  /* ---------- الصوت: يُحمَّل مسبقاً فلا يتأخر ---------- */
  const BUF = {};
  function ctx(){ try { return sfxCtx(); } catch { return null; } }
  function load(){ const c = ctx(); if (!c) return; ["flip1", "flip2", "deal", "dawn", "kill", "save"].forEach(k => { if (BUF[k] !== undefined) return; BUF[k] = null; fetch(`/sfx/${k}.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(d => BUF[k] = d).catch(() => {}); }); }
  function snd(k, v = .8, rate = 1){ if (!sndOn) return; const c = ctx(), b = BUF[k]; if (!c || !b) return; const n = c.createBufferSource(), g = c.createGain(); g.gain.value = v; n.buffer = b; n.playbackRate.value = rate; n.connect(g); g.connect(c.destination); n.start(); }
  let fi = 0; const flip = (v = .6, r = 1) => snd((fi++ % 2) ? "flip2" : "flip1", v, r);
  function tone(fn){ if (!sndOn) return; const c = ctx(); if (c) try { fn(c, c.currentTime); } catch {} }
  const thump = (v = .55) => tone((c, t) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + .18); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .3); });
  const bell = (v = .15) => tone((c, t) => [[523.25, 1], [783.99, .5], [1046.5, .25]].forEach(([f, a]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 2.4); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 2.5); }));
  const tune = up => tone((c, t) => (up ? [523.25, 659.25, 783.99] : [392, 349.23, 293.66]).forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), s = t + i * .18; o.type = up ? "sine" : "triangle"; o.frequency.value = f; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.13, s + .02); g.gain.exponentialRampToValueAtTime(.001, s + 1.8); o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + 1.9); }));
  const stamp = () => tone((c, t) => { const o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(52, t + .13); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + .32);
    const len = c.sampleRate * .07 | 0, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len); const n = c.createBufferSource(), ng = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200; n.buffer = b; ng.gain.value = .32; n.connect(lp); lp.connect(ng); ng.connect(c.destination); n.start(t); });
  // نار خفيفة: طقطقة ورق وهمس، بلا هدير
  const fire = sec => tone((c, t) => { const len = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) { const e = Math.min(1, i / (c.sampleRate * .6)) * Math.min(1, (len - i) / (c.sampleRate * 1.2)); d[i] += (Math.random() * 2 - 1) * .012 * e;
      if (Math.random() < .00035 * e) { const n = 20 + Math.random() * 60 | 0, a = (.08 + Math.random() * .2) * e; for (let j = 0; j < n && i + j < len; j++) d[i + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / 9); } }
    const s = c.createBufferSource(), hp = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; hp.type = "highpass"; hp.frequency.value = 1800; g.gain.value = .35; s.connect(hp); hp.connect(g); g.connect(c.destination); s.start(t); });

  /* ---------- البناء مرة واحدة ---------- */
  let el, V = {};
  function build(){
    if (el) return;
    el = document.createElement("div"); el.id = "stg";
    el.innerHTML = `<img class="sbg n" src="/img/bg/night.webp" alt=""><img class="sbg d" src="/img/bg/sunrise.webp" alt=""><div class="smoon"></div><video id="stgV" muted playsinline preload="auto"></video><div class="sshade"></div>
      <div class="shud" id="stgH"><b></b><span></span></div>
      <div class="schip" id="stgChip"><img src="${img("shsal")}" alt=""><span></span><em>صوته بصوتين</em></div>
      <div class="smute" id="stgMute"><img src="/img/fx/mute.svg" alt=""><span></span></div>
      <div class="smy" id="stgMy"><div class="sup"><i></i>اسحب الكرت إلى الأعلى لتكشف نفسك</div><div class="c" id="stgMyC"><div class="sf"><img src="${BACK}" alt=""><div class="pface" id="stgPf"></div></div><div class="sf fr"><img id="stgMyF" src="${BACK}" alt=""></div></div><div class="sinfo" id="stgInfo"></div><div class="sfan" id="stgFan"></div></div>
      <div class="shint" id="stgHint"></div>
      <div id="stgN"></div>
      <div class="sact" id="stgA"></div>
      <div id="stgC"><canvas></canvas></div>`;
    document.body.appendChild(el);
    V.my = q("stgMy"); V.myC = q("stgMyC"); V.face = q("stgMyF"); V.info = q("stgInfo"); V.fan = q("stgFan"); V.hud = q("stgH"); V.hint = q("stgHint");
    V.N = q("stgN"); V.A = q("stgA"); V.C = q("stgC"); V.vid = q("stgV"); V.chip = q("stgChip"); V.mute = q("stgMute"); V.pf = q("stgPf");
    ["sunrise", "nightfall"].forEach(k => fetch(`/img/bg/${k}.mp4`).then(r => r.blob()).then(b => V[k] = URL.createObjectURL(b)).catch(() => {}));
    wireCard(); fx.init(V.C.querySelector("canvas"));
  }

  /* ---------- ما رآه هذا الهاتف (حتى لا تُعاد الحركات بعد إعادة التحميل) ---------- */
  let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem("stg_seen") || "[]")); } catch { seen = new Set(); }
  const mark = k => { seen.add(k); try { sessionStorage.setItem("stg_seen", JSON.stringify([...seen].slice(-80))); } catch {} };
  const endKey = () => "endok" + S.code + ":" + S.pub.game;

  /* ---------- هل المسرح هو الذي يرسم الآن؟ ---------- */
  function handles(){
    if (!S || !S.me || tab !== 0) return false;
    if (S.phase === "end") return !seen.has(endKey()) && !!S.me.role;
    return PHASES.includes(S.phase) && (!!S.me.role || S.phase === "cards");
  }
  function hide(){ stopDeal(); if (el) el.classList.remove("on"); document.body.classList.remove("stg", "daylock"); }

  let lastPh = null, lastGame = null, queue = [], running = false;
  function enqueue(kind, key, data){ if (key && seen.has(key)) return; if (key) mark(key); queue.push({kind, data}); }
  function sync(){ try { toastEvents(); } catch {}
    if (!handles()) { hide(); if (S && S.phase !== lastPh) { lastPh = S.phase; lastGame = S.pub?.game; } return; }
    build(); load(); el.classList.add("on"); document.body.classList.add("stg");
    const ph = S.phase, g = S.pub.game, d = S.pub.day, pub = S.pub;
    const nN = (pub.hist || []).filter(h => h.kind === "night").length;
    if (pub.news && (ph === "dawn" || ph === "day" || (ph === "end" && !pub.out))) jSave(pub.news);
    if (lastGame !== null && lastGame !== g) { lastPh = null; resetNight(); }
    const was = lastPh;
    if (was === "cards" && ph === "day" && !pub.news) enqueue("video", null, "sunrise");
    if ((was === "day" || was === "out") && ph === "night") enqueue("video", null, "nightfall");
    if (pub.out && (ph === "out" || (ph === "end" && was === "day"))) enqueue("out", `out${S.code}:${g}:${pub.out.id}`, pub.out);
    if (pub.news && (ph === "dawn" || ph === "day" || (ph === "end" && was === "night"))) enqueue("dawn", `dn${S.code}:${g}:n${nN}`, {...pub.news, asked: S.me.role === "assas" && S.me.alive ? S.me.asked : null});
    if (ph !== "end") (S.wills || []).filter(w => w.id === S.me.id && w.open && w.ok && w.t).forEach(w => enqueue("will", `wl${S.code}:${g}:${w.id}`, w));
    if (pub.shsalShown && ph !== "end" && ph !== "cards") enqueue("sheikh", `sh${S.code}:${g}`, pub.shsalShown);
    if (ph === "end") enqueue("end", `en${S.code}:${g}`, null);
    lastPh = ph; lastGame = g;
    if (!running) base();
    pump();
  }
  async function pump(){
    if (running || !queue.length) return;
    running = true; el.classList.add("cine");
    const it = queue.shift();
    try { await CINE[it.kind](it.data); } catch (e) { console.error(e); }
    running = false; el.classList.remove("cine", "dim");
    if (queue.length) return pump();
    if (handles()) base(); else { hide(); render(); }
  }

  /* ---------- الواجهة الأساسية لكل مرحلة ---------- */
  const setHud = (t, s = "") => { V.hud.querySelector("b").textContent = t; V.hud.querySelector("span").textContent = s; };
  function base(){
    const ph = S.phase, m = S.me, al = S.players.filter(p => p.alive), host = m.host;
    el.classList.toggle("day", ph === "day" || ph === "dawn" || ph === "out" || ph === "end"); el.classList.remove("nsl");
    V.C.classList.remove("on");
    const sh = S.pub.shsalShown && S.players.find(p => p.id === S.pub.shsalShown && p.alive);
    V.chip.classList.toggle("in", !!sh && ph !== "night");
    if (sh) V.chip.querySelector("span").textContent = "شيخ الصالحين: " + nm(sh.id);
    if (m.role) V.face.src = img(m.role); V.my.classList.toggle("dead", !m.alive);
    const mu = (ph === "day" || ph === "out") && (S.pub.muted || [])[0], muP = mu && S.players.find(p => p.id === mu && p.alive);
    V.mute.classList.toggle("in", !!muP); requestAnimationFrame(placeChips); if (muP) V.mute.querySelector("span").innerHTML = mu === m.id ? "أنت المُسكَت اليوم" : `المُسكَت اليوم: <b>${esc(muP.name)}</b>`;
    let A = "", hint = "";
    if (ph === "cards") {
      const ready = S.players.find(p => p.id === m.id)?.ready, total = S.players.length, readyN = S.players.filter(p => p.ready).length, all = readyN === total;
      setHud("");
      // كل لاعب يرى كرته ثم يضغط «جاهز»، والمضيف يبدأ اللعبة حين يجهز الجميع
      if (!ready) { hint = "المس كرتك لترى دورك، ثم اضغط «جاهز»"; A = `<button class="sbtn iv" id="sReady">جاهز</button>`; }
      else if (m.leader) { hint = all ? "الكل جاهز" : `جاهز ${readyN} من ${total}`; A = `<button class="sbtn rd${all ? "" : " off"}" id="sBegin">${all ? "ابدأ اللعبة" : `ننتظر ${total - readyN === 1 ? "لاعباً واحداً" : total - readyN === 2 ? "لاعبَين" : (total - readyN) + " لاعبين"}`}</button>`; }
      else hint = `<div class="srdy"><b>أنت جاهز</b><span>جاهز ${readyN} من ${total} · ينتظر الجميع المضيف ليبدأ اللعبة</span></div>`;
      showNight(false);
      if (!m.role || dealEl) { V.my.classList.add("hide"); hint = ""; A = ""; if (!m.role) { if (rulesOk()) startDeal(); else showRules(); } dealSync(); }
      else if (!dealEl) V.my.classList.remove("hide");
    } else if (ph === "night") { stopDeal();
      const T = m.task, st = m.alive ? stepOf() : "", done = st === "done" || (T === "doubt" && !!m.night?.t), hostIn = S.players.some(p => p.host && p.alive);
      const th = !m.alive || done; // بعد اختيارك: الكرت تعرض ما يجري في الليل
      setHud(""); showNight(!th); V.my.classList.add("hide"); el.classList.toggle("nsl", th);
      hint = th ? `<div class="nslp"><b>${m.alive ? "المدينة نائمة" : "خرجت من اللعبة"}</b><span>${m.alive || m.waker ? (S.pub.allDone ? (m.waker ? "انتهى الجميع · أيقِظ المدينة" : "انتهى الجميع · ينتظر المضيف ليوقظ المدينة") : S.pub.prog?.off ? "انقطع الإنترنت عن أحد اللاعبين · يكمل الليل من دونه" : "ننتظر الآخرين · ضع هاتفك") : "تابع بصمت"}</span></div>` : "";
      const after = m.waker ? "أيقِظ المدينة حين ينتهي الجميع" : "ضع هاتفك وانتظر حتى يوقظ المضيف المدينة";
      const opt = "";
      if (m.alive && st !== "wait") A = done ? "" : opt;
      if (m.waker && th && S.pub.allDone) A = `<button class="sbtn red" id="sWake"><img src="/img/fx/sun.svg" alt="" style="width:24px;filter:invert(1)">أيقِظ المدينة</button>`;
    } else {
      showNight(false); V.my.classList.remove("hide");
      if (ph === "day") {
        const first = intro();
        setHud("");
        // كل يوم يخرج لاعب بالتصويت. المشرف وحده يختاره، وباقي اللاعبين بلا أزرار
        if (m.leader) A = (first ? `<button class="sbtn rd" id="sSleep">ابدأ الليل</button>` : `<button class="sbtn rd" id="sVO">اختر من خرج بالتصويت</button>`) + (host ? "" : `<div class="snote">المشرف غير متّصل، فصار هذا الزر عندك</div>`);
        else hint = first ? "" : `<div class="nslp"><b>صوّتوا وجهاً لوجه</b><span>المشرف يختار من خرج</span></div>`;
      } else if (ph === "out") { setHud(""); hint = m.leader ? "" : `<div class="nslp"><b>${S.pub.out?.id === m.id ? "خرجت من اللعبة" : "قالت المدينة كلمتها"}</b><span>ينتظر المشرف ليبدأ الليل</span></div>`; if (m.leader) A = `<button class="sbtn rd" id="sSleep">ابدأ الليل</button>`; }
      else setHud("");
    }
    // من خرج من الصالحين: وصية اختيارية، يختار من يظنه صعلوكاً فتُختم
    if (!m.alive && !BAD(m.role) && ["day", "night", "out", "dawn"].includes(ph) && (m.guessNeed > 0 || m.guess)) {
      if (m.guess) { const w = (S.wills || []).find(x => x.id === m.id); A += `<div class="snote">${w && w.open ? (w.ok ? "صدقت وصيتك" : "لم تصدق وصيتك") : `وصيتك مختومة: <b>${esc(nm(m.guess[0]))}</b> · تُفتح حين يُكشف كرت ${esc(nm(m.guess[0]))} أو في النهاية`}</div>`; }
      else { A += `<button class="sbtn ln" id="sGuess">اكتب وصيتك (اختياري)</button>`;
        const wk = "swl:" + S.code + ":" + S.pub.game; let asked = false; try { asked = !!localStorage.getItem(wk); } catch {}
        if (!asked && !el.querySelector(".swill")) setTimeout(() => { if (running || !S.me || S.me.alive || S.me.guess || el.querySelector(".swill")) return; try { localStorage.setItem(wk, "1"); } catch {} willUI(); }, 700); }
    }
    V.hint.innerHTML = hint; renderFace();
    if (V.A.dataset.h !== A) { V.A.dataset.h = A; V.A.innerHTML = A; wireActs(); }
    cardInfo();
    if (ph === "night" && m.alive) updNight();
    const e = err; let t = el.querySelector(".serr"); if (e) { if (!t) { t = document.createElement("div"); t.className = "serr"; el.appendChild(t); } t.textContent = e; clearTimeout(t._t); t._t = setTimeout(() => t.remove(), 3500); }
  }
  function ask(title, text, yes, onYes){
    const d = document.createElement("div"); d.className = "sask";
    d.innerHTML = `<b>${title}</b><p>${text}</p><div class="row"><button class="sbtn iv" data-y>${yes}</button><button class="sbtn ln" data-n>تراجع</button></div>`;
    el.appendChild(d); d.querySelector("[data-n]").onclick = () => d.remove(); d.querySelector("[data-y]").onclick = () => { d.remove(); onYes(); };
    return d;
  }
  // الوصية: كروت الأحياء بأسمائهم، تختار واحداً فيُختم في ظرف
  const envH = (cls = "") => `<div class="wenv ${cls}"><div class="wbk"></div><div class="wfl"></div><i class="wseal"><i></i></i></div>`;
  function willUI(){
    if (el.querySelector(".swill")) return;
    const al = S.players.filter(p => p.alive && p.id !== S.me.id), n = al.length, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
    const d = document.createElement("div"); d.className = "swill";
    d.innerHTML = `<div class="wtop"><b>وصيتك</b><span>اختر من تظن أنه صعلوك. تُختم ولا يراها أحد حتى ينكشف أو تنتهي اللعبة</span></div><div class="wgr" style="--wc:${cols}">${al.map(p => `<button class="wc" data-id="${p.id}"><img src="${BACK}" alt=""><b>${esc(p.name)}</b></button>`).join("")}</div><div class="wbt"><button class="sbtn iv" data-y disabled>المس كرت من تختاره</button><button class="sbtn ln" data-n>بلا وصية</button></div>`;
    el.appendChild(d); requestAnimationFrame(() => d.classList.add("in"));
    let pick = null; const y = d.querySelector("[data-y]");
    d.querySelectorAll(".wc").forEach(b => b.onclick = () => { pick = b.dataset.id; d.querySelectorAll(".wc").forEach(x => x.classList.toggle("on", x === b)); d.querySelector(".wgr").classList.add("sel"); y.disabled = false; y.textContent = "اختم الوصية: " + nm(pick); flip(.3); buzz(8); });
    d.querySelector("[data-n]").onclick = () => { d.classList.remove("in"); setTimeout(() => d.remove(), 300); };
    y.onclick = async () => { if (!pick) return; const id = pick; y.disabled = true;
      d.querySelector(".wbt").style.opacity = 0; d.querySelectorAll(".wc:not(.on)").forEach(x => x.style.opacity = 0);
      const c = d.querySelector(".wc.on"), r = c.getBoundingClientRect();
      d.insertAdjacentHTML("beforeend", `<div class="wpack">${envH("big")}<p>خُتمت وصيتك</p><span>تُفتح حين يُكشف كرت ${esc(nm(id))} أو في نهاية اللعبة</span></div>`);
      const pk = d.querySelector(".wpack"), ev = pk.querySelector(".wenv"), er = ev.getBoundingClientRect();
      await c.animate([{transform: "none"}, {transform: `translate(${er.left + er.width / 2 - (r.left + r.width / 2)}px,${er.top + er.height / 2 - (r.top + r.height / 2)}px) scale(.35)`, opacity: 0}], {duration: 600, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards"}).finished;
      pk.classList.add("in"); d.querySelector(".wtop").style.opacity = 0; flip(.4); await wait(450); ev.classList.add("shut"); await wait(420); stamp(); buzz([20, 40, 20]); ev.classList.add("sealed");
      act("guess", {t: [id]}, s => { s.me.guess = [id]; });
      await wait(2200); d.classList.remove("in"); setTimeout(() => d.remove(), 300); };
  }
  // المضيف يختار من نال أكثر الأصوات
  function voPick(){
    const d = document.createElement("div"); d.className = "sask sgs";
    d.innerHTML = `<b>من خرج بالتصويت؟</b><p>اختر اسم من نال أكثر الأصوات</p><div class="chips">${S.players.filter(p => p.alive).map(p => `<button data-id="${p.id}">${esc(p.name)}</button>`).join("")}</div><div class="row"><button class="sbtn ln" data-n>تراجع</button></div>`;
    el.appendChild(d); d.querySelector("[data-n]").onclick = () => d.remove();
    d.querySelectorAll(".chips button").forEach(b => b.onclick = () => { d.remove(); voAsk(b.dataset.id); });
  }
  // في النقاش والتصويت يُقفل الهاتف: لا تبويبات، فقط أزرار المرحلة
  function dayLock(){ const on = false; /* النهار بنفس الخيارات: لا يُقفل شيء */ document.body.classList.toggle("daylock", on); if (on && tab !== 0) { tab = 0; setTimeout(render, 0); } }
  function wireActs(){ dayLock();
    const o = q("sOut"), s = q("sSleep"), w = q("sWake");
    if (s) s.onclick = () => act("sleep");
    if (w) w.onclick = () => { if (S.pub.allDone) act("wake"); };
    const g = q("sGuess"); if (g) g.onclick = willUI;
    const v = q("sVO"); if (v) v.onclick = voPick;
    const rd = q("sReady"); if (rd) rd.onclick = () => act("ready", {}, s => { const p = s.players.find(x => x.id === s.me.id); if (p) p.ready = true; });
    const bg = q("sBegin"); if (bg) bg.onclick = () => { if (S.players.every(p => p.ready)) act("begin"); else toast("ننتظر أن يضغط الجميع «جاهز»"); };
  }

  /* ---------- كرتي: ضغط مطوّل لأراها، ضغطتان لأرى رفاقي، وسحب للأعلى لكشف شيخ الصالحين ---------- */
  let peeking = false, holdT = 0, y0 = 0, dy = 0, lastDown = 0, fanOn = false;
  const canUp = () => S.me.role === "shsal" && S.me.alive && S.phase === "day" && !S.pub.shsalShown;
  function cardInfo(){
    const m = S.me, L = [], team = m.team || [];
    if (BAD(m.role) && team.length) {
      L.push(`<span class="ln">${team.length > 1 ? "رفاقك" : "رفيقك"}: <b>${team.map(t => esc(t.name) + (t.alive ? "" : " (خرج)")).join("، ")}</b></span>`);
      if (team.some(t => t.alive)) L.push(`<button class="ln lb" data-sa="fan">اعرض ${team.length > 1 ? "كروت رفاقك" : "كرت رفيقك"}</button>`);
    }
    if (canUp()) L.push(`<button class="ln lb au" data-sa="sh">اكشف نفسك للجميع · صوتك بصوتين</button>`);
    if (m.role === "assas" && (m.log || []).length) { L.push(`<span class="ln hd">من سألت عنهم</span>`); (m.log || []).slice(-6).reverse().forEach(l => L.push(`<span class="ln">${esc(l.name)}: ${l.ans ? `<b class="${l.ans === "صعلوك" ? "r" : "g"}">${l.ans === "صعلوك" ? "صعلوك" : "ليس صعلوكاً"}</b>` : `<b>يصلك الجواب في الصباح</b>`}</span>`)); }
    if (m.role === "asi" && m.lastSave && S.phase !== "cards") L.push(`<span class="ln">آخر من حميت: <b>${esc(nm(m.lastSave))}</b></span>`);
    const h = L.join(""); if (V.info.dataset.h !== h) { V.info.dataset.h = h; V.info.innerHTML = h;
      V.info.querySelectorAll("[data-sa]").forEach(b => { b.addEventListener("pointerdown", e => e.stopPropagation()); b.addEventListener("pointerup", e => e.stopPropagation());
        b.onclick = e => { e.stopPropagation(); const k = b.dataset.sa; peekOff(); if (k === "fan") showFan(); else ask("تكشف أنك شيخ الصالحين؟", "سيعرف الجميع كرتك، ويصير صوتك بصوتين. لكن الصعاليك قد يغتالونك الليلة.", "نعم، اكشفني", () => act("reveal_shsal")); }; }); }
    V.my.classList.toggle("canup", canUp());
  }
  /* ---------- توزيع الكروت: تُخلط وتتحرك، وتختار واحدة بيدك ---------- */
  // كل كرت على الطاولة فيه دور حقيقي (يحفظه الخادم). من يأخذ كرتاً يُرفع من أمام الباقين
  let dealEl = null, dealT = 0, dealCs = [], dealKey = "";
  function stopDeal(){ clearInterval(dealT); if (dealEl) { dealEl.remove(); dealEl = null; } dealCs = []; }
  // الكروت التي أخذها غيري تطير من الطاولة
  function dealSync(){ if (!dealEl || !dealEl.classList.contains("pick")) return; const W = el.clientWidth, H = el.clientHeight, left = (S.pub.deckN || dealCs.length) - (S.pub.taken || []).length;
    (S.pub.taken || []).forEach(i => { const c = dealCs[i]; if (!c || c.dataset.gone || c.dataset.mine) return; c.dataset.gone = 1; const a = Math.random() * 6.28;
      c.style.transition = "transform .6s cubic-bezier(.5,0,.8,.4),opacity .5s"; c.style.opacity = 0; c.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * W}px,${Math.sin(a) * H * .7}px) rotate(${(Math.random() - .5) * 90}deg)`; flip(.25, 1.3); });
    const sp = dealEl.querySelector(".dttl span"); if (sp && !dealEl.classList.contains("gone")) sp.textContent = left > 1 ? `بقي ${left} كروت · المس واحدة لتنكشف لك` : "بقي كرت واحد · إنه لك"; }
  async function startDeal(){
    if (dealEl) return;
    const n = S.pub.deckN || S.players.length;
    const d = dealEl = document.createElement("div"); d.className = "sdeal";
    d.innerHTML = `<div class="dttl"><b>اختر كرتك</b><span>المس واحدة لتنكشف لك · غطِّ الشاشة عن جيرانك</span></div>` + Array.from({length: n}, () => `<div class="dc"><img src="${BACK}" alt=""></div>`).join("");
    el.appendChild(d); const cs = dealCs = [...d.querySelectorAll(".dc")];
    const W = el.clientWidth, H = el.clientHeight, per = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / per);
    const w = Math.min(W * .84 / per / 1.16, H * .56 / rows / 1.4 / 1.12, 120), h = w * 1.4, gx = w * 1.16, gy = h * 1.12;
    cs.forEach(c => { c.style.width = w + "px"; });
    const slot = i => { const r = Math.floor(i / per), inRow = r === rows - 1 ? n - r * per : per, k = i - r * per; return [(k - (inRow - 1) / 2) * gx, (r - (rows - 1) / 2) * gy + H * .04]; };
    let order = cs.map((_, i) => i);
    const put = (c, x, y, rot, ms) => { c.style.transition = `transform ${ms}ms cubic-bezier(.45,.05,.3,1)`; c.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${rot}deg)`; };
    const live = () => cs.filter(c => !c.dataset.gone);
    cs.forEach((c, i) => put(c, (i - n / 2) * 2, -i * 1.5, (i - n / 2) * 2.5, 0)); // رزمة واحدة في الوسط
    await wait(60); d.classList.add("in"); await wait(520);
    for (let t = 0; t < 5 && dealEl === d; t++) { // خلط: نصف الرزمة يمين ونصفها يسار ثم تتداخل
      cs.forEach((c, i) => put(c, (i % 2 ? 1 : -1) * w * .62, (Math.random() - .5) * 10, (i % 2 ? 9 : -9), 170)); flip(.3, 1.15 + t * .06); buzz(6); await wait(180);
      shuffle(cs).forEach((c, i) => { c.style.zIndex = 1 + i; put(c, (Math.random() - .5) * 6, -i * 1.5, (Math.random() - .5) * 7, 150); }); await wait(160);
    }
    if (dealEl !== d) return; order = shuffle(order); order.forEach((ci, si) => { const [x, y] = slot(si); cs[ci].style.zIndex = 1 + si; put(cs[ci], x, y, (Math.random() - .5) * 5, 520); }); flip(.5); await wait(560);
    if (dealEl !== d) return; d.classList.add("pick"); dealSync();
    // تبقى تتحرك: كرتان على الطاولة تتبادلان مكانيهما كل لحظة
    dealT = setInterval(() => { if (dealEl !== d || d.classList.contains("gone")) return; const sl = order.map((ci, si) => si).filter(si => !cs[order[si]].dataset.gone); if (sl.length < 2) return;
      const a = sl[Math.floor(Math.random() * sl.length)]; let b = a; while (b === a) b = sl[Math.floor(Math.random() * sl.length)];
      [order[a], order[b]] = [order[b], order[a]]; [a, b].forEach((si, k) => { const [x, y] = slot(si), c = cs[order[si]]; c.style.zIndex = 20 + k; put(c, x, y, (Math.random() - .5) * 5, 620); }); flip(.18, 1.3); }, 1900);
    cs.forEach((c, ci) => c.onclick = async () => {
      if (d.classList.contains("gone") || c.dataset.gone) return;
      if ((S.pub.taken || []).includes(ci)) return dealSync();
      d.classList.add("gone"); clearInterval(dealT); c.dataset.mine = 1; try { unlockAudio(); } catch {}
      const cst = getComputedStyle(V.my), myW = parseFloat(cst.width) || Math.min(W * .74, H * .43, 360), ty = (parseFloat(cst.top) || H * .45) - H / 2;
      live().forEach(o => { if (o === c) return; const a = Math.random() * 6.28; o.style.transition = "transform .55s cubic-bezier(.5,0,.8,.4),opacity .45s"; o.style.opacity = 0; o.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * W}px,${Math.sin(a) * H * .7}px) rotate(${(Math.random() - .5) * 90}deg)`; });
      c.style.zIndex = 50; c.style.transition = "transform .6s cubic-bezier(.3,1.15,.4,1)"; c.style.transform = `translate(-50%,-50%) translate(0px,${ty}px) scale(${myW / w})`; flip(.5); buzz(14);
      let ok = false, why = "";
      try { const [j] = await Promise.all([api({act: "pick", token: sess.token, i: ci}), wait(640)]); apply(j, true); ok = !!S.me.role; } catch (e) { why = e.code; }
      if (!ok) { // سبقه أحد إلى هذا الكرت: تعود الطاولة بما بقي
        dealKey = ""; stopDeal(); startDeal(); const t = document.createElement("div"); t.className = "slate"; t.textContent = why === "taken" ? "سبقك أحد إلى هذا الكرت · اختر غيره" : "تعذّر الاتصال · حاول مرة أخرى"; el.appendChild(t); setTimeout(() => t.remove(), 2600); return; }
      V.face.src = img(S.me.role); V.my.style.transition = "none"; stopDeal(); V.my.classList.remove("hide"); await wait(30); V.my.style.transition = "";
      peekOn(); autoT = setTimeout(peekOff, 3500);
    });
  }
  function shuffle(a){ a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // الشارات فوق الكرت مباشرة، لا تلمسه
  function placeChips(){ if (!V.my || !el) return; const cs = getComputedStyle(V.my), w = parseFloat(cs.width), t = parseFloat(cs.top); if (!w || !t) return;
    const ct = t - w * .7, both = V.chip.classList.contains("in") && V.mute.classList.contains("in");
    // لا تصعد أبداً تحت شريط الهاتف العلوي (الساعة والكاميرا)
    const safe = v => `max(calc(env(safe-area-inset-top) + ${v[0]}px), ${v[1]}px)`, my = Math.max(both ? 104 : 56, ct - 40);
    V.mute.style.top = safe([both ? 104 : 56, my]); V.chip.style.top = !V.chip.classList.contains("in") ? "" : safe([56, both ? my - 50 : ct - 50]); }
  addEventListener("resize", () => requestAnimationFrame(placeChips));
  // تلميح شيخ الصالحين وهو يسحب كرته
  function upHint(t, go){ let h = el.querySelector(".supl"); if (!t) { if (h) h.remove(); return; } if (!h) { h = document.createElement("div"); h.className = "supl"; el.appendChild(h); } h.textContent = t; h.classList.toggle("go", !!go); }
  function place(){ V.my.style.transform = `translate(-50%,-50%) translateY(${dy}px)`; }
  // لمسة واحدة: تنكشف الكرت 3 ثوانٍ ثم تنطفئ. ضغط مطوّل: تبقى مكشوفة ما دام الإصبع عليها
  let tapT = 0, autoT = 0, held = false, downAt = 0;
  function peekOn(){ if (peeking) return; peeking = true; V.myC.classList.add("up"); V.my.classList.add("peek"); flip(.45); buzz(8); }
  function peekOff(){
    clearTimeout(autoT); const wasHeld = held; held = false; upHint(""); if (!peeking) return; peeking = false; V.my.classList.remove("peek");
    if (wasHeld && canUp() && dy < -110) {
      V.my.style.transition = "transform .35s"; dy = -Math.min(innerHeight * .12, 140); place();
      ask("تكشف نفسك أمام الجميع؟", "سيعرف الكل أنك شيخ الصالحين، ويصير صوتك بصوتين. والصعاليك سيعرفونك أيضاً.", "نعم، اكشفني", () => { reset(); act("reveal_shsal"); })
        .querySelector("[data-n]").addEventListener("click", reset);
      return;
    }
    reset();
    function reset(){ V.myC.classList.remove("up"); flip(.3); V.my.style.transition = "transform .4s cubic-bezier(.3,1.3,.5,1),opacity .4s"; dy = 0; place(); setTimeout(() => V.my.style.transition = "", 420); }
  }
  const hasMates = () => BAD(S.me.role) && (S.me.team || []).some(t => t.alive);
  let x0 = 0, lx = 0, swiping = false;
  /* ---------- وجه الكرت يقول المرحلة، والسحب يقلّب الخطوات ---------- */
  const ICN = {tap: "/img/tap.svg", talk: "/img/fx/talk.svg", vote: "/img/fx/vote.svg", out: "/img/fx/out.svg", sun: "/img/fx/sun.svg", moon: "/img/fx/moon.svg", mute: "/img/fx/mute.svg", blade: "/img/fx/blade.svg", lantern: "/img/fx/lantern.svg", shield: "/img/fx/shield.svg"};
  const TH = {key: "", shown: 0, due: {}};
  // مجموعات الليل: الاغتيال والتسكيت معاً، ثم العسّاس، ثم الآسي
  const thGroups = () => { const p = S.pub.prog || {}, has = k => p[k] !== null && p[k] !== undefined, g = [];
    const a = [["kill", "الصعاليك اختاروا ضحيتهم", "blade"], ["sil", "وأسكتوا واحداً", "mute"]].filter(x => has(x[0])); if (a.length) g.push(a);
    if (has("check")) g.push([["check", "العسّاس سأل", "lantern"]]); if (has("save")) g.push([["save", "الآسي حمى", "shield"]]); return g; };
  function thPage(){ return {k: "الليل", t: "المدينة نائمة", s: S.pub.prog?.off ? "انقطع الإنترنت عن أحد اللاعبين · يكمل الليل من دونه" : "في انتظار الآخرين…", sleep: 1}; }
  function thTick(){
    if (!S || S.phase !== "night") return; const key = S.code + ":" + S.pub.game + ":" + S.pub.day;
    if (TH.key !== key) { TH.key = key; TH.shown = 0; TH.due = {}; }
    const g = thGroups(), nx = g[TH.shown], p = S.pub.prog || {}; if (!nx || !nx.every(x => p[x[0]] === true)) return;
    if (!TH.due[TH.shown]) TH.due[TH.shown] = Date.now() + 2500 + Math.random() * 4000; // تأخير عشوائي: لا يُربط بلمسة أحد
    else if (Date.now() >= TH.due[TH.shown]) { TH.shown++; if (el && !running) renderFace(); }
  }
  function facePages(){
    const ph = S.phase, m = S.me, d = S.pub.day || 1, dead = m.alive ? "" : "خرجت من اللعبة · تابع بصمت";
    if (ph === "cards") return [{k: "قبل أن نبدأ", t: "هذه كرتك", s: "المس الكرت لترى دورك · اضغط مطوّلاً لتبقى ظاهرة", ic: "tap"}];
    if (ph === "night") return [thPage()];
    if (ph === "day") {
      if (intro()) return [{k: "النهار الأول", t: "يوم التعارف", s: dead || "تعارفوا وتكلّموا · لا تصويت اليوم", ic: "talk"}];
      const mu = (S.pub.muted || [])[0] === m.id && m.alive;
      return [{k: "النهار " + d, t: mu ? "أنت مُسكَت اليوم" : "نقاش ثم تصويت", s: dead || (mu ? "لا تتكلم ولا تبرّر · يحقّ لك التصويت فقط" : "المس لترى دورك"), ic: mu ? "mute" : "talk"}]; // كرت واحد ثابت: الأخبار في «المدينة»
    }
    if (ph === "out") { const o = S.pub.out; return [{k: "النهار " + d, t: "قالت المدينة كلمتها", s: o ? (o.id === m.id ? "أخرجتك المدينة · تابع بصمت" : `خرج ${o.name} · ${ROLE_NAME[o.role] || ""}`) : "", ic: "out"}]; }
    if (ph === "dawn") return [{k: "النهار " + ((S.pub.day || 0) + 1), t: "نقاش ثم تصويت", s: dead || "المس لترى دورك", ic: "talk"}];
    return [{k: "", t: "انتهت اللعبة", s: "", ic: "sun"}];
  }
  // ما جرى حتى الآن: كروت بشكل اللعبة، تتبدل وحدها أو بالسحب
  function newsPages(){
    const n = S.pub.news || {}, me = x => x.id === S.me.id ? "أنت" : x.name, P = [];
    if (n.nokill) P.push({k: "الليلة الماضية", t: "بلا اغتيال", s: "الليلة الأولى: الصعلوك يُسكت فقط", art: BACK});
    else if (n.victim) P.push({k: "اغتال الصعاليك", t: me(n.victim), s: ROLE_NAME[n.victim.role] || "", art: img(n.victim.role), dead: 1});
    else if (n.saved) P.push({k: "فشل الاغتيال", t: "حمى الآسي بنجاح", s: "لم يمت أحد الليلة", art: img("asi")});
    const mu = (S.pub.muted || [])[0], muP = mu && S.players.find(p => p.id === mu);
    if (muP) P.push({k: "أسكت الصعاليك", t: me(muP), s: "لا يتكلم ولا يبرّر اليوم · يصوّت فقط", mute: 1});
    if (n.check) P.push({k: "العسّاس", t: n.check.ok ? "سأل وأصاب" : "سأل وأخطأ", s: n.check.ok ? "عرف صعلوكاً" : "لم يجد صعلوكاً", art: img("assas"), dead: !n.check.ok});
    (n.doubted || []).forEach(x => P.push({k: "صوت المدينة", t: me(x), s: x.n ? "اتّهمه أهل المدينة · " + votesAr(x.n) : "اتّهمه أهل المدينة الليلة الماضية", q: 1}));
    const sh = S.pub.shsalShown && S.players.find(p => p.id === S.pub.shsalShown);
    if (sh) P.push({k: "كشف نفسه", t: me(sh), s: "شيخ الصالحين · صوته بصوتين", art: img("shsal")});
    return P;
  }
  let pgAuto = 0, pgHold = 0, pgDone = "";
  setInterval(() => { if (!el || !S || S.phase !== "day" || running || peeking || Date.now() < pgHold || V.my.classList.contains("hide")) return; const n = facePages().length, k = S.code + S.pub.game + ":" + S.pub.day + ":" + n; if (pgDone === k) return; if (n > 1 && ++pgAuto % 5 === 0) { pgI = (pgI + 1) % n; if (pgI === 0) pgDone = k; renderFace(); } }, 1000) // مرة واحدة على كل الكروت ثم يثبت على كرت المرحلة;
  let pgI = 0, pgKey = "", faceH = "";
  function renderFace(){
    const pages = facePages(), key = S.phase + ":" + S.pub.day + ":" + pages.length; if (key !== pgKey) { pgKey = key; pgI = 0; }
    const p = pages[Math.min(pgI, pages.length - 1)];
    const nav = pages.length > 1 ? `<div class="pnav"><span>${pages.map((_, i) => `<i class="${i === pgI ? "on" : ""}"></i>`).join("")}</span></div>` : "";
    const h = p.art || p.mute || p.q ? `<div class="part${p.dead ? " dead" : ""}${p.mute ? " mu" : ""}${p.q ? " qq" : ""}">${p.art ? `<img src="${p.art}" alt="">` : p.mute ? `<img class="ic" src="/img/fx/mute.svg" alt="">` : `<b class="qm">؟</b>`}<div class="pcap"><small>${esc(p.k)}</small><b>${esc(p.t)}</b><span>${esc(p.s || "")}</span></div></div>` + nav : `<div class="pin">${p.sleep ? `<div class="slp"><i></i><i></i><i></i><i></i><i></i><img src="/img/fx/moon.svg" alt=""></div>` : ""}${p.rows || p.sleep ? "" : `<img class="pic${p.ic === "mute" || p.ic === "tap" ? " red" : ""}" src="${ICN[p.ic] || ICN.sun}" alt="">`}<small>${esc(p.k)}</small><b>${esc(p.t)}</b>${p.rows ? `<ul class="prow">${p.rows.map(r => `<li class="${r.on ? "on" : ""}"><img class="${r.ic === "mute" ? "red" : ""}" src="${ICN[r.ic]}" alt=""><u>${esc(r.t)}</u></li>`).join("")}</ul>` : ""}<span>${esc(p.s || "")}</span></div>` + nav;
    if (h === faceH) return; const first = !faceH; faceH = h;
    if (first) { V.pf.innerHTML = h; return; }
    V.pf.classList.add("turn"); setTimeout(() => { V.pf.innerHTML = faceH; V.pf.classList.remove("turn"); if (!V.my.classList.contains("hide")) flip(.3); }, 210);
  }
  function turnPage(dir){ const n = facePages().length; if (n < 2) return; pgHold = Date.now() + 9000; pgI = (pgI + dir + n) % n; buzz(8); renderFace(); }
  /* ---------- موسيقى الليل: طنين خافت وريح، نفسها على كل الهواتف ---------- */
  let amb = null;
  function ambOn(){
    if (amb || !sndOn) return; const c = ctx(); if (!c || c.state !== "running") return; const t = c.currentTime, nodes = [];
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + 5); g.connect(c.destination);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 210; lp.Q.value = 3; lp.connect(g);
    [[55, "sawtooth", .5], [55.7, "sawtooth", .5], [82.2, "sine", .35], [41.2, "sine", .5]].forEach(([f, ty, v]) => { const o = c.createOscillator(), og = c.createGain(); o.type = ty; o.frequency.value = f; og.gain.value = v; o.connect(og); og.connect(lp); o.start(); nodes.push(o); });
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .06; lg.gain.value = 90; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); nodes.push(lfo);
    const len = c.sampleRate * 3, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = last * .985 + (Math.random() * 2 - 1) * .015; d[i] = last * 14; }
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain(), wl = c.createOscillator(), wg = c.createGain(); n.buffer = b; n.loop = true; bp.type = "bandpass"; bp.frequency.value = 420; bp.Q.value = .8; ng.gain.value = .5;
    wl.frequency.value = .11; wg.gain.value = .35; wl.connect(wg); wg.connect(ng.gain); n.connect(bp); bp.connect(ng); ng.connect(g); n.start(); wl.start(); nodes.push(n, wl);
    amb = {g, nodes};
  }
  function ambOff(){ if (!amb) return; const a = amb, c = ctx(); amb = null; try { a.g.gain.cancelScheduledValues(c.currentTime); a.g.gain.setValueAtTime(a.g.gain.value, c.currentTime); a.g.gain.linearRampToValueAtTime(0, c.currentTime + 1.6); } catch {} setTimeout(() => a.nodes.forEach(x => { try { x.stop(); } catch {} }), 1800); }
  function wireCard(){
    const c = V.my;
    c.addEventListener("contextmenu", e => e.preventDefault());
    c.addEventListener("pointerdown", e => {
      if (running || fanOn) return; try { unlockAudio(); } catch {}
      const now = performance.now(), dbl = now - lastDown < 330; lastDown = now; downAt = now; held = false;
      if (dbl && hasMates()) { clearTimeout(tapT); clearTimeout(holdT); if (peeking) peekOff(); return showFan(); }
      try { c.setPointerCapture(e.pointerId); } catch {}
      y0 = e.clientY; x0 = e.clientX; lx = 0; swiping = false; dy = 0; c.style.transition = "none";
      clearTimeout(autoT);
      holdT = setTimeout(() => { held = true; peekOn(); if (canUp()) upHint("اسحب الكرت إلى الأعلى لتكشف نفسك"); }, 260);
    });
    c.addEventListener("pointermove", e => { lx = e.clientX - x0; if (!held && Math.abs(lx) > 14) { swiping = true; clearTimeout(holdT); } if (!held || !peeking || !canUp()) return; dy = Math.min(0, e.clientY - y0) * .85; place(); upHint(dy < -110 ? "اترك الكرت ليُعلَن أنك شيخ الصالحين" : "اسحب الكرت إلى الأعلى لتكشف نفسك", dy < -110); });
    const up = () => {
      clearTimeout(holdT);
      if (held) return peekOff();
      if (swiping) { swiping = false; if (Math.abs(lx) > 40 && !peeking) turnPage(lx < 0 ? 1 : -1); return; }
      if (performance.now() - downAt > 600) return;
      // لمسة: إن كانت مكشوفة تنطفئ، وإلا تنكشف 3 ثوانٍ (ننتظر قليلاً لنميّز اللمستين عند الصعاليك)
      if (peeking) return peekOff();
      clearTimeout(tapT); tapT = setTimeout(() => { peekOn(); autoT = setTimeout(peekOff, 3000); }, hasMates() ? 300 : 0);
    };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", () => { clearTimeout(holdT); if (held) peekOff(); });
  }
  // رفاق الصعلوك: كرتك وكروتهم في مروحة، كل كرت تنقلب وفوقها الاسم، ثم ترجع بعد 5 ثوانٍ
  async function showFan(){
    const mates = (S.me.team || []).filter(t => t.alive), all = [{name: "أنت", role: S.me.role}, ...mates], n = all.length;
    fanOn = true; V.my.classList.add("fanned");
    V.fan.innerHTML = all.map((p, i) => `<div class="fc"><div class="nm">${esc(p.name)}</div><div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${img(p.role)}" alt=""></div></div></div>`).join("");
    const fcs = [...V.fan.children], spread = Math.min(26, 60 / n), sc = n > 2 ? .78 : .86;
    await wait(30); V.fan.classList.add("on");
    fcs.forEach((f, i) => { const k = i - (n - 1) / 2; f.style.transform = `translate(calc(-50% + ${k * -spread * 3.2}%),calc(-50% + ${Math.abs(k) * 3}%)) rotate(${k * -spread * .35}deg) scale(${sc})`; f.style.zIndex = 10 + i; });
    await wait(80); fcs.forEach((f, i) => setTimeout(() => { f.querySelector(".c").classList.add("up"); }, i * 260));
    await wait(5000 + n * 260);
    fcs.forEach(f => f.querySelector(".c").classList.remove("up"));
    await wait(450); fcs.forEach(f => f.style.transform = "translate(-50%,-50%)"); V.fan.classList.remove("on");
    await wait(350); V.fan.innerHTML = ""; V.my.classList.remove("fanned"); fanOn = false;
  }

  /* ---------- اختيار الليل ---------- */
  let NK = "", N = null; // N: حالة الليل الحالية
  function resetNight(){ NK = ""; N = null; if (V.N) { V.N.innerHTML = ""; V.N.classList.remove("on"); } }
  function showNight(on){ if (!on) { V.N.classList.remove("on"); return; } V.N.classList.add("on"); }
  // خطوة اللاعب الآن في الليل: t (اختياره الأول)، s (التسكيت)، wait (ينتظر رفيقه)، done
  function stepOf(){
    const m = S.me, T = m.task, n = m.night || {};
    if (T === "silence") return !m.kill ? "wait" : !n.s && m.canSil ? "s" : "done";
    if (T === "both") return !n.t ? "t" : !m.kill ? "wait" : !n.s && m.canSil ? "s" : "done";
    return n.t ? "done" : "t";
  }
  // المهمة التي يُختار لها الآن (للعنوان والحركة والعلامة)
  const curTask = () => { const T = S.me.task, st = N?.step || stepOf(); return st === "s" || (T === "silence") ? "silence" : T === "both" ? "kill" : T; };
  const pickOf = () => (curTask() === "silence" ? S.me.night?.s : S.me.night?.t) || null;
  // من يحق لي اختياره الليلة (القواعد الثابتة فقط)
  function okPick(id){ const m = S.me, k = curTask();
    if (id === m.id && k !== "save" && k !== "silence") return false;
    if (k === "kill" && (m.team || []).some(t => t.id === id)) return false;
    if (k === "silence" && ((m.kill && id === m.kill.id) || (m.silenced || []).includes(id))) return false;
    if (k === "save" && id === m.lastSave) return false;
    return true; }
  function cands(){ return S.players.filter(p => p.alive && (N?.wait || okPick(p.id))); } // الطاولة فيها ما يمكن اختياره فقط
  // لماذا لا يُختار هذا اللاعب؟
  function blocked(id){ const m = S.me, k = curTask();
    if (id === m.id && k !== "save" && k !== "silence") return "هذا أنت";
    if (k === "kill" && (m.team || []).some(t => t.id === id)) return "هذا رفيقك";
    if (N?.wait) return "انتظر رفيقك يختار الضحية أولاً";
    if (k === "silence") { if (m.kill && id === m.kill.id) return "سيُغتال الليلة، اختر غيره"; if ((m.silenced || []).includes(id)) return "أُسكت في ليلة سابقة، ولا يُسكت مرتين"; }
    if (k === "save" && id === m.lastSave) return "حميته في الليلة الماضية، اختر غيره";
    if ((k === "kill" || k === "check") && pickOf() && pickOf() !== id) return k === "kill" ? "اخترت ولا يمكن التغيير" : "سؤال واحد في الليلة · يصلك الجواب في الصباح";
    return ""; }
  let revBusy = false, topT = 0;
  // من تأخّر في دوره: تنبيه على هاتفه وحده
  setInterval(() => { if (!el || !S || !S.me) return; thTick(); dayLock(); if (S.phase === "night" && sndOn && el.classList.contains("on")) ambOn(); else ambOff(); let late = false;
    if (S.phase === "night" && S.me.alive && !running && !revBusy) { const st = stepOf(); late = ((st === "t" && S.me.task !== "doubt") || st === "s") && Date.now() + skew - (S.pub.since || 0) > 25000; }
    let n = el.querySelector(".slate"); if (late && !n) { n = document.createElement("div"); n.className = "slate"; n.textContent = "المدينة تنتظرك"; el.appendChild(n); } else if (!late && n) n.remove(); }, 1000);
  function updNight(){
    const m = S.me, step = stepOf();
    // ينتظر رفيقه: نفس الكروت كالجميع، لكنها مقفلة حتى تُحسم الضحية
    if (step === "wait") { const wk = "w" + S.code + ":" + S.pub.game + ":" + S.pub.day; if (NK !== wk) { NK = wk; N = {step: "s", wait: true}; buildNight(cands()); } return; }
    if (revBusy) return;
    const k = (step === "s" ? "s" : "t"), cs = (N = N && N.step === k && !N.wait ? N : {step: k}, cands());
    const key = S.code + ":" + S.pub.game + ":" + S.pub.day + ":" + k + ":" + cs.map(p => p.id).join(",");
    if (key !== NK) {
      // قبل التسكيت: يرى المُسكِت من سيُغتال (مع كرت رفيقه إن كان له رفيق)
      const rk = "kr" + S.code + ":" + S.pub.game + ":" + S.pub.day;
      if (k === "s" && m.kill && (m.team || []).some(x => x.alive && x.task === "kill") && !seen.has(rk)) { mark(rk); revBusy = true; killReveal().then(() => { revBusy = false; NK = ""; updNight(); }); return; }
      NK = key; buildNight(cs);
    }
    const t = pickOf();
    if (t && N.chosen !== t && !N.busy) { N.chosen = t; N.staticMark(); }
    const mates = curTask() === "kill" ? (m.team || []).filter(x => x.alive && x.t).map(x => x.t) : [];
    const mk = mates.join(","); if (N.mates !== mk) { N.mates = mk; N.staticMark(); }
  }
  const mineBtn = () => `<button class="sbtn ln" id="nMine" style="position:absolute;left:14px;top:calc(env(safe-area-inset-top) + 12px);height:36px;padding:0 14px;font-size:13px;z-index:7">كرتي</button>`;
  function wireMine(){ const b = q("nMine"); if (!b) return; let t;
    b.onpointerdown = () => { V.my.classList.remove("hide"); V.my.style.zIndex = 9; t = setTimeout(peekOn, 120); };
    const off = () => { clearTimeout(t); if (peeking) { peeking = false; V.my.classList.remove("peek"); V.myC.classList.remove("up"); flip(.3); } setTimeout(() => { if (S.phase === "night" && S.me.alive) V.my.classList.add("hide"); V.my.style.zIndex = ""; }, 380); };
    b.onpointerup = off; b.onpointercancel = off; b.onpointerleave = off; }
  // مشهد قصير للمُسكِت: كرت رفيقه، ثم كرت من سيُغتال وعليه اسمه فقط
  async function killReveal(){
    const m = S.me, kt = m.kill, mate = (m.team || []).find(x => x.alive && x.t === kt.id) || (m.team || []).find(x => x.alive && x.task !== "silence");
    V.N.innerHTML = `<div class="nrev"><div class="ntop">قرار الصعاليك</div><div class="rrow"></div><div class="cap"></div></div>`;
    const row = V.N.querySelector(".rrow"), capEl = V.N.querySelector(".cap");
    const card = (face, name, sub) => { const d = document.createElement("div"); d.className = "rv"; d.innerHTML = `<div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${face}" alt=""></div></div><b>${esc(name)}</b><small>${sub}</small>`; row.appendChild(d); return d; };
    if (mate) { const a = card(img(mate.role), mate.name, "رفيقك"); await wait(60); a.classList.add("in"); await wait(500); a.querySelector(".c").classList.add("up"); await wait(900); }
    const b = card(BACK, kt.name, "سيُغتال الليلة"); await wait(60); b.classList.add("in", "kt"); await wait(500);
    const bl = document.createElement("img"); bl.src = "/img/fx/blade.svg"; bl.className = "bl"; b.querySelector(".c").appendChild(bl);
    capEl.innerHTML = mate ? `اختار رفيقك اغتيال <b>${esc(kt.name)}</b>` : `قرّر الصعاليك اغتيال <b>${esc(kt.name)}</b>`; capEl.classList.add("in");
    await wait(2600);
    capEl.innerHTML = `الآن: مَن تُسكت؟<small>لا تستطيع أن تُسكت من سيُغتال</small>`; await wait(1900);
  }
  function markHTML(id){
    const m = S.me, task = curTask(), chosen = N.chosen === id, mate = (N.mates || "").split(",").includes(id) && !chosen;
    let h = "";
    if (task === "silence" && !chosen) {
      if (m.kill && id === m.kill.id) return `<span class="dk"></span><img src="/img/fx/blade.svg" alt="" style="width:30%;left:35%;top:22%;transform:rotate(-35deg)"><span class="ktg">سيُغتال الليلة</span>`;
      if ((m.silenced || []).includes(id)) return `<span class="dk" style="background:#000c"></span><span class="ktg dim">أُسكت من قبل</span>`;
    }
    if (chosen) {
      if (task === "kill") h = `<span class="dk"></span><span class="ln"></span><img src="/img/fx/blade.svg" alt="" style="transform:rotate(-35deg)">`;
      else if (task === "save") h = `<span class="wl"></span>`;
      else if (task === "check") h = `<span class="dk"></span><img src="/img/fx/lantern.svg" alt="" style="width:34%;left:33%"><span class="ktg">يصلك الجواب صباحاً</span>`;
      else if (task === "silence") h = `<span class="dk"></span><img src="/img/fx/mute.svg" alt="" style="width:46%;left:27%">`;
      else h = `<span class="dk"></span><img src="/img/fx/q.svg" alt="" style="width:38%;left:31%">`;
    }
    if (mate) h += `<span class="mate"><img src="/img/fx/blade.svg" alt=""></span>`;
    return h;
  }
  function buildNight(cs){
    const m = S.me, many = cs.length > 6;
    const T = curTask(), killers = (m.team || []).filter(t => t.alive && t.task !== "silence"), solo = !killers.length, both = m.task === "both";
    const TT = {kill: [solo ? "مَن تغتال الليلة؟" : "مَن تغتالون الليلة؟", both ? "ثم تختار من تُسكته · لا يُغيَّر الاختيار" : solo ? "اختيار واحد لا يُغيَّر" : "اتفقوا على اسم واحد · ترى اختيار رفيقك"], silence: ["مَن تُسكت غداً؟", N?.wait ? "انتظر رفيقك يختار الضحية أولاً" : S.players.length === 3 && (S.pub.day || 1) <= 1 ? "الليلة الأولى بلا اغتيال · تستطيع أن تُسكت نفسك" : "لا يتكلم ولا يبرّر، ويصوّت فقط · لا يُسكت أحد مرتين"], save: ["مَن تحمي الليلة؟", "احمِ نفسك أو غيرك · لا تكرّر الاسم ليلتين"], check: ["عمّن تسأل الليلة؟", "سؤال واحد · يصلك الجواب في الصباح"], doubt: ["مَن تتّهم الليلة؟", "أكثر من يُتّهم يُعلَن للجميع في الصباح"]}[T] || ["اختر لاعباً", ""];
    V.N.innerHTML = `<div class="ntop" id="nTop"><span class="ntq">${TT[0]}${TT[1] ? `<small>${TT[1]}</small>` : ""}</span></div><div class="ngrid"></div><button class="ncf" id="nCf">${N?.wait ? "انتظر رفيقك يختار الضحية أولاً" : "المس كرت من تختاره"}</button>` + mineBtn();
    N = {step: N?.step || "t", wait: !!N?.wait, cs, chosen: pickOf(), mates: "", busy: false};
    tableNight(cs); wireMine(); return;
    V.N.innerHTML = "" + (many ? `<div class="ngrid"></div><div id="nVeil"></div><div id="nBigN"></div><div id="nBig"><img src="${BACK}" alt=""><span class="fx"></span><span class="frame"><i></i><i></i></span><span class="plq"><span></span><b>اختيارك</b><span></span></span></div><div id="nBigH"><div class="chip"><img src="/img/tap.svg" alt="" style="filter:invert(1)"><span>المس الكرت مرة أخرى للتأكيد</span></div><small>أو المس خارجها للرجوع</small></div>`
      : `<div class="nname"></div><div class="ndeck"></div><div class="ndots"></div><div class="nconf"><img src="/img/tap.svg" alt="" style="filter:invert(1)">المس مرة أخرى للتأكيد</div>`)
      + mineBtn();
    N = {step: N?.step || "t", wait: !!N?.wait, cs, chosen: pickOf(), mates: "", busy: false};
    many ? gridNight(cs) : deckNight(cs);

    wireMine(); // «كرتي» في الليل: اضغط مطوّلاً لتظهر كرتك فوق الاختيار
  }
  async function confirmPick(id, host){
    const task = curTask(), why = blocked(id);
    if (why) { host.classList.add("shake"); buzz([40, 30, 40]); setTimeout(() => host.classList.remove("shake"), 400); return note(host, why); }
    N.busy = true; const prev = N.chosen; N.chosen = id;
    await roleFx(host.querySelector(".fx") || host.querySelector(".mk"), task, id);
    const sil = task === "silence";
    act("night", sil ? {s: id} : {t: id}, s => { s.me.night = {...(s.me.night || {}), [sil ? "s" : "t"]: id}; if (!sil && s.me.task === "both") s.me.kill = {id, name: nm(id)}; });
    N.busy = false; N.staticMark(prev);
  }
  function note(host, t){ const n = host.querySelector(".note"); if (!n) return; n.textContent = t; n.classList.add("on"); setTimeout(() => n.classList.remove("on"), 1800); }
  // حركة الاختيار لكل دور، ثم تبقى علامتها على الكرت
  async function roleFx(fxEl, task, id){
    if (!fxEl) return;
    fxEl.innerHTML = ""; fxEl.style.background = task === "save" ? "" : "radial-gradient(circle at 50% 45%,#000e 0%,#000c 70%)";
    if (task === "kill") {
      fxEl.innerHTML = '<span class="slash"></span><img class="ic" src="/img/fx/blade.svg" alt="" style="width:52%;left:24%;top:20%">';
      const sl = fxEl.querySelector(".slash"), ic = fxEl.querySelector(".ic");
      ic.animate([{opacity: 0, transform: "translate(60%,-60%) rotate(30deg) scale(1.3)"}, {opacity: 1, transform: "rotate(-35deg)"}], {duration: 260, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards"});
      await wait(180); sl.animate([{opacity: 1, transform: "rotate(-38deg) scaleX(0)"}, {opacity: 1, transform: "rotate(-38deg) scaleX(1)"}, {opacity: .55, transform: "rotate(-38deg) scaleX(1)"}], {duration: 520, fill: "forwards"}); await wait(520);
    } else if (task === "save") {
      fxEl.innerHTML = '<span class="wall"></span>'; const w = fxEl.querySelector(".wall");
      for (let r = 1; r <= 6; r++) { w.style.transition = "clip-path .12s ease-out"; w.style.clipPath = `inset(${100 - r * 100 / 6}% 0 0 0)`; await wait(140); }
      await wait(150);
    } else if (task === "check") {
      fxEl.innerHTML = '<span class="sweep"></span><img class="ic" src="/img/fx/lantern.svg" alt="" style="width:34%;left:33%;top:20%">';
      const ic = fxEl.querySelector(".ic"), sw = fxEl.querySelector(".sweep");
      ic.animate([{opacity: 0, transform: "translateY(-30%) rotate(-12deg)"}, {opacity: 1, transform: "rotate(8deg)"}, {opacity: 1, transform: "rotate(0)"}], {duration: 700, fill: "forwards"});
      sw.animate([{opacity: 1, transform: "translateX(-80%)"}, {opacity: 1, transform: "translateX(80%)"}], {duration: 700, fill: "forwards"}); await wait(700);
    } else if (task === "silence") {
      fxEl.innerHTML = '<img class="ic" src="/img/fx/mute.svg" alt="" style="width:48%;left:26%;top:22%">';
      fxEl.querySelector(".ic").animate([{opacity: 0, transform: "scale(2.2) rotate(14deg)"}, {opacity: 1, transform: "scale(1)"}], {duration: 380, easing: "cubic-bezier(.2,1.4,.4,1)", fill: "forwards"}); await wait(450);
    } else {
      fxEl.innerHTML = '<img class="ic" src="/img/fx/q.svg" alt="" style="width:40%;left:30%;top:22%">';
      fxEl.querySelector(".ic").animate([{opacity: 0, transform: "scale(2) rotate(-20deg)"}, {opacity: 1, transform: "scale(1)"}], {duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)", fill: "forwards"}); await wait(450);
    }
    flip(.4); buzz(12); // الصوت نفسه لكل الأدوار
  }
  // خلط الرزمة كما في التوزيع: نصفها يميناً ونصفها يساراً ثم تتداخل
  async function riffle(cards, dx, rounds){
    for (let t = 0; t < rounds; t++) {
      cards.forEach((c, i) => { c.style.transition = "transform 170ms cubic-bezier(.45,.05,.3,1)"; c.style.transform = `translate(${(i % 2 ? 1 : -1) * dx}px,${(Math.random() - .5) * 12}px) rotate(${i % 2 ? 9 : -9}deg)`; });
      flip(.3, 1.15 + t * .06); buzz(6); await wait(180);
      shuffle(cards).forEach((c, i) => { c.style.transition = "transform 150ms cubic-bezier(.45,.05,.3,1)"; c.style.zIndex = 1 + i; c.style.transform = `translate(${(Math.random() - .5) * 6}px,${-i * 1.5}px) rotate(${(Math.random() - .5) * 7}deg)`; });
      await wait(160);
    }
  }
  // قليلون (حتى 6): رزمة كروت تُسحب، لمسة تحدد ولمسة تؤكد
  function deckNight(cs){
    const deck = V.N.querySelector(".ndeck"), nameEl = V.N.querySelector(".nname"), dots = V.N.querySelector(".ndots"), conf = V.N.querySelector(".nconf");
    nameEl.style.top = innerHeight <= 720 ? `calc(47% - min(58vw,32vh,280px)*.7 - 76px)` : `calc(50% - min(68vw,41vh,320px)*.7 - 84px)`;
    const cards = cs.map(p => { const d = document.createElement("div"); d.className = "ncd"; d.innerHTML = `<img src="${BACK}" alt=""><span class="cnm">${esc(p.id === S.me.id ? "أنت" : nm(p.id))}</span><span class="mk"></span><span class="fx"></span><span class="frame"><i></i><i></i></span><span class="plq"><span></span><b>اختيارك</b><span></span></span><span class="note"></span>`; deck.appendChild(d); return d; });
    dots.innerHTML = cs.map(() => "<i></i>").join("");
    let cur = Math.max(0, N.chosen ? cs.findIndex(p => p.id === N.chosen) : cs.findIndex(p => !blocked(p.id))), sel = -1, sx = null, dx = 0, moved = false, lock = false;
    function layout(x = 0){
      const n = cards.length, pr = Math.min(1, Math.abs(x) / 140);
      cards.forEach((c, i) => { const k = (i - cur + n) % n; let t;
        if (k === 0) t = `translate(${x}px,${Math.abs(x) * .08 + (sel === i ? -10 : 0)}px) rotate(${x / 16}deg) scale(${sel === i && !x ? 1.03 : 1})`;
        else if (k <= 3) { const kk = Math.max(0, k - pr); t = `translate(${(k % 2 ? -1 : 1) * kk * 5}px,${kk * -12}px) rotate(${kk * (k % 2 ? -2.5 : 2.5)}deg) scale(${1 - kk * .05})`; }
        else t = "translate(0,-30px) scale(.85)";
        c.style.transform = t; c.style.zIndex = n - k; c.style.opacity = k > 3 ? 0 : 1; });
      nameEl.textContent = nm(cs[cur].id); [...dots.children].forEach((d, i) => d.classList.toggle("on", i === cur));
      conf.classList.toggle("on", sel === cur && N.chosen !== cs[cur].id);
    }
    N.staticMark = () => cards.forEach((c, i) => { const ch = N.chosen === cs[i].id; c.classList.toggle("chosen", ch); c.querySelector(".mk").innerHTML = markHTML(cs[i].id); const f = c.querySelector(".fx"); f.innerHTML = ""; f.style.background = ""; });
    // خلط قصير عند البداية
    (async () => { lock = true; cards.forEach(c => { c.style.transition = "transform .22s cubic-bezier(.3,.7,.3,1)"; });
      await wait(350); while (running || el.classList.contains("cine")) await wait(120); // ينتظر نهاية المشهد كي يُرى الخلط
      if (!calm) { await riffle(cards, deck.clientWidth * .34, 5); cards.forEach(c => { c.style.transition = "transform .45s cubic-bezier(.3,1.15,.4,1)"; }); layout(); flip(.5); await wait(460); }
      cards.forEach(c => c.style.transition = ""); layout(); snd("deal", .6); N.staticMark(); lock = false; })();
    deck.addEventListener("pointerdown", e => { if (lock || N.busy) return; sx = e.clientX; dx = 0; moved = false; cards[cur].classList.add("drag"); try { deck.setPointerCapture(e.pointerId); } catch {} });
    deck.addEventListener("pointermove", e => { if (sx == null) return; const d = e.clientX - sx; if (!moved && Math.abs(d) < 10) return; moved = true; dx = d; layout(dx); nameEl.style.opacity = Math.max(0, 1 - Math.abs(dx) / 90); conf.classList.remove("on"); });
    const end = async () => { if (sx == null) return; const c = cards[cur]; c.classList.remove("drag"); sx = null; nameEl.style.opacity = 1;
      if (!moved) return tap();
      if (Math.abs(dx) > 70) { const dir = dx > 0 ? 1 : -1; lock = true; c.style.transform = `translate(${dir * 120}vw,30px) rotate(${dir * 24}deg)`; flip(.45, 1.25);
        await wait(170); cur = (cur + 1) % cards.length; c.style.transition = "none"; layout(); void c.offsetWidth; c.style.transition = ""; lock = false; } else layout();
      dx = 0; };
    deck.addEventListener("pointerup", end); deck.addEventListener("pointercancel", end);
    async function tap(){
      const id = cs[cur].id;
      if (N.chosen === id) return note(cards[cur], curTask() === "check" ? "يصلك الجواب في الصباح" : "هذا اختيارك");
      if (sel !== cur) { if (blocked(id)) return confirmPick(id, cards[cur]); if (sel >= 0) cards[sel].classList.remove("sel"); sel = cur; cards[cur].classList.add("sel"); flip(.3, 1.5); buzz(8); layout(); return; }
      cards[cur].classList.remove("sel"); sel = -1; conf.classList.remove("on"); lock = true;
      if (N.chosen) { const old = cards.find((c, i) => cs[i].id === N.chosen); old && old.classList.remove("chosen"); }
      await confirmPick(id, cards[cur]); cards[cur].classList.add("chosen"); thump(.4); buzz([15, 30, 20]); lock = false; layout();
    }
  }
  // الطاولة: تُخلط الكروت ثم تُفرش بأسماء اللاعبين، لمسة تختار وزر يؤكد
  function tableNight(cs){
    const grid = V.N.querySelector(".ngrid"), cf = q("nCf"), m = S.me, task = curTask();
    const mateOf = id => task === "silence" && (m.team || []).find(t => t.id === id);
    const cards = cs.map(p => { const d = document.createElement("div"); d.className = "gc tb"; const mt = mateOf(p.id);
      d.innerHTML = `<img src="${mt ? img(mt.role) : BACK}" alt="">${mt ? "" : `<span class="gn">${esc(p.id === m.id ? "أنت" : nm(p.id))}</span>`}<span class="mk"></span><span class="fx"></span><span class="note"></span>`;
      grid.appendChild(d); return d; });
    let slots = [], sel = -1, lock = true;
    function compute(){ const n = cs.length, W = innerWidth, H = innerHeight, cols = n <= 4 ? 2 : n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), gx = 12, lab = 32, gy = 14 + lab, top = H * .17 + lab + 12, avail = H * .58 - lab - 12;
      const w = Math.min(n <= 4 ? 150 : 128, (W - 28 - (cols - 1) * gx) / cols, ((avail - (rows - 1) * gy) / rows) * 5 / 7), h = w * 1.4, x0 = (W - (cols * w + (cols - 1) * gx)) / 2, y0 = top + (avail - (rows * h + (rows - 1) * gy)) / 2;
      slots = cs.map((_, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), off = (cols - inRow) * (w + gx) / 2; return {x: W - x0 - off - (c + 1) * w - c * gx + (Math.random() * 8 - 4), y: y0 + r * (h + gy) + (Math.random() * 8 - 4), w, h, rot: Math.random() * 7 - 3.5}; });
      cards.forEach((c, i) => { c.style.width = slots[i].w + "px"; c.style.height = slots[i].h + "px"; c.querySelector(".gn") && (c.querySelector(".gn").style.fontSize = Math.max(14, Math.min(18, Math.round(slots[i].w * .15))) + "px"); }); }
    const put = (i, extra = "") => { const c = cards[i], s = slots[i]; c.style.left = s.x + "px"; c.style.top = s.y + "px"; c.style.transform = `rotate(${s.rot}deg)${extra}`; };
    compute();
    N.staticMark = () => cards.forEach((c, i) => { c.classList.toggle("chosen", N.chosen === cs[i].id); c.querySelector(".mk").innerHTML = markHTML(cs[i].id); });
    (async () => { const W = innerWidth, H = innerHeight, s = slots[0];
      cards.forEach(c => { c.style.transition = "none"; c.style.left = (W - s.w) / 2 + "px"; c.style.top = (H - s.h) / 2 - 20 + "px"; c.style.opacity = 0; });
      void grid.offsetWidth; await wait(40); cards.forEach(c => { c.style.opacity = 1; }); await wait(350);
      while (running || el.classList.contains("cine")) await wait(120);
      if (!calm) { await riffle(cards, s.w * .62, 4); cards.forEach(c => { c.style.transition = "none"; c.style.transform = ""; c.style.zIndex = ""; }); void grid.offsetWidth; }
      cards.forEach(c => { c.style.transition = ""; });
      for (let i = 0; i < cards.length; i++) { put(i); if (i % 2 === 0) flip(.3, 1.4); await wait(calm ? 0 : 60); }
      await wait(400); snd("deal", .5); N.staticMark(); lock = false; })();
    cards.forEach((c, i) => c.onclick = () => {
      if (lock || N.busy || N.wait || N.chosen) return;
      sel = i; buzz(8); flip(.3, 1.5);
      cards.forEach((x, j) => { x.classList.toggle("sel", j === i); x.classList.toggle("dimc", j !== i); x.style.zIndex = j === i ? 30 : ""; put(j, j === i ? " translateY(-8px) scale(1.07)" : ""); });
      cf.textContent = `أكّد: ${cs[i].id === m.id ? "نفسك" : mateOf(cs[i].id) ? "رفيقك" : nm(cs[i].id)}`; cf.classList.add("on"); });
    cf.onclick = async () => {
      if (lock || sel < 0 || N.busy || N.chosen) return; lock = true; const i = sel, c = cards[i], id = cs[i].id;
      cf.classList.remove("on"); cf.classList.add("gone");
      cards.forEach((x, j) => { if (j !== i) x.style.opacity = 0; });
      // الكرت المختار يكبر في الوسط ثم تظهر حركة الدور
      const W = innerWidth, H = innerHeight, s = slots[i], sc = Math.min(2.1, (W * .56) / s.w);
      c.classList.remove("sel", "dimc"); c.style.left = (W - s.w) / 2 + "px"; c.style.top = (H - s.h) / 2 - 30 + "px"; c.style.transform = `scale(${sc})`;
      await wait(480);
      await confirmPick(id, c); thump(.4); buzz([15, 30, 20]);
    };
  }
  // كثيرون (7 إلى 15): كل الكروت معاً، اللمسة تفتح الكرت في الوسط، والثانية تؤكد
  function gridNight(cs){
    const grid = V.N.querySelector(".ngrid"), big = q("nBig"), veil = q("nVeil"), bn = q("nBigN"), bh = q("nBigH");
    const cards = cs.map((p, i) => { const d = document.createElement("div"); d.className = "gc"; d.innerHTML = `<img src="${BACK}" alt=""><span class="mk"></span><span class="gn">${esc(nm(p.id))}</span><span class="note"></span>`; d.onclick = () => openCard(i); grid.appendChild(d); return d; });
    let slots = [], open = -1, lock = true;
    function compute(){ const n = cs.length, W = innerWidth, H = innerHeight, cols = n <= 12 ? 3 : 4, rows = Math.ceil(n / cols), gx = 10, gy = 12, top = H * .19, avail = H * .56;
      const w = Math.min((W - 32 - (cols - 1) * gx) / cols, ((avail - (rows - 1) * gy) / rows) * 5 / 7, 150), h = w * 1.4, tw = cols * w + (cols - 1) * gx, th = rows * h + (rows - 1) * gy, x0 = (W - tw) / 2, y0 = top + (avail - th) / 2;
      slots = cs.map((_, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), off = (cols - inRow) * (w + gx) / 2; return {x: W - x0 - off - (c + 1) * w - c * gx, y: y0 + r * (h + gy), w, h}; });
      cards.forEach((c, i) => { c.style.width = slots[i].w + "px"; c.style.height = slots[i].h + "px"; }); }
    compute(); addEventListener("resize", () => { compute(); cards.forEach((c, i) => { c.style.left = slots[i].x + "px"; c.style.top = slots[i].y + "px"; }); });
    N.staticMark = () => cards.forEach((c, i) => { c.classList.toggle("chosen", N.chosen === cs[i].id); c.querySelector(".mk").innerHTML = markHTML(cs[i].id); });
    (async () => { const W = innerWidth, H = innerHeight, s = slots[0];
      cards.forEach(c => { c.style.transition = "none"; c.style.left = (W - s.w) / 2 + "px"; c.style.top = (H - s.h) / 2 + "px"; c.style.opacity = 0; });
      void grid.offsetWidth; await wait(40); cards.forEach(c => { c.style.opacity = 1; }); await wait(100);
      await wait(350); while (running || el.classList.contains("cine")) await wait(120);
      if (!calm) { await riffle(cards, s.w * .62, 4); cards.forEach(c => { c.style.transition = "none"; c.style.transform = ""; c.style.zIndex = ""; }); void grid.offsetWidth; }
      cards.forEach(c => { c.style.transition = ""; });
      for (let i = 0; i < cards.length; i++) { cards[i].style.left = slots[i].x + "px"; cards[i].style.top = slots[i].y + "px"; if (i % 2 === 0) flip(.3, 1.4); await wait(calm ? 0 : 50); }
      await wait(400); snd("deal", .5); N.staticMark(); lock = false; })();
    function from(i){ big.style.transition = "none"; big.style.transform = "none"; const r = big.getBoundingClientRect(), s = slots[i]; return `translate(${s.x - r.left}px,${s.y - r.top}px) scale(${s.w / r.width})`; }
    async function openCard(i){
      if (lock || open >= 0 || N.busy) return; const id = cs[i].id;
      const why = N.chosen !== id && blocked(id);
      if (why) { cards[i].classList.add("shake"); buzz([40, 30, 40]); note(cards[i], why); setTimeout(() => cards[i].classList.remove("shake"), 400); return; }
      lock = true; open = i; big.classList.add("on"); big.classList.toggle("isChosen", N.chosen === id);
      const f = big.querySelector(".fx"); f.innerHTML = N.chosen === id ? `<span class="mk" style="position:absolute;inset:0">${markHTML(id)}</span>` : ""; f.style.background = "";
      const t = from(i); big.style.transform = t; cards[i].classList.add("hide"); void big.offsetWidth;
      big.style.transition = "transform .42s cubic-bezier(.2,.9,.25,1)"; big.style.transform = "none"; veil.classList.add("on"); flip(.45, 1.1); buzz(8);
      bn.textContent = nm(id); await wait(250); bn.classList.add("on");
      bh.querySelector("span").textContent = N.chosen === id ? "هذا اختيارك الحالي" : "المس الكرت مرة أخرى للتأكيد"; bh.classList.add("on");
      await wait(200); lock = false;
    }
    async function close(){ if (open < 0) return; lock = true; const i = open; bn.classList.remove("on"); bh.classList.remove("on"); veil.classList.remove("on");
      const t = from(i); big.style.transform = "none"; void big.offsetWidth; big.style.transition = "transform .38s cubic-bezier(.5,0,.3,1)"; big.style.transform = t; flip(.3, 1.4);
      await wait(380); cards[i].classList.remove("hide"); big.classList.remove("on", "isChosen"); big.style.transition = "none"; big.style.transform = "none"; open = -1; lock = false; }
    veil.onclick = () => { if (!lock) close(); };
    big.onclick = async () => { if (lock || open < 0) return; const id = cs[open].id; if (N.chosen === id) return close();
      lock = true; bh.classList.remove("on"); await confirmPick(id, big); big.classList.add("isChosen"); const bf = big.querySelector(".fx"); bf.style.background = ""; bf.innerHTML = `<span class="mk" style="position:absolute;inset:0">${markHTML(id)}</span>`; thump(.4); buzz([15, 30, 20]); await wait(900); lock = false; close(); };
  }

  /* ---------- الشرر والجمر ---------- */
  const fx = (() => { let cv, c, P = [], D = 1, on = false;
    function init(canvas){ cv = canvas; c = cv.getContext("2d"); D = Math.min(2, devicePixelRatio || 1); const rs = () => { cv.width = innerWidth * D; cv.height = innerHeight * D; }; rs(); addEventListener("resize", rs); }
    function loop(){ if (!P.length) { on = false; c.clearRect(0, 0, cv.width, cv.height); return; } c.clearRect(0, 0, cv.width, cv.height); P = P.filter(p => p.l > 0 && p.y < cv.height + 30);
      for (const p of P) { p.x += p.vx + (p.w ? Math.sin(p.w += .05) * .4 * D : 0); p.y += p.vy; p.vy += p.g * D; p.vx *= .985; p.l -= p.d; c.globalAlpha = Math.max(0, Math.min(1, p.l * 1.4));
        if (p.ash) { c.fillStyle = "#6d6660"; c.fillRect(p.x - p.r, p.y - p.r * .6, p.r * 2, p.r * 1.2); }
        else if (p.smoke) { c.fillStyle = `rgba(70,66,62,${.18 * p.l})`; c.beginPath(); c.arc(p.x, p.y, p.r * (2 - p.l), 0, 6.28); c.fill(); }
        else { c.fillStyle = p.fire ? (p.l > .6 ? "#ffe08a" : p.l > .3 ? "#ff8a2a" : "#c2350f") : p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.28); c.fill(); } }
      c.globalAlpha = 1; requestAnimationFrame(loop); }
    const add = a => { P.push(...a); if (!on) { on = true; requestAnimationFrame(loop); } };
    return {init, D: () => D, add, clear: () => { P = []; },
      burst(col, n = 40){ const x = cv.width / 2, y = cv.height * .52; add(Array.from({length: n}, () => { const a = Math.random() * 6.28, s = (1.5 + Math.random() * 5) * D; return {x: x + (Math.random() - .5) * 150 * D, y: y + (Math.random() - .5) * 210 * D, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.6 * D, g: .1, l: 1, d: .017, col: Array.isArray(col) ? col[Math.random() * col.length | 0] : col, r: (.8 + Math.random() * 1.9) * D}; })); },
      rain(cols, n = 60){ add(Array.from({length: n}, (_, i) => ({x: Math.random() * cv.width, y: -Math.random() * cv.height * .5, vx: (Math.random() - .5) * .6 * D, vy: (1 + Math.random() * 2.2) * D, g: 0, l: 1, d: .004 + Math.random() * .004, col: cols[i % cols.length], r: (1 + Math.random() * 2) * D, w: Math.random() * 6}))); } };
  })();

  /* ---------- قطع مشتركة للمشاهد ---------- */
  async function cap(small, text, ms, cls = ""){ let c = V.C.querySelector(".ccap"); if (!c) { c = document.createElement("div"); c.className = "ccap"; V.C.appendChild(c); } c.innerHTML = ""; if (!text) return; await wait(60);
    c.innerHTML = (small ? `<small>${small}</small>` : "") + text.split(" ").map((w, i) => `<span class="w ${cls}" style="animation-delay:${i * 120}ms">${esc(w)}</span>`).join(" "); await wait(ms); }
  /* ---------- كروت الصباح: تدخل، تدور، ثم تنكشف ---------- */
  function mrow(){ const r = document.createElement("div"); r.className = "mrow"; V.C.appendChild(r); return r; }
  function mcard(row, o){ const d = document.createElement("div"); d.className = "mc" + (o.halo === "red" ? " hr" : o.halo === "black" ? " hb" : "");
    d.innerHTML = `<small>${o.label || ""}</small><div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr">${o.html || `<img src="${o.face}" alt="">`}${o.ink ? `<span class="ink"></span><img class="stab" src="/img/fx/blade.svg" alt="">` : ""}</div></div><b>${esc(o.name || "")}</b><span>${o.sub || ""}</span>`;
    row.appendChild(d); return d; }
  // كل كروت الشاشة تدخل معاً مقلوبة، ثم تنقلب واحدة واحدة
  async function mdeal(ds){ await wait(40); ds.forEach((d, i) => setTimeout(() => d.classList.add("in"), i * 140)); flip(.4); await wait(480 + ds.length * 140); }
  async function mshow(d){ if (!d.classList.contains("in")) { await wait(40); d.classList.add("in"); flip(.4); await wait(480); }
    d.querySelector(".c").animate([{transform: "rotateY(0) scale(1)"}, {transform: "rotateY(180deg) scale(1.08)"}, {transform: "rotateY(360deg) scale(1)"}], {duration: 700, easing: "cubic-bezier(.4,0,.2,1)"}); flip(.3, 1.4); await wait(740);
    d.querySelector(".c").classList.add("up"); flip(.6); buzz(15); await wait(430); d.classList.add("rv"); }
  async function mclear(row){ row.classList.add("bye"); await cap("", "", 0); await wait(380); row.remove(); }
  // ينتظر المدة، أو يتخطى بلمسة أو سحبة
  function hold(ms){ return new Promise(r => { let ok = false; const done = () => { if (ok) return; ok = true; clearTimeout(t); V.C.removeEventListener("pointerup", done); r(); }, t = setTimeout(done, ms); setTimeout(() => { if (!ok) V.C.addEventListener("pointerup", done); }, 500); }); }
  // مشهد خاص بمن خرج: له وحده
  async function personal(face, text){
    const d = rcard(face, "أنت", "#e0322755"); await dealIn(d, true); d.querySelector(".nm").classList.add("in"); await wait(400); await reveal(d); thump(.6); buzz(120);
    await wait(500); d.classList.add("dead"); d.classList.remove("g"); await cap("لك وحدك", text, 2600, "r"); await cap("", "انتهت لعبتك · تابع بصمت", 2600); await cap("", "", 0); await dealOut(d, -1);
  }
  const HALO = bad => bad ? "black" : "#e0322788";
  function rcard(face, name, glow, nc){ const d = document.createElement("div"); d.className = "rc" + (glow === "black" ? " hb" : "");
    d.innerHTML = `<span class="glow" style="background:${glow || "transparent"}"></span>${name ? `<div class="nm" style="--nc:${nc || "#d7261e"}">${esc(name)}</div>` : ""}<div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${face}" alt=""><span class="blood"></span><span class="sheen"></span></div></div><div class="plq"><span></span><b></b><span></span></div>`;
    V.C.appendChild(d); return d; }
  async function dealIn(d, fromBottom){ d.animate(fromBottom ? [{transform: "translate(-50%,-50%) translateY(110vh) rotate(6deg)"}, {transform: "translate(-50%,-50%) translateY(-2vh) rotate(-1deg)", offset: .8}, {transform: "translate(-50%,-50%)"}]
    : [{transform: "translate(-50%,-50%) translateY(-120vh) rotate(-14deg)"}, {transform: "translate(-50%,-50%) translateY(2vh) rotate(2deg)", offset: .78}, {transform: "translate(-50%,-50%) rotate(0)"}], {duration: 820, easing: "cubic-bezier(.2,.8,.25,1)", fill: "forwards"});
    snd("deal", .6); await wait(640); thump(.35); buzz(10); await wait(200); }
  async function reveal(d){ d.classList.add("shine"); d.querySelector(".c").classList.add("up"); flip(.7); buzz(20); await wait(380); d.classList.add("g"); }
  function plaque(d, txt, col){ const p = d.querySelector(".plq"); p.style.setProperty("--pc", col); p.querySelector("b").textContent = txt; d.classList.add("in"); }
  async function dealOut(d, dir = 1){ d.animate([{transform: "translate(-50%,-50%)"}, {transform: `translate(-50%,-50%) translateX(${dir * 110}vw) rotate(${dir * 18}deg)`}], {duration: 480, easing: "cubic-bezier(.6,0,.8,.4)", fill: "forwards"}); flip(.35); await wait(500); d.remove(); }
  function openC(){ V.C.innerHTML = "<canvas></canvas>"; fx.init(V.C.querySelector("canvas")); V.C.classList.add("on"); V.C.classList.remove("final"); }
  function closeC(){ V.C.classList.remove("on", "final"); V.C.innerHTML = "<canvas></canvas>"; fx.init(V.C.querySelector("canvas")); fx.clear(); }
  const vidSeen = {};
  async function playVideo(k, rate = 2.2){
    const gk = k + ":" + S.code + ":" + S.pub.game; if (vidSeen[gk]) rate = 7; vidSeen[gk] = 1;
    const v = V.vid; if (!V[k]) { el.classList.toggle("day", k === "sunrise"); return wait(600); }
    v.src = V[k]; v.currentTime = 0; v.playbackRate = rate;
    try { await v.play(); } catch { el.classList.toggle("day", k === "sunrise"); return; }
    v.classList.add("on"); snd(k === "sunrise" ? "dawn" : "flip1", k === "sunrise" ? .6 : .2);
    await new Promise(r => { const t = setTimeout(r, 4200); v.onended = () => { clearTimeout(t); r(); }; });
    el.classList.toggle("day", k === "sunrise"); await wait(250); v.classList.remove("on");
  }

  /* ---------- المشاهد ---------- */
  const CINE = {
    async video(k){ V.my.classList.add("hide"); showNight(false); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud(""); await playVideo(k); },

    // الصباح: نفس المشهد عند الجميع. الشك وحده يظهر لصاحبه فقط
    // الصباح: كل كرت يظهر كاملاً مع جملة، ثم يصغر ويأخذ مكانه. لا يذهب شيء حتى يلمس اللاعب الشاشة
    async dawn(n){
      V.my.classList.add("hide"); showNight(false); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud("");
      await playVideo("sunrise"); openC(); el.classList.add("dim");
      const day = (S.pub.day || 0) + (S.phase === "day" ? 0 : 1), over = S.phase === "end", me = S.me.id, who = x => x.id === me ? "أنت" : x.name;
      const meV = n.victim && n.victim.id === me;
      if (meV) await personal(img(n.victim.role), "غُدر بك هذه الليلة");
      const I2 = [];
      if (n.nokill) I2.push({face: BACK, band: "بلا اغتيال", bc: "g", name: "الليلة الأولى", t: "الليلة الأولى بلا اغتيال", s: "الصعلوك يُسكت فقط"});
      else if (n.victim) I2.push({face: img(n.victim.role), band: "اغتيال", bc: "r", grey: 1, name: who(n.victim), t: meV ? "اغتالك الصعاليك" : `اغتال الصعاليك ${n.victim.name}`, s: ROLE_NAME[n.victim.role] || "", snd: "kill"});
      else if (n.saved) I2.push({face: img("asi"), band: "أنقذ", bc: "w", name: "لم يمت أحد", t: "أنقذ الآسي الضحية", s: "حاول الصعاليك الاغتيال، ولم يمت أحد", snd: "save"});
      const mu = !over && n.muted && S.players.find(p => p.id === n.muted.id && p.alive);
      if (mu) I2.push({mute: 1, band: "إسكات", bc: "r", name: who(n.muted), t: n.muted.id === me ? "أسكتك الصعاليك" : `أسكت الصعاليك ${n.muted.name}`, s: "لا يتكلم اليوم، ويصوّت فقط"});
      if (!over && n.check) I2.push(n.check.ok ? {face: img("assas"), band: "أصاب", bc: "a", gold: 1, name: "العسّاس", t: "كشف العسّاس صعلوكاً", s: "هو وحده يعرف من هو"} : {face: img("assas"), band: "أخطأ", bc: "g", grey: 1, name: "العسّاس", t: "لم يكشف العسّاس صعلوكاً", s: "سأل عن لاعب صالح"});
      const ds = over ? [] : (Array.isArray(n.doubted) ? n.doubted : []).filter(d => S.players.find(p => p.id === d.id && p.alive)).slice(0, 2);
      if (ds.length) { const nn = ds.map(who).join(" و"), vn = votesAr(ds[0].n); I2.push({q: 1, band: "متّهم", bc: "g", name: nn, t: ds.length === 1 && ds[0].id === me ? "اتّهمك أهل المدينة في الليل" : `اتّهم أهل المدينة ${ds.map(d => d.name).join(" و")}`, s: (vn ? (ds.length > 1 ? `${vn} لكلٍّ منهما · ` : `${vn} · `) : "") + "اتّهام فقط، وليس دليلاً"}); }
      if (!I2.length) { el.classList.remove("dim"); closeC(); return; }
      const faceH = o => o.mute ? `<div class="dbl"><img src="/img/fx/mute.svg" alt=""></div>` : o.q ? `<div class="dbl q"><b>؟</b></div>` : `<img src="${o.face}" alt="">`;
      const cardH = o => `<div class="dwk${o.grey ? " gr" : ""}${o.gold ? " au" : ""}"><b class="dn">${esc(o.name)}</b><div class="dcv"><div class="d3"><div class="df"><img src="${BACK}" alt=""></div><div class="df r">${faceH(o)}<i class="db ${o.bc}">${o.band}</i></div></div></div></div>`;
      V.C.insertAdjacentHTML("beforeend", `<div class="dwn"><div class="dh2"><b>صباح النهار ${day}</b><span>هذا ما حدث في الليل</span></div><div class="dgr${I2.length > 2 ? "" : " one"}">${I2.map(() => `<div class="dsl"></div>`).join("")}</div><div class="dtap">المس الشاشة لتكمل</div></div><div class="dbig"></div>`);
      const W = V.C.querySelector(".dwn"), slots = [...W.querySelectorAll(".dsl")], big = V.C.querySelector(".dbig"), tap = V.C.querySelector(".dtap");
      await wait(60); W.classList.add("in"); await wait(500);
      for (let i = 0; i < I2.length; i++) { const o = I2[i];
        big.innerHTML = cardH(o) + `<div class="dsay"><b>${esc(o.t)}</b><span>${esc(o.s)}</span></div>`; big.classList.add("on");
        const k = big.querySelector(".dwk"), say = big.querySelector(".dsay");
        await wait(40); k.classList.add("in"); flip(.4); await wait(450); k.classList.add("fl"); flip(.6); buzz(15); await wait(520); k.classList.add("bd");
        if (o.snd) snd(o.snd, .5); else if (o.bc === "r") stamp(); else thump(.35);
        if (o.snd === "kill") fx.burst("#ff5247", 30);
        say.classList.add("in"); await wait(2600);
        // يصغر ويأخذ مكانه
        say.classList.remove("in"); big.classList.remove("on");
        const f = k.getBoundingClientRect(), s = slots[i].getBoundingClientRect(), sc = s.width / f.width;
        await k.animate([{transform: "none"}, {transform: `translate(${(s.left + s.width / 2) - (f.left + f.width / 2)}px,${(s.top + f.height * sc / 2) - (f.top + f.height / 2)}px) scale(${sc})`}], {duration: 560, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards"}).finished;
        slots[i].innerHTML = cardH(o); slots[i].firstChild.classList.add("in", "fl", "bd", "flat"); big.innerHTML = ""; await wait(200);
      }
      tap.classList.add("in");
      await new Promise(r => { const f = () => { V.C.removeEventListener("pointerup", f); r(); }; setTimeout(() => V.C.addEventListener("pointerup", f), 300); });
      tap.classList.remove("in");
      // الكروت تطير إلى «المدينة»
      const nb = document.querySelector('.gnav button[data-tab="1"]'), to = nb ? nb.getBoundingClientRect() : {left: innerWidth / 2, top: innerHeight, width: 0, height: 0};
      W.querySelector(".dh2").style.opacity = 0;
      const ks = slots.map(s => s.firstChild).filter(Boolean);
      // كرت بعد كرت: يرتفع قليلاً ثم ينزل في قوس إلى زر «المدينة» ويصغر، والزر يهتزّ مع كل كرت يصله
      for (let i = 0; i < ks.length; i++) { const x = ks[i], r = x.getBoundingClientRect(), dx = to.left + to.width / 2 - (r.left + r.width / 2), dy = to.top + to.height / 2 - (r.top + r.height / 2), sp = (i % 2 ? 1 : -1) * 14;
        x.style.zIndex = 5; x.style.filter = "drop-shadow(0 0 14px #ff524766)";
        x.animate([{transform: "none", opacity: 1}, {transform: `translate(${dx * .25}px,${Math.min(-40, dy * .1 - 50)}px) scale(.9) rotate(${sp}deg)`, opacity: 1, offset: .35}, {transform: `translate(${dx}px,${dy}px) scale(.07) rotate(${sp * 3}deg)`, opacity: .15}], {duration: 700, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "forwards"})
          .finished.then(() => { if (nb) nb.animate([{transform: "scale(1)"}, {transform: "scale(1.28)"}, {transform: "scale(1)"}], {duration: 320, easing: "cubic-bezier(.3,1.6,.5,1)"}); flip(.35, 1.2 + i * .08); buzz(8); });
        await wait(170); }
      await wait(760);
      el.classList.remove("dim"); closeC();
    },

    // الخروج بالتصويت: تنكشف الكرت ثم تحترق من زاويتها
    async out(o){
      V.my.classList.add("hide"); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud(""); openC();
      const [line, bad] = ROLE_LINE[o.role] || [ROLE_NAME[o.role] || "", 0], who = nm(o.id);
      await cap("نهاية التصويت", o.id === S.me.id ? "أخرجتك المدينة" : "قرار المدينة…", 1500);
      const d = rcard(img(o.role), who, HALO(bad)); d.querySelector(".fr>img").remove();
      const cv = document.createElement("canvas"); d.querySelector(".fr").prepend(cv);
      const face = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(i); i.src = img(o.role); });
      const DD = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(d.offsetWidth * DD); cv.height = Math.round(d.offsetHeight * DD); cv.getContext("2d").drawImage(face, 0, 0, cv.width, cv.height);
      await dealIn(d); d.querySelector(".nm").classList.add("in");
      el.classList.add("dim"); await wait(2000);
      await reveal(d); thump(.5); await wait(450);
      // الدور يُقرأ من الكرت نفسه، والعنوان يقول ماذا يعني للمدينة
      await cap("نهاية التصويت", bad ? "صعلوك أقل في المدينة" : "خسرت المدينة واحداً من أهلها", 2400, bad ? "" : "r");
      const wb = bad ? (S.wills || []).filter(w => w.open && w.t && w.t.id === o.id).map(w => w.id === S.me.id ? "أنت" : w.name) : [];
      if (wb.length) await cap("", "في وصية: " + wb.join("، "), 2000);
      setTimeout(() => d.classList.remove("g"), 2600); fire(5.4); buzz([30, 60, 30]);
      await burn(cv, face, 4600); d.querySelector(".nm").classList.remove("in"); await wait(700);
      if (o.id === S.me.id) await cap("لك وحدك", "انتهت لعبتك · تابع بصمت", 2600);
      el.classList.remove("dim"); closeC();
    },

    // صدقت الوصية: ينكسر الختم على هاتف صاحبها وحده
    async will(w){
      V.my.classList.add("hide"); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud(""); openC(); el.classList.add("dim");
      V.C.insertAdjacentHTML("beforeend", `<div class="wscn"><div class="wcard"><b>${esc(w.t.name)}</b><img src="${img(w.t.role)}" alt=""></div>${envH("big")}</div>`);
      const sc = V.C.querySelector(".wscn"), ev = sc.querySelector(".wenv"), cd = sc.querySelector(".wcard");
      ev.classList.add("shut", "sealed");
      await cap("لك وحدك", "انكشف من ذكرته في وصيتك…", 400);
      await sc.animate([{transform: "translateY(-110vh) rotate(-10deg)"}, {transform: "translateY(2vh) rotate(1deg)", offset: .8}, {transform: "none"}], {duration: 800, easing: "cubic-bezier(.2,.8,.25,1)", fill: "forwards"}).finished;
      thump(.35); await wait(900);
      ev.classList.add("crk"); snd("flip2", .6); buzz([30, 30, 60]); await wait(500);
      ev.classList.remove("shut"); flip(.5); await wait(450);
      cd.classList.add("up"); flip(.6); await wait(700); ev.classList.add("down");
      fx.burst(["#e8c766", "#f1ebe0"], 40); thump(.5);
      await cap("لك وحدك", "صدقت وصيتك!", 1800);
      await cap("", `${w.t.name} · ${ROLE_NAME[w.t.role] || ""}`, 2200);
      await cap("", "", 0);
      const nb = document.querySelector('.gnav button[data-tab="1"]'), to = nb ? nb.getBoundingClientRect() : {left: innerWidth / 2, top: innerHeight, width: 0, height: 0}, r = cd.getBoundingClientRect();
      cd.animate([{transform: "translate(-50%,-125%)", opacity: 1}, {transform: `translate(calc(-50% + ${to.left + to.width / 2 - (r.left + r.width / 2)}px),calc(-125% + ${to.top + to.height / 2 - (r.top + r.height / 2)}px)) scale(.08) rotate(-20deg)`, opacity: .2}], {duration: 560, easing: "cubic-bezier(.5,0,.8,.3)", fill: "forwards"});
      ev.style.opacity = 0; flip(.4); await wait(600);
      el.classList.remove("dim"); closeC();
    },

    // شيخ الصالحين يكشف نفسه: يراه الجميع
    async sheikh(id){
      const p = S.players.find(x => x.id === id); if (!p) return;
      V.my.classList.add("hide"); openC(); el.classList.add("dim");
      const mine = id === S.me.id, who = nm(id);
      bell(); buzz([20, 60, 20]); await cap("إعلان للمدينة", "كشف أحدكم كرته…", 900);
      const rays = document.createElement("div"); rays.className = "crays"; V.C.prepend(rays); requestAnimationFrame(() => rays.classList.add("on"));
      const d = rcard(img("shsal"), who, "#7ea6ff66", "#7ea6ff"); const seal = document.createElement("div"); seal.className = "cseal"; seal.innerHTML = `<div><b dir="ltr">×٢</b><small>صوتان</small></div>`; d.appendChild(seal);
      await dealIn(d, true); d.querySelector(".nm").classList.add("in"); await wait(600);
      await reveal(d); fx.burst(["#f1ebe0", "#9fbaff"], 36);
      await cap("", `${who} · شيخ الصالحين`, 1300);
      seal.classList.add("in"); await wait(330); thump(.5); buzz(30);
      await cap("", mine ? "صوتك الآن بصوتين في كل تصويت" : `صوت ${who} الآن بصوتين في كل تصويت`, 2400);
      rays.classList.remove("on"); d.querySelector(".nm").classList.remove("in");
      d.animate([{transform: "translate(-50%,-50%)", opacity: 1}, {transform: "translate(-50%,-50%) translateY(-38vh) scale(.12)", opacity: 0}], {duration: 650, easing: "cubic-bezier(.6,0,.4,1)", fill: "forwards"});
      await wait(600); flip(.3); el.classList.remove("dim"); closeC();
    },

    // النهاية: تنكشف كل الكروت، ثم يُعلن الفريق الفائز، وكل لاعب يرى نتيجته
    async end(){
      V.my.classList.add("hide"); showNight(false); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud(""); openC();
      const w = S.pub.winner, good = w !== "saalik", tc = good ? "#ff5247" : "#cfc6b9"; V.C.style.setProperty("--tc", tc); V.C.classList.toggle("tbad", !good);
      const ps = S.players.slice().sort((a, b) => a.seat - b.seat), grid = document.createElement("div"); grid.className = "egrid"; V.C.appendChild(grid);
      const cards = ps.map(p => { const d = document.createElement("div"); d.className = "ep" + (p.alive ? "" : " out"); d.style.opacity = 0; d.style.transform = "translateY(30px)";
        d.innerHTML = `<div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${img(p.role)}" alt=""></div></div><div class="nm">${esc(p.id === S.me.id ? "أنت" : p.name)}${(() => { const wb = BAD(p.role) ? (S.wills || []).filter(w => w.t && w.t.id === p.id).map(w => w.id === S.me.id ? "أنت" : w.name) : []; return wb.length ? `<small class="wby">في وصية: ${esc(wb.join("، "))}</small>` : ""; })()}</div>`; grid.appendChild(d); return d; });
      const n = ps.length, cols = n <= 4 ? n : n <= 8 ? 4 : 5, rows = Math.ceil(n / cols), W = innerWidth, H = innerHeight, gx = 10, gy = 34;
      const cw = Math.min((W - 28 - (cols - 1) * gx) / cols, ((H * .62 - (rows - 1) * gy) / rows) * 5 / 7, 120), ch = cw * 1.4, tw = cols * cw + (cols - 1) * gx, th = rows * ch + (rows - 1) * gy, x0 = (W - tw) / 2, y0 = H * .16 + (H * .66 - th) / 2;
      cards.forEach((c, i) => { const r = Math.floor(i / cols), k = i % cols; c.style.width = cw + "px"; c.style.height = ch + "px"; c.style.left = (W - x0 - (k + 1) * cw - k * gx) + "px"; c.style.top = (y0 + r * (ch + gy)) + "px"; });
      el.classList.toggle("redm", !good);
      await cap("نهاية اللعبة", good ? "خرج آخر صعلوك من المدينة" : "صار الصعاليك مثل الصالحين عدداً", 2200, good ? "" : "r");
      await cap("", "انكشفت المدينة…", 600);
      for (const c of cards) { c.style.opacity = 1; c.style.transform = "none"; flip(.2, 1.4); await wait(70); }
      await wait(600);
      for (const c of cards) { c.querySelector(".c").classList.add("up"); flip(.3, 1 + Math.random() * .15); buzz(6); await wait(200); }
      await wait(700);
      ps.forEach((p, i) => cards[i].classList.add(BAD(p.role) !== good ? "win" : "lose")); thump(.4);
      await wait(900);
      if (!good) el.classList.remove("day");
      // الخاسرون يسقطون، والفائزون يطيرون إلى وسط الشاشة في مروحة
      const winC = cards.filter(c => c.classList.contains("win")), loseC = cards.filter(c => c.classList.contains("lose"));
      await cap("", "", 0);
      loseC.forEach((c, i) => c.animate([{transform: "none", opacity: 1}, {transform: `translateY(${H * .7}px) rotate(${(i % 2 ? 1 : -1) * (12 + i * 4)}deg)`, opacity: 0}], {duration: 750, delay: i * 70, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards"}));
      flip(.35, .8); await wait(650 + loseC.length * 70);
      const nw = winC.length, topY = 64, availH = Math.max(150, H - 360 - topY);
      const bw = Math.min(nw <= 2 ? Math.min(W * .38, 170) : nw <= 4 ? Math.min(W * .28, 130) : Math.min(W * .2, 100), (availH - 30) / 1.4), bh = bw * 1.4, sp = bw * (nw <= 2 ? 1.06 : nw <= 4 ? .76 : .7), cy = topY + (availH - 26) / 2;
      winC.forEach((c, i) => { const k = i - (nw - 1) / 2; c.style.zIndex = 10 + i;
        const pr = ps[cards.indexOf(c)]; c.querySelector(".c").outerHTML = `<div class="flat"><img src="${img(pr.role)}" alt=""></div>`;
        setTimeout(() => { c.style.transition = "left .85s cubic-bezier(.2,1.1,.3,1),top .85s cubic-bezier(.2,1.1,.3,1),width .85s,height .85s,transform .85s cubic-bezier(.2,1.2,.3,1),filter .6s";
          c.style.left = (W / 2 - bw / 2 - k * sp) + "px"; c.style.top = (cy - bh / 2 + Math.abs(k) * 10) + "px"; c.style.width = bw + "px"; c.style.height = bh + "px"; c.style.transform = `rotate(${-k * (nw <= 2 ? 5 : 7)}deg)`;
          c.classList.add("hero"); flip(.45, 1 + i * .05); buzz(12);
          setTimeout(() => { fx.burst(good ? ["#ff5247", "#f1ebe0"] : ["#3a3633", "#8a8580"], 18); thump(.3); }, 700); }, i * 260); });
      await wait(900 + nw * 260);
      await cap("", good ? "الصالحون" : "الصعاليك", 1400, good ? "r" : "");
      const me = S.players.find(p => p.id === S.me.id) || {}, won = BAD(S.me.role) !== good;
      const res = document.createElement("div"); res.className = "eres";
      res.innerHTML = `<div class="tm">${good ? "طلع النهار على المدينة" : "حلّ الليل إلى الأبد"}</div><h1>انتصر <span>${good ? "الصالحون" : "الصعاليك"}</span></h1><div class="lnr"></div>
        <div class="emine"><img src="${img(S.me.role)}" alt=""><div><b>${won ? "فزت" : "خسرت"}</b><span>${esc(S.me.name)}</span><small>${ROLE_NAME[S.me.role] || ""}${me.alive ? "" : " · خرجت قبل النهاية"}</small></div></div>
        <div class="eacts"><button class="sbtn iv" id="eAll">اكشف كروت الجميع</button></div>`;
      await cap("", "", 0); V.C.appendChild(res); V.C.classList.add("final", "wfan"); tune(good); buzz(won ? [30, 60, 30] : [60]);
      good ? fx.rain(["#ff5247", "#f1ebe0", "#c8261c"]) : fx.rain(["#8a8580", "#3a3633", "#1c1a19"], 40);
      await wait(1100); const em = res.querySelector(".emine"); em.classList.toggle("won", won); em.classList.add("in");
      await new Promise(r => { q("eAll").onclick = r; });
      // كل الكروت بالأسماء، والوصايا، ثم «لعبة جديدة» و«النتائج»
      const W2 = S.wills || [], wby = p => W2.filter(w => w.t && w.t.id === p.id).map(w => w.id === S.me.id ? "أنت" : w.name);
      const fin = document.createElement("div"); fin.className = "efin";
      const team = (ok, list) => list.length ? `<div class="eft"><b class="${ok ? "g" : "r"}">${ok ? "الصالحون" : "الصعاليك"}</b></div><div class="efg">${list.map(p => { const b = wby(p);
        return `<div class="efk${p.alive ? "" : " out"}"><img src="${img(p.role)}" alt=""><b>${esc(p.id === S.me.id ? "أنت" : p.name)}</b><span>${ROLE_NAME[p.role] || ""}${p.alive ? "" : " · خرج"}</span>${b.length ? `<small>في وصية: ${esc(b.join("، "))}</small>` : ""}</div>`; }).join("")}</div>` : "";
      // صوت المدينة: من أصاب في اتّهاماته الليلية؟ يُكشف في النهاية فقط
      const acc = {}; (S.tl || []).filter(e => e.k === "night").forEach(e => (e.doubts || []).forEach(d => { if (!d.by || !d.t) return; const a = acc[d.by.id] || (acc[d.by.id] = {id: d.by.id, name: d.by.name, role: d.by.role, n: 0, ok: 0}); a.n++; if (BAD(d.t.role)) a.ok++; }));
      const AC = Object.values(acc).sort((a, b) => b.ok - a.ok || b.ok / b.n - a.ok / a.n).slice(0, 5), best = AC[0] && AC[0].ok ? AC[0].id : null;
      const accH = AC.length ? `<div class="eft"><b>صوت المدينة · من أصاب في اتّهامه؟</b></div>${AC.map(a => `<div class="efw"><img src="${img(a.role)}" alt=""><span><b>${esc(a.id === S.me.id ? "أنت" : a.name)}</b> أصاب ${a.ok} من ${a.n}</span><em class="${a.ok ? "y" : "n"}">${a.id === best ? "عين المدينة" : a.ok ? "أصاب" : "لم يُصب"}</em></div>`).join("")}` : "";
      fin.innerHTML = `<h3>${good ? "انتصر الصالحون" : "انتصر الصعاليك"}</h3>${team(true, ps.filter(p => !BAD(p.role)))}${team(false, ps.filter(p => BAD(p.role)))}${accH}
        ${W2.length ? `<div class="eft"><b>الوصايا</b></div>${W2.map(w => `<div class="efw"><img src="${img(w.t?.role)}" alt=""><span><b>${esc(w.id === S.me.id ? "أنت" : w.name)}</b> وصّى بـ${esc(w.t?.name || "")}</span><em class="${w.ok ? "y" : "n"}">${w.ok ? "صدقت" : "لم تصدق"}</em></div>`).join("")}` : ""}
        <div class="efb">${S.me.host ? `<button class="sbtn rd" id="eNew">لعبة جديدة</button>` : ""}<button class="sbtn ln" id="eStats">النتائج</button></div>${S.me.host ? "" : `<p class="snote">المضيف يبدأ لعبة جديدة</p>`}`;
      V.C.appendChild(fin); requestAnimationFrame(() => fin.classList.add("in")); flip(.4);
      const nw2 = await new Promise(r => { q("eStats").onclick = () => r(0); const b = q("eNew"); if (b) b.onclick = () => r(1); });
      mark(endKey()); el.classList.remove("redm"); closeC(); if (nw2) act("start");
    },
  };

  /* ---------- الاحتراق: النار تبدأ من زاوية الكرت وتأكلها ---------- */
  const GW = 150, GH = 210;
  function burn(canvas, face, ms){ return new Promise(done => {
    const R = (x, y, s) => { const v = Math.sin(x * 12.99 + y * 78.23 + s * 37.7) * 43758.55; return v - Math.floor(v); };
    const vn = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf); return (R(xi, yi, s) * (1 - u) + R(xi + 1, yi, s) * u) * (1 - w) + (R(xi, yi + 1, s) * (1 - u) + R(xi + 1, yi + 1, s) * u) * w; };
    const seed = Math.random() * 100, ox = Math.random() < .5 ? 0 : 1, f = new Float32Array(GW * GH);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const nx = x / GW, ny = y / GH, d = Math.hypot(nx - ox, (ny - 1) * 1.15) / 1.5, n = vn(nx * 5, ny * 7, seed) * .55 + vn(nx * 11, ny * 15, seed + 9) * .3 + vn(nx * 23, ny * 31, seed + 3) * .15; f[y * GW + x] = d * .78 + n * .32; }
    const ctx2 = canvas.getContext("2d"), W = canvas.width, H = canvas.height, mk = () => { const c = document.createElement("canvas"); c.width = GW; c.height = GH; return c; };
    const cut = mk(), chr = mk(), glo = mk(), cx = cut.getContext("2d"), hx = chr.getContext("2d"), gx = glo.getContext("2d");
    const ci = cx.createImageData(GW, GH), hi = hx.createImageData(GW, GH), gi = gx.createImageData(GW, GH);
    const r = canvas.getBoundingClientRect(), D = fx.D(), t0 = performance.now(); let lastE = 0;
    function frame(now){
      const k = Math.min(1, (now - t0) / ms), T = -.08 + k * 1.45, edge = [];
      for (let i = 0; i < GW * GH; i++) { const e = f[i] - T, o = i * 4;
        ci.data[o + 3] = e < 0 ? 255 : 0;
        const ch = e >= 0 && e < .2 ? Math.pow(1 - e / .2, 1.3) : 0; hi.data[o] = 38; hi.data[o + 1] = 16; hi.data[o + 2] = 6; hi.data[o + 3] = ch * 250;
        const gl = e >= -.006 && e < .06 ? 1 - (e + .006) / .066 : 0;
        gi.data[o] = 255; gi.data[o + 1] = gl > 0 ? 50 + gl * 200 | 0 : 0; gi.data[o + 2] = gl > .75 ? (gl - .75) * 560 | 0 : 0; gi.data[o + 3] = Math.pow(Math.max(0, gl), 1.4) * 255;
        if (gl > .7 && Math.random() < .012) edge.push(i); }
      cx.putImageData(ci, 0, 0); hx.putImageData(hi, 0, 0); gx.putImageData(gi, 0, 0);
      ctx2.imageSmoothingEnabled = true; ctx2.imageSmoothingQuality = "high";
      ctx2.globalCompositeOperation = "source-over"; ctx2.clearRect(0, 0, W, H); ctx2.drawImage(face, 0, 0, W, H);
      ctx2.globalCompositeOperation = "source-atop"; ctx2.drawImage(chr, 0, 0, W, H);
      ctx2.globalCompositeOperation = "destination-out"; ctx2.drawImage(cut, 0, 0, W, H);
      ctx2.globalCompositeOperation = "lighter"; ctx2.drawImage(glo, 0, 0, W, H); ctx2.drawImage(glo, 0, 0, W, H);
      ctx2.globalCompositeOperation = "source-over";
      if (now - lastE > 40) { lastE = now; const a = [];
        for (const i of edge.slice(0, 9)) { const x = (r.left + (i % GW) / GW * r.width) * D, y = (r.top + Math.floor(i / GW) / GH * r.height) * D;
          a.push({x, y, vx: (Math.random() - .5) * 1.4 * D, vy: -(1 + Math.random() * 2.6) * D, g: -.015, l: 1, d: .012 + Math.random() * .012, r: (.8 + Math.random() * 1.6) * D, fire: 1});
          if (Math.random() < .3) a.push({x, y, vx: (Math.random() - .5) * .6 * D, vy: -(.6 + Math.random()) * D, g: -.004, l: 1, d: .008, r: (5 + Math.random() * 7) * D, smoke: 1});
          if (Math.random() < .18) a.push({x, y, vx: (Math.random() - .5) * .8 * D, vy: .4 * D, g: .03, l: 1, d: .006, r: (1.2 + Math.random() * 1.8) * D, ash: 1}); }
        fx.add(a); }
      if (k < 1) requestAnimationFrame(frame); else { ctx2.clearRect(0, 0, W, H); done(); }
    }
    requestAnimationFrame(frame);
  }); }

  /* ---------- سجلّ المدينة: ما حدث في كل ليلة (المعلومات العلنية فقط) ---------- */
  const jKey = () => "sj:" + S.code + ":" + S.pub.game;
  function jLoad(){ try { return JSON.parse(localStorage.getItem(jKey()) || "{}"); } catch { return {}; } }
  function jSave(n){ const hs = (S.pub.hist || []).filter(h => h.kind === "night"); if (!n || !hs.length) return; const j = jLoad(), d = hs[hs.length - 1].day; if (j[d]) return;
    j[d] = {victim: n.victim || null, saved: !!n.saved, muted: n.muted || null, check: n.check || null, nokill: !!n.nokill, doubted: n.doubted || []}; try { localStorage.setItem(jKey(), JSON.stringify(j)); } catch {} }
  function nights(){ const j = jLoad(), out = {};
    (S.pub.hist || []).filter(h => h.kind === "night").forEach(h => out[h.day] = {victim: h.victim ? {name: h.victim, role: h.role} : null, saved: !h.victim, muted: undefined});
    Object.keys(j).forEach(d => out[d] = j[d]);
    return Object.keys(out).map(Number).sort((a, b) => b - a).map(d => ({d, ...out[d]})); }
  const jSeenKey = () => "sjs:" + S.code + ":" + S.pub.game;
  const jSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(jSeenKey()) || "[]")); } catch { return new Set(); } };
  // أحداث المدينة (خروج، مغادرة، كشف شيخ الصالحين): إشعار على «المدينة» وتنبيه قصير على الشاشة
  const evKey = () => "sje:" + S.code + ":" + S.pub.game;
  const evList = () => [...(S.pub.hist || []).filter(h => ["out", "left", "kicked"].includes(h.kind)).map((h, i) => `${h.kind}:${h.name}:${i}`), ...(S.pub.shsalShown ? ["sh:" + S.pub.shsalShown] : []), ...(S.wills || []).filter(w => w.id !== S.me.id).map(w => `w:${w.id}:${w.open ? 1 : 0}`)];
  const evSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(evKey()) || "[]")); } catch { return new Set(); } };
  function evMarkSeen(){ try { localStorage.setItem(evKey(), JSON.stringify(evList())); } catch {} }
  function badge(){ if (!S || !S.me || !S.me.role || S.phase === "end" || S.phase === "lobby") return 0; const sn = jSeen(), es = evSeen(); return nights().filter(n => !sn.has(n.d)).length + evList().filter(e => !es.has(e)).length; }
  let toastK = "";
  function toastEvents(){ if (!S || !S.pub) return; const hs = (S.pub.hist || []).filter(h => h.kind === "left" || h.kind === "kicked"), last = hs[hs.length - 1], k = last ? S.code + S.pub.game + hs.length : "";
    if (!last || k === toastK) { if (!toastK) toastK = k; return; } toastK = k; leaveBar(last); }
  function leaveBar(h){ const d = document.createElement("div"); d.className = "sleave"; d.innerHTML = `<img src="${img(h.role)}" alt=""><div><b>${esc(h.kind === "kicked" ? `أُخرج ${h.name} من اللعبة` : `غادر ${h.name} اللعبة`)}</b><span>انكشف كرته: ${ROLE_NAME[h.role] || ""}</span></div>`;
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add("in")); flip(.3); buzz(10); setTimeout(() => d.classList.remove("in"), 4000); setTimeout(() => d.remove(), 4500); }
  function toast(t){ const d = document.createElement("div"); d.className = "stoast"; d.textContent = t; document.body.appendChild(d); flip(.3); buzz(10); setTimeout(() => d.classList.add("bye"), 3600); setTimeout(() => d.remove(), 4100); }
  const JF = {}; // وجه كل كرت في السجل: 0 مغلق، 1 الاغتيال، 2 التسكيت
  const ORD = ["", "الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة", "التاسعة", "العاشرة"];
  function jFace(n, f){
    if (f === 2) { const m = n.muted; return `<div class="jf mu"><img class="ji" src="/img/fx/mute.svg" alt=""><small>أسكت الصعاليك</small><b>${m === undefined ? "—" : m ? esc(m.id === S.me.id ? "أنت" : m.name) : "لا أحد"}</b><span>${m ? "لا يتكلم ولا يبرّر · يصوّت فقط" : m === undefined ? "لم يُسجَّل على هذا الهاتف" : "لم يُسكَت أحد هذه الليلة"}</span></div>`; }
    if (f === 3) { const c = n.check; return `<div class="jf"><img class="jimg${c && !c.ok ? " dead" : ""}" src="${img("assas")}" alt=""><div class="jcap"><small>العسّاس</small><b>${c === undefined ? "—" : c ? (c.ok ? "سأل وأصاب" : "سأل وأخطأ") : "لم يسأل"}</b><span>${c ? (c.ok ? "عرف صعلوكاً" : "لم يجد صعلوكاً") : ""}</span></div></div>`; }
    if (n.victim) return `<div class="jf"><img class="jimg dead" src="${img(n.victim.role)}" alt=""><div class="jcap"><small>اغتال الصعاليك</small><b>${esc(n.victim.id === S.me.id ? "أنت" : n.victim.name)}</b><span>${ROLE_NAME[n.victim.role] || ""}</span></div></div>`;
    if (n.nokill) return `<div class="jf"><img class="jimg" src="${BACK}" alt=""><div class="jcap"><small>الليلة الأولى</small><b>بلا اغتيال</b></div></div>`;
    return `<div class="jf"><img class="jimg" src="${img("asi")}" alt=""><div class="jcap"><small>لم يمت أحد</small><b>حمى الآسي بنجاح</b></div></div>`;
  }
  // نتيجة خاصة بصاحب القدرة: العسّاس والآسي، يراها وحده في «المدينة»
  function privCard(){
    const m = S.me, n = S.pub.news, ph = S.phase; if (ph === "night" || ph === "lobby") return "";
    const card = o => `<div class="pv ${o.c}"><small>لك وحدك · ${o.who}</small><b class="pvt">${o.title}</b><span class="pvs">${o.sub}</span><div class="pvc"><img class="art" src="${o.art}" alt="">${o.rib ? `<i class="rib ${o.rc}">${o.rib}</i>` : ""}<i class="pvb"><img src="${o.ic}" alt=""></i></div><b class="pvn">${o.name}</b>${o.foot || ""}</div>`;
    if (m.role === "assas") { const L = (m.log || []).filter(l => l.ans); const l = L[L.length - 1]; if (!l) return ""; const hit = l.ans === "صعلوك";
      return card({c: hit ? "gold" : "grey", who: "العسّاس", title: hit ? "أصبت!" : "لم تجد صعلوكاً", sub: `سألت عن ${esc(l.name)} الليلة ${ORD[l.day] || l.day}`, art: hit ? img("saal") : BACK, rib: hit ? "صعلوك" : "الجواب: صالح", rc: hit ? "r" : "n", ic: "/img/fx/lantern.svg", name: esc(l.name),
        foot: `<div class="pvh">${L.map(x => `<span class="${x.ans === "صعلوك" ? "hit" : ""}">${esc(x.name)} · ${x.ans === "صعلوك" ? "صعلوك" : "صالح"}</span>`).join("")}</div>`}); }
    if (m.role === "asi" && n && !n.nokill && m.lastSave) { const sv = S.players.find(p => p.id === m.lastSave), svn = sv ? (sv.id === m.id ? "نفسك" : esc(sv.name)) : "";
      if (n.saved) return card({c: "green", who: "الآسي", title: `أنقذت ${svn}!`, sub: "اختاره الصعاليك الليلة، وحميته أنت", art: img("cit"), rib: "نجا", rc: "g", ic: "/img/fx/shield.svg", name: svn, foot: `<p class="pvf">لم يمت أحد الليلة بفضلك</p>`});
      if (n.victim) return card({c: "grey blood", who: "الآسي", title: "لم تنجح الحماية الليلة", sub: `حميت ${svn}، والصعاليك اختاروا ${esc(n.victim.name)}`, art: img(n.victim.role), rib: "اغتيل", rc: "r", ic: "/img/fx/shield.svg", name: esc(n.victim.name), foot: `<p class="pvf">${ROLE_NAME[n.victim.role] || ""} · غداً تحمي غيره</p>`}); }
    return "";
  }
  function journalHTML(){
    if (!S || !S.me || !S.me.role || S.phase === "lobby") return "";
    const ns = nights(), sn = jSeen(), ph = S.phase, al = S.players.filter(p => p.alive);
    const mu = (S.pub.muted || [])[0], muP = (ph === "day" || ph === "out") && mu && S.players.find(p => p.id === mu && p.alive);
    const sh = S.pub.shsalShown && S.players.find(p => p.id === S.pub.shsalShown && p.alive);
    const outs = (S.pub.hist || []).filter(h => h.kind === "out" || h.kind === "left" || h.kind === "kicked");
    evMarkSeen();
    const now = {cards: "ليلة التعارف", day: intro() ? "النهار الأول · لا تصويت" : "النهار " + S.pub.day, out: "النهار " + S.pub.day, night: "الليل · المدينة نائمة", dawn: "الصباح", end: "انتهت اللعبة"}[ph] || "";
    let h = privCard();
    try { localStorage.setItem(jSeenKey(), JSON.stringify(ns.map(n => n.d))); } catch {}
    if (false) h += `<div class="jttl">سجلّ الليالي</div>`;
    if (!ns.length) h += `<div class="jttl">ما جرى</div><div class="jempty">لم تمرّ ليلة بعد. بعد كل ليلة يظهر هنا ما حدث فيها.</div>`;
    else if (false) h += `<div class="jrow">${ns.map(n => { const f = JF[n.d] ?? (sn.has(n.d) ? 1 : 0); JF[n.d] = f;
      return `<div class="jc${f ? " open" : ""}" data-jn="${n.d}"><div class="jg"></div><div class="jg"></div><div class="jin">${f ? jFace(n, f) : `<div class="jf back"><img class="jimg" src="${BACK}" alt=""><i class="jnew">جديد</i></div>`}</div><div class="jlb"><b>الليلة ${ORD[n.d] || n.d}</b><span>${f ? `<i class="${f === 1 ? "on" : ""}"></i><i class="${f === 2 ? "on" : ""}"></i><i class="${f === 3 ? "on" : ""}"></i>` : "المس الكرت لتكشفه"}</span></div></div>`; }).join("")}</div>`;
    // ما جرى: كروت لكل ليلة ولكل نهار، الأحدث أولاً
    const me = x => esc(x.id === S.me.id ? "أنت" : x.name), mini = (o) => `<div class="jm${o.dk ? " dk" : ""}${o.dead ? " dead" : ""}">${o.art ? `<img class="art" src="${o.art}" alt="">` : o.q ? `<b class="q">؟</b>` : `<img class="ic" src="${o.ic}" alt="">`}${o.ok ? `<i class="ok">✓</i>` : ""}${o.rib ? `<i class="rb">${o.rib}</i>` : ""}<div class="cap"><small>${o.k}</small><b>${o.t}</b>${o.s ? `<span>${o.s}</span>` : ""}</div></div>`;
    const ev = [];
    ns.forEach(n => { const open = true, C = [];
      if (open) {
        if (n.nokill) C.push(mini({art: BACK, k: "الليلة الأولى", t: "بلا اغتيال", s: "الصعلوك يُسكت فقط"}));
        else if (n.victim) C.push(mini({art: img(n.victim.role), dead: 1, k: "اغتيل", t: me(n.victim), s: ROLE_NAME[n.victim.role] || ""}));
        else if (n.saved) C.push(mini({art: img("asi"), ok: 1, k: "الآسي", t: "حمى بنجاح", s: "لم يمت أحد"}));
        if (n.muted) C.push(mini({dk: 1, ic: "/img/fx/mute.svg", k: "أُسكت", t: me(n.muted), s: "يصوّت فقط يومها"}));
        if (n.check) C.push(mini({art: img("assas"), ok: n.check.ok, k: "العسّاس", t: n.check.ok ? "سأل وأصاب" : "سأل وأخطأ", s: n.check.ok ? "عرف صعلوكاً" : "لم يجد صعلوكاً"}));
        (n.doubted || []).forEach(x => C.push(mini({dk: 1, q: 1, k: "صوت المدينة", t: me(x), s: x.n ? votesAr(x.n) : "اتّهمه أهل المدينة"})));
      }
      ev.push({o: n.d * 2 + 1, t: "الليلة " + (ORD[n.d] || n.d), C, open}); });
    const WL = S.wills || [], wby = o => BAD(o.role) ? WL.filter(w => w.open && w.t && w.t.name === o.name).map(w => w.id === S.me.id ? "أنت" : w.name) : [];
    outs.forEach(o => { const b = wby(o); ev.push({o: (o.day || 0) * 2 + (o.kind === "out" ? 0 : .5), t: o.kind === "out" ? "النهار " + o.day : "غادر اللعبة", C: [mini({art: img(o.role), dead: 1, rib: o.kind === "out" ? "أخرجته المدينة" : o.kind === "kicked" ? "أُخرج" : "غادر", k: ROLE_NAME[o.role] || "", t: esc(o.name), s: b.length ? "في وصية: " + esc(b.join("، ")) : ""})], open: 1}); });
    if (ev.length) h += `<div class="jttl">ما جرى</div>` + ev.sort((a, b) => b.o - a.o).map(e => `<div class="jsec"><b>${e.t}</b>${e.open ? `<div class="jgrid">${e.C.join("")}</div>` : `<p class="jhint">المس كرت ${e.t} في الأعلى لتكشف ما جرى</p>`}</div>`).join("");
    // الوصايا: مختومة حتى ينكشف المذكور أو تنتهي اللعبة
    if (WL.length) h += `<div class="jttl">الوصايا</div><div class="jgrid jwl">${WL.map(w => { const mine = w.id === S.me.id, tn = w.t ? (w.t.id === S.me.id ? "بك" : "بـ" + esc(w.t.name)) : "";
      return `<div class="wl${w.open ? (w.ok ? " ok" : " no") : ""}">${w.open && w.t ? `<div class="wlc"><img src="${img(w.t.role)}" alt=""><i class="${w.ok ? "y" : "n"}">${w.ok ? "صدقت" : "لم تصدق"}</i></div>` : envH("sealed shut")}<small>${mine ? "وصيتك" : "وصية " + esc(w.name)}</small><b>${w.open ? (w.t ? "وصّى " + tn : "فُتحت") : "مختومة"}</b><span>${w.open ? (w.t ? ROLE_NAME[w.t.role] || "" : "") : "تُفتح حين ينكشف من ذكره"}</span></div>`; }).join("")}</div>`;
    return h;
  }
  let jScroll = null;
  function voAsk(id){ const p = S.players.find(x => x.id === id); if (!p) return;
    const d = document.createElement("div"); d.className = "sask jask";
    d.innerHTML = `<b>${esc(p.name)} خرج بالتصويت؟</b><p>ستنكشف كرته للجميع، ويخرج من اللعبة.</p><div class="row"><button class="sbtn rd" data-y>نعم، ${esc(p.name)} خرج</button><button class="sbtn ln" data-n>رجوع</button></div>`;
    document.body.appendChild(d); d.querySelector("[data-n]").onclick = () => d.remove();
    d.querySelector("[data-y]").onclick = () => { d.remove(); tab = 0; act("voteout", {id}); }; }
  function wireJournal(){
    const row = document.querySelector(".jrow"); if (row) { if (jScroll !== null) row.scrollLeft = jScroll; row.onscroll = () => { jScroll = row.scrollLeft; }; }
    document.querySelectorAll("[data-vo]").forEach(b => b.onclick = e => { e.stopPropagation(); voAsk(b.dataset.vo); });
    document.querySelectorAll("[data-jn]").forEach(c => c.onclick = async () => {
      if (c.dataset.busy) return; const d = +c.dataset.jn, n = nights().find(x => x.d === d); if (!n) return;
      c.dataset.busy = 1; try { unlockAudio(); load(); } catch {}
      const inn = c.querySelector(".jin"), first = !JF[d];
      if (first) { // خلط الكروت قبل الكشف
        c.classList.add("shuf"); for (let i = 0; i < 4; i++) { flip(.3, 1.2 + i * .08); buzz(6); await wait(190); } c.classList.remove("shuf");
        const sn = jSeen(); sn.add(d); try { localStorage.setItem(jSeenKey(), JSON.stringify([...sn])); } catch {}
      }
      const f = first ? 1 : JF[d] % 3 + 1; JF[d] = f;
      inn.classList.add("turn"); flip(.45); await wait(230);
      inn.innerHTML = jFace(n, f); c.classList.add("open");
      c.querySelector(".jlb span").innerHTML = `<i class="${f === 1 ? "on" : ""}"></i><i class="${f === 2 ? "on" : ""}"></i><i class="${f === 3 ? "on" : ""}"></i>`;
      inn.classList.remove("turn"); if (first || f === 2) stamp();
      await wait(260); delete c.dataset.busy;
      if (first) document.querySelectorAll(".gnav .nb").forEach(b => { if (!badge()) b.remove(); });
    });
  }

  const canVO = () => !!S && S.phase === "day" && !intro() && !!S.me.leader;
  window.Stage = {handles, sync, hide, busy: () => running, journalHTML, wireJournal, badge, canVO, voAsk: id => voAsk(id), rulesHTML: () => rulesHTML(true), wireRules};
})();
