/* صعاليك · الواجهة الجديدة
   كل شاشة تجيب عن سؤالين: «أين نحن؟» (السطر الأعلى) و«ماذا أفعل الآن؟» (جملة كبيرة وزر واحد).
   الصباح: المشرف يرى كل الأخبار ليقرأها على الجميع، وكل لاعب يرى نتيجة مهمته فقط، والمدينة تحفظ كل شيء.
   الأصوات: الليل، الصباح، وقلب الكرت فقط (نفسها للجميع، فلا تكشف أحداً).
   تعتمد على متغيرات الصفحة: S, sess, act, api, quit, tab, err, pending, esc, sndOn, sfxCtx, unlockAudio */
(() => {
  const IMG = r => `/img/c-${r === "shsal" ? "cit" : r}.webp`, BACK = "/img/c-back.webp";
  const ICO = n => `<img class="ico" src="/img/ic/${n}.webp" alt="">`;
  const RN = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", shsal: "مواطن صالح", asi: "الآسي", assas: "العسّاس"};
  const RD = {
    cit: "كل ليلة تختار من تشكّ فيه. في النهار ساعد المدينة لتُخرج الصعاليك.",
    shsal: "كل ليلة تختار من تشكّ فيه. في النهار ساعد المدينة لتُخرج الصعاليك.",
    saal: "أنت من الصعاليك. كل ليلة تختار مع رفاقك من تقتلون. في النهار لا تكشف نفسك.",
    shsaal: "أنت رئيس الصعاليك. كل ليلة تمنع لاعباً من الكلام. العسّاس يراك صعلوكاً.",
    asi: "كل ليلة تحمي لاعباً من القتل. لا تحمي نفس الاسم ليلتين.",
    assas: "كل ليلة تختار لاعباً، وفي الصباح تعرف: هل هو من الصعاليك أم لا.",
  };
  const BAD = r => r === "saal" || r === "shsaal";
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const e = t => esc(t);
  const nVotes = n => n === 1 ? "صوت واحد" : n === 2 ? "صوتان" : n <= 10 ? n + " أصوات" : n + " صوتاً";
  const nPl = n => n <= 2 ? n + " لاعب" : n <= 10 ? n + " لاعبين" : n + " لاعباً";
  const sv = (p, w = 1.9) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const IMENU = sv('<path d="M5 7h14M5 12h14M5 17h14"/>', 2.2), IX = sv('<path d="M6 6l12 12M18 6 6 18"/>', 2.2);
  const ICHK = sv('<path d="m5 12 5 5 9-10"/>', 2.6), IXX = sv('<path d="M6 6l12 12M18 6 6 18"/>', 2.6), IINF = sv('<path d="M12 8h.01M12 11v6"/>', 2.6);
  const ILOCK = sv('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>');
  const ITAP = sv('<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5A6.5 6.5 0 0 1 11.5 21h-.6a6 6 0 0 1-4.6-2.2L3.6 15a1.6 1.6 0 0 1 2.3-2.2L9 15"/>');
  const IWA = sv('<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>'), ICOPY = sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>');
  const ICHEV = sv('<path d="m15 6-6 6 6 6"/>', 2), IUSERX = sv('<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="m17 9 4 4M21 9l-4 4"/>');
  const ISND = on => sv(on ? '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>' : '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>');
  const ITROPHY = sv('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4"/>', 2);

  let el, V = {}, last = "", ui = {pick: null, mode: "", key: "", tab: "game"}, prevPh = null, prevGame = null;
  let takenAt = {}, deckShown = false, rcT = null;
  const chipSeen = new Set(), seenChip = id => { const s = chipSeen.has(id); chipSeen.add(id); return s; };
  let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem("g2_seen") || "[]")); } catch { seen = new Set(); }
  const mark = k => { seen.add(k); try { sessionStorage.setItem("g2_seen", JSON.stringify([...seen].slice(-80))); } catch {} };

  /* ---------- الأصوات: ثلاثة فقط، نفسها لكل اللاعبين ---------- */
  const SB = {}; let fi = 0;
  function snd(k, v = .7){
    try {
      if (typeof sndOn !== "undefined" && !sndOn) return;
      const c = sfxCtx(); if (!c) return;
      SB[k] = SB[k] || fetch(`/sfx/${k}.mp3`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).catch(() => null);
      SB[k].then(buf => { if (!buf) return; const n = c.createBufferSource(), g = c.createGain(); g.gain.value = v; n.buffer = buf; n.connect(g); g.connect(c.destination); n.start(); });
    } catch {}
  }
  const flipSnd = (v = .6) => snd((fi++ % 2) ? "flip2" : "flip1", v);

  function build(){
    if (el) return;
    // داخل Shadow DOM: لا تؤثر عليها أنماط الصفحة القديمة، فلا يتداخل شيء
    const host = document.createElement("div"); host.id = "g2host"; document.body.appendChild(host);
    const root = host.attachShadow({mode: "open"}), css = [...document.querySelectorAll('link[rel="stylesheet"]')].find(l => /g2\.css/.test(l.href));
    root.innerHTML = `<link rel="stylesheet" href="${css ? css.href : "/play/g2.css"}"><div id="g2"></div>`;
    el = root.getElementById("g2");
    el.innerHTML = `<img class="bg n" src="/img/bg/night.webp" alt=""><img class="bg d" src="/img/bg/sunrise.webp" alt=""><div class="sh"></div>
      <div class="col" id="g2c"></div>
      <div class="nav"><button data-n="mine">${ICO("card")}<span>كرتي</span></button><button data-n="game"><img class="ico imoon" src="/img/ic/moon.webp" alt=""><img class="ico isun" src="/img/ic/sun.webp" alt=""><span>اللعبة</span></button><button data-n="city">${ICO("city")}<span>المدينة</span></button></div>
      <div class="ov" id="g2o"><video muted playsinline preload="auto"></video><div class="ot"><div class="h1"></div><div class="h2"></div></div></div>
      <div class="sheet" id="g2s"><div class="sb" id="g2sb"></div></div>`;
    V.c = el.querySelector("#g2c"); V.o = el.querySelector("#g2o"); V.vid = V.o.querySelector("video"); V.s = el.querySelector("#g2s"); V.sb = el.querySelector("#g2sb"); V.nav = el.querySelector(".nav");
    V.s.onclick = ev => { if (ev.target === V.s) closeSheet(); };
    V.nav.querySelectorAll("button").forEach(b => b.onclick = () => { const t = b.dataset.n; if (ui.tab === t) return; ui.tab = t; ui.open = false; buzz(10); V.c.scrollTop = 0; paint(true); });
    el.addEventListener("pointerdown", () => { try { unlockAudio(); sfxCtx(); } catch {} }, {passive: true});
    ["sunrise", "nightfall"].forEach(k => fetch(`/img/bg/${k}.mp4`).then(r => r.blob()).then(b => V[k] = URL.createObjectURL(b)).catch(() => {}));
  }

  /* ---------- مساعدات العرض ---------- */
  const me = () => S.players.find(p => p.id === S.me.id) || {};
  const alive = () => S.players.filter(p => p.alive);
  const pl = id => S.players.find(x => x.id === id);
  const nm = id => { const p = pl(id); return p ? (p.id === S.me.id ? "أنت" : p.name) : ""; };
  const round = () => S.phase === "dawn" ? (S.pub.day || 0) + 1 : (S.pub.day || 1);
  const trackOf = () => ({night: 0, dawn: 1, day: 2, out: 2})[S.phase];
  const cityName = () => S.pub.city || "الغرفة " + S.code;
  const badTotal = n => n <= 6 ? 1 : n <= 10 ? 2 : n <= 14 ? 3 : 4;
  // السطر الأعلى: الجولة على اليمين، المراحل في الوسط تماماً، القائمة على اليسار
  function top(track){
    return `<div class="top"><span class="rd">${track === undefined ? "" : "الجولة " + round()}</span>${track === undefined ? "<span></span>" : `<div class="trk">${["الليل", "الصباح", "النهار"].map((t, i) => `<span class="${i === track ? "on" + (i ? " d" : "") : ""}">${t}</span>`).join("")}</div>`}<button class="mn" data-g="menu" aria-label="القائمة">${IMENU}</button></div>`;
  }
  const SP = `<div class="sp"></div>`;
  const boss = () => { const h = S.players.find(p => p.host && !p.bot); return h ? `<b>${e(h.id === S.me.id ? "أنت" : h.name)}</b> (المشرف)` : "المشرف"; };
  const hd = (h1, h2, cls = "") => `<div class="hd"><div class="h1">${h1}</div>${h2 ? `<div class="h2 ${cls}">${h2}</div>` : ""}</div>`;
  const errH = () => err ? `<div class="err">${e(err)}</div>` : "";
  const btn = (id, t, cls = "") => `<button class="btn ${cls}${pending ? " busy" : ""}" data-g="${id}">${t}</button>`;
  const note = t => `<div class="note">${t}</div>`;
  const flipFace = (face, anim, delay = 0, cls = "") => `<div class="fl ${cls}${anim ? " go" : " done"}" style="--d:${delay}s"><img class="fb" src="${BACK}" alt="">${face}</div>`;
  const flipCard = (role, anim, delay = 0, cls = "") => flipFace(`<img class="ff" src="${IMG(role)}" alt="">`, anim, delay, cls);
  // حجم البطاقات يُحسب حتى تتسع كلها في الشاشة بلا تمرير. في الليل تبقى تحت القمر
  function fit(n, moon, bare){
    const W = Math.min(innerWidth, 480) - 32, H = innerHeight - (moon ? Math.max(352, innerHeight * .25 + 277) : 352), gap = bare ? 12 : 8, ex = bare ? 0 : 40; let best = [3, 40];
    for (let c = 2; c <= 5; c++) { const rows = Math.ceil(n / c), wW = (W - (c - 1) * gap) / c, hE = (H - (rows - 1) * gap) / rows, wH = (hE - ex) * 5 / 7 + (bare ? 0 : 12), w = Math.min(wW, wH, 104); if (w > best[1]) best = [c, w]; }
    return best;
  }
  // بطاقة لكل لاعب: إطار أبيض خفيف، الاسم وتحته شرطة حمراء، ثم الكرت. f(p) ترجع {cls, img, can, mt}
  function tiles(list, f, moon, ro){
    const [c, w] = fit(list.length, moon);
    const fw = Math.floor(w); return `<div class="tg${w < 66 ? " sm" : ""}${ro ? " ro" : ""}" style="--tw:${fw}px;max-width:${c * fw + (c - 1) * 8}px">${list.map(p => { const o = f(p) || {};
      return `<div class="t ${o.cls || ""}${p.id === S.me.id ? " me" : ""}${o.can ? " can" : ""}" ${o.can ? `data-p="${p.id}"` : ""}><b>${e(p.id === S.me.id ? "أنت" : p.name)}</b><div class="w">${o.how ? `<span class="how">${ICO(o.how)}</span>` : ""}<img src="${o.img || BACK}" alt="">${o.stamp ? `<span class="stamp">${o.stamp}</span>` : ""}${o.rb ? `<span class="rb ${o.rbc || ""}">${o.rb}</span>` : ""}${o.mt ? `<span class="mt">${o.mt}</span>` : ""}</div></div>`; }).join("")}</div>`;
  }
  // كرت من خرج: الصعلوك بلونه وإطار أحمر وختم «كُشف!»، والصالح رمادي وعليه ✕. الشريط باسم الدور، والزاوية: كيف خرج
  const RB = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن", shsal: "مواطن", asi: "آسٍ", assas: "عسّاس"};
  function outHow(p){
    const hs = S.pub.hist || [];
    for (let i = hs.length - 1; i >= 0; i--) { const h = hs[i];
      if (h.kind === "night" && h.victim === p.name) return "kill";
      if (h.kind === "out" && h.name === p.name) return "vote";
      if ((h.kind === "left" || h.kind === "kicked") && h.name === p.name) return "door"; }
    return "";
  }
  const outTile = p => BAD(p.role) ? {cls: "gone bad", img: IMG(p.role), how: outHow(p), stamp: "كُشف!", rb: RB[p.role] || ""}
    : {cls: "gone o", img: IMG(p.role), how: outHow(p), rb: RB[p.role] || "", rbc: "r-" + (p.role === "shsal" ? "cit" : p.role)};
  function mates(){
    const t = (S.me.team || []).filter(x => x.alive);
    return BAD(S.me.role) && t.length ? `<span class="lg red">رفاقك: ${t.map(x => e(x.name)).join("، ")}</span>` : "";
  }
  function logH(){
    const lg = (S.me.log || []).filter(l => l.ans);
    return S.me.role === "assas" && lg.length ? `<span class="lg">${lg.map(l => `${e(l.name)}: ${l.ans === "صعلوك" ? `<i>من الصعاليك</i>` : "من الصالحين"}`).join(" · ")}</span>` : "";
  }
  // الكرت كبير في الوسط، والقمر خلفه: تضغط عليه فيختفي، وتضغط مرة أخرى فيظهر
  function cardPanel(role, open, fresh){
    return `<div class="stage${open ? "" : " hid"}${fresh ? " fresh" : ""}" data-tgl><div class="glow"></div><div class="fl3"><img src="${IMG(role)}" alt=""><img class="bk" src="${BACK}" alt=""></div></div>
      <div class="rn"><b>${RN[role]}</b><p>${RD[role]}</p>${mates()}${logH()}</div>
      <div class="hint">${ITAP}<span data-hn>${open ? "اضغط على الكرت لتخفيه" : "اضغط على الكرت لتراه"}</span></div>`;
  }

  /* ---------- غرفة الانتظار: رمز QR، رقم الغرفة، واتساب ---------- */
  function qrSvg(){
    try { if (!window.qrcode) return ""; const q = qrcode(0, "H"); q.addData(location.origin + "/play/#" + S.code); q.make(); return q.createSvgTag({cellSize: 6, margin: 0, scalable: true}).replace(/fill="#000000"/g, 'fill="#0d0c0c"'); } catch { return ""; }
  }
  function compo(n){
    if (n < 3) return "تحتاجون 3 لاعبين على الأقل";
    const b = badTotal(n), sp = n >= 5 ? "وآسٍ وعسّاس" : n === 4 ? "وآسٍ" : "", cits = n - b - (n >= 5 ? 2 : n === 4 ? 1 : 0);
    return `${nPl(n)}: ${b === 1 ? "صعلوك واحد" : b === 2 ? "صعلوكان" : b + " صعاليك"} ${sp} و${cits === 1 ? "مواطن" : cits === 2 ? "مواطنان" : cits + " مواطنين"}`;
  }
  function vLobby(){
    const ps = S.players, n = ps.length, host = S.me.host, q = qrSvg();
    const url = location.origin + "/play/#" + S.code;
    return {bg: "n", dk: "dk", html: `<div class="ltp"><button class="x" data-g="leave" aria-label="اخرج من الغرفة">${IX}</button><div class="ct"><b>${e(cityName())}</b><small>${host ? "أنت المشرف" : `${boss()} سيبدأ اللعبة`}</small></div><span></span></div>
      <div class="qbox"><div class="qr">${q ? `<div class="q">${q}</div><span class="qm"><img src="/img/logo-alpha.webp" alt=""></span>` : `<div class="qn">${e(S.code)}</div>`}</div>
        <b class="qh">امسحوا الرمز بكاميرا الهاتف</b><span class="qs">أو اكتبوا رقم الغرفة</span>
        <div class="dg">${S.code.split("").map(d => `<i>${d}</i>`).join("")}</div>
        <div class="acts"><a class="wa" href="https://wa.me/?text=${encodeURIComponent(`تعال العب صعاليك معنا في «${cityName()}»!\nرقم الغرفة: ${S.code}\n${url}`)}" target="_blank" rel="noopener">${IWA}واتساب</a><button class="cp" data-g="copy">${ICOPY}<span data-cp>نسخ الرابط</span></button></div></div>
      <div class="pl"><div class="plh"><span>في الغرفة</span><span><b>${n}</b> / 15</span></div>
        <div class="chips">${ps.map(p => `<span class="${seenChip(p.id) ? "" : "pop "}${p.id === S.me.id ? "me" : ""}${host && p.id !== S.me.id ? " can" : ""}" ${host && p.id !== S.me.id ? `data-k="${p.id}"` : ""}>${e(p.id === S.me.id ? "أنت" : p.name)}${p.host ? "<em>المشرف</em>" : ""}</span>`).join("")}</div></div>
      ${SP}${errH()}
      ${host ? (n < 3 ? btn("x", `ننتظر ${3 - n === 1 ? "لاعباً آخر" : "لاعبَين آخرَين"}`, "off") : btn("start", "الكل هنا · ابدأ اللعبة")) : ""}
      ${note(compo(n))}`};
  }
  function vCards(){
    const m = S.me, fk = "flip" + S.code + ":" + S.pub.game;
    if (!m.role) {
      // الكروت على الطاولة مثل الواقع: تُخلط أمامك، تختار واحداً، وما يأخذه غيرك يختفي من أمامك فوراً
      const n = S.pub.deckN || S.players.length, taken = S.pub.taken || [], now = Date.now(), [c, w] = fit(n, false, true);
      if (err) ui.picked = null;
      const left = n - taken.filter(i => i !== ui.picked).length;
      const cells = [...Array(n).keys()].map(i => {
        if (i === ui.picked) return `<div class="dk mine"><img src="${BACK}" alt=""></div>`;
        if (taken.includes(i)) { const at = takenAt[i] || (takenAt[i] = deckShown ? now : 1); return `<div class="dk ${now - at < 650 ? "bye" : "gone"}"><img src="${BACK}" alt=""></div>`; }
        return `<div class="dk can" data-i="${i}"><img src="${BACK}" alt=""></div>`; }).join("");
      deckShown = true;
      return {bg: "n", dk: "dk", deal: "deal" + S.code + ":" + S.pub.game, html: top() + SP + hd(ui.picked != null ? "أخذت كرتك" : "اختر كرتك", ui.picked != null ? "لحظة واحدة…" : `كل كرت فيه دور سرّي · بقي ${left}`)
        + `<div class="deck" style="grid-template-columns:repeat(${c},${Math.floor(w)}px)">${cells}</div>${errH()}` + SP};
    }
    const ready = !!me().ready, total = S.players.length, rn = S.players.filter(p => p.ready).length, fresh = !seen.has(fk);
    if (!ready) {
      if (fresh) { mark(fk); setTimeout(() => { buzz(40); flipSnd(); }, 450); setTimeout(() => { last = ""; }, 2500); }
      return {bg: "n", dk: "", html: top() + `<div class="sp2"></div>` + cardPanel(m.role, true, fresh) + SP + errH() + btn("ready", "جاهز")};
    }
    const all = rn === total;
    return {bg: "n", dk: "dk", html: top() + SP + hd(rn >= total ? "الكل جاهز" : "ننتظر الباقين", `جاهز ${rn} من ${total}`) + `<div class="big"><div class="fl"><img class="fb" src="${BACK}" alt=""></div></div>` + SP + errH()
      + (m.leader ? (all ? btn("begin", "ابدأ اللعبة") : btn("x", `ننتظر الجميع · ${rn} من ${total}`, "off")) : note(`${boss()} سيبدأ اللعبة`))};
  }
  function vDay(){
    const m = S.me, first = (S.pub.day || 0) <= 1, muted = (S.pub.muted || [])[0];
    if (ui.mode === "vo" && m.leader && !first) {
      const sel = ui.pick && S.players.find(p => p.id === ui.pick && p.alive);
      return {bg: "d", nav: true, html: top(2) + SP + hd("من خرج بالتصويت؟", "اختر الاسم الذي نال أكثر الأصوات") + tiles(alive(), p => ({can: 1, cls: p.id === ui.pick ? "sel" : ""})) + SP + errH()
        + (sel ? btn("voteout", `تأكيد: ${e(sel.id === m.id ? "أنا" : sel.name)}`) : btn("x", "اختر اسماً", "off")) + `<button class="lnk" data-g="back">إلغاء</button>`};
    }
    let h1 = first ? "يوم التعارف" : "تكلّموا ثم صوّتوا", h2 = first ? "تعارفوا وتكلّموا · لا تصويت اليوم" : "ارفعوا أيديكم · يخرج واحد", cls = "";
    if (!m.alive) h2 = "أنت خارج اللعبة · تابع بصمت";
    else if (!first && muted === m.id) { h2 = "أنت ممنوع من الكلام اليوم · التصويت فقط"; cls = "red"; }
    const dbt = first ? [] : ((S.pub.news || {}).doubted || []).slice(0, 2).map(d => d.id);
    const g = tiles(S.players, p => p.alive ? (p.id === muted ? {mt: "بلا كلام", cls: "mu"} : dbt.includes(p.id) ? {mt: "شكّ", cls: "db"} : {}) : outTile(p), false, true);
    if (m.leader) return {bg: "d", nav: true, html: top(2) + SP + hd(h1, h2, cls) + g + SP + errH() + (first ? btn("sleep", "ابدأ الليل") : btn("vo", "اختر من خرج بالتصويت"))};
    return {bg: "d", nav: true, html: top(2) + SP + hd(h1, h2, cls) + g + note(first ? `${boss()} سيبدأ الليل` : `${boss()} يختار من خرج بالتصويت`) + SP};
  }
  function vOut(){
    const o = S.pub.out || {}, m = S.me, mine = o.id === m.id, k = "out" + S.code + ":" + S.pub.game + ":" + o.id, anim = !seen.has(k), bad = BAD(o.role);
    if (anim) { mark(k); setTimeout(() => flipSnd(.7), 1700); setTimeout(() => buzz(bad ? [80, 60, 160] : 60), 2300); setTimeout(() => { last = ""; }, 4000); }
    return {bg: "d", dk: "dk", nav: true, html: top(2) + SP + `<div class="hd"><div class="h2">خرج بالتصويت</div><div class="h1 nm">${mine ? "أنت" : e(o.name || "")}</div></div>
      <div class="big xl">${flipCard(o.role, anim, 1.6, bad ? "red" : "")}</div><div class="vd${bad ? " bad" : ""}${anim ? " late" : ""}" style="--d:2.4s">${bad ? "من الصعاليك! أصابت المدينة" : "الكرت: " + (RN[o.role] || "") + " · أخطأت المدينة"}</div>` + SP + errH()
      + (m.leader ? btn("sleep", "ابدأ الليل") : note(`${boss()} سيبدأ الليل`))};
  }
  function vNight(){
    const m = S.me, T = m.task, n = m.night || {}, al = alive(), others = al.filter(p => p.id !== m.id), off = S.pub.prog?.off;
    const pick = (h1, h2, list, f, verb) => {
      f = f || (() => null);
      const sel = ui.pick && list.find(p => p.id === ui.pick && !(f(p) || {}).dis);
      return {bg: "n", nav: true, html: top(0) + SP + hd(h1, h2) + tiles(list, p => { const o = f(p) || {}; return o.dis ? {cls: o.cls || "off", img: o.img} : {can: 1, cls: p.id === ui.pick ? "sel" : "", img: o.img}; }, true) + errH()
        + (sel ? btn(verb, `تأكيد: ${e(sel.id === m.id ? "أنا" : sel.name)}`) : btn("x", "اختر اسماً", "off"))};
    };
    if (m.alive) {
      const team = (m.team || []).filter(x => x.alive), mateIds = team.map(x => x.id);
      const mateF = p => mateIds.includes(p.id) ? {dis: 1, cls: "mate", img: IMG(team.find(x => x.id === p.id).role)} : null;
      if ((T === "kill" || T === "both") && !n.t) {
        const tm = team.find(x => x.t), h2 = team.length ? (tm ? `اختيار رفيقك: <b>${e(nm(tm.t))}</b>` : `رفاقك: ${team.map(x => e(x.name)).join(" و")} · اتفقوا على اسم واحد`) : "الاختيار لا يتغيّر بعد التأكيد";
        return pick(team.length ? "من تقتلون الليلة؟" : "من تقتل الليلة؟", h2, others, mateF, "kill");
      }
      const silenced = m.silenced || [];
      if ((T === "silence" || T === "both") && !n.s && m.canSil !== false) {
        if (!m.kill) return {bg: "n", nav: true, html: top(0) + SP + hd("انتظر قليلاً", "رفاقك يختارون الضحية أولاً، ثم تختار أنت") + SP};
        return pick("من تمنع من الكلام غداً؟", (S.pub.day || 0) <= 1 ? "الليلة الأولى بلا قتل · امنع واحداً من الكلام" : "لا كلام في النهار · التصويت فقط", al.filter(p => p.id !== m.kill.id), p => silenced.includes(p.id) ? {dis: 1} : mateF(p), "sil");
      }
      if (T === "save" && !n.t) return pick("من تحمي الليلة؟", "تستطيع أن تحمي نفسك · لا تحمي نفس الاسم ليلتين", al, p => p.id === m.lastSave ? {dis: 1} : null, "pick");
      if (T === "check" && !n.t) return pick("من تريد أن تكشف؟", "في الصباح تعرف: هل هو من الصعاليك", others, null, "pick");
      if (T === "doubt" && !n.t) return pick("من تشكّ فيه؟", "اختر اسماً واحداً", others, null, "pick");
    }
    const pr = S.pub.prog || {}, dots = pr.of ? `<div class="dots">${[...Array(pr.of).keys()].map(i => `<i class="${i < pr.n ? "ok" : ""}"></i>`).join("")}</div>${note(`اختار <b>${pr.n} من ${pr.of}</b>`)}` : "";
    const offL = off ? `<br><span class="redt">انقطع الإنترنت عن أحد اللاعبين · يكمل الليل من دونه</span>` : "";
    if (m.waker && S.pub.allDone) return {bg: "n", nav: true, html: top(0) + SP + hd("انتهى الجميع", "أنت المشرف · ابدأ الصباح") + SP + errH() + btn("wake", "ابدأ الصباح", "iv")};
    if (!m.alive) return {bg: "n", nav: true, html: top(0) + SP + hd("أنت خارج اللعبة", (m.waker ? "انتظر حتى ينتهي الجميع، ثم ابدأ الصباح" : "تابع بصمت") + offL) + dots + SP};
    return {bg: "n", nav: true, html: top(0) + SP + hd("انتظر", (m.waker ? "ننتظر الباقين · ثم تبدأ الصباح" : "ضع هاتفك على الطاولة") + offL) + dots + SP + (m.waker ? "" : note(`${boss()} سيبدأ الصباح`))};
  }

  /* ---------- الصباح ---------- */
  // أخبار الليل العامة، بكلام واضح، بنفس الترتيب في كل مكان
  function nightRows(nw){
    const R = [], N = o => `<b>${e(o.id === S.me.id ? "أنت" : o.name)}</b>`, hasAsi = S.players.length >= 4;
    if (nw.nokill) R.push({k: "g", ic: "moon", cat: "الليلة الأولى", t: "ليلة بلا قتل", s: "في الليلة الأولى لا يُقتل أحد"});
    else if (nw.victim) R.push({k: "r", ic: "kill", card: nw.victim.role, cat: "قُتل الليلة", t: N(nw.victim), s: "الكرت: " + (RN[nw.victim.role] || "")});
    else R.push({k: "g", ic: "shield", cat: "نجت الضحية", t: "لم يمت أحد", s: nw.saved ? "الآسي حمى الضحية" : "مرّت الليلة بسلام"});
    if (hasAsi && !nw.nokill) R.push(nw.saved ? {k: "g", ic: "shield", cat: "الآسي", t: "أنقذ الضحية", line: `الآسي <span class="g">أنقذ الضحية</span>`} : {k: "r", ic: "shield", cat: "الآسي", t: "لم يُنقذ أحداً", line: `الآسي <span class="r">لم يُنقذ أحداً</span>، حمى غير الضحية`});
    if (nw.check) R.push(nw.check.ok ? {k: "b", ic: "lamp", cat: "العسّاس", t: "كشف صعلوكاً", line: `العسّاس <span class="g">كشف صعلوكاً</span>`} : {k: "b", ic: "lamp", cat: "العسّاس", t: "سأل عن بريء", line: `العسّاس <span class="r">سأل عن بريء</span>`});
    if (nw.muted) R.push({k: "p", ic: "mute", cat: "ممنوع من الكلام", t: N(nw.muted), line: `${N(nw.muted)} ممنوع من الكلام اليوم`});
    const ds = (nw.doubted || []).slice(0, 2);
    if (ds.length) R.push({k: "y", ic: "eye", cat: "من تشكّ فيه المدينة؟", ds, line: `المدينة شكّت في ${ds.map(N).join(" و")}${ds[0].n ? " · " + nVotes(ds[0].n) : ""}`});
    return R;
  }
  // نتيجة مهمتي الليلة: كرت خاص بكلام واضح، يراه صاحبه فقط
  function myResult(nw){
    const m = S.me, nt = m.night || {}, r = m.role, N = id => e(nm(id));
    const vic = nw.victim, day = S.pub.day;
    if (vic && vic.id === m.id) return {k: "bad", v: "قُتلت", vi: IXX, ic: "kill", h: "قتلك الصعاليك الليلة", p: "أنت خارج اللعبة. <b>تابع بصمت</b> ولا تكشف شيئاً."};
    if (!m.alive && !(vic && vic.id === m.id) && !nt.t && !nt.s) return {k: "neu", v: "خارج اللعبة", vi: IINF, ic: "city", h: "تابع الأخبار", p: "أنت خارج اللعبة. كل ما حدث في <b>«المدينة»</b>."};
    const muteR = {k: "mut", v: "اليوم", vi: IINF, ic: "mute", h: "أنت ممنوع من الكلام", p: "شيخ الصعاليك منعك الليلة. <b>تستطيع التصويت فقط</b>."};
    if (nw.muted && nw.muted.id === m.id) {
      // ممنوع من الكلام ولديه مهمة: يرى نتيجة مهمته، ومعها تنبيه المنع
      const T = taskResult(m, nt, r, nw, vic, N);
      if (!T) return muteR;
      return {...T, p: T.p + `<span class="mx">${ICO("mute")}<span><b>وأنت ممنوع من الكلام اليوم.</b> تصوّت فقط.</span></span>`};
    }
    const T = taskResult(m, nt, r, nw, vic, N);
    if (T) return T;
    const ds = (nw.doubted || [])[0];
    if (ds) return {k: "neu", v: "شكّ المدينة", vi: IINF, ic: "eye", h: `المدينة تشكّ في ${e(ds.id === m.id ? "أنت" : ds.name)}`, p: `اختاره <b>${nVotes(ds.n || 1)}</b>.${nt.t ? ` وأنت اخترت ${N(nt.t)}.` : ""}`};
    return {k: "neu", v: "ليلة هادئة", vi: IINF, ic: "eye", h: "لم تتفق المدينة على أحد", p: "كل الأخبار في <b>«المدينة»</b>."};
  }
  // نتيجة مهمة العسّاس أو الآسي أو الصعاليك (أو لا شيء للمواطن)
  function taskResult(m, nt, r, nw, vic, N){
    if (r === "assas") {
      const l = (m.log || []).filter(x => x.ans).slice(-1)[0];
      if (l) return l.ans === "صعلوك" ? {k: "ok", v: "أصبت", vi: ICHK, ic: "lamp", h: `${e(l.name)} من الصعاليك!`, p: "سألت عنه الليلة، والجواب: <b>من الصعاليك</b>."} : {k: "neu", v: "ليس صعلوكاً", vi: IINF, ic: "lamp", h: `${e(l.name)} من الصالحين`, p: "سألت عنه الليلة، والجواب: <b>ليس من الصعاليك</b>. جرّب غيره."};
    }
    if (r === "asi" && nt.t) {
      if (nw.nokill) return {k: "neu", v: "ليلة هادئة", vi: IINF, ic: "shield", h: `حميت ${N(nt.t)}`, p: "الليلة الأولى <b>بلا قتل</b>."};
      return nw.saved ? {k: "ok", v: "نجحت", vi: ICHK, ic: "shield", h: `أنقذت ${N(nt.t)}!`, p: "أراد الصعاليك قتله الليلة، و<b>حمايتك منعتهم</b>."} : {k: "neu", v: "لم يحتجها أحد", vi: IINF, ic: "shield", h: `حميت ${N(nt.t)}`, p: "الصعاليك <b>اختاروا غيره</b> الليلة."};
    }
    if (BAD(r)) {
      const sil = nt.s ? ` ومنعت <b>${N(nt.s)}</b> من الكلام.` : "";
      if (!nw.nokill && (nt.t || m.task === "kill" || m.task === "both")) {
        if (vic) return {k: "ok", v: "نجحتم", vi: ICHK, ic: "kill", h: `قتلتم ${e(vic.name)}`, p: `خرج من اللعبة، والكرت: <b>${RN[vic.role] || ""}</b>.${sil}`};
        return {k: "bad", v: "فشلتم", vi: IXX, ic: "kill", h: "نجت الضحية!", p: `<b>الآسي حمى ${nt.t ? N(nt.t) : "الضحية"}</b>، فلم يُقتل الليلة.${sil}`};
      }
      if (nt.s) return {k: "ok", v: "تمّ", vi: ICHK, ic: "mute", h: `منعت ${N(nt.s)} من الكلام`, p: "اليوم <b>يصوّت فقط</b> ولا يتكلم."};
    }
    return null;
  }
  const rcard = (R, open) => `<div class="pv${open ? " open" : ""}" data-pv><div class="fl3"><div class="face back"><img src="${BACK}" alt=""><span class="tap">اضغط لترى نتيجتك</span></div>
    <div class="face front rc-${R.k}"><span class="lk">${ILOCK}تراها أنت فقط</span><span class="vd">${R.vi}${R.v}</span>${ICO(R.ic)}<h4>${R.h}</h4><p>${R.p}</p></div></div></div>`;
  const hnKey = () => "hn" + S.code + ":" + S.pub.game + ":" + S.pub.day;
  function vDawn(){
    const m = S.me, nw = S.pub.news || {};
    // المشرف يرى نتيجة مهمته أولاً (مثل الجميع)، ثم يضغط «التالي» فتظهر أخبار الليل ليقرأها
    if (m.leader && !seen.has(hnKey())) return {bg: "d", dk: "dk", nav: true, html: top(1) + `<div class="mh"><b>نتيجة مهمتك</b><small>لا تُظهر هاتفك لأحد</small></div>` + rcard(myResult(nw), false)
      + `<div class="dots2"><i class="on"></i><i></i></div>` + note("أنت المشرف: انظر نتيجتك أولاً، ثم <b>اعرض أخبار الليل</b> واقرأها على الجميع") + SP + errH() + btn("hnews", "التالي: أخبار الليل", "iv")};
    const R = nightRows(nw), k = "dawnfx" + S.code + ":" + S.pub.game + ":" + S.pub.day, anim = !seen.has(k);
    if (anim) { mark(k); setTimeout(() => { last = ""; }, 2600); }
    if (m.leader) {
      const hero = R[0], rest = R.slice(1);
      const heroH = hero.card ? `<div class="hero r${anim ? " an" : ""}"><img class="ci" src="${IMG(hero.card)}" alt=""><div><i>${hero.cat}</i><b>${hero.t}</b><span>${hero.s}</span></div></div>`
        : `<div class="hero g${anim ? " an" : ""}">${ICO(hero.ic)}<div><i>${hero.cat}</i><b>${hero.t}</b><span>${hero.s}</span></div></div>`;
      const cell = (x, i) => x.ds ? `<div class="it y w${anim ? " an" : ""}" style="--d:${.5 + i * .2}s">${ICO(x.ic)}<div class="bw"><i>${x.cat}</i><div class="bars">${x.ds.map(d => `<div class="bar"><b>${e(d.id === m.id ? "أنت" : d.name)}</b><u><em style="width:100%"></em></u><span>${nVotes(d.n || 1)}</span></div>`).join("")}</div></div></div>`
        : `<div class="it ${x.k}${x.k === "g" || x.k === "r" ? " w" : ""}${anim ? " an" : ""}" style="--d:${.5 + i * .2}s">${ICO(x.ic)}<div><i>${x.cat}</i><b>${x.t}</b></div></div>`;
      return {bg: "d", dk: "dk", nav: true, html: top(1) + `<div class="mh"><b>ماذا حدث في الليل؟</b></div><div class="hostp">أنت المشرف · اقرأه على الجميع</div>` + heroH
        + `<div class="g2">${rest.map(cell).join("")}</div>` + SP + errH() + `<button class="lnk" data-g="myres">نتيجة مهمتك أنت</button>` + btn("daystart", "ابدأ النهار", "iv")};
    }
    const RC = myResult(nw);
    return {bg: "d", dk: "dk", nav: true, html: top(1) + `<div class="mh"><b>نتيجة مهمتك</b><small>لا تُظهر هاتفك لأحد</small></div>` + rcard(RC, false)
      + note("كل الأخبار في «المدينة»") + SP + note(`${boss()} يقرأ الأخبار ويبدأ النهار`)};
  }

  /* ---------- النهاية ---------- */
  function vEnd(){
    const good = S.pub.winner === "good", m = S.me, won = good ? !BAD(m.role) : BAD(m.role), k = "end" + S.code + ":" + S.pub.game, anim = !seen.has(k);
    if (anim) { mark(k); setTimeout(() => flipSnd(.7), 200); setTimeout(() => { last = ""; }, 3000); }
    const fanR = good ? ["assas", "cit", "asi"] : (S.players.filter(p => BAD(p.role)).map(p => p.role).sort().reverse().slice(0, 3));
    const cls = fanR.length === 1 ? ["b"] : fanR.length === 2 ? ["two-a", "two-b"] : ["a", "b", "c"];
    const rounds = Math.max(1, (S.pub.hist || []).filter(h => h.kind === "night").length);
    return {bg: good ? "d" : "n", dk: good ? "endg" : "endb", nav: true, html: `<div class="endw${anim ? " an" : ""}${good ? " good" : " bad"}">
      <span class="badge ${won ? "w" : "l"}">${won ? ITROPHY + "فزت!" : "خسرت هذه المرة"}</span>
      <div class="fan">${fanR.map((r, i) => `<img class="${cls[i]}" src="${IMG(r)}" alt="" style="--d:${.1 + i * .15}s">`).join("")}</div>
      <div class="ettl"><b>${good ? "انتصرت المدينة" : "انتصر الصعاليك"}</b><small>${good ? "خرج كل الصعاليك من المدينة" : "صار عدد الصعاليك مثل عدد الصالحين"}</small></div>
      <div class="lst"><div class="h"><span>كل الكروت</span><span>${nPl(S.players.length)} · ${rounds === 1 ? "ليلة واحدة" : rounds === 2 ? "ليلتان" : rounds + " ليالٍ"}</span></div>
        <div class="eg">${S.players.map(p => `<div class="p${p.alive ? "" : " dead"}${(good ? !BAD(p.role) : BAD(p.role)) ? " win" : ""}${p.id === m.id ? " mine" : ""}"><img src="${IMG(p.role)}" alt=""><b>${e(p.id === m.id ? "أنت" : p.name)}</b></div>`).join("")}</div></div></div>`
      + SP + errH() + ((S.tl || []).length ? `<button class="btn ln" data-g="story">${ICO("book")}ماذا حدث فعلاً؟</button><div class="gap"></div>` : "")
      + (m.host ? btn("start", "لعبة جديدة") : note(`${boss()} يبدأ اللعبة الجديدة`))};
  }

  /* ---------- كرتي والمدينة (من الشريط السفلي) ---------- */
  function vMine(){
    return {bg: "n", dk: "", nav: true, html: top(trackOf()) + `<div class="sp2"></div>` + cardPanel(S.me.role, ui.open === true, false) + SP};
  }
  function newsKey(){ return "g2n:" + S.code + ":" + S.pub.game; }
  function newsStore(){ try { return JSON.parse(localStorage.getItem(newsKey()) || "{}"); } catch { return {}; } }
  // نحفظ أخبار كل ليلة ونتيجتي فيها على الهاتف، لنعرضها في «المدينة» طوال اللعبة
  function saveNews(){
    const nw = S.pub.news; if (!nw) return;
    const hs = S.pub.hist || [], ln = hs[hs.length - 1]; let d = null;
    if (S.phase === "dawn") d = S.pub.day; else if (S.phase === "day") d = (S.pub.day || 1) - 1; else if (S.phase === "end" && ln && ln.kind === "night") d = ln.day;
    if (d == null || d < 1) return;
    const st = newsStore(); if (st[d] && st[d].nw) return;
    let mine = null; if (S.phase === "dawn" || S.phase === "end") { try { const r = myResult(nw); mine = {ic: r.ic, h: r.h, k: r.k}; } catch {} }
    st[d] = {nw, mine}; try { localStorage.setItem(newsKey(), JSON.stringify(st)); } catch {}
  }
  function vCity(){
    const st = newsStore(), cards = [], hs = S.pub.hist || [], n = S.players.length;
    const outs = []; let revealedBad = 0;
    hs.forEach(h => {
      if (h.kind === "night") {
        const sv = st[h.day], nw = sv && (sv.nw || sv), R = nw ? nightRows(nw) : [h.victim ? {k: "r", ic: "kill", card: h.role, cat: "قُتل الليلة", t: `<b>${e(h.victim)}</b>`, s: "الكرت: " + (RN[h.role] || "")} : {k: "g", ic: "shield", cat: "نجت الضحية", t: "لم يمت أحد", s: ""}];
        if (BAD(h.role)) revealedBad++;
        const hero = R[0], rows = R.slice(1);
        const top1 = hero.card ? `<div class="vic"><img src="${IMG(hero.card)}" alt=""><div><i>${hero.cat}</i><b>${hero.t}</b><small>${hero.s}</small></div></div>`
          : `<div class="vic g">${ICO(hero.ic)}<div><i>${hero.cat}</i><b>${hero.t}</b><small>${hero.s || ""}</small></div></div>`;
        const mine = sv && sv.mine ? `<div class="row me">${ICO(sv.mine.ic)}<p><span class="lk2">${ILOCK}نتيجتك</span>${sv.mine.h}</p></div>` : "";
        cards.push(`<div class="ac"><div class="inn"><div class="hdi">${ICO("moon")}<b>الليلة ${h.day}</b></div>${top1}${rows.map(x => `<div class="row">${ICO(x.ic)}<p>${x.line || x.t}</p></div>`).join("")}${mine}</div></div>`);
      } else if (h.kind === "out") {
        if (BAD(h.role)) revealedBad++;
        const left = Math.max(0, badTotal(n) - revealedBad - S.players.filter(p => !p.alive && BAD(p.role)).length * 0);
        cards.push(`<div class="ac day"><div class="inn"><div class="hdi">${ICO("sun")}<b>النهار ${h.day}</b></div><div class="out"><i>خرج بالتصويت</i><img class="cimg${BAD(h.role) ? " bad" : ""}" src="${IMG(h.role)}" alt=""><b>${e(h.name)}</b>
          <span class="tag${BAD(h.role) ? "" : " ok"}">${BAD(h.role) ? "من الصعاليك" : RN[h.role] || ""}</span><p>${BAD(h.role) ? "أصابت المدينة!" : "أخطأت المدينة"}<br>${left ? `بقي ${left === 1 ? "صعلوك واحد" : left === 2 ? "صعلوكان" : left + " صعاليك"}` : "لم يبقَ صعاليك"}</p></div></div></div>`);
      } else {
        if (BAD(h.role)) revealedBad++;
        outs.push(h);
        cards.push(`<div class="ac day"><div class="inn"><div class="hdi">${ICO("door")}<b>${h.kind === "kicked" ? "خرج من اللعبة" : "غادر اللعبة"}</b></div><div class="out"><img class="cimg" src="${IMG(h.role)}" alt=""><b>${e(h.name)}</b><span class="tag ok">${RN[h.role] || ""}</span></div></div></div>`);
      }
    });
    if ((S.pub.day || 0) >= 1) cards.unshift(`<div class="ac day"><div class="inn"><div class="hdi">${ICO("sun")}<b>النهار 1</b></div><div class="out"><i>يوم التعارف</i><p>تعارفتم وتكلّمتم<br>لا تصويت في اليوم الأول</p></div></div></div>`);
    cards.reverse();
    const nC = cards.length;
    return {bg: "n", dk: "dk", nav: true, html: top(trackOf()) + `<div class="mh"><b>المدينة</b><small>${nC > 1 ? "كرت لكل ليلة ونهار · اسحب للتنقّل" : "كل ما حدث في المدينة"}</small></div>`
      + (nC ? `<div class="car" data-car>${cards.join("")}</div><div class="cdots">${cards.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : hd("لم يحدث شيء بعد", "")) + SP};
  }

  /* ---------- النوافذ: القائمة، الخروج، القواعد، إخراج لاعب، القصة ---------- */
  function openSheet(h){ V.sb.innerHTML = `<span class="grab"></span>` + h; V.s.classList.add("on"); wireSheet(); }
  function closeSheet(){ if (!V.s) return; V.s.classList.remove("on"); V.sb.innerHTML = ""; }
  const item = (g, icon, t, s, cls = "") => `<button class="it2 ${cls}" data-g="${g}"><span class="ic">${icon}</span><span class="tx"><b>${t}</b><small>${s}</small></span><span class="ch2">${ICHEV}</span></button>`;
  function sheetRules(){
    openSheet(`<div class="st">القواعد</div>
      <p class="rule"><b>الهدف:</b> الصالحون يفوزون إذا أخرجوا كل الصعاليك. والصعاليك يفوزون إذا صار عددهم مثل عدد الصالحين.</p>
      <p class="rule"><b>الليل:</b> كل لاعب يختار اسماً على هاتفه. الصعاليك يختارون من يقتلون. شيخ الصعاليك يمنع لاعباً من الكلام. الآسي يحمي لاعباً. العسّاس يسأل عن لاعب. والمواطن يختار من يشكّ فيه. الليلة الأولى بلا قتل.</p>
      <p class="rule"><b>الصباح:</b> المشرف يقرأ الأخبار على الجميع، وكل لاعب يرى نتيجة مهمته. كل شيء محفوظ في «المدينة».</p>
      <p class="rule"><b>النهار:</b> تتكلمون، ثم تصوّتون برفع الأيدي، ويخرج لاعب واحد. المشرف يختار الاسم على هاتفه فينكشف الكرت.</p>
      <button class="btn iv" data-g="close">فهمت</button>`);
  }
  function sheetMenu(){
    const inGame = !["lobby", "end"].includes(S.phase), on = typeof sndOn === "undefined" || sndOn;
    openSheet(`<div class="rh"><span class="ic">${ICO("city")}</span><div><b>${e(cityName())}</b><small>الغرفة ${e(S.code)} · ${nPl(S.players.length)}</small></div></div>
      ${item("rules", ICO("book"), "القواعد", "كيف نلعب، في دقيقة")}
      ${item("sound", ISND(on), on ? "الصوت يعمل" : "الصوت مغلق", on ? "اضغط لإيقاف الأصوات" : "اضغط لتشغيل الأصوات")}
      ${S.me.host && inGame ? item("kicklist", IUSERX, "إخراج لاعب", "إذا انقطع عنه الإنترنت") : ""}
      ${item("leave", ICO("door"), inGame ? "مغادرة اللعبة" : "مغادرة الغرفة", inGame && S.me.alive ? "تخرج ويُكشف كرتك" : "تستطيع الدخول مرة أخرى", "lv")}`);
  }
  function sheetLeave(){
    const inGame = !["lobby", "end"].includes(S.phase) && S.me.alive;
    openSheet(`<div class="cf"><span class="door">${ICO("door")}</span><h3>${inGame ? "تخرج من اللعبة؟" : S.me.host && S.phase === "lobby" ? "تغلق الغرفة وتخرج؟" : "تخرج من الغرفة؟"}</h3>
      <p>${inGame ? "اللعبة ما زالت قائمة، ولا تستطيع الرجوع إليها." : S.me.host && S.phase === "lobby" ? "أصحابك سيحتاجون غرفة جديدة." : "تستطيع أن تدخل مرة أخرى بنفس الرقم."}</p>
      ${inGame ? `<div class="warn"><img src="${BACK}" alt="">ينكشف كرتك للجميع عند خروجك</div>` : ""}
      <button class="btn" data-g="leaveyes">نعم، أخرج</button><button class="btn ln" data-g="close">لا، ابقَ</button></div>`);
  }
  function sheetKick(){
    const ps = alive().filter(p => p.id !== S.me.id);
    openSheet(`<div class="st">إخراج لاعب</div><div class="ss">الإخراج يتمّ إذا وافق نصف اللاعبين. استعمله فقط عند انقطاع الإنترنت عن لاعب، أو عند رفض الخروج.</div>
      ${ps.map(p => `<button class="it" data-kick="${p.id}">${e(p.name)}</button>`).join("")}<button class="btn ln" data-g="close">رجوع</button>`);
  }
  function sheetLobbyKick(id){
    const p = pl(id); if (!p) return;
    openSheet(`<div class="st">${e(p.name)}</div><button class="it red" data-kick="${p.id}">إخراج من الغرفة</button><button class="btn ln" data-g="close">رجوع</button>`);
  }
  function sheetMyRes(){
    openSheet(`<div class="st">نتيجة مهمتك</div><div class="pvw">${rcard(myResult(S.pub.news || {}), true)}</div><button class="btn ln" data-g="close">إغلاق</button>`);
  }
  // القصة الكاملة في النهاية: ليلة بليلة، من اختار من
  function sheetStory(){
    const N = x => x ? `<b>${e(x.id === S.me.id ? "أنت" : x.name)}</b>` : "", names = a => a.map(x => e(x.id === S.me.id ? "أنت" : x.name)).join(" و"), out = [];
    (S.tl || []).forEach(ev => {
      if (ev.k === "night") {
        const L = [];
        if (ev.kill) L.push(`اختيار الصعاليك (${names(ev.kill.by || [])}): ${N(ev.kill)} ← ${ev.kill.died ? `<span class="bad">قُتل</span>` : `<span class="good">نجا</span>`}`);
        if (ev.mute) L.push(`منع الكلام (${names([ev.mute.by])}): ${N(ev.mute.t)}`);
        if (ev.save) L.push(`حماية الآسي (${names([ev.save.by])}): ${N(ev.save.t)}${ev.save.ok ? ` ← <span class="good">أنقذه</span>` : ""}`);
        (ev.checks || []).forEach(c => L.push(`سؤال العسّاس (${names([c.by])}): ${N(c.t)} ← ${c.bad ? `<span class="bad">من الصعاليك</span>` : "من الصالحين"}`));
        if (L.length) out.push(`<div class="sg"><i>الليلة ${ev.n}</i>${L.map(l => `<p>${l}</p>`).join("")}</div>`);
      } else if (ev.k === "out") out.push(`<div class="sg"><i>النهار ${ev.n}</i><p>خرج بالتصويت: ${N(ev)} ← <span class="${BAD(ev.role) ? "bad" : "good"}">${RN[ev.role] || ""}</span></p></div>`);
    });
    openSheet(`<div class="st">ماذا حدث فعلاً؟</div>${out.join("") || `<div class="ss">لا شيء</div>`}<button class="btn ln" data-g="close">إغلاق</button>`);
  }
  function wireSheet(){
    V.sb.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    V.sb.querySelectorAll("[data-kick]").forEach(b => b.onclick = () => { closeSheet(); act("kick", {id: b.dataset.kick}); });
    wirePV(V.sb);
  }
  async function leaveNow(){
    closeSheet();
    try { await api({act: "leave", token: sess.token}); } catch {}
    try { tab = 0; } catch {} quit();
  }

  /* ---------- الأزرار ---------- */
  function go(k){
    switch (k) {
      case "menu": return sheetMenu();
      case "rules": return sheetRules();
      case "story": return sheetStory();
      case "kicklist": return sheetKick();
      case "myres": return sheetMyRes();
      case "hnews": mark(hnKey()); return paint(true);
      case "close": return closeSheet();
      case "leave": return sheetLeave();
      case "leaveyes": return leaveNow();
      case "sound": { try { sndOn = !sndOn; localStorage.setItem("samar_snd", sndOn ? "1" : "0"); if (sndOn) flipSnd(); } catch {} return sheetMenu(); }
      case "copy": { const u = location.origin + "/play/#" + S.code; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => { const c = V.c.querySelector("[data-cp]"); if (c) c.textContent = "نُسخ الرابط"; }).catch(() => {}); return; }
      case "game": ui.tab = "game"; return paint(true);
      case "start": return act("start");
      case "ready": return act("ready", {}, s => { const p = s.players.find(x => x.id === s.me.id); if (p) p.ready = true; });
      case "begin": return act("begin");
      case "sleep": ui.mode = ""; return act("sleep");
      case "wake": return act("wake");
      case "daystart": return act("daystart");
      case "vo": ui.mode = "vo"; ui.pick = null; return paint(true);
      case "back": ui.mode = ""; ui.pick = null; return paint(true);
      case "voteout": { const id = ui.pick; ui.mode = ""; ui.pick = null; return act("voteout", {id}); }
      case "kill": case "pick": { const t = ui.pick; ui.pick = null; return act("night", {t}, s => { s.me.night = {...(s.me.night || {}), t}; }); }
      case "sil": { const sid = ui.pick; ui.pick = null; return act("night", {s: sid}, s => { s.me.night = {...(s.me.night || {}), s: sid}; }); }
    }
  }
  // كرت النتيجة: يُقلب بالضغط، ويرجع مقلوباً وحده بعد 8 ثوانٍ
  function wirePV(root){
    root.querySelectorAll("[data-pv]").forEach(c => c.onclick = () => {
      const open = !c.classList.contains("open"); c.classList.toggle("open", open); flipSnd(.5); buzz(15);
      clearTimeout(rcT); if (open && !c.closest(".pvw")) rcT = setTimeout(() => { if (c.isConnected) { c.classList.remove("open"); flipSnd(.4); } }, 8000);
    });
  }
  function wire(){
    V.c.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    V.c.querySelectorAll(".t.can").forEach(c => c.onclick = () => { ui.pick = c.dataset.p; buzz(10); paint(true); });
    V.c.querySelectorAll("[data-k]").forEach(c => c.onclick = () => sheetLobbyKick(c.dataset.k));
    V.c.querySelectorAll(".dk.can").forEach(c => c.onclick = () => { if (pending || ui.picked != null) return; const i = +c.dataset.i; ui.picked = i; buzz(30); act("pick", {i}, s => { s.pub.taken = [...(s.pub.taken || []), i]; }); });
    wirePV(V.c);
    const tg = V.c.querySelector("[data-tgl]");
    if (tg) tg.onclick = () => {
      const open = tg.classList.contains("hid"); tg.classList.remove("fresh"); tg.classList.toggle("hid", !open); ui.open = open; buzz(15); flipSnd(.5);
      const h = V.c.querySelector("[data-hn]"); if (h) h.textContent = open ? "اضغط على الكرت لتخفيه" : "اضغط على الكرت لتراه";
      try { last = view().html; } catch {}
    };
    const car = V.c.querySelector("[data-car]");
    if (car) car.onscroll = () => { const cs = [...car.children], mid = car.getBoundingClientRect().left + car.clientWidth / 2; let bi = 0, bd = 1e9; cs.forEach((c, i) => { const r = c.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; bi = i; } }); V.c.querySelectorAll(".cdots i").forEach((d, i) => d.classList.toggle("on", i === bi)); };
  }

  /* ---------- الانتقال بين المراحل: فيديو الليل/الصباح وصوته، ثم جملة كبيرة في وسط السماء ---------- */
  let tq = Promise.resolve();
  function trans(vid, t1, t2){
    tq = tq.then(() => new Promise(done => {
      const o = V.o, ot = o.querySelector(".ot"); ot.querySelector(".h1").textContent = t1; ot.querySelector(".h2").textContent = t2 || ""; ot.classList.remove("in");
      o.classList.add("on"); el.classList.add("hold"); requestAnimationFrame(() => o.classList.add("vis"));
      snd(vid === "nightfall" ? "dusk" : "dawn", .7);
      const show = () => { ot.classList.add("in"); setTimeout(() => { o.classList.remove("vis"); setTimeout(() => { o.classList.remove("on"); el.classList.remove("hold"); V.vid.removeAttribute("src"); done(); }, 520); }, 1900); };
      const src = V[vid];
      if (src) { V.vid.src = src; V.vid.currentTime = 0; let fired = false; const fin = () => { if (!fired) { fired = true; show(); } };
        V.vid.onended = fin; V.vid.play().catch(fin); setTimeout(fin, 7000); }
      else { V.vid.removeAttribute("src"); show(); }
    }));
  }
  function transitions(){
    const ph = S.phase, g = S.pub.game, was = prevGame === g ? prevPh : null, k = `${S.code}:${g}:${ph}:${S.pub.day}`;
    if (was && was !== ph && !seen.has(k)) {
      mark(k);
      if (ph === "night") trans("nightfall", "حلّ الليل", "الجولة " + round());
      else if (ph === "dawn") trans("sunrise", "طلع الصباح", "الجولة " + round());
      else if (ph === "day" && was === "cards") trans("sunrise", "بدأت اللعبة", "يوم التعارف");
    }
    prevPh = ph; prevGame = g;
  }
  // الكروت تبدأ رزمة واحدة في الوسط، تُخلط ثلاث مرات، ثم تتوزّع على الطاولة كرتاً بعد كرت
  function shuffleDeal(){
    const deck = V.c.querySelector(".deck"); if (!deck || !deck.animate) return;
    const D = deck.getBoundingClientRect(), cx = D.left + D.width / 2, cy = D.top + D.height / 2, cards = [...deck.querySelectorAll(".dk")];
    deck.classList.add("busy"); const SH = 1500, GAP = 70, FLY = 420, total = SH + cards.length * GAP + FLY;
    cards.forEach((c, i) => { const r = c.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2), s = (i % 2 ? 1 : -1) * r.width * .62, rot = (i % 2 ? 1 : -1) * 7;
      const T = SH + i * GAP + FLY, at = x => x / T, home = `translate(${dx}px,${dy - i * .6}px)`, out = `translate(${dx + s}px,${dy}px) rotate(${rot}deg)`;
      c.style.zIndex = String(i % 2 ? 40 - i : 20 + i);
      c.animate([{transform: home, offset: 0}, {transform: out, offset: at(220)}, {transform: home, offset: at(480)}, {transform: out, offset: at(720)}, {transform: home, offset: at(980)}, {transform: out, offset: at(1200)}, {transform: home, offset: at(SH)}, {transform: home, offset: at(SH + i * GAP)}, {transform: "none", offset: 1}],
        {duration: T, easing: "ease-in-out", fill: "backwards"}).onfinish = () => { c.style.zIndex = ""; }; });
    [200, 700, 1200].forEach(ms => setTimeout(() => { buzz(12); flipSnd(.35); }, ms));
    setTimeout(() => deck.classList.remove("busy"), total);
  }

  /* ---------- الرسم ---------- */
  const navOk = () => !!S.me.role && ["day", "night", "dawn", "out", "end"].includes(S.phase);
  function view(){
    if (ui.tab !== "game" && navOk()) return ui.tab === "mine" ? vMine() : vCity();
    return ({lobby: vLobby, cards: vCards, day: vDay, out: vOut, night: vNight, dawn: vDawn, end: vEnd}[S.phase] || vLobby)();
  }
  function paint(force){
    const v = view();
    el.classList.toggle("day", v.bg === "d"); el.dataset.dk = v.dk || ""; el.classList.toggle("hasnav", !!v.nav);
    V.nav.querySelectorAll("button").forEach(b => b.classList.toggle("on", !!v.nav && ui.tab === b.dataset.n));
    if (!force && v.html === last) return;
    const keepOpen = [...V.c.querySelectorAll("[data-pv].open")].length > 0;
    last = v.html; const y = V.c.scrollTop; V.c.innerHTML = v.html; V.c.scrollTop = y; wire();
    if (keepOpen) V.c.querySelectorAll("[data-pv]").forEach(c => c.classList.add("open"));
    if (v.deal && !seen.has(v.deal)) { mark(v.deal); shuffleDeal(); }
  }
  function handles(){ return !!(S && S.me); }
  function sync(){
    if (!handles()) { if (el) el.classList.remove("on"); document.body.classList.remove("g2on"); return; }
    build(); if (typeof tab !== "undefined" && tab !== 0) tab = 0;
    el.classList.add("on"); document.body.classList.add("g2on");
    const k = `${S.phase}:${S.pub.game}:${S.pub.day}`; if (k !== ui.key) { ui = {pick: null, mode: "", key: k, tab: "game"}; takenAt = {}; deckShown = false; closeSheet(); }
    try { saveNews(); } catch {}
    transitions(); paint();
  }
  window.Stage = {handles, sync, hide: () => { if (el) el.classList.remove("on"); document.body.classList.remove("g2on"); }, busy: () => false, journalHTML: () => "", wireJournal(){}, badge: () => "", canVO: () => false, voAsk(){}, rulesHTML: () => "", wireRules(){}};
})();
