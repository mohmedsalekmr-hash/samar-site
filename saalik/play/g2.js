/* صعاليك · الواجهة الجديدة (النسخة البسيطة)
   كل شاشة تجيب عن سؤالين فقط: «أين نحن؟» (الشريط في الأعلى) و«ماذا أفعل الآن؟» (جملة كبيرة وزر واحد).
   اللغة: كلمات سهلة، وصيغة «عنوان: الاسم» حتى تصحّ للذكور والإناث.
   تعتمد على متغيرات الصفحة: S, act, tab, err, pending, esc, leaveSheet */
(() => {
  const IMG = r => `/img/c-${r === "shsal" ? "cit" : r}.webp`, BACK = "/img/c-back.webp";
  const RN = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", shsal: "مواطن صالح", asi: "الآسي", assas: "العسّاس"};
  const RD = {
    cit: "كل ليلة تختار من تشكّ فيه.<br>في النهار ساعد المدينة لتُخرج الصعاليك.",
    shsal: "كل ليلة تختار من تشكّ فيه.<br>في النهار ساعد المدينة لتُخرج الصعاليك.",
    saal: "أنت من الصعاليك. كل ليلة تختار مع رفاقك من تقتلون.<br>في النهار لا تكشف نفسك.",
    shsaal: "أنت رئيس الصعاليك. كل ليلة تمنع لاعباً من الكلام.<br>العسّاس يراك صعلوكاً.",
    asi: "كل ليلة تحمي لاعباً من القتل.<br>لا تحمي نفس الاسم ليلتين.",
    assas: "كل ليلة تختار لاعباً واحداً.<br>في الصباح تعرف: صعلوك أم لا. الجواب هنا في «كرتي».",
  };
  const BAD = r => r === "saal" || r === "shsaal";
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const e = t => esc(t);
  const nVotes = n => n === 1 ? "صوت واحد" : n === 2 ? "صوتان" : n <= 10 ? n + " أصوات" : n + " صوتاً";
  const ICARD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5.5" width="11" height="15" rx="2"/><path d="M8.5 5.5V4.5A1.5 1.5 0 0 1 10 3h8.5A1.5 1.5 0 0 1 20 4.5V16a1.5 1.5 0 0 1-1.5 1.5H15"/><path d="M9.5 10.2l2.1 2.8-2.1 2.8-2.1-2.8z" fill="currentColor" stroke="none"/></svg>`;
  const ICITY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 20.5h19"/><path d="M4 20.5V13h5v7.5"/><path d="M9 20.5V8.5h6v12"/><path d="M15 20.5V14h5v6.5"/><path d="M12 12v0M12 15.5v0M6.5 16.5v0M17.5 17v0" stroke-width="2.2"/><path d="M19.6 3a3 3 0 1 0 1.9 5.3A2.5 2.5 0 0 1 19.6 3z" fill="currentColor" stroke="none"/></svg>`;
  const IMENU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>`;
  const ISUN = `<svg class="isun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></svg>`;
  const IMOON = `<svg class="imoon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`;
  const MUTE = `<img src="/img/fx/mute.svg" alt="">`;

  let el, V = {}, last = "", ui = {pick: null, mode: "", key: "", tab: "game"}, prevPh = null, prevGame = null;
  let takenAt = {}, deckShown = false;
  const chipSeen = new Set(), seenChip = id => { const s = chipSeen.has(id); chipSeen.add(id); return s; };
  let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem("g2_seen") || "[]")); } catch { seen = new Set(); }
  const mark = k => { seen.add(k); try { sessionStorage.setItem("g2_seen", JSON.stringify([...seen].slice(-60))); } catch {} };

  function build(){
    if (el) return;
    // داخل Shadow DOM: لا تؤثر عليها أنماط الصفحة القديمة، فلا يتداخل شيء
    const host = document.createElement("div"); host.id = "g2host"; document.body.appendChild(host);
    const root = host.attachShadow({mode: "open"}), css = [...document.querySelectorAll('link[rel="stylesheet"]')].find(l => /g2\.css/.test(l.href));
    root.innerHTML = `<link rel="stylesheet" href="${css ? css.href : "/play/g2.css"}"><div id="g2"></div>`;
    el = root.getElementById("g2");
    el.innerHTML = `<img class="bg n" src="/img/bg/night.webp" alt=""><img class="bg d" src="/img/bg/sunrise.webp" alt=""><div class="sh"></div>
      <div class="col" id="g2c"></div>
      <div class="nav"><button data-n="mine">${ICARD}<span>كرتي</span></button><button data-n="game">${IMOON}${ISUN}<span>اللعبة</span></button><button data-n="city">${ICITY}<span>المدينة</span></button></div>
      <div class="ov" id="g2o"><video muted playsinline preload="auto"></video><div class="ot"><div class="h1"></div><div class="h2"></div></div></div>
      <div class="sheet" id="g2s"><div class="sb" id="g2sb"></div></div>`;
    V.c = el.querySelector("#g2c"); V.o = el.querySelector("#g2o"); V.vid = V.o.querySelector("video"); V.s = el.querySelector("#g2s"); V.sb = el.querySelector("#g2sb"); V.nav = el.querySelector(".nav");
    V.s.onclick = ev => { if (ev.target === V.s) closeSheet(); };
    V.nav.querySelectorAll("button").forEach(b => b.onclick = () => { const t = b.dataset.n; if (ui.tab === t) return; ui.tab = t; ui.open = false; buzz(10); V.c.scrollTop = 0; paint(true); });
    ["sunrise", "nightfall"].forEach(k => fetch(`/img/bg/${k}.mp4`).then(r => r.blob()).then(b => V[k] = URL.createObjectURL(b)).catch(() => {}));
  }

  /* ---------- مساعدات العرض ---------- */
  const me = () => S.players.find(p => p.id === S.me.id) || {};
  const alive = () => S.players.filter(p => p.alive);
  const nm = id => { const p = S.players.find(x => x.id === id); return p ? (p.id === S.me.id ? "أنت" : p.name) : ""; };
  const round = () => S.phase === "dawn" ? (S.pub.day || 0) + 1 : (S.pub.day || 1);
  const trackOf = () => ({night: 0, dawn: 1, day: 2, out: 2})[S.phase];
  const dawnKey = () => "dawn" + S.code + ":" + S.pub.game + ":" + S.pub.day;
  // السطر الأعلى: الجولة على اليمين، المراحل في الوسط تماماً، القائمة على اليسار
  function top(track){
    return `<div class="top"><span class="rd">${track === undefined ? "" : "الجولة " + round()}</span>${track === undefined ? "<span></span>" : `<div class="trk">${["الليل", "الصباح", "النهار"].map((t, i) => `<span class="${i === track ? "on" + (i ? " d" : "") : ""}">${t}</span>`).join("")}</div>`}<button class="mn" data-g="menu" aria-label="القائمة">${IMENU}</button></div>`;
  }
  const SP = `<div class="sp"></div>`;
  const boss = () => { const h = S.players.find(p => p.host && !p.bot); return h ? `<b>${e(h.name)}</b> (المشرف)` : "المشرف"; };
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
      return `<div class="t ${o.cls || ""}${p.id === S.me.id ? " me" : ""}${o.can ? " can" : ""}" ${o.can ? `data-p="${p.id}"` : ""}><b>${e(p.id === S.me.id ? "أنت" : p.name)}</b><div class="w"><img src="${o.img || BACK}" alt="">${o.mt ? `<span class="mt">${o.mt}</span>` : ""}</div></div>`; }).join("")}</div>`;
  }
  function mates(){
    const t = (S.me.team || []).filter(x => x.alive);
    return BAD(S.me.role) && t.length ? `<span class="lg red">رفاقك: ${t.map(x => e(x.name)).join("، ")}</span>` : "";
  }
  function logH(){
    const lg = (S.me.log || []).filter(l => l.ans);
    return S.me.role === "assas" && lg.length ? `<span class="lg">${lg.map(l => `${e(l.name)}: ${l.ans === "صعلوك" ? `<i>صعلوك</i>` : "ليس صعلوكاً"}`).join(" · ")}</span>` : "";
  }
  // الكرت كبير في الوسط: تضغط عليه فيختفي، وتضغط مرة أخرى فيظهر
  function cardPanel(role, open, fresh){
    return `<div class="hd"><div class="h1" data-h1>${open ? "هذا كرتك" : "كرتك مخفي"}</div><div class="h2" data-h2>${open ? "اضغط على الكرت لتخفيه" : "اضغط على الكرت لتراه"}</div></div>
      <div class="big tgl" data-tgl><div class="fl${fresh ? " go" : open ? " done" : ""}" style="--d:.35s"><img class="fb" src="${BACK}" alt=""><img class="ff" src="${IMG(role)}" alt=""></div></div>
      <div class="desc${fresh ? " late" : ""}" data-desc style="--d:1.1s;${open ? "" : "visibility:hidden"}"><b>${RN[role]}</b>${RD[role]}${mates()}${logH()}</div>`;
  }

  /* ---------- الشاشات ---------- */
  function vLobby(){
    const ps = S.players, n = ps.length, host = S.me.host;
    return {bg: "n", dk: "dk", html: top() + SP + `<div class="hd"><div class="h2">رقم الغرفة</div><div class="code">${e(S.code)}</div><div class="h2">اطلب من أصدقائك إدخال هذا الرقم</div></div>
      <div class="chips">${ps.map(p => `<span class="${seenChip(p.id) ? "" : "pop "}${p.id === S.me.id ? "me" : ""}${host && p.id !== S.me.id ? " can" : ""}" ${host && p.id !== S.me.id ? `data-k="${p.id}"` : ""}>${e(p.id === S.me.id ? "أنت" : p.name)}</span>`).join("")}</div>
      ${note(`عدد اللاعبين: ${n}` + (host ? "" : ` · ${boss()} سيبدأ اللعبة`))}${SP}${errH()}
      <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(`تعال العب صعاليك معنا!\nرقم الغرفة: ${S.code}\n${location.origin}/play/#${S.code}`)}" target="_blank" rel="noopener">أرسل الرقم في واتساب</a>
      ${host ? `<div class="gap"></div>` + (n < 3 ? btn("x", "ننتظر 3 لاعبين على الأقل", "off") : btn("start", "ابدأ اللعبة")) : ""}`};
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
      if (fresh) { mark(fk); setTimeout(() => buzz(40), 700); setTimeout(() => { last = ""; }, 2500); }
      return {bg: "n", dk: "dk2", html: top() + SP + cardPanel(m.role, fresh || ui.open !== false, fresh) + SP + errH() + `<div class="${fresh ? "late" : ""}" style="--d:1.5s;flex:none">${btn("ready", "جاهز")}</div>`};
    }
    const all = rn === total;
    return {bg: "n", dk: "dk", html: top() + SP + hd("ننتظر الباقين", `جاهز ${rn} من ${total}`) + `<div class="big"><div class="fl"><img class="fb" src="${BACK}" alt=""></div></div>` + SP + errH()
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
    const g = tiles(S.players, p => p.alive ? (p.id === muted ? {mt: "بلا كلام", cls: "mu"} : dbt.includes(p.id) ? {mt: "شكّ", cls: "db"} : {}) : {cls: "dead", img: IMG(p.role)}, false, true);
    if (m.leader) return {bg: "d", nav: true, html: top(2) + SP + hd(h1, h2, cls) + g + SP + errH() + (first ? btn("sleep", "ابدأ الليل") : btn("vo", "اختر من خرج بالتصويت"))};
    return {bg: "d", nav: true, html: top(2) + SP + hd(h1, h2, cls) + g + note(first ? `${boss()} سيبدأ الليل` : `${boss()} يختار من خرج بالتصويت`) + SP};
  }
  function vOut(){
    const o = S.pub.out || {}, m = S.me, mine = o.id === m.id, k = "out" + S.code + ":" + S.pub.game + ":" + o.id, anim = !seen.has(k), bad = BAD(o.role);
    if (anim) { mark(k); setTimeout(() => buzz(bad ? [80, 60, 160] : 60), 2300); setTimeout(() => { last = ""; }, 4000); }
    return {bg: "d", dk: "dk", nav: true, html: top(2) + SP + `<div class="hd"><div class="h2">خرج بالتصويت</div><div class="h1 nm">${mine ? "أنت" : e(o.name || "")}</div></div>
      <div class="big">${flipCard(o.role, anim, 1.6, bad ? "red" : "")}</div><div class="vd${bad ? " bad" : ""}${anim ? " late" : ""}" style="--d:2.4s">الكرت: ${RN[o.role] || ""}${bad ? "!" : ""}</div>` + SP + errH()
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
        return pick("من تمنع من الكلام غداً؟", "لا كلام في النهار · التصويت فقط", al.filter(p => p.id !== m.kill.id), p => silenced.includes(p.id) ? {dis: 1} : mateF(p), "sil");
      }
      if (T === "save" && !n.t) return pick("من تحمي الليلة؟", "تستطيع أن تحمي نفسك · لا تحمي نفس الاسم ليلتين", al, p => p.id === m.lastSave ? {dis: 1} : null, "pick");
      if (T === "check" && !n.t) return pick("من تريد أن تكشف؟", "في الصباح تعرف: صعلوك أم لا", others, null, "pick");
      if (T === "doubt" && !n.t) return pick("من تشكّ فيه؟", "اختر اسماً واحداً", others, null, "pick");
    }
    const pr = S.pub.prog || {}, dots = pr.of ? `<div class="dots">${[...Array(pr.of).keys()].map(i => `<i class="${i < pr.n ? "ok" : ""}"></i>`).join("")}</div>${note(`اختار <b>${pr.n} من ${pr.of}</b>`)}` : "";
    const offL = off ? `<br><span class="redt">انقطع الإنترنت عن أحد اللاعبين · يكمل الليل من دونه</span>` : "";
    if (m.waker && S.pub.allDone) return {bg: "n", nav: true, html: top(0) + SP + hd("انتهى الجميع", "أنت المشرف · ابدأ الصباح") + SP + errH() + btn("wake", "ابدأ الصباح", "iv")};
    if (!m.alive) return {bg: "n", nav: true, html: top(0) + SP + hd("أنت خارج اللعبة", (m.waker ? "انتظر حتى ينتهي الجميع، ثم ابدأ الصباح" : "تابع بصمت") + offL) + dots + SP};
    return {bg: "n", nav: true, html: top(0) + SP + hd("انتظر", (m.waker ? "ننتظر الباقين · ثم تبدأ الصباح" : "ضع هاتفك على الطاولة") + offL) + dots + SP + (m.waker ? "" : note(`${boss()} سيبدأ الصباح`))};
  }
  // أخبار الليل. كل خبر: سؤال، ثم كرت ينقلب، ثم الجواب. وله لون وعنوان في الملخّص
  function newsItems(nw, live){
    const m = S.me, It = [], N = o => e(o.id === m.id ? "أنت" : o.name);
    const tile = x => `<div class="ff tile">${x}</div>`, cardF = r => `<img class="ff" src="${IMG(r)}" alt="">`, mini = r => `<img src="${IMG(r)}" alt="">`, ic = x => `<div class="ic">${x}</div>`;
    if (nw.nokill) It.push({k: "g", cat: "الليلة الأولى", q: "الليلة الأولى", face: tile("١"), art: ic("١"), t: "ليلة بلا قتل", s: "في الليلة الأولى لا يُقتل أحد"});
    else if (nw.victim) It.push({k: "r", cat: "ضحية الليل", q: "من ضحية الليل؟", face: cardF(nw.victim.role), art: mini(nw.victim.role), red: 1, bz: [60, 50, 140], t: N(nw.victim), x: RN[nw.victim.role] || "", s: nw.victim.id === m.id && live ? "أنت خارج اللعبة · تابع بصمت" : "الكرت: " + (RN[nw.victim.role] || "")});
    else if (nw.saved) It.push({k: "g", cat: "ضحية الليل", q: "من ضحية الليل؟", face: cardF("asi"), art: mini("asi"), good: 1, bz: 40, t: "لم يمت أحد", x: "الآسي حمى الضحية", s: "الآسي حمى الضحية"});
    else It.push({k: "g", cat: "ضحية الليل", q: "من ضحية الليل؟", face: tile("٠"), art: ic("٠"), good: 1, t: "لم يمت أحد", s: "مرّت الليلة بسلام"});
    if (nw.muted) It.push({k: "p", cat: "ممنوع من الكلام", q: "من الممنوع من الكلام اليوم؟", face: tile(MUTE), art: ic(MUTE), bz: 30, t: N(nw.muted), s: "اليوم بلا كلام · التصويت فقط"});
    if (nw.check) It.push({k: "b", cat: "العسّاس", q: "هل كشف العسّاس صعلوكاً؟", face: cardF("assas"), art: mini("assas"), red: nw.check.ok, bz: nw.check.ok ? [40, 40, 40] : 20, t: nw.check.ok ? "كشف صعلوكاً" : "لم يجد صعلوكاً", big: nw.check.ok ? "نعم! كشف صعلوكاً" : "لا · لم يجد صعلوكاً", s: nw.check.ok ? "العسّاس وحده يعرف الاسم" : "الاسم الذي اختاره ليس صعلوكاً"});
    const ds = (nw.doubted || []).filter(d => !live || S.players.find(p => p.id === d.id && p.alive)).slice(0, 2);
    if (ds.length) It.push({k: "y", cat: "شكّ المدينة", q: "في من تشكّ المدينة؟", face: tile("؟"), art: ic("؟"), bz: 20, t: ds.map(N).join(" و"), x: ds[0].n ? nVotes(ds[0].n) : "", s: (ds[0].n ? nVotes(ds[0].n) + (ds.length > 1 ? " لكل اسم" : "") + " · " : "") + "شكّ فقط، ليس دليلاً"});
    return It;
  }
  async function runShow(sh, St, k){
    await tq; await wait(500);
    for (let i = 0; i < St.length; i++) {
      if (ui.show !== sh) return; sh.i = i; sh.rev = false; paint(true); await wait(1700);
      if (ui.show !== sh) return; sh.rev = true; paint(true); setTimeout(() => St[i].bz && buzz(St[i].bz), 450); await wait(2900);
    }
    if (ui.show !== sh) return; sh.done = true; mark(k); paint(true);
  }
  function vDawn(){
    const m = S.me, St = newsItems(S.pub.news || {}, true), k = dawnKey();
    if (!seen.has(k) && !ui.show) { ui.show = {i: -1, rev: false}; runShow(ui.show, St, k); }
    const sh = ui.show;
    if (sh && !sh.done) {
      const st = St[sh.i];
      if (!st) return {bg: "d", html: top(1) + SP + hd("طلع الصباح", "ماذا حدث في الليل؟") + SP};
      const dots = `<div class="pg">${St.map((_, i) => `<i class="${i === sh.i ? "on" : i < sh.i ? "ok" : ""}"></i>`).join("")}</div>`;
      return {bg: "d", dk: "dk", html: top(1) + SP + dots + `<div class="hd"><div class="h1 q${sh.rev ? "" : " rise"}">${st.q}</div></div>
        <div class="big${sh.rev ? "" : " sus"}">${sh.rev ? flipFace(st.face, true, 0, st.red ? "red" : st.good ? "gold" : "") : `<div class="fl"><img class="fb" src="${BACK}" alt=""></div>`}</div>
        <div class="ans">${sh.rev ? `<div class="late" style="--d:.55s"><div class="h1${st.red ? " redt" : ""}">${st.big || st.t}</div><div class="h2">${st.s}</div></div>` : `<div class="wdots"><i></i><i></i><i></i></div>`}</div>` + SP};
    }
    return {bg: "d", nav: true, html: top(1) + SP + hd("طلع الصباح", "هذا ما حدث في الليل") + `<div class="ns">${St.map(s => `<div class="n k-${s.k}">${s.art}<div><i>${s.cat}</i><b>${s.t}</b><small>${s.s}</small></div></div>`).join("")}</div>` + SP + errH()
      + (m.leader ? btn("daystart", "ابدأ النهار", "iv") : note(`${boss()} سيبدأ النهار`))};
  }
  function vEnd(){
    const good = S.pub.winner === "good", m = S.me, won = good ? !BAD(m.role) : BAD(m.role);
    return {bg: "d", dk: "dk", nav: true, html: top() + SP + hd(good ? "فاز الصالحون" : "فاز الصعاليك", (good ? "خرج كل الصعاليك من المدينة" : "عدد الصعاليك صار مثل عدد الصالحين") + `<br><b>${won ? "فزت" : "خسرت"}</b>`)
      + tiles(S.players, p => ({img: IMG(p.role), cls: (p.alive ? "" : "dead") + ((good ? !BAD(p.role) : BAD(p.role)) ? " win" : " lose")})) + SP + errH()
      + ((S.tl || []).length ? `<button class="btn ln" data-g="story">ماذا حدث فعلاً؟</button><div class="gap"></div>` : "")
      + (m.host ? btn("start", "لعبة جديدة") : note(`${boss()} يبدأ لعبة جديدة`))};
  }
  /* ---------- كرتي والمدينة (من الشريط السفلي) ---------- */
  function vMine(){
    return {bg: S.phase === "night" ? "n" : "d", dk: "dk2", nav: true, html: top(trackOf()) + SP + cardPanel(S.me.role, ui.open === true, false) + SP};
  }
  function newsKey(){ return "g2n:" + S.code + ":" + S.pub.game; }
  function newsStore(){ try { return JSON.parse(localStorage.getItem(newsKey()) || "{}"); } catch { return {}; } }
  // نحفظ أخبار كل ليلة على الهاتف، لنعرضها في «المدينة» طوال اللعبة
  function saveNews(){
    const nw = S.pub.news; if (!nw) return;
    const hs = S.pub.hist || [], ln = hs[hs.length - 1]; let d = null;
    if (S.phase === "dawn") d = S.pub.day; else if (S.phase === "day") d = (S.pub.day || 1) - 1; else if (S.phase === "end" && ln && ln.kind === "night") d = ln.day;
    if (d == null || d < 1) return;
    const st = newsStore(); if (st[d]) return; st[d] = nw; try { localStorage.setItem(newsKey(), JSON.stringify(st)); } catch {}
  }
  function vCity(){
    const st = newsStore(), secs = [], C = {r: "#d7261e", p: "#7c5fd6", b: "#3f8fd6", y: "#c98a2b", g: "#3fae6c", x: "#8a847b"};
    const ln = (c, a, b = "", x = "") => `<p><u style="background:${C[c]}"></u>${a ? `<em>${a}</em>` : ""}${b ? `<b>${b}</b>` : ""}${x ? `<em>· ${x}</em>` : ""}</p>`;
    const sec = (d, title) => { let s = secs[secs.length - 1]; if (!s || s.title !== title) { s = {d, title, L: []}; secs.push(s); } return s; };
    if ((S.pub.day || 0) >= 1) sec(1, "النهار 1").L.push(ln("y", "يوم التعارف · لا تصويت"));
    const hs = S.pub.hist || [], hide = S.phase === "dawn" && !seen.has(dawnKey());
    hs.forEach((h, i) => {
      if (h.kind === "night") {
        if (hide && i === hs.length - 1) return;
        const s = sec(0, "الليلة " + h.day), nw = st[h.day];
        if (nw) newsItems(nw, false).forEach(it => s.L.push(ln(it.k, it.cat + ":", it.t, it.x || "")));
        else s.L.push(h.victim ? ln("r", "ضحية الليل:", e(h.victim), RN[h.role] || "") : ln("g", "ضحية الليل:", "لم يمت أحد"));
      } else if (h.kind === "out") sec(1, "النهار " + h.day).L.push(ln("y", "خرج بالتصويت:", e(h.name), RN[h.role] || ""));
      else (secs[secs.length - 1] || sec(1, "النهار 1")).L.push(ln("x", h.kind === "kicked" ? "خارج اللعبة:" : "غادر اللعبة:", e(h.name), RN[h.role] || ""));
    });
    return {bg: S.phase === "night" ? "n" : "d", dk: "dk2", nav: true, html: top(trackOf()) + SP + hd("المدينة", "كل ما حدث، بالترتيب")
      + `<div class="ar">${secs.map(s => `<div class="as${s.d ? " d" : ""}"><h4>${s.title}</h4>${s.L.join("")}</div>`).join("") || `<div class="as d"><h4>لم يحدث شيء بعد</h4></div>`}</div>` + SP};
  }

  /* ---------- النوافذ: القائمة، القواعد، إخراج لاعب، القصة ---------- */
  function openSheet(h){ V.sb.innerHTML = h; V.s.classList.add("on"); wireSheet(); }
  function closeSheet(){ if (!V.s) return; V.s.classList.remove("on"); V.sb.innerHTML = ""; }
  function sheetRules(){
    openSheet(`<div class="st">القواعد</div>
      <p class="rule"><b>الهدف:</b> الصالحون يفوزون إذا أخرجوا كل الصعاليك. والصعاليك يفوزون إذا صار عددهم مثل عدد الصالحين.</p>
      <p class="rule"><b>الليل:</b> كل لاعب يختار اسماً على هاتفه. الصعاليك يختارون من يقتلون. شيخ الصعاليك يمنع لاعباً من الكلام. الآسي يحمي لاعباً. العسّاس يكشف لاعباً. والمواطن يختار من يشكّ فيه.</p>
      <p class="rule"><b>الصباح:</b> تظهر أخبار الليل للجميع.</p>
      <p class="rule"><b>النهار:</b> تتكلمون، ثم تصوّتون برفع الأيدي، ويخرج لاعب واحد. المشرف يختار الاسم على هاتفه فينكشف الكرت.</p>
      <button class="it" data-g="close">فهمت</button>`);
  }
  function sheetMenu(){
    const inGame = !["lobby", "end"].includes(S.phase);
    openSheet(`<div class="st">القائمة</div>
      <button class="it" data-g="rules">القواعد</button>
      ${S.me.host && inGame ? `<button class="it" data-g="kicklist">إخراج لاعب انقطع عنه الإنترنت</button>` : ""}
      <button class="it red" data-g="leave">مغادرة الغرفة</button>
      <button class="it" data-g="close">إغلاق</button>`);
  }
  function sheetKick(){
    const ps = alive().filter(p => p.id !== S.me.id);
    openSheet(`<div class="st">إخراج لاعب</div><div class="ss">الإخراج يتمّ إذا وافق نصف اللاعبين. استعمله فقط عند انقطاع الإنترنت عن لاعب، أو عند رفض الخروج.</div>
      ${ps.map(p => `<button class="it" data-kick="${p.id}">${e(p.name)}</button>`).join("")}<button class="it" data-g="close">رجوع</button>`);
  }
  function sheetLobbyKick(id){
    const p = S.players.find(x => x.id === id); if (!p) return;
    openSheet(`<div class="st">${e(p.name)}</div><button class="it red" data-kick="${p.id}">إخراج من الغرفة</button><button class="it" data-g="close">رجوع</button>`);
  }
  // القصة الكاملة في النهاية: ليلة بليلة، من اختار من
  function sheetStory(){
    const N = x => x ? `<b>${e(x.id === S.me.id ? "أنت" : x.name)}</b>` : "", names = a => a.map(x => e(x.id === S.me.id ? "أنت" : x.name)).join(" و"), out = [];
    (S.tl || []).forEach(ev => {
      if (ev.k === "night") {
        const L = [];
        if (ev.kill) L.push(`اختيار الصعاليك (${names(ev.kill.by || [])}): ${N(ev.kill)} ← ${ev.kill.died ? `<span class="bad">ضحية الليل</span>` : `<span class="good">نجاة</span>`}`);
        if (ev.mute) L.push(`منع الكلام (${names([ev.mute.by])}): ${N(ev.mute.t)}`);
        if (ev.save) L.push(`حماية الآسي (${names([ev.save.by])}): ${N(ev.save.t)}${ev.save.ok ? ` ← <span class="good">نجاة</span>` : ""}`);
        (ev.checks || []).forEach(c => L.push(`كشف العسّاس (${names([c.by])}): ${N(c.t)} ← ${c.bad ? `<span class="bad">صعلوك</span>` : "ليس صعلوكاً"}`));
        if (L.length) out.push(`<div class="sg"><i>الليلة ${ev.n}</i>${L.map(l => `<p>${l}</p>`).join("")}</div>`);
      } else if (ev.k === "out") out.push(`<div class="sg"><i>النهار ${ev.n}</i><p>خرج بالتصويت: ${N(ev)} ← <span class="${BAD(ev.role) ? "bad" : "good"}">${RN[ev.role] || ""}</span></p></div>`);
    });
    openSheet(`<div class="st">ماذا حدث فعلاً؟</div>${out.join("") || `<div class="ss">لا شيء</div>`}<button class="it" data-g="close">إغلاق</button>`);
  }
  function wireSheet(){
    V.sb.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    V.sb.querySelectorAll("[data-kick]").forEach(b => b.onclick = () => { closeSheet(); act("kick", {id: b.dataset.kick}); });
  }

  /* ---------- الأزرار ---------- */
  function go(k){
    switch (k) {
      case "menu": return sheetMenu();
      case "rules": return sheetRules();
      case "story": return sheetStory();
      case "kicklist": return sheetKick();
      case "close": return closeSheet();
      case "leave": closeSheet(); return leaveSheet();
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
  function wire(){
    V.c.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    V.c.querySelectorAll(".t.can").forEach(c => c.onclick = () => { ui.pick = c.dataset.p; buzz(10); paint(true); });
    V.c.querySelectorAll("[data-k]").forEach(c => c.onclick = () => sheetLobbyKick(c.dataset.k));
    V.c.querySelectorAll(".dk.can").forEach(c => c.onclick = () => { if (pending || ui.picked != null) return; const i = +c.dataset.i; ui.picked = i; buzz(30); act("pick", {i}, s => { s.pub.taken = [...(s.pub.taken || []), i]; }); });
    const tg = V.c.querySelector("[data-tgl]");
    if (tg) tg.onclick = () => {
      const fl = tg.querySelector(".fl"), q = s => V.c.querySelector(s);
      if (fl.classList.contains("go")) { fl.classList.remove("go"); fl.classList.add("done"); void fl.offsetWidth; }
      const open = !fl.classList.contains("done"); ui.open = open; fl.classList.toggle("done", open); buzz(15);
      q("[data-h1]").textContent = open ? "هذا كرتك" : "كرتك مخفي"; q("[data-h2]").textContent = open ? "اضغط على الكرت لتخفيه" : "اضغط على الكرت لتراه";
      const d = q("[data-desc]"); d.classList.remove("late"); d.style.visibility = open ? "visible" : "hidden";
      try { last = view().html; } catch {}
    };
  }

  /* ---------- الانتقال بين المراحل: فيديو الليل/الصباح ثم جملة كبيرة ---------- */
  let tq = Promise.resolve();
  function trans(vid, t1, t2){
    tq = tq.then(() => new Promise(done => {
      const o = V.o, ot = o.querySelector(".ot"); ot.querySelector(".h1").textContent = t1; ot.querySelector(".h2").textContent = t2 || ""; ot.classList.remove("in");
      o.classList.add("on"); el.classList.add("hold"); requestAnimationFrame(() => o.classList.add("vis"));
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
    [200, 700, 1200].forEach(ms => setTimeout(() => buzz(12), ms));
    setTimeout(() => deck.classList.remove("busy"), total);
  }

  /* ---------- الرسم ---------- */
  const navOk = () => !!S.me.role && ["day", "night", "dawn", "out", "end"].includes(S.phase);
  function view(){
    if (ui.tab !== "game" && navOk() && !(ui.show && !ui.show.done)) return ui.tab === "mine" ? vMine() : vCity();
    return ({lobby: vLobby, cards: vCards, day: vDay, out: vOut, night: vNight, dawn: vDawn, end: vEnd}[S.phase] || vLobby)();
  }
  function paint(force){
    const v = view();
    el.classList.toggle("day", v.bg === "d"); el.dataset.dk = v.dk || ""; el.classList.toggle("hasnav", !!v.nav);
    V.nav.querySelectorAll("button").forEach(b => b.classList.toggle("on", !!v.nav && ui.tab === b.dataset.n));
    if (!force && v.html === last) return;
    last = v.html; const y = V.c.scrollTop; V.c.innerHTML = v.html; V.c.scrollTop = y; wire();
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
