/* صعاليك · الواجهة الجديدة (النسخة البسيطة)
   كل شاشة تجيب عن سؤالين فقط: «أين نحن؟» (الشريط في الأعلى) و«ماذا أفعل الآن؟» (جملة كبيرة وزر واحد).
   تعتمد على متغيرات الصفحة: S, act, tab, err, pending, esc, leaveSheet */
(() => {
  const IMG = r => `/img/c-${r === "shsal" ? "cit" : r}.webp`, BACK = "/img/c-back.webp";
  const RN = {saal: "صعلوك", shsaal: "شيخ الصعاليك", cit: "مواطن صالح", shsal: "مواطن صالح", asi: "الآسي", assas: "العسّاس"};
  const WAS = {saal: "كان صعلوكاً", shsaal: "كان شيخ الصعاليك", cit: "كان مواطناً صالحاً", shsal: "كان مواطناً صالحاً", asi: "كان الآسي", assas: "كان العسّاس"};
  const RD = {
    cit: "في الليل تختار من تشكّ فيه. وفي النهار ساعد المدينة على إخراج الصعاليك.",
    shsal: "في الليل تختار من تشكّ فيه. وفي النهار ساعد المدينة على إخراج الصعاليك.",
    saal: "أنت من الصعاليك. في الليل تختار مع رفاقك من تغتالون، وفي النهار تُخفي نفسك.",
    shsaal: "رئيس الصعاليك. في الليل تختار من تُسكته. وإذا سأل عنك العسّاس يراك صعلوكاً.",
    asi: "في الليل تختار من تحميه من الاغتيال. ولا تحمي نفس الشخص ليلتين.",
    assas: "في الليل تسأل عن لاعب، وتعرف في الصباح هل هو صعلوك.",
  };
  const BAD = r => r === "saal" || r === "shsaal";
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
  // كرت بوجهين ينقلب: anim = يتحرك الآن (مرة واحدة فقط)، delay بالثواني
  const flipFace = (face, anim, delay = 0, cls = "") => `<div class="fl ${cls}${anim ? " go" : " done"}" style="--d:${delay}s"><img class="fb" src="${BACK}" alt="">${face}</div>`;
  const flipCard = (role, anim, delay = 0, cls = "") => flipFace(`<img class="ff" src="${IMG(role)}" alt="">`, anim, delay, cls);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const e = t => esc(t);
  const nPlayers = n => n === 1 ? "لاعب واحد" : n === 2 ? "لاعبان" : n <= 10 ? n + " لاعبين" : n + " لاعباً";
  const nVotes = n => n === 1 ? "صوت واحد" : n === 2 ? "صوتان" : n <= 10 ? n + " أصوات" : n + " صوتاً";
  const ICARD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="3" width="12" height="18" rx="2"/></svg>`;
  const IMENU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 7h14M5 12h14M5 17h14"/></svg>`;

  let el, V = {}, last = "", ui = {pick: null, mode: "", key: ""}, prevPh = null, prevGame = null, busyPick = false;
  let seen; try { seen = new Set(JSON.parse(sessionStorage.getItem("g2_seen") || "[]")); } catch { seen = new Set(); }
  const mark = k => { seen.add(k); try { sessionStorage.setItem("g2_seen", JSON.stringify([...seen].slice(-60))); } catch {} };

  function build(){
    if (el) return;
    // داخل Shadow DOM: لا تؤثر عليها أنماط الصفحة القديمة، فلا يتداخل شيء
    const host = document.createElement("div"); host.id = "g2host"; document.body.appendChild(host);
    const root = host.attachShadow({mode: "open"}), css = [...document.querySelectorAll('link[rel="stylesheet"]')].find(l => /g2\.css/.test(l.href));
    root.innerHTML = `<link rel="stylesheet" href="${css ? css.href : "/play/g2.css"}"><div id="g2"></div>`;
    el = root.getElementById("g2"); V.host = host;
    el.innerHTML = `<img class="bg n" src="/img/bg/night.webp" alt=""><img class="bg d" src="/img/bg/sunrise.webp" alt=""><div class="sh"></div>
      <div class="col" id="g2c"></div>
      <div class="ov" id="g2o"><video muted playsinline preload="auto"></video><div class="ot"><div class="h1"></div><div class="h2"></div></div></div>
      <div class="sheet" id="g2s"><div class="sb" id="g2sb"></div></div>`;
    V.c = el.querySelector("#g2c"); V.o = el.querySelector("#g2o"); V.vid = V.o.querySelector("video"); V.s = el.querySelector("#g2s"); V.sb = el.querySelector("#g2sb");
    V.s.onclick = ev => { if (ev.target === V.s) closeSheet(); };
    ["sunrise", "nightfall"].forEach(k => fetch(`/img/bg/${k}.mp4`).then(r => r.blob()).then(b => V[k] = URL.createObjectURL(b)).catch(() => {}));
  }

  /* ---------- مساعدات العرض ---------- */
  const me = () => S.players.find(p => p.id === S.me.id) || {};
  const alive = () => S.players.filter(p => p.alive);
  const nm = id => { const p = S.players.find(x => x.id === id); return p ? (p.id === S.me.id ? "أنت" : p.name) : ""; };
  const round = () => S.phase === "dawn" ? (S.pub.day || 0) + 1 : (S.pub.day || 1);
  function bar(track){
    const r = track === undefined ? "" : "الجولة " + round();
    const inGame = S.phase !== "lobby";
    return `<div class="bar"><span class="rd">${r}</span><div class="tools">${inGame && S.me.role ? `<button class="tl" data-g="mine">${ICARD}كرتي</button>` : ""}<button class="tl" data-g="menu" aria-label="القائمة">${IMENU}</button></div></div>`
      + (track === undefined ? "" : `<div class="trk">${["الليل", "الصباح", "النهار"].map((t, i) => `<span class="${i === track ? "on" + (i ? " d" : "") : ""}">${t}</span>`).join("")}</div>`);
  }
  const hd = (h1, h2, cls = "") => `<div class="hd"><div class="h1">${h1}</div>${h2 ? `<div class="h2 ${cls}">${h2}</div>` : ""}</div>`;
  const errH = () => err ? `<div class="err">${e(err)}</div>` : "";
  const btn = (id, t, cls = "") => `<button class="btn ${cls}${pending ? " busy" : ""}" data-g="${id}">${t}</button>`;
  const note = t => `<div class="note">${t}</div>`;
  // نختار عدد الأعمدة وحجم الكرت بحيث تتسع كل الكروت في الشاشة بلا تمرير، مهما كان عدد اللاعبين وطول الهاتف
  function fit(n, extra = 0){
    const W = Math.min(innerWidth, 480) - 32, H = innerHeight - 300 - extra; let best = [3, 60];
    for (let c = 2; c <= 5; c++) { const rows = Math.ceil(n / c), wW = (W - (c - 1) * 12) / c, wH = ((H - (rows - 1) * 30 - 20) / rows) * 5 / 7, w = Math.min(wW, wH, 104); if (w > best[1] || c === 2) { if (w >= best[1]) best = [c, w]; } }
    return best;
  }
  // كروت اللاعبين بأسمائهم: f(p) ترجع {cls, img, can}
  function grid(list, f){
    const [c, w] = fit(list.length);
    return `<div class="grid${w < 70 ? " sm" : ""}" style="grid-template-columns:repeat(${c},${Math.floor(w)}px);justify-content:center">${list.map(p => { const o = f(p) || {};
      return `<div class="c ${o.cls || ""}${o.can ? " can" : ""}" ${o.can ? `data-p="${p.id}"` : ""}><b>${e(p.id === S.me.id ? "أنت" : p.name)}</b><img class="f" src="${o.img || BACK}" alt="">${o.mu ? `<span class="mu"><img src="/img/fx/mute.svg" alt=""></span>` : ""}</div>`; }).join("")}</div>`;
  }

  /* ---------- الشاشات ---------- */
  let takenAt = {}, deckShown = false;
  const chipSeen = new Set(); const seenChip = id => { const s = chipSeen.has(id); chipSeen.add(id); return s; };
  function vLobby(){
    const ps = S.players, n = ps.length, host = S.me.host;
    return {bg: "n", dk: true, html: bar() + `<div class="sp"></div>
      <div class="hd"><div class="h2">رقم الغرفة</div><div class="code">${e(S.code)}</div><div class="h2">اطلب من أصدقائك إدخال هذا الرقم</div></div>
      <div class="chips">${ps.map(p => `<span class="${seenChip(p.id) ? "" : "pop "}${p.id === S.me.id ? "me" : ""}${host && p.id !== S.me.id ? " can" : ""}" ${host && p.id !== S.me.id ? `data-k="${p.id}"` : ""}>${e(p.id === S.me.id ? "أنت" : p.name)}</span>`).join("")}</div>
      ${note(`دخل ${nPlayers(n)}` + (host ? "" : " · المشرف سيبدأ اللعبة"))}${errH()}
      <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(`تعال العب صعاليك معنا!\nرقم الغرفة: ${S.code}\n${location.origin}/play/#${S.code}`)}" target="_blank" rel="noopener">أرسل الرقم في واتساب</a><div style="height:10px;flex:none"></div>
      ${host ? (n < 3 ? btn("x", "ننتظر 3 لاعبين على الأقل", "off") : btn("start", "ابدأ اللعبة")) : ""}`};
  }
  function vCards(){
    const m = S.me;
    const fk = "flip" + S.code + ":" + S.pub.game;
    if (!m.role) {
      // الكروت على الطاولة مثل الواقع: تُخلط أمامك، تختار واحداً، وما يأخذه غيرك يختفي من أمامك فوراً
      const n = S.pub.deckN || S.players.length, taken = S.pub.taken || [], now = Date.now(), [c, w] = fit(n, 10);
      if (err) ui.picked = null;
      const left = n - taken.filter(i => i !== ui.picked).length;
      const cells = [...Array(n).keys()].map(i => {
        if (i === ui.picked) return `<div class="dk mine"><img src="${BACK}" alt=""></div>`;
        if (taken.includes(i)) { const at = takenAt[i] || (takenAt[i] = deckShown ? now : 1); return `<div class="dk ${now - at < 650 ? "bye" : "gone"}"><img src="${BACK}" alt=""></div>`; }
        return `<div class="dk can" data-i="${i}"><img src="${BACK}" alt=""></div>`; }).join("");
      deckShown = true;
      return {bg: "n", dk: true, deal: "deal" + S.code + ":" + S.pub.game, html: bar() + `<div class="sp"></div>${hd(ui.picked != null ? "أخذت كرتك" : "اختر كرتك", ui.picked != null ? "لحظة واحدة…" : `كل كرت فيه دور سرّي · بقي ${left}`)}
        <div class="deck" style="grid-template-columns:repeat(${c},${Math.floor(w)}px)">${cells}</div>${errH()}<div class="sp" style="flex:.5"></div>`};
    }
    const ready = !!me().ready, total = S.players.length, rn = S.players.filter(p => p.ready).length, fresh = !seen.has(fk);
    if (!ready) { if (fresh) { mark(fk); setTimeout(() => buzz(40), 700); setTimeout(() => { last = ""; }, 2500); }
      return {bg: "n", dk: true, html: bar() + `<div class="sp"></div>${hd("هذه كرتك", "لا تُرِها لأحد")}
      <div class="big">${flipCard(m.role, fresh, .35)}</div><div class="desc ${fresh ? "late" : ""}" style="--d:1.1s"><b>${RN[m.role]}</b>${RD[m.role]}${mates()}</div>${errH()}<div class="${fresh ? "late" : ""}" style="--d:1.5s;flex:none">${btn("ready", "جاهز")}</div>`}; }
    const all = rn === total;
    return {bg: "n", dk: true, html: bar() + `<div class="sp"></div>${hd("أنت جاهز", `جاهز ${rn} من ${total}`)}
      <div class="big"><img src="${BACK}" alt=""></div>${errH()}
      ${m.leader ? (all ? btn("begin", "ابدأ اللعبة") : btn("x", `ننتظر الجميع · ${rn} من ${total}`, "off")) : note("ينتظر الجميع المشرف ليبدأ اللعبة")}`};
  }
  function mates(){
    const t = (S.me.team || []).filter(x => x.alive);
    return BAD(S.me.role) && t.length ? `<br><span style="color:#ff8a80">رفاقك: ${t.map(x => e(x.name)).join("، ")}</span>` : "";
  }
  function vDay(){
    const m = S.me, first = (S.pub.day || 0) <= 1, muted = (S.pub.muted || [])[0];
    if (ui.mode === "vo" && m.leader && !first) {
      const sel = ui.pick && S.players.find(p => p.id === ui.pick && p.alive);
      return {bg: "d", html: bar(2) + `<div class="sp"></div>${hd("من خرج بالتصويت؟", "اختر اسم من نال أكثر الأصوات")}
        ${grid(alive(), p => ({can: 1, cls: p.id === ui.pick ? "sel" : ""}))}${errH()}
        ${sel ? btn("voteout", `نعم، ${e(sel.id === m.id ? "أنا" : sel.name)} خرج`) : btn("x", "اختر اسماً", "off")}<button class="lnk" data-g="back">رجوع</button>`};
    }
    let h1, h2, cls = "";
    if (first) { h1 = "يوم التعارف"; h2 = "تعارفوا وتكلّموا · لا تصويت اليوم"; }
    else { h1 = "تكلّموا ثم صوّتوا"; h2 = "ارفعوا أيديكم · يخرج واحد"; }
    if (!m.alive) { h2 = "خرجت من اللعبة · تابع بصمت"; }
    else if (!first && muted === m.id) { h2 = "أنت مُسكَت اليوم · لا تتكلم، وصوّت فقط"; cls = "red"; }
    const g = grid(S.players, p => p.alive ? {mu: p.id === muted} : {cls: "dead", img: IMG(p.role)});
    const act_ = m.leader ? (first ? btn("sleep", "ابدأ الليل") : btn("vo", "اختر من خرج بالتصويت")) : note(first ? "المشرف سيبدأ الليل" : "المشرف يختار من خرج بالتصويت");
    return {bg: "d", html: bar(2) + `<div class="sp"></div>${hd(h1, h2, cls)}${g}${errH()}${act_}`};
  }
  function vOut(){
    const o = S.pub.out || {}, m = S.me, mine = o.id === m.id, k = "out" + S.code + ":" + S.pub.game + ":" + o.id, anim = !seen.has(k), bad = BAD(o.role);
    if (anim) { mark(k); setTimeout(() => buzz(bad ? [80, 60, 160] : 60), 2300); setTimeout(() => { last = ""; }, 4000); }
    const verdict = bad ? `<span class="vd bad">${o.role === "shsaal" ? "كان شيخ الصعاليك!" : "كان صعلوكاً!"}</span>` : `<span class="vd">كان بريئاً… ${o.role === "cit" || o.role === "shsal" ? "مواطناً صالحاً" : RN[o.role]}</span>`;
    return {bg: "d", dk: true, html: bar(2) + `<div class="sp"></div><div class="hd"><div class="h1">${mine ? "خرجت من اللعبة" : `خرج ${e(o.name || "")}`}</div><div class="h2 ${anim ? "late" : ""}" style="--d:2.4s">${verdict}</div></div>
      <div class="big">${flipCard(o.role, anim, 1.6, bad ? "red" : "")}</div>${errH()}${m.leader ? btn("sleep", "ابدأ الليل") : note("المشرف سيبدأ الليل")}`};
  }
  function vNight(){
    const m = S.me, T = m.task, n = m.night || {}, al = alive(), others = al.filter(p => p.id !== m.id), off = S.pub.prog?.off;
    const pickScreen = (h1, h2, list, f, verb) => {
      f = f || (() => null);
      const sel = ui.pick && list.find(p => p.id === ui.pick && !(f(p) || {}).dis);
      return {bg: "n", html: bar(0) + `<div class="sp"></div>${hd(h1, h2)}${grid(list, p => { const o = f(p) || {}; return o.dis ? {cls: o.cls || "off", img: o.img} : {can: 1, cls: p.id === ui.pick ? "sel" : "", img: o.img}; })}${errH()}
        ${sel ? btn(verb, `تأكيد: ${e(sel.id === m.id ? "نفسي" : sel.name)}`) : btn("x", "اختر اسماً", "off")}`};
    };
    if (m.alive) {
      const team = (m.team || []).filter(x => x.alive), mateIds = team.map(x => x.id);
      const mateF = p => mateIds.includes(p.id) ? {dis: 1, cls: "mate", img: IMG(team.find(x => x.id === p.id).role)} : null;
      if ((T === "kill" || T === "both") && !n.t) {
        const tm = team.find(x => x.t), h2 = team.length ? (tm ? `اختار رفيقك: <b>${e(nm(tm.t))}</b>` : `${team.length > 1 ? "رفاقك" : "رفيقك"} ${team.map(x => e(x.name)).join(" و")} · اتفقوا على اسم واحد`) : "اختيارك لا يتغيّر";
        return pickScreen(team.length ? "من تغتالون الليلة؟" : "من تغتال الليلة؟", h2, others, mateF, "kill");
      }
      const silenced = m.silenced || [];
      if ((T === "silence" || T === "both") && !n.s && m.canSil !== false) {
        if (!m.kill) return {bg: "n", html: bar(0) + `<div class="sp"></div>${hd("انتظر رفيقك", "يختار رفيقك الضحية أولاً، ثم تختار من تُسكت")}<div class="sp"></div>`};
        return pickScreen("من تُسكت غداً؟", "لا يتكلم في النهار، ويصوّت فقط", al.filter(p => p.id !== m.kill.id), p => silenced.includes(p.id) ? {dis: 1} : mateF(p), "sil");
      }
      if (T === "save" && !n.t) return pickScreen("من تحمي الليلة؟", "تستطيع أن تحمي نفسك · لا تحمي نفس الشخص ليلتين", al, p => p.id === m.lastSave ? {dis: 1} : null, "pick");
      if (T === "check" && !n.t) return pickScreen("عمّن تسأل؟", "تعرف في الصباح هل هو صعلوك", others, null, "pick");
      if (T === "doubt" && !n.t) return pickScreen("من تشكّ فيه؟", "اختر اسماً واحداً", others, null, "pick");
    }
    const offL = off ? `<br><span style="color:#ff8a80">انقطع الإنترنت عن أحد اللاعبين · يكمل الليل من دونه</span>` : "";
    if (m.waker && S.pub.allDone) return {bg: "n", html: bar(0) + `<div class="sp"></div>${hd("انتهى الجميع", "أنت المشرف · أيقِظ المدينة")}${errH()}${btn("wake", "أيقِظ المدينة", "iv")}`};
    if (!m.alive) return {bg: "n", html: bar(0) + `<div class="sp"></div>${hd("خرجت من اللعبة", (m.waker ? "انتظر حتى ينتهي الجميع، ثم أيقِظ المدينة" : "تابع بصمت") + offL)}<div class="sp"></div>`};
    return {bg: "n", html: bar(0) + `<div class="sp"></div>${hd("انتظر", (m.waker ? "ننتظر الآخرين · ثم توقظ المدينة" : "ضع هاتفك على الطاولة<br>المشرف سيوقظ المدينة") + offL)}<div class="sp"></div>`};
  }
  // الصباح يُروى خبراً بعد خبر: سؤال، لحظة انتظار، ثم ينقلب الكرت ويظهر الجواب. وفي الآخر ملخّص كل شيء
  function dawnSteps(){
    const nw = S.pub.news || {}, m = S.me, St = [];
    const tile = x => `<div class="ff tile">${x}</div>`, cardF = r => `<img class="ff" src="${IMG(r)}" alt="">`, mini = r => `<img src="${IMG(r)}" alt="">`, ic = x => `<div class="ic">${x}</div>`;
    if (nw.nokill) St.push({q: "الليلة الأولى", face: tile("☾"), art: ic("☾"), t: "ليلة بلا اغتيال", s: "في الليلة الأولى يُسكت الصعلوك فقط"});
    else if (nw.victim) St.push({q: "من اغتال الصعاليك الليلة؟", face: cardF(nw.victim.role), art: mini(nw.victim.role), red: 1, bz: [60, 50, 140], t: nw.victim.id === m.id ? "اغتالك الصعاليك" : `اغتيل ${e(nw.victim.name)}`, s: nw.victim.id === m.id ? "خرجت من اللعبة · تابع بصمت" : WAS[nw.victim.role] || ""});
    else if (nw.saved) St.push({q: "من اغتال الصعاليك الليلة؟", face: cardF("asi"), art: mini("asi"), good: 1, bz: 40, t: "لم يمت أحد!", s: "حمى الآسي الضحية"});
    else St.push({q: "من اغتال الصعاليك الليلة؟", face: tile("☾"), art: ic("☾"), good: 1, t: "لم يمت أحد", s: "مرّت الليلة بسلام"});
    if (nw.muted) St.push({q: "من أسكت الصعاليك؟", face: tile(`<img src="/img/fx/mute.svg" alt="">`), art: ic(`<img src="/img/fx/mute.svg" alt="">`), bz: 30, t: nw.muted.id === m.id ? "أسكتك الصعاليك" : `أُسكت ${e(nw.muted.name)}`, s: nw.muted.id === m.id ? "لا تتكلم اليوم، وتصوّت فقط" : "لا يتكلم اليوم، ويصوّت فقط"});
    if (nw.check) St.push({q: "هل وجد العسّاس صعلوكاً؟", face: cardF("assas"), art: mini("assas"), red: nw.check.ok, bz: nw.check.ok ? [40, 40, 40] : 20, t: nw.check.ok ? "نعم! أصاب العسّاس" : "لا · أخطأ العسّاس", ts: nw.check.ok ? "أصاب العسّاس" : "أخطأ العسّاس", s: nw.check.ok ? "وجد صعلوكاً، وهو وحده يعرف من" : "سأل عن لاعب صالح"});
    const ds = (nw.doubted || []).filter(d => S.players.find(p => p.id === d.id && p.alive)).slice(0, 2);
    if (ds.length) St.push({q: "في من يشكّ أهل المدينة؟", face: tile("؟"), art: ic("؟"), bz: 20, t: ds.map(d => e(d.id === m.id ? "أنت" : d.name)).join(" و"), ts: `يشكّ أهل المدينة في ${ds.map(d => e(d.id === m.id ? "أنت" : d.name)).join(" و")}`, s: (d => d ? nVotes(d) + (ds.length > 1 ? " لكلٍّ منهما" : "") + " · شكّ فقط، وليس دليلاً" : "شكّ فقط، وليس دليلاً")(ds[0].n)});
    return St;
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
    const m = S.me, St = dawnSteps(), k = "dawn" + S.code + ":" + S.pub.game + ":" + S.pub.day;
    if (!seen.has(k) && !ui.show) { ui.show = {i: -1, rev: false}; runShow(ui.show, St, k); }
    const sh = ui.show;
    if (sh && !sh.done) {
      const st = St[sh.i];
      if (!st) return {bg: "d", html: bar(1) + `<div class="sp"></div>${hd("طلع الصباح", "ماذا حدث في الليل؟")}<div class="sp"></div>`};
      const dots = `<div class="pg">${St.map((_, i) => `<i class="${i === sh.i ? "on" : i < sh.i ? "ok" : ""}"></i>`).join("")}</div>`;
      return {bg: "d", dk: true, html: bar(1) + `<div class="sp"></div>${dots}<div class="hd" style="margin-bottom:22px"><div class="h1 q${sh.rev ? "" : " rise"}">${st.q}</div></div>
        <div class="big${sh.rev ? "" : " sus"}">${sh.rev ? flipFace(st.face, true, 0, st.red ? "red" : st.good ? "gold" : "") : `<div class="fl"><img class="fb" src="${BACK}" alt=""></div>`}</div>
        <div class="ans">${sh.rev ? `<div class="late" style="--d:.55s"><div class="h1${st.red ? " redt" : ""}">${st.t}</div><div class="h2">${st.s}</div></div>` : `<div class="wdots"><i></i><i></i><i></i></div>`}</div><div class="sp" style="flex:.6"></div>`};
    }
    return {bg: "d", html: bar(1) + `<div class="sp"></div>${hd("طلع الصباح", "هذا ما حدث في الليل")}<div class="rows">${St.map(s => `<div class="r">${s.art}<div><b>${s.ts || s.t}</b><small>${s.s}</small></div></div>`).join("")}</div>${errH()}
      ${m.leader ? btn("daystart", "ابدأ النهار", "iv") : note("المشرف سيبدأ النهار")}`};
  }
  function vEnd(){
    const good = S.pub.winner === "good", m = S.me, won = good ? !BAD(m.role) : BAD(m.role);
    return {bg: "d", dk: true, html: bar() + `<div class="sp"></div>${hd(good ? "انتصر الصالحون" : "انتصر الصعاليك", (good ? "خرج كل الصعاليك من المدينة" : "صار عدد الصعاليك مثل عدد الصالحين") + `<br><b>${won ? "فزت" : "خسرت"}</b>`)}
      ${grid(S.players, p => ({img: IMG(p.role), cls: (p.alive ? "" : "dead") + ((good ? !BAD(p.role) : BAD(p.role)) ? " win" : " lose")}))}${errH()}
      ${(S.tl || []).length ? `<button class="btn ln" data-g="story">ماذا حدث فعلاً؟</button><div style="height:10px;flex:none"></div>` : ""}
      ${m.host ? btn("start", "لعبة جديدة") : note("المشرف يبدأ لعبة جديدة")}`};
  }

  /* ---------- النوافذ: القائمة، كرتي، القواعد، إخراج لاعب ---------- */
  function openSheet(h){ V.sb.innerHTML = h; V.s.classList.add("on"); wireSheet(); }
  function closeSheet(){ V.s.classList.remove("on"); V.sb.innerHTML = ""; }
  function sheetMine(){
    const m = S.me, log = (m.log || []).filter(l => l.ans);
    openSheet(`<div class="mine"><img src="${IMG(m.role)}" alt=""><div><b>${RN[m.role] || ""}</b><p>${RD[m.role] || ""}${mates()}</p></div></div>
      ${m.role === "assas" && log.length ? `<div class="lg">${log.map(l => `سألتَ عن <b>${e(l.name)}</b>: ${l.ans === "صعلوك" ? `<b style="color:#ff8a80">صعلوك</b>` : "صالح"}`).join("<br>")}</div>` : ""}
      <button class="it" data-g="close">إغلاق</button>`);
  }
  function sheetRules(){
    openSheet(`<div class="st">القواعد</div>
      <p class="rule"><b>الهدف:</b> الصالحون يُخرجون كل الصعاليك. والصعاليك يفوزون إذا صار عددهم مثل عدد الصالحين.</p>
      <p class="rule"><b>الليل:</b> كل واحد يختار اسماً على هاتفه. الصعاليك يختارون من يغتالون، وشيخ الصعاليك من يُسكت، والآسي من يحمي، والعسّاس عمّن يسأل، والمواطن من يشكّ فيه.</p>
      <p class="rule"><b>الصباح:</b> ترون كلكم ما حدث في الليل.</p>
      <p class="rule"><b>النهار:</b> تتكلمون، ثم تصوّتون برفع الأيدي، ويخرج واحد. والمشرف يختار اسمه على هاتفه فتنكشف كرته.</p>
      <button class="it" data-g="close">فهمت</button>`);
  }
  // القصة الكاملة في النهاية: ليلة بليلة، من فعل ماذا
  function sheetStory(){
    const N = x => x ? `<b>${e(x.id === S.me.id ? "أنت" : x.name)}</b>` : "";
    const names = a => a.map(N).join(" و");
    const out = [];
    (S.tl || []).forEach(ev => {
      if (ev.k === "night") {
        const L = [];
        if (ev.kill) L.push(`${(ev.kill.by || []).length > 1 ? "الصعاليك" : "الصعلوك"} ${names(ev.kill.by || [])} ${(ev.kill.by || []).length > 1 ? "اختاروا" : "اختار"} ${N(ev.kill)} ← ${ev.kill.died ? `<span class="bad">اغتيال</span>` : `<span class="good">نجا</span>`}`);
        if (ev.mute) L.push(`${RN[ev.mute.by.role] || "الصعلوك"} ${N(ev.mute.by)} أسكت ${N(ev.mute.t)}`);
        if (ev.save) L.push(`الآسي ${N(ev.save.by)} حمى ${N(ev.save.t)}${ev.save.ok ? ` ← <span class="good">أنقذه</span>` : ""}`);
        (ev.checks || []).forEach(c => L.push(`العسّاس ${N(c.by)} سأل عن ${N(c.t)} ← ${c.bad ? `<span class="bad">صعلوك</span>` : "صالح"}`));
        if (L.length) out.push(`<div class="sg"><i>الليلة ${ev.n}</i>${L.map(l => `<p>${l}</p>`).join("")}</div>`);
      } else if (ev.k === "out") out.push(`<div class="sg"><i>النهار ${ev.n}</i><p>أخرجت المدينة ${N(ev)} ← ${BAD(ev.role) ? `<span class="bad">${RN[ev.role]}</span>` : `<span class="good">${RN[ev.role]}</span>`}</p></div>`);
    });
    openSheet(`<div class="st">ماذا حدث فعلاً؟</div>${out.join("") || `<div class="ss">لا شيء</div>`}<button class="it" data-g="close">إغلاق</button>`);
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
    openSheet(`<div class="st">إخراج لاعب</div><div class="ss">يخرج إذا وافق نصف اللاعبين. استعمله فقط إذا انقطع الإنترنت عن لاعب أو رفض الخروج.</div>
      ${ps.map(p => `<button class="it" data-kick="${p.id}">${e(p.name)}</button>`).join("")}<button class="it" data-g="close">رجوع</button>`);
  }
  function sheetLobbyKick(id){
    const p = S.players.find(x => x.id === id); if (!p) return;
    openSheet(`<div class="st">${e(p.name)}</div><button class="it red" data-kick="${p.id}">أخرجه من الغرفة</button><button class="it" data-g="close">رجوع</button>`);
  }
  function wireSheet(){
    V.sb.querySelectorAll("[data-g]").forEach(b => b.onclick = () => go(b.dataset.g));
    V.sb.querySelectorAll("[data-kick]").forEach(b => b.onclick = () => { closeSheet(); act("kick", {id: b.dataset.kick}); });
  }

  /* ---------- الأزرار ---------- */
  function go(k){
    const m = S.me;
    switch (k) {
      case "mine": return sheetMine();
      case "story": return sheetStory();
      case "menu": return sheetMenu();
      case "rules": return sheetRules();
      case "kicklist": return sheetKick();
      case "close": return closeSheet();
      case "leave": closeSheet(); return leaveSheet();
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
    V.c.querySelectorAll(".c.can").forEach(c => c.onclick = () => { ui.pick = c.dataset.p; paint(true); });
    V.c.querySelectorAll("[data-k]").forEach(c => c.onclick = () => sheetLobbyKick(c.dataset.k));
    V.c.querySelectorAll(".dk.can").forEach(c => c.onclick = () => { if (pending || ui.picked != null) return; const i = +c.dataset.i; ui.picked = i; buzz(30); act("pick", {i}, s => { s.pub.taken = [...(s.pub.taken || []), i]; }); });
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
      else { V.vid.removeAttribute("src"); o.style.background = "#000"; show(); }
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

  /* ---------- الرسم ---------- */
  function view(){
    return ({lobby: vLobby, cards: vCards, day: vDay, out: vOut, night: vNight, dawn: vDawn, end: vEnd}[S.phase] || vLobby)();
  }
  function paint(force){
    const v = view();
    el.classList.toggle("day", v.bg === "d"); el.classList.toggle("dk", !!v.dk);
    const key = v.html;
    if (!force && key === last) return;
    last = key; const y = V.c.scrollTop; V.c.innerHTML = v.html; V.c.scrollTop = y; wire();
    if (v.deal && !seen.has(v.deal)) { mark(v.deal); shuffleDeal(); }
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
  function handles(){ return !!(S && S.me); }
  function sync(){
    if (!handles()) { if (el) el.classList.remove("on"); document.body.classList.remove("g2on"); return; }
    build(); if (typeof tab !== "undefined" && tab !== 0) tab = 0;
    el.classList.add("on"); document.body.classList.add("g2on");
    const k = `${S.phase}:${S.pub.game}:${S.pub.day}`; if (k !== ui.key) { ui = {pick: null, mode: "", key: k}; takenAt = {}; deckShown = false; closeSheet(); }
    transitions(); paint();
  }
  window.Stage = {handles, sync, hide: () => { if (el) el.classList.remove("on"); document.body.classList.remove("g2on"); }, busy: () => false, journalHTML: () => "", wireJournal(){}, badge: () => "", canVO: () => false, voAsk(){}, rulesHTML: () => "", wireRules(){}};
})();
