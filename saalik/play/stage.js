/* صعاليك · مسرح اللعبة
   كل ما يحدث داخل اللعبة يُرسم هنا: كرتك، اختيار الليل، الصباح، الخروج، كشف شيخ الصالحين، والنهاية.
   الصفحة الأساسية (index.html) تبقى للبداية وغرفة الانتظار والحسابات والإحصائيات. */
(() => {
  const q = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const BACK = "/img/c-back.webp?v=2";
  const img = r => (IMG[r]) || BACK;
  const ROLE_LINE = {saal: ["صعلوك", 1], shsaal: ["شيخ الصعاليك", 1], cit: ["بريء · مواطن صالح", 0], asi: ["بريء · الآسي", 0], assas: ["بريء · العسّاس", 0], shsal: ["بريء · شيخ الصالحين", 0]};
  const ROLE_NAME = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", asi: "الآسي", assas: "العسّاس", shsal: "شيخ الصالحين"};
  const PHASES = ["cards", "day", "night", "out", "dawn"];
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nm = id => id === S.me.id ? "أنت" : (S.players.find(p => p.id === id)?.name || "");
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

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
    el.innerHTML = `<img class="sbg n" src="/img/bg/night.webp" alt=""><img class="sbg d" src="/img/bg/sunrise.webp" alt=""><video id="stgV" muted playsinline preload="auto"></video><div class="sshade"></div>
      <div class="shud" id="stgH"><b></b><span></span></div>
      <div class="schip" id="stgChip"><img src="${img("shsal")}" alt=""><span></span><em dir="ltr">×٢</em></div>
      <div class="smy" id="stgMy"><div class="sup"><i></i>اسحب الكرت إلى الأعلى لتكشف نفسك</div><div class="c" id="stgMyC"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img id="stgMyF" src="${BACK}" alt=""></div></div><div class="sinfo" id="stgInfo"></div><div class="sfan" id="stgFan"></div></div>
      <div class="shint" id="stgHint"></div>
      <div id="stgN"></div>
      <div class="sact" id="stgA"></div>
      <div id="stgC"><canvas></canvas></div>`;
    document.body.appendChild(el);
    V.my = q("stgMy"); V.myC = q("stgMyC"); V.face = q("stgMyF"); V.info = q("stgInfo"); V.fan = q("stgFan"); V.hud = q("stgH"); V.hint = q("stgHint");
    V.N = q("stgN"); V.A = q("stgA"); V.C = q("stgC"); V.vid = q("stgV"); V.chip = q("stgChip");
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
    return PHASES.includes(S.phase) && !!S.me.role;
  }
  function hide(){ if (el) el.classList.remove("on"); document.body.classList.remove("stg"); }

  let lastPh = null, lastGame = null, queue = [], running = false;
  function enqueue(kind, key, data){ if (key && seen.has(key)) return; if (key) mark(key); queue.push({kind, data}); }
  function sync(){
    if (!handles()) { hide(); if (S && S.phase !== lastPh) { lastPh = S.phase; lastGame = S.pub?.game; } return; }
    build(); load(); el.classList.add("on"); document.body.classList.add("stg");
    const ph = S.phase, g = S.pub.game, d = S.pub.day, pub = S.pub;
    if (lastGame !== null && lastGame !== g) { lastPh = null; resetNight(); }
    const was = lastPh;
    if (was === "cards" && ph === "day") enqueue("video", null, "sunrise");
    if ((was === "day" || was === "out") && ph === "night") enqueue("video", null, "nightfall");
    if (pub.out && (ph === "out" || (ph === "end" && was === "day"))) enqueue("out", `out${S.code}:${g}:${pub.out.id}`, pub.out);
    if (pub.news && (ph === "dawn" || (ph === "end" && was === "night"))) enqueue("dawn", `dn${S.code}:${g}:${d}`, pub.news);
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
    el.classList.toggle("day", ph === "day" || ph === "dawn" || ph === "out" || ph === "end");
    V.C.classList.remove("on");
    const sh = S.pub.shsalShown && S.players.find(p => p.id === S.pub.shsalShown && p.alive);
    V.chip.classList.toggle("in", !!sh && ph !== "night");
    if (sh) V.chip.querySelector("span").textContent = "شيخ الصالحين: " + nm(sh.id);
    V.face.src = img(m.role); V.my.classList.toggle("dead", !m.alive);
    let A = "", hint = "";
    if (ph === "cards") {
      const ready = S.players.find(p => p.id === m.id)?.ready, waitN = S.players.filter(p => !p.ready).length;
      setHud("ليلة التعارف", ready ? (waitN ? `ننتظر ${waitN === 1 ? "لاعباً واحداً" : waitN === 2 ? "لاعبَين" : waitN + " لاعبين"} يرون كروتهم` : "") : "");
      hint = ready ? "" : `<img src="/img/tap.svg" alt="" style="filter:invert(1)">اضغط على كرتك مطوّلاً لتراها، وغطِّ الشاشة عن جيرانك`;
      showNight(false); V.my.classList.remove("hide");
    } else if (ph === "night") {
      setHud(""); showNight(m.alive); V.my.classList.toggle("hide", m.alive);
      if (!m.alive) setHud("المدينة نائمة", "خرجت من اللعبة · تابع بصمت");
      const T = m.task, done = !!m.night?.t;
      if (m.alive && !host) A = done ? `<div class="sdone">${T === "doubt" ? "سجّلنا شكّك" : T === "check" ? "عرفت الجواب" : "سجّلنا اختيارك"}<small>ضع هاتفك وانتظر حتى يوقظ المضيف المدينة</small></div>`
        : T === "doubt" ? `<div class="snote">اختيارك اختياري، ولا يراه أحد غيرك</div>` : "";
      if (host && m.alive) A = (done ? "" : T === "doubt" ? `<div class="snote">اختيارك اختياري، ولا يراه أحد غيرك</div>` : "") + `<button class="sbtn red" id="sWake" ${S.pub.allDone ? "" : "disabled"}><img src="/img/fx/lantern.svg" alt="" style="width:24px;filter:invert(1)">أيقِظ المدينة</button><div class="snote">${S.pub.allDone ? "انتهى أصحاب الأدوار. أيقِظ المدينة متى شئت" : "تنتظر الصعاليك والآسي والعسّاس"}</div>`;
      else if (host) A = `<div class="snote">خرجت من اللعبة · تستيقظ المدينة وحدها حين ينتهي أصحاب الأدوار</div>`;
    } else {
      showNight(false); V.my.classList.remove("hide");
      if (ph === "day") {
        setHud(`النهار ${S.pub.day || 1}`, `في المدينة ${al.length} من ${S.players.length}`);
        if (m.alive) { A = `<button class="sbtn ln" id="sOut">خرجتُ بالتصويت</button>`; hint = "تناقشوا وصوّتوا · من نال أكثر الأصوات يبرّر، ثم يُعاد التصويت"; }
        else hint = "خرجت من اللعبة · تابع بصمت ولا تكشف شيئاً";
        if (host) A = `<button class="sbtn iv" id="sSleep">حلّ الليل</button>` + A;
      } else if (ph === "out") { setHud("قالت المدينة كلمتها", host ? "حلّ الليل متى انتهيتم" : "ينتظر المضيف ليحلّ الليل"); const o = S.pub.out; hint = !m.alive && (!o || o.id !== m.id) ? "خرجت من اللعبة · تابع بصمت ولا تكشف شيئاً" : o ? (o.id === m.id ? "أخرجتك المدينة · تابع بصمت" : `أخرجت المدينة: <b>${esc(o.name)}</b> · ${ROLE_NAME[o.role] || ""}`) : ""; if (host) A = `<button class="sbtn iv" id="sSleep">حلّ الليل</button>`; }
      else if (ph === "dawn") setHud("تكلّموا الآن", "يبدأ النهار بعد لحظات");
      else if (ph === "end") setHud("انتهت اللعبة");
    }
    V.hint.innerHTML = hint;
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
  function wireActs(){
    const o = q("sOut"), s = q("sSleep"), w = q("sWake");
    if (o) o.onclick = () => ask("هل أخرجتك المدينة؟", "اضغط «نعم» فقط إذا نلت أكثر الأصوات بعد التبرير وإعادة التصويت. ستنكشف كرتك للجميع وتخرج من اللعبة.", "نعم، أخرجتني", () => act("votedout"));
    if (s) s.onclick = () => S.phase === "out" ? act("sleep") : ask("يحلّ الليل دون أن يخرج أحد؟", "إذا أخرجت المدينة أحداً فليضغط «خرجتُ بالتصويت» على هاتفه أولاً، لتنكشف كرته.", "نعم، حلّ الليل", () => act("sleep"));
    if (w) w.onclick = () => { if (S.pub.allDone) act("wake"); };
  }

  /* ---------- كرتي: ضغط مطوّل لأراها، ضغطتان لأرى رفاقي، وسحب للأعلى لكشف شيخ الصالحين ---------- */
  let peeking = false, holdT = 0, y0 = 0, dy = 0, lastDown = 0, fanOn = false;
  const canUp = () => S.me.role === "shsal" && S.me.alive && S.phase === "day" && !S.pub.shsalShown;
  function cardInfo(){
    const m = S.me, L = [], team = m.team || [];
    if (BAD(m.role) && team.length) {
      L.push(`<span class="ln">${team.length > 1 ? "رفاقك" : "رفيقك"}: <b>${team.map(t => esc(t.name) + (t.alive ? "" : " (خرج)")).join("، ")}</b></span>`);
      if (team.some(t => t.alive)) L.push(`<span class="ln">اضغط مرتين لترى ${team.length > 1 ? "كروتهم" : "كرته"}</span>`);
    }
    if (m.role === "assas") (m.log || []).slice(-3).reverse().forEach(l => L.push(`<span class="ln">${esc(l.name)}: <b class="${l.ans === "صعلوك" ? "r" : "g"}">${l.ans}</b></span>`));
    if (m.role === "asi" && m.lastSave && S.phase !== "cards") L.push(`<span class="ln">آخر من حميت: <b>${esc(nm(m.lastSave))}</b></span>`);
    const h = L.join(""); if (V.info.dataset.h !== h) { V.info.dataset.h = h; V.info.innerHTML = h; }
    V.my.classList.toggle("canup", canUp());
  }
  function place(){ V.my.style.transform = `translate(-50%,-50%) translateY(${dy}px)`; }
  function peekOn(){ peeking = true; V.myC.classList.add("up"); V.my.classList.add("peek"); flip(.45); buzz(8); }
  function peekOff(){
    if (!peeking) return; peeking = false; V.my.classList.remove("peek");
    if (canUp() && dy < -110) {
      V.my.style.transition = "transform .35s"; dy = -Math.min(innerHeight * .12, 140); place();
      ask("تكشف نفسك أمام الجميع؟", "سيعرف الكل أنك شيخ الصالحين، ويصير صوتك بصوتين. والصعاليك سيعرفونك أيضاً.", "نعم، اكشفني", () => { reset(); act("reveal_shsal"); })
        .querySelector("[data-n]").addEventListener("click", reset);
      return;
    }
    reset();
    if (S.phase === "cards" && !S.players.find(p => p.id === S.me.id)?.ready) act("ready", {}, s => { const p = s.players.find(x => x.id === s.me.id); if (p) p.ready = true; });
    function reset(){ V.myC.classList.remove("up"); flip(.3); V.my.style.transition = "transform .4s cubic-bezier(.3,1.3,.5,1),opacity .4s"; dy = 0; place(); setTimeout(() => V.my.style.transition = "", 420); }
  }
  function wireCard(){
    const c = V.my;
    c.addEventListener("contextmenu", e => e.preventDefault());
    c.addEventListener("pointerdown", e => {
      if (running || fanOn) return; try { unlockAudio(); } catch {}
      const now = performance.now(), dbl = now - lastDown < 320; lastDown = now;
      if (dbl && BAD(S.me.role) && (S.me.team || []).some(t => t.alive)) { clearTimeout(holdT); return showFan(); }
      try { c.setPointerCapture(e.pointerId); } catch {}
      y0 = e.clientY; dy = 0; c.style.transition = "none";
      holdT = setTimeout(peekOn, 220);
    });
    c.addEventListener("pointermove", e => { if (!peeking || !canUp()) return; dy = Math.min(0, e.clientY - y0) * .85; place(); });
    const up = () => { clearTimeout(holdT); peekOff(); };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  }
  // رفاق الصعلوك: كرتك وكروتهم في مروحة، كل كرت تنقلب وفوقها الاسم، ثم ترجع بعد 5 ثوانٍ
  async function showFan(){
    const mates = (S.me.team || []).filter(t => t.alive), all = [{name: "أنت", role: S.me.role}, ...mates], n = all.length;
    fanOn = true; V.my.classList.add("fanned"); flip(.4); buzz(15);
    V.fan.innerHTML = all.map((p, i) => `<div class="fc"><div class="nm">${esc(p.name)}</div><div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${img(p.role)}" alt=""></div></div></div>`).join("");
    const fcs = [...V.fan.children], spread = Math.min(26, 60 / n), sc = n > 2 ? .78 : .86;
    await wait(30); V.fan.classList.add("on");
    fcs.forEach((f, i) => { const k = i - (n - 1) / 2; f.style.transform = `translate(calc(-50% + ${k * -spread * 3.2}%),calc(-50% + ${Math.abs(k) * 3}%)) rotate(${k * -spread * .35}deg) scale(${sc})`; f.style.zIndex = 10 + i; });
    await wait(80); fcs.forEach((f, i) => setTimeout(() => { f.querySelector(".c").classList.add("up"); flip(.35); }, i * 260));
    await wait(5000 + n * 260);
    fcs.forEach(f => f.querySelector(".c").classList.remove("up")); flip(.3);
    await wait(450); fcs.forEach(f => f.style.transform = "translate(-50%,-50%)"); V.fan.classList.remove("on");
    await wait(350); V.fan.innerHTML = ""; V.my.classList.remove("fanned"); fanOn = false;
  }

  /* ---------- اختيار الليل ---------- */
  let NK = "", N = null; // N: حالة الليل الحالية
  function resetNight(){ NK = ""; N = null; if (V.N) { V.N.innerHTML = ""; V.N.classList.remove("on"); } }
  function showNight(on){ if (!on) { V.N.classList.remove("on"); return; } V.N.classList.add("on"); }
  const TASKFX = {kill: "kill", save: "save", check: "check", doubt: "doubt"};
  function cands(){ const m = S.me, mates = m.task === "kill" ? (m.team || []).map(t => t.id) : []; return S.players.filter(p => p.alive && !mates.includes(p.id) && (p.id !== m.id || m.task === "save")); }
  function updNight(){
    const m = S.me, cs = cands(), key = S.code + ":" + S.pub.game + ":" + S.pub.day + ":" + cs.map(p => p.id).join(",");
    if (key !== NK) { NK = key; buildNight(cs); }
    // اختياري المحفوظ في الخادم، وجواب العسّاس، واختيار رفيقي الصعلوك
    const t = m.night?.t || null;
    if (t && N.chosen !== t && !N.busy) { N.chosen = t; N.staticMark(); }
    if (m.task === "check" && t) { const l = (m.log || []).slice().reverse().find(x => x.id === t || x.name === nm(t)); if (l && N.ans !== l.ans) { N.ans = l.ans; N.staticMark(); } }
    const mates = BAD(m.role) ? (m.team || []).filter(x => x.alive && x.t).map(x => x.t) : [];
    const mk = mates.join(","); if (N.mates !== mk) { N.mates = mk; N.staticMark(); }
  }
  function markHTML(id){
    const m = S.me, task = m.task, chosen = N.chosen === id, mate = (N.mates || "").split(",").includes(id) && !chosen;
    let h = "";
    if (chosen) {
      if (task === "kill") h = `<span class="dk"></span><span class="ln"></span><img src="/img/fx/blade.svg" alt="" style="transform:rotate(-35deg)">`;
      else if (task === "save") h = `<span class="wl"></span>`;
      else if (task === "check") h = N.ans ? `<span class="dk"></span><span class="aw" style="color:${N.ans === "صعلوك" ? "#ff5247" : "#f1ebe0"}">${N.ans === "صعلوك" ? "صعلوك" : "مواطن صالح"}</span>` : `<span class="dk"></span><img src="/img/fx/lantern.svg" alt="" style="width:34%;left:33%">`;
      else h = `<span class="dk"></span><img src="/img/fx/eye.svg" alt="" style="width:38%;left:31%">`;
    }
    if (mate) h += `<span class="mate"><img src="/img/fx/blade.svg" alt=""></span>`;
    return h;
  }
  function buildNight(cs){
    const m = S.me, many = cs.length > 6;
    const T = m.task, solo = !(m.team || []).some(t => t.alive), TT = {kill: [solo ? "مَن تغدر به الليلة؟" : "مَن تغدرون به الليلة؟", solo ? "المس كرتاً ثم المسها مرة أخرى للتأكيد" : "اتفقوا على اسم واحد · ترى اختيار رفيقك"], save: ["مَن تحمي الليلة؟", "احمِ نفسك أو غيرك · لا تكرّر الاسم ليلتين"], check: ["عمّن تسأل الليلة؟", "سؤال واحد · يظهر الجواب على الكرت فوراً"], doubt: ["بمَن تشكّ الليلة؟", "اختياري · يعرف صاحبه وحده في الصباح"]}[T] || ["اختر لاعباً", ""];
    V.N.innerHTML = `<div class="ntop">${TT[0]}${TT[1] ? `<small>${TT[1]}</small>` : ""}</div>` + (many ? `<div class="ngrid"></div><div id="nVeil"></div><div id="nBigN"></div><div id="nBig"><img src="${BACK}" alt=""><span class="fx"></span><span class="frame"><i></i><i></i></span><span class="plq"><span></span><b>اختيارك</b><span></span></span></div><div id="nBigH"><div class="chip"><img src="/img/tap.svg" alt="" style="filter:invert(1)"><span>المس الكرت مرة أخرى للتأكيد</span></div><small>أو المس خارجها للرجوع</small></div>`
      : `<div class="nname"></div><div class="ndeck"></div><div class="ndots"></div><div class="nconf"><img src="/img/tap.svg" alt="" style="filter:invert(1)">المس مرة أخرى للتأكيد</div>`)
      + `<button class="sbtn ln" id="nMine" style="position:absolute;left:14px;top:calc(env(safe-area-inset-top) + 12px);height:36px;padding:0 14px;font-size:13px;z-index:7">كرتي</button>`;
    N = {cs, chosen: m.night?.t || null, ans: null, mates: "", busy: false};
    many ? gridNight(cs) : deckNight(cs);
    // «كرتي» في الليل: اضغط مطوّلاً لتظهر كرتك فوق الاختيار
    const b = q("nMine"); let t;
    b.onpointerdown = () => { V.my.classList.remove("hide"); V.my.style.zIndex = 9; t = setTimeout(peekOn, 120); };
    const off = () => { clearTimeout(t); if (peeking) { peeking = false; V.my.classList.remove("peek"); V.myC.classList.remove("up"); flip(.3); } setTimeout(() => { if (S.phase === "night" && S.me.alive) V.my.classList.add("hide"); V.my.style.zIndex = ""; }, 380); };
    b.onpointerup = off; b.onpointercancel = off; b.onpointerleave = off;
  }
  async function confirmPick(id, host){
    const m = S.me, task = m.task;
    if (task === "check" && m.night?.t) return note(host, "سألت الليلة. الجواب على الكرت");
    if (task === "save" && id === m.lastSave) { host.classList.add("shake"); buzz([40, 30, 40]); setTimeout(() => host.classList.remove("shake"), 400); return note(host, "حميته في الليلة الماضية، اختر غيره"); }
    N.busy = true; const prev = N.chosen; N.chosen = id; N.ans = null;
    await roleFx(host.querySelector(".fx") || host.querySelector(".mk"), task, id);
    act("night", {t: id}, s => { s.me.night = {t: id}; });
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
      await wait(180); sl.animate([{opacity: 1, transform: "rotate(-38deg) scaleX(0)"}, {opacity: 1, transform: "rotate(-38deg) scaleX(1)"}, {opacity: .55, transform: "rotate(-38deg) scaleX(1)"}], {duration: 520, fill: "forwards"});
      flip(.5, 1.6); buzz(25); await wait(520);
    } else if (task === "save") {
      fxEl.innerHTML = '<span class="wall"></span>'; const w = fxEl.querySelector(".wall");
      for (let r = 1; r <= 6; r++) { w.style.transition = "clip-path .12s ease-out"; w.style.clipPath = `inset(${100 - r * 100 / 6}% 0 0 0)`; thump(.35); buzz(10); await wait(140); }
      await wait(150);
    } else if (task === "check") {
      fxEl.innerHTML = '<span class="sweep"></span><img class="ic" src="/img/fx/lantern.svg" alt="" style="width:34%;left:33%;top:20%">';
      const ic = fxEl.querySelector(".ic"), sw = fxEl.querySelector(".sweep");
      ic.animate([{opacity: 0, transform: "translateY(-30%) rotate(-12deg)"}, {opacity: 1, transform: "rotate(8deg)"}, {opacity: 1, transform: "rotate(0)"}], {duration: 700, fill: "forwards"});
      sw.animate([{opacity: 1, transform: "translateX(-80%)"}, {opacity: 1, transform: "translateX(80%)"}], {duration: 700, fill: "forwards"}); await wait(700);
    } else {
      fxEl.innerHTML = '<img class="ic" src="/img/fx/eye.svg" alt="" style="width:40%;left:30%;top:22%">';
      fxEl.querySelector(".ic").animate([{opacity: 0, transform: "scale(2) rotate(-20deg)"}, {opacity: 1, transform: "scale(1)"}], {duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)", fill: "forwards"});
      thump(.4); buzz(15); await wait(450);
    }
  }
  // قليلون (حتى 6): رزمة كروت تُسحب، لمسة تحدد ولمسة تؤكد
  function deckNight(cs){
    const deck = V.N.querySelector(".ndeck"), nameEl = V.N.querySelector(".nname"), dots = V.N.querySelector(".ndots"), conf = V.N.querySelector(".nconf");
    nameEl.style.top = innerHeight <= 720 ? `calc(47% - min(50vw,28vh,280px)*.7 - 76px)` : `calc(50% - min(56vw,34vh,280px)*.7 - 84px)`;
    const cards = cs.map(p => { const d = document.createElement("div"); d.className = "ncd"; d.innerHTML = `<img src="${BACK}" alt="">${p.id === S.me.id ? '<span class="me">أنت</span>' : ""}<span class="mk"></span><span class="fx"></span><span class="frame"><i></i><i></i></span><span class="plq"><span></span><b>اختيارك</b><span></span></span><span class="note"></span>`; deck.appendChild(d); return d; });
    dots.innerHTML = cs.map(() => "<i></i>").join("");
    let cur = Math.max(0, cs.findIndex(p => p.id === N.chosen)), sel = -1, sx = null, dx = 0, moved = false, lock = false;
    function layout(x = 0){
      const n = cards.length, pr = Math.min(1, Math.abs(x) / 140);
      cards.forEach((c, i) => { const k = (i - cur + n) % n; let t;
        if (k === 0) t = `translate(${x}px,${Math.abs(x) * .08 + (sel === i ? -10 : 0)}px) rotate(${x / 16}deg) scale(${sel === i && !x ? 1.03 : 1})`;
        else if (k <= 3) { const kk = Math.max(0, k - pr); t = `translate(${kk * -7}px,${kk * -11}px) rotate(${kk * (k % 2 ? -2.5 : 2.5)}deg) scale(${1 - kk * .05})`; }
        else t = "translate(0,-30px) scale(.85)";
        c.style.transform = t; c.style.zIndex = n - k; c.style.opacity = k > 3 ? 0 : 1; });
      nameEl.textContent = nm(cs[cur].id); [...dots.children].forEach((d, i) => d.classList.toggle("on", i === cur));
      conf.classList.toggle("on", sel === cur && N.chosen !== cs[cur].id);
    }
    N.staticMark = () => cards.forEach((c, i) => { const ch = N.chosen === cs[i].id; c.classList.toggle("chosen", ch); c.querySelector(".mk").innerHTML = markHTML(cs[i].id); const f = c.querySelector(".fx"); f.innerHTML = ""; f.style.background = ""; });
    // خلط قصير عند البداية
    (async () => { lock = true; cards.forEach(c => { c.style.transition = "transform .22s cubic-bezier(.3,.7,.3,1)"; });
      if (!calm) for (let r = 0; r < 3; r++) { cards.forEach((c, i) => { const s = i % 2 ? 1 : -1; c.style.transform = `translate(${s * (38 + Math.random() * 30)}px,${(Math.random() - .5) * 26}px) rotate(${s * (6 + Math.random() * 8)}deg)`; c.style.zIndex = Math.floor(Math.random() * 9); }); flip(.35, 1.25); await wait(170); cards.forEach(c => c.style.transform = `rotate(${(Math.random() - .5) * 4}deg)`); await wait(150); }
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
      if (N.chosen === id) return note(cards[cur], S.me.task === "check" ? "سألت الليلة. الجواب على الكرت" : "هذا اختيارك الحالي");
      if (S.me.task === "check" && S.me.night?.t) return note(cards[cur], "سألت الليلة. الجواب على الكرت");
      if (sel !== cur) { if (S.me.task === "save" && id === S.me.lastSave) return confirmPick(id, cards[cur]); if (sel >= 0) cards[sel].classList.remove("sel"); sel = cur; cards[cur].classList.add("sel"); flip(.3, 1.5); buzz(8); layout(); return; }
      cards[cur].classList.remove("sel"); sel = -1; conf.classList.remove("on"); lock = true;
      if (N.chosen) { const old = cards.find((c, i) => cs[i].id === N.chosen); old && old.classList.remove("chosen"); }
      await confirmPick(id, cards[cur]); cards[cur].classList.add("chosen"); thump(.4); buzz([15, 30, 20]); lock = false; layout();
    }
  }
  // كثيرون (7 إلى 15): كل الكروت معاً، اللمسة تفتح الكرت في الوسط، والثانية تؤكد
  function gridNight(cs){
    const grid = V.N.querySelector(".ngrid"), big = q("nBig"), veil = q("nVeil"), bn = q("nBigN"), bh = q("nBigH");
    const cards = cs.map((p, i) => { const d = document.createElement("div"); d.className = "gc"; d.innerHTML = `<img src="${BACK}" alt=""><span class="mk"></span><span class="gn">${esc(nm(p.id))}</span><span class="note"></span>`; d.onclick = () => openCard(i); grid.appendChild(d); return d; });
    let slots = [], open = -1, lock = true;
    function compute(){ const n = cs.length, W = innerWidth, H = innerHeight, cols = n <= 12 ? 3 : 4, rows = Math.ceil(n / cols), gx = 10, gy = 12, top = H * .14, avail = H * .6;
      const w = Math.min((W - 32 - (cols - 1) * gx) / cols, ((avail - (rows - 1) * gy) / rows) * 5 / 7, 150), h = w * 1.4, tw = cols * w + (cols - 1) * gx, th = rows * h + (rows - 1) * gy, x0 = (W - tw) / 2, y0 = top + (avail - th) / 2;
      slots = cs.map((_, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols), off = (cols - inRow) * (w + gx) / 2; return {x: W - x0 - off - (c + 1) * w - c * gx, y: y0 + r * (h + gy), w, h}; });
      cards.forEach((c, i) => { c.style.width = slots[i].w + "px"; c.style.height = slots[i].h + "px"; }); }
    compute(); addEventListener("resize", () => { compute(); cards.forEach((c, i) => { c.style.left = slots[i].x + "px"; c.style.top = slots[i].y + "px"; }); });
    N.staticMark = () => cards.forEach((c, i) => { c.classList.toggle("chosen", N.chosen === cs[i].id); c.querySelector(".mk").innerHTML = markHTML(cs[i].id); });
    (async () => { const W = innerWidth, H = innerHeight, s = slots[0];
      cards.forEach(c => { c.style.transition = "none"; c.style.left = (W - s.w) / 2 + "px"; c.style.top = (H - s.h) / 2 + "px"; c.style.opacity = 0; });
      void grid.offsetWidth; await wait(40); cards.forEach(c => { c.style.transition = ""; c.style.opacity = 1; }); await wait(100);
      for (let i = 0; i < cards.length; i++) { cards[i].style.left = slots[i].x + "px"; cards[i].style.top = slots[i].y + "px"; if (i % 2 === 0) flip(.3, 1.4); await wait(calm ? 0 : 50); }
      await wait(400); snd("deal", .5); N.staticMark(); lock = false; })();
    function from(i){ big.style.transition = "none"; big.style.transform = "none"; const r = big.getBoundingClientRect(), s = slots[i]; return `translate(${s.x - r.left}px,${s.y - r.top}px) scale(${s.w / r.width})`; }
    async function openCard(i){
      if (lock || open >= 0 || N.busy) return; const id = cs[i].id;
      if (S.me.task === "check" && S.me.night?.t && N.chosen !== id) return note(cards[i], "سألت الليلة. الجواب على الكرت");
      if (S.me.task === "save" && id === S.me.lastSave) { cards[i].classList.add("shake"); buzz([40, 30, 40]); note(cards[i], "حميته في الليلة الماضية، اختر غيره"); setTimeout(() => cards[i].classList.remove("shake"), 400); return; }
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
  function rcard(face, name, glow, nc){ const d = document.createElement("div"); d.className = "rc";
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
  async function playVideo(k, rate = 2.2){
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
    async dawn(n){
      V.my.classList.add("hide"); showNight(false); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud("");
      await playVideo("sunrise"); openC(); el.classList.add("dim");
      const day = (S.pub.day || 0) + 1;
      if (n.victim) {
        const meV = n.victim.id === S.me.id;
        await cap(`الصباح · النهار ${day}`, meV ? "غدر بك الصعاليك الليلة…" : "غدر الصعاليك الليلة بـ…", 1400);
        const v = rcard(img(n.victim.role), meV ? S.me.name : nm(n.victim.id), "#d7261e88"); await dealIn(v); v.querySelector(".nm").classList.add("in"); await wait(700);
        await reveal(v); snd("kill", .5); await wait(1100);
        const sl = document.createElement("div"); sl.className = "cslash"; V.C.appendChild(sl); await wait(230);
        const hv = document.createElement("div"); hv.innerHTML = `<div class="half a"><img src="${img(n.victim.role)}" alt=""></div><div class="half b"><img src="${img(n.victim.role)}" alt=""></div>`; v.appendChild(hv);
        v.classList.add("dead"); v.classList.remove("g"); const fl = document.createElement("div"); fl.className = "cflash"; V.C.appendChild(fl);
        fx.burst("#ff5247", 50); thump(); buzz(80); await wait(500);
        plaque(v, ROLE_NAME[n.victim.role] + " · ضحية الليلة", "#ff6a5e"); await wait(2400); await cap("", "", 0); await dealOut(v, -1); sl.remove(); fl.remove();
      } else if (n.saved) {
        await cap(`الصباح · النهار ${day}`, "لم يمت أحد الليلة", 1300);
        const a = rcard(img("asi"), "", "#3f6fd8aa"); await dealIn(a); await reveal(a); snd("save", .6); fx.burst(["#9fb6ee", "#f1ebe0"], 40);
        await wait(350); plaque(a, "حمى الآسي بنجاح", "#9fb6ee"); await wait(2400); await cap("", "", 0); await dealOut(a, -1);
      } else await cap(`الصباح · النهار ${day}`, "مرّت الليلة بسلام", 1800);
      if (S.me.doubted) {
        await cap("لك وحدك", "أكثر اسم شكّت فيه المدينة الليلة: اسمك", 600);
        const m = rcard(BACK, ""); const dk = document.createElement("span"); dk.style.cssText = "position:absolute;inset:0;border-radius:16px;background:#000000e8;z-index:3"; m.appendChild(dk); await dealIn(m);
        const ic = document.createElement("img"); ic.src = "/img/fx/eye.svg"; ic.style.cssText = "position:absolute;left:32%;top:36%;width:36%;filter:invert(1) drop-shadow(0 4px 10px #000);z-index:4";
        m.appendChild(ic); ic.animate([{opacity: 0, transform: "scale(2) rotate(-20deg)"}, {opacity: 1, transform: "scale(1)"}], {duration: 420, easing: "cubic-bezier(.2,1.4,.4,1)", fill: "forwards"}); thump(.45); buzz([20, 40, 20]);
        plaque(m, "سرّ بينك وبين هاتفك", "#f1ebe0"); await wait(2600); await cap("", "", 0); await dealOut(m, 1);
      }
      if (S.phase !== "end") await cap("", "تكلّموا الآن", 1600);
      el.classList.remove("dim"); closeC();
    },

    // الخروج بالتصويت: تنكشف الكرت ثم تحترق من زاويتها
    async out(o){
      V.my.classList.add("hide"); V.A.innerHTML = ""; V.A.dataset.h = ""; setHud(""); openC();
      const [line, bad] = ROLE_LINE[o.role] || [ROLE_NAME[o.role] || "", 0], who = nm(o.id);
      await cap("نهاية التصويت", "قرار المدينة…", 1100);
      const d = rcard(img(o.role), who, bad ? "#d7261e88" : "#f1ebe055"); d.querySelector(".fr>img").remove();
      const cv = document.createElement("canvas"); d.querySelector(".fr").prepend(cv);
      const face = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(i); i.src = img(o.role); });
      const DD = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(d.offsetWidth * DD); cv.height = Math.round(d.offsetHeight * DD); cv.getContext("2d").drawImage(face, 0, 0, cv.width, cv.height);
      await dealIn(d); d.querySelector(".nm").classList.add("in");
      el.classList.add("dim"); await wait(2000);
      await reveal(d); thump(.5); await wait(450);
      await cap("", line, 1900, bad ? "r" : "");
      d.classList.remove("g"); d.querySelector(".nm").classList.remove("in"); fire(5.4); buzz([30, 60, 30]);
      const ash = document.createElement("div"); ash.className = "cash"; ash.innerHTML = `<b>${esc(who)}</b><span style="color:${bad ? "#ff5247" : "#f1ebe0"}">${ROLE_NAME[o.role] || ""}</span>`; V.C.appendChild(ash);
      setTimeout(() => ash.classList.add("in"), 3200);
      await burn(cv, face, 4600); await wait(900);
      await cap("", bad ? "صعلوك أقل في المدينة" : "خسرت المدينة واحداً من أهلها", 2000);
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
      const w = S.pub.winner, good = w !== "saalik", tc = good ? "#9fbaff" : "#ff5247"; V.C.style.setProperty("--tc", tc);
      const ps = S.players.slice().sort((a, b) => a.seat - b.seat), grid = document.createElement("div"); grid.className = "egrid"; V.C.appendChild(grid);
      const cards = ps.map(p => { const d = document.createElement("div"); d.className = "ep" + (p.alive ? "" : " out"); d.style.opacity = 0; d.style.transform = "translateY(30px)";
        d.innerHTML = `<div class="c"><div class="sf"><img src="${BACK}" alt=""></div><div class="sf fr"><img src="${img(p.role)}" alt=""></div></div><div class="nm">${esc(p.id === S.me.id ? "أنت" : p.name)}</div>`; grid.appendChild(d); return d; });
      const n = ps.length, cols = n <= 4 ? n : n <= 8 ? 4 : 5, rows = Math.ceil(n / cols), W = innerWidth, H = innerHeight, gx = 10, gy = 34;
      const cw = Math.min((W - 28 - (cols - 1) * gx) / cols, ((H * .62 - (rows - 1) * gy) / rows) * 5 / 7, 120), ch = cw * 1.4, tw = cols * cw + (cols - 1) * gx, th = rows * ch + (rows - 1) * gy, x0 = (W - tw) / 2, y0 = H * .16 + (H * .66 - th) / 2;
      cards.forEach((c, i) => { const r = Math.floor(i / cols), k = i % cols; c.style.width = cw + "px"; c.style.height = ch + "px"; c.style.left = (W - x0 - (k + 1) * cw - k * gx) + "px"; c.style.top = (y0 + r * (ch + gy)) + "px"; });
      await cap("نهاية اللعبة", "انكشفت المدينة…", 600);
      for (const c of cards) { c.style.opacity = 1; c.style.transform = "none"; flip(.2, 1.4); await wait(70); }
      await wait(600);
      for (const c of cards) { c.querySelector(".c").classList.add("up"); flip(.3, 1 + Math.random() * .15); buzz(6); await wait(200); }
      await wait(700);
      ps.forEach((p, i) => cards[i].classList.add(BAD(p.role) !== good ? "win" : "lose")); thump(.4);
      await cap("", good ? "لم يبقَ في المدينة صعلوك" : "صار الصعاليك مثل الصالحين عدداً", 2200);
      if (!good) el.classList.remove("day");
      const me = S.players.find(p => p.id === S.me.id) || {}, won = BAD(S.me.role) !== good;
      const res = document.createElement("div"); res.className = "eres";
      res.innerHTML = `<div class="tm">${good ? "طلع النهار على المدينة" : "حلّ الليل إلى الأبد"}</div><h1>انتصر <span>${good ? "الصالحون" : "الصعاليك"}</span></h1><div class="lnr"></div>
        <div class="emine"><img src="${img(S.me.role)}" alt=""><div><b>${won ? "فزت" : "خسرت"}</b><small>${esc(S.me.name)} · ${ROLE_NAME[S.me.role] || ""}${me.alive ? "" : " · خرجت قبل النهاية"}</small></div></div>
        <div class="eacts"><button class="sbtn iv" id="eStats">النتائج والإحصائيات</button></div>`;
      await cap("", "", 0); V.C.appendChild(res); V.C.classList.add("final"); tune(good); buzz(won ? [30, 60, 30] : [60]);
      good ? fx.rain(["#f1ebe0", "#9fbaff", "#cfe0ff"]) : fx.rain(["#ff5247", "#7a1712", "#3a0a08"], 40);
      await wait(1100); const em = res.querySelector(".emine"); em.classList.toggle("won", won); em.classList.add("in");
      await new Promise(r => { q("eStats").onclick = r; });
      mark(endKey()); closeC();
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

  window.Stage = {handles, sync, hide, busy: () => running};
})();
