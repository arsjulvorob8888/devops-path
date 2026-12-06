/* devops-path: игровой слой. Прогресс хранится в localStorage браузера (ключ devops-path:v1).
   Если при сборке задан PROGRESS_WRITER_URI, копия прогресса дополнительно уходит в Neon (только INSERT).
   Если задан PROGRESS_PING_URL, короткий сигнал наставнику уходит и без Neon, и если запись в базу не удалась.
   Сбой отправки или сигнала никогда не трогает локальный прогресс. */
(function () {
  "use strict";
  var KEY = "devops-path:v1";
  var SESS_KEY = "devops-path:session";
  var WARM_MS = 10 * 60 * 1000;
  var IDLE_MS = 4 * 60 * 60 * 1000;
  var RANKS = [
    { xp: 0, name: "Стажёр", icon: "🌱" },
    { xp: 300, name: "Младший инженер", icon: "🔧" },
    { xp: 1500, name: "Junior", icon: "🚀" },
    { xp: 3000, name: "Junior+", icon: "🏆" }
  ];
  var PASS = 0.7;

  var LOG_MAX = 40;
  var SYNC = window.DP_SYNC || null;
  var PING = window.DP_PING || null;
  var SQL = "INSERT INTO progress_copy (device_id, path, kind, xp, state) VALUES ($1,$2,$3,$4,$5::jsonb)";

  function load() {
    try { return Object.assign({ xp: 0, done: {}, quiz: {}, days: [] }, JSON.parse(localStorage.getItem(KEY) || "{}")); }
    catch (e) { return { xp: 0, done: {}, quiz: {}, days: [] }; }
  }
  /* Сначала всегда localStorage. Копия в Neon необязательна и не решает, уйдёт ли сигнал. */
  function save(s, kind, signal) {
    localStorage.setItem(KEY, JSON.stringify(s));
    try { renderHud(); } catch (e) { /* HUD не критичен */ }
    sync(kind || "save", s, signal);
  }
  /* Короткий сигнал реле: kind, path, первые 8 символов device, xp, id урока/тренажёра, итог квиза.
     Реле (relay/server.js) само добавляет Bearer и пересылает вебхуку; в браузере секрета нет.
     Текст квиза и полный state не уходят. */
  function ping(signal, s) {
    try {
      if (!signal || !PING || !PING.url || !s || !s.device || typeof fetch !== "function") return;
      var body = { kind: signal.kind, path: location.pathname, device: String(s.device).slice(0, 8), xp: s.xp | 0 };
      if (signal.id) body.id = signal.id;
      if (typeof signal.pass === "boolean") body.pass = signal.pass;
      if (signal.kind === "quiz" && s.quizRun) {
        body.run = { id: s.quizRun.id, correct: s.quizRun.correct, total: s.quizRun.total,
          wrong: (s.quizRun.wrong || []).map(function (w) { return w.n; }) };
      }
      if (signal.kind === "session_end") {
        if (typeof signal.mins === "number") body.mins = signal.mins;
        if (typeof signal.gained === "number") body.gained = signal.gained;
        if (signal.auto) body.auto = true;
        if (signal.lessons && signal.lessons.length) body.lessons = signal.lessons;
        if (signal.quizzes && signal.quizzes.length) body.quizzes = signal.quizzes;
        if (signal.now) body.now = signal.now;
      }
      /* Без Content-Type запрос простой (text/plain): без preflight. keepalive — чтобы не потерять при переходе по ссылке. */
      var p = fetch(PING.url, { method: "POST", credentials: "omit", keepalive: true, body: JSON.stringify(body) });
      if (p && p.catch) p.catch(function () { /* сигнал не обязателен */ });
    } catch (e) { /* никогда не ломаем игру */ }
  }
  function sync(kind, s, signal) {
    try {
      var canSync = SYNC && SYNC.url && SYNC.conn && s && s.device && typeof fetch === "function";
      if (!canSync) { ping(signal, s); return; }
      /* Без Content-Type: браузер пошлёт text/plain, Neon принимает JSON-тело и так (CORS без лишних заголовков). */
      var p = fetch(SYNC.url, {
        method: "POST", credentials: "omit",
        headers: { "Neon-Connection-String": SYNC.conn },
        body: JSON.stringify({ query: SQL, params: [s.device, location.pathname, kind, s.xp | 0, JSON.stringify(s)] })
      });
      var done = function () { ping(signal, s); };
      if (p && p.then) p.then(done, done);
      else done();
    } catch (e) { ping(signal, s); }
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  /* Код устройства создаётся один раз; пишем напрямую, без отправки. */
  function ensureDevice() {
    try {
      var s = load();
      if (typeof s.device === "string" && /^[0-9a-f-]{36}$/i.test(s.device)) return s.device;
      s.device = uuid(); localStorage.setItem(KEY, JSON.stringify(s)); return s.device;
    } catch (e) { return null; }
  }
  /* Короткий журнал событий: открыл урок, квиз, игра, тренажёр. */
  function note(s, k, id) {
    if (!Array.isArray(s.log)) s.log = [];
    var e = { k: k, p: location.pathname, t: new Date().toISOString() };
    if (id) e.id = id;
    s.log.push(e);
    if (s.log.length > LOG_MAX) s.log = s.log.slice(-LOG_MAX);
  }
  function kindOf(id) { var k = String(id).split(":")[0]; return { quiz: "quiz", game: "game", train: "train" }[k] || "done"; }
  /* Импорт: только объект нашего формата. */
  function isProgress(d) {
    var obj = function (x) { return x && typeof x === "object" && !Array.isArray(x); };
    return obj(d) && typeof d.xp === "number" && isFinite(d.xp) && d.xp >= 0 && obj(d.done) && obj(d.quiz) &&
      (d.days === undefined || Array.isArray(d.days));
  }
  /* Текущая страница: модуль или урок, не чаще раза на путь за заход, с debounce. */
  var openTimer = null;
  function trackOpen() {
    try {
      var rel = location.href.split("#")[0].split("?")[0].replace(root(), "");
      if (!/^m\d+\//.test(rel)) return;
      var path = location.pathname, mark = "devops-path:seen:" + path;
      if (openTimer) clearTimeout(openTimer);
      openTimer = setTimeout(function () {
        openTimer = null;
        try { if (sessionStorage.getItem(mark)) return; sessionStorage.setItem(mark, "1"); } catch (e) { /* без sessionStorage просто пишем */ }
        var h = document.querySelector("article h1, .md-content h1");
        var title = ((h && h.textContent) || document.title || "").replace(/[#¶]\s*$/, "").trim().slice(0, 120);
        var s = load();
        s.now = { path: path, title: title, at: new Date().toISOString() };
        note(s, "open"); save(s, "open", { kind: "open" }); try { sessNote("open"); } catch (e) { /* сессия необязательна */ }
      }, 1500);
    } catch (e) { /* не критично */ }
  }
  function today() { return new Date().toISOString().slice(0, 10); }
  function touchDay(s) { var d = today(); if (s.days.indexOf(d) < 0) s.days.push(d); }
  function rankOf(xp) { var r = RANKS[0]; RANKS.forEach(function (x) { if (xp >= x.xp) r = x; }); return r; }
  function nextRank(xp) { for (var i = 0; i < RANKS.length; i++) if (RANKS[i].xp > xp) return RANKS[i]; return null; }
  function streak(s) {
    var set = {}; s.days.forEach(function (d) { set[d] = 1; });
    var n = 0, t = new Date();
    while (set[t.toISOString().slice(0, 10)]) { n++; t.setDate(t.getDate() - 1); }
    return n;
  }
  function root() {
    var a = document.querySelector("[data-md-component=logo]") || document.querySelector(".md-header__button.md-logo");
    var u = new URL(a ? a.getAttribute("href") : ".", location.href).href;
    return u.endsWith("/") ? u : u.replace(/[^/]*$/, "");
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function award(s, id, xp, label) {
    if (s.done[id]) return false;
    s.done[id] = xp; s.xp += xp; touchDay(s); note(s, kindOf(id), id);
    var k = kindOf(id);
    save(s, k, k === "done" || k === "train" ? { kind: k, id: id } : null);
    try { if (k === "done" || k === "train") sessNote(k, id); } catch (e) { /* сессия необязательна */ }
    toast("+" + xp + " XP · " + label);
    return true;
  }
  function toast(text) {
    var t = el("div", "dp-toast", text); document.body.appendChild(t);
    setTimeout(function () { t.classList.add("dp-toast--show"); }, 10);
    setTimeout(function () { t.classList.remove("dp-toast--show"); setTimeout(function () { t.remove(); }, 400); }, 2600);
  }

  /* Учебная сессия: кнопка в шапке, прогрев реле раз в 10 мин, итог наставнику. Состояние — отдельный ключ, в Neon уходит только kind. */
  var warmTimer = null, tickTimer = null;
  function loadSess() {
    try {
      var x = JSON.parse(localStorage.getItem(SESS_KEY) || "null");
      if (x && typeof x === "object" && typeof x.started === "number") return x;
    } catch (e) { /* битый ключ = нет сессии */ }
    return null;
  }
  function writeSess(x) {
    try {
      if (!x) localStorage.removeItem(SESS_KEY);
      else localStorage.setItem(SESS_KEY, JSON.stringify(x));
    } catch (e) { /* квота */ }
  }
  function sessIdle() {
    var sess = loadSess();
    if (!sess) return true;
    return Date.now() - (sess.at || sess.started) > IDLE_MS;
  }
  function sessNote(k, id) {
    var sess = loadSess();
    if (!sess) return;
    sess.at = Date.now();
    if (!Array.isArray(sess.events)) sess.events = [];
    var e = { k: k, t: new Date().toISOString(), p: location.pathname };
    if (id) e.id = id;
    if (k === "quiz") {
      var run = load().quizRun;
      if (run) e.run = { id: run.id, correct: run.correct, total: run.total, pass: !!run.passed };
    }
    sess.events.push(e);
    if (sess.events.length > 60) sess.events = sess.events.slice(-60);
    writeSess(sess);
  }
  function fmtDur(ms) {
    var m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60);
    m = m % 60;
    return h ? (h + " ч " + m + " мин") : (m + " мин");
  }
  function relayHealthz() {
    try {
      if (!PING || !PING.url || typeof fetch !== "function") return;
      var u = new URL("/healthz", PING.url).href;
      var p = fetch(u, { method: "GET", credentials: "omit", keepalive: true });
      if (p && p.catch) p.catch(function () { /* прогрев не обязателен */ });
    } catch (e) { /* не критично */ }
  }
  function stopWarm() {
    if (warmTimer) clearInterval(warmTimer);
    if (tickTimer) clearInterval(tickTimer);
    warmTimer = tickTimer = null;
  }
  function startWarm() {
    stopWarm();
    relayHealthz();
    warmTimer = setInterval(function () {
      if (!loadSess()) { stopWarm(); return; }
      if (sessIdle()) { endSession("auto"); return; }
      relayHealthz();
    }, WARM_MS);
    tickTimer = setInterval(function () {
      if (!loadSess()) { stopWarm(); return; }
      if (sessIdle()) { endSession("auto"); return; }
      renderSession();
    }, 30000);
  }
  function startSession() {
    if (loadSess()) return;
    var s = load();
    writeSess({ started: Date.now(), at: Date.now(), xp0: s.xp | 0, events: [] });
    startWarm();
    renderSession();
    save(s, "session_start", { kind: "session_start" });
  }
  function endSession(reason) {
    var sess = loadSess();
    if (!sess) return;
    stopWarm();
    var s = load();
    var mins = Math.max(0, Math.round((Date.now() - sess.started) / 60000));
    var gained = Math.max(0, (s.xp | 0) - (sess.xp0 | 0));
    var lessons = [], quizzes = [];
    (sess.events || []).forEach(function (e) {
      if (e.k === "done" && e.id && lessons.indexOf(e.id) < 0) lessons.push(e.id);
      if (e.k === "quiz" && e.run) quizzes.push({ id: e.run.id, correct: e.run.correct, total: e.run.total, pass: !!e.run.pass });
    });
    var signal = { kind: "session_end", mins: mins, gained: gained, lessons: lessons.slice(0, 40), quizzes: quizzes.slice(-20) };
    if (reason === "auto") signal.auto = true;
    if (s.now && s.now.path) signal.now = { path: s.now.path, title: (s.now.title || "").slice(0, 120) };
    writeSess(null);
    hideChoice();
    renderSession();
    save(s, "session_end", signal);
  }
  function nextLesson() {
    var a = document.querySelector("a.md-footer__link--next");
    if (!a) a = document.querySelector(".md-footer__link--next");
    if (!a) return null;
    var href = (a.getAttribute && a.getAttribute("href")) || a.href;
    if (!href) return null;
    var titleEl = a.querySelector && (a.querySelector(".md-ellipsis") || a.querySelector(".md-footer__title"));
    var raw = (titleEl && (titleEl.textContent || titleEl.innerText)) || a.textContent || a.innerText || "";
    var title = String(raw).replace(/\s+/g, " ").trim().slice(0, 80);
    return { href: href, title: title || "следующий урок" };
  }
  function hideChoice() {
    var n = document.getElementById("dp-sess-choice");
    if (n && n.remove) n.remove();
  }
  function showChoice(box) {
    if (!box) return;
    hideChoice();
    var wrap = el("div", "dp-sess-choice"); wrap.id = "dp-sess-choice";
    var next = nextLesson(), sess = loadSess();
    var q = el("p", "dp-sess-choice__q");
    q.textContent = sess ? "Урок отмечен. Закончить на сегодня или продолжить?" : "Урок отмечен.";
    wrap.appendChild(q);
    if (sess) {
      var end = el("button", "md-button"); end.textContent = "Закончить на сегодня";
      end.onclick = function () { endSession("manual"); };
      wrap.appendChild(end);
    }
    if (next) {
      var cont = el("a", "md-button md-button--primary");
      cont.href = next.href;
      cont.textContent = (sess ? "Продолжить: " : "Дальше: ") + next.title;
      wrap.appendChild(cont);
    } else if (sess) {
      var stay = el("button", "md-button md-button--primary"); stay.textContent = "Продолжить";
      stay.onclick = function () { hideChoice(); };
      wrap.appendChild(stay);
    }
    if (wrap.children.length > 1) box.appendChild(wrap);
  }
  function renderSession() {
    var inner = document.querySelector(".md-header__inner");
    if (!inner) return;
    var bar = document.getElementById("dp-sess");
    if (!bar) {
      bar = el("div", "dp-sess"); bar.id = "dp-sess";
      var hud = document.getElementById("dp-hud");
      if (hud && hud.parentNode === inner) {
        if (hud.nextSibling) inner.insertBefore(bar, hud.nextSibling);
        else inner.appendChild(bar);
      } else {
        var search = inner.querySelector(".md-search") || inner.lastElementChild;
        inner.insertBefore(bar, search);
      }
    }
    bar.innerHTML = "";
    var sess = loadSess();
    if (!sess) {
      var start = el("button", "md-button dp-sess__start");
      start.type = "button";
      start.textContent = "Начал изучение";
      start.onclick = function () { startSession(); };
      bar.appendChild(start);
    } else {
      bar.appendChild(el("span", "dp-sess__live", "Иду · " + fmtDur(Date.now() - sess.started)));
      var end = el("button", "md-button dp-sess__end");
      end.type = "button";
      end.textContent = "Закончить на сегодня";
      end.onclick = function () { endSession("manual"); };
      bar.appendChild(end);
    }
  }

  /* HUD в шапке */
  function renderHud() {
    var s = load(), r = rankOf(s.xp), inner = document.querySelector(".md-header__inner");
    if (!inner) return;
    var hud = document.getElementById("dp-hud");
    if (!hud) {
      hud = el("a", "dp-hud"); hud.id = "dp-hud"; hud.title = "Мой прогресс";
      var search = inner.querySelector(".md-search") || inner.lastElementChild;
      inner.insertBefore(hud, search);
    }
    hud.href = root() + "progress/";
    hud.innerHTML = '<span class="dp-hud__rank">' + r.icon + " " + r.name + '</span><span class="dp-hud__xp">' + s.xp + " XP</span>";
  }

  /* Кнопки «урок пройден», «задание выполнено» */
  function initDone() {
    document.querySelectorAll(".dp-done").forEach(function (box) {
      if (box.dataset.ready) return; box.dataset.ready = 1;
      var id = box.dataset.id, xp = parseInt(box.dataset.xp || "10", 10), label = box.dataset.label || "Урок пройден";
      var b = el("button", "md-button dp-done__btn");
      function paint() {
        var ok = !!load().done[id];
        b.textContent = ok ? "✓ " + label : label + " · +" + xp + " XP";
        b.classList.toggle("md-button--primary", !ok); b.disabled = ok;
      }
      b.onclick = function () { if (award(load(), id, xp, label)) { paint(); showChoice(box); } };
      box.appendChild(b); paint();
    });
  }

  /* Квизы из JSON */
  function initQuizzes() {
    document.querySelectorAll(".dp-quiz").forEach(function (box) {
      if (box.dataset.ready) return; box.dataset.ready = 1;
      var id = box.dataset.quiz;
      fetch(root() + "assets/data/quizzes/" + id + ".json").then(function (r) { return r.json(); })
        .then(function (q) { renderQuiz(box, id, q); })
        .catch(function () { box.innerHTML = '<p class="dp-muted">Квиз не загрузился. Откройте сайт через веб-сервер (<code>mkdocs serve</code>), а не как файл.</p>'; });
    });
  }
  function md(t) { return String(t).replace(/`([^`]+)`/g, "<code>$1</code>"); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function renderQuiz(box, id, q) {
    box.innerHTML = "";
    var head = el("div", "dp-quiz__head", "<strong>🧩 " + q.title + "</strong><span>" + q.questions.length + " вопросов · зачёт от 70 % · +20 XP</span>");
    box.appendChild(head);
    var best = load().quiz[id];
    if (best) box.appendChild(el("p", "dp-muted", "Лучший результат: " + Math.round(best * 100) + " %"));
    var answered = 0, right = 0, picks = [];
    q.questions.forEach(function (item, n) {
      var card = el("div", "dp-q");
      card.appendChild(el("p", "dp-q__text", "<b>" + (n + 1) + ".</b> " + md(item.q)));
      var correctText = item.options[item.answer];
      var opts = shuffle(item.options.map(function (o, i) { return { text: o, ok: i === item.answer }; }));
      var list = el("div", "dp-q__opts"), expl = el("div", "dp-q__expl");
      opts.forEach(function (o) {
        var b = el("button", "dp-opt", md(o.text));
        b.onclick = function () {
          if (card.dataset.done) return; card.dataset.done = 1; answered++;
          if (o.ok) right++;
          picks[n] = { n: n + 1, q: item.q, picked: o.text, ok: !!o.ok, right: correctText };
          list.querySelectorAll(".dp-opt").forEach(function (x, k) { x.disabled = true; if (opts[k].ok) x.classList.add("dp-opt--ok"); });
          if (!o.ok) b.classList.add("dp-opt--bad");
          expl.innerHTML = (o.ok ? "✅ Верно. " : "❌ Неверно. ") + md(item.explain); expl.classList.add("dp-q__expl--show");
          if (answered === q.questions.length) finish();
        };
        list.appendChild(b);
      });
      card.appendChild(list); card.appendChild(expl); box.appendChild(card);
    });
    function finish() {
      var total = q.questions.length, pct = total ? right / total : 0, s = load(), wrong = [];
      picks.forEach(function (p) { if (p && !p.ok) wrong.push({ n: p.n, q: p.q, picked: p.picked, right: p.right }); });
      /* quiz[id] по-прежнему лучшая доля. quizRun — именно этот запуск, вместе с ошибками. */
      s.quiz[id] = Math.max(s.quiz[id] || 0, pct);
      s.quizRun = { id: id, correct: right, total: total, ratio: pct, passed: pct >= PASS, wrong: wrong };
      touchDay(s); note(s, "quiz", id); save(s, "quiz", { kind: "quiz", id: id, pass: s.quizRun.passed }); try { sessNote("quiz", id); } catch (e) { /* сессия необязательна */ }
      var res = el("div", "dp-quiz__res " + (pct >= PASS ? "dp-quiz__res--ok" : "dp-quiz__res--bad"),
        "Результат: " + right + " из " + q.questions.length + " (" + Math.round(pct * 100) + " %). " +
        (pct >= PASS ? "Зачёт!" : "Нужно 70 %. Перечитайте разделы с ошибками и попробуйте снова."));
      var again = el("button", "md-button", "Пройти ещё раз"); again.onclick = function () { renderQuiz(box, id, q); };
      res.appendChild(again); box.appendChild(res);
      if (pct >= PASS) award(load(), "quiz:" + id, 20, "Квиз сдан");
    }
  }

  /* Карта навыков */
  function moduleState(m, mods, s) {
    var passed = function (mid, need) {
      return Object.keys(s.quiz).filter(function (k) { return k.indexOf(mid + "-") === 0 && s.quiz[k] >= PASS; }).length >= need && need > 0;
    };
    var i = mods.indexOf(m);
    if (m.id === "m0" || (i > 0 && passed(mods[i - 1].id, mods[i - 1].lessons || 0))) {
      if (m.lessons && passed(m.id, m.lessons)) return "done";
      return m.lessons ? "open" : "soon";
    }
    return "locked";
  }
  function initSkillMap() {
    var box = document.getElementById("dp-skillmap"); if (!box || box.dataset.ready) return; box.dataset.ready = 1;
    fetch(root() + "assets/data/modules.json").then(function (r) { return r.json(); }).then(function (mods) {
      var s = load();
      var stMap = { open: "RUN", done: "DONE", locked: "LOCK", soon: "LOCK" };
      var clsMap = { open: "is-run", done: "is-done", locked: "is-lock", soon: "is-lock" };
      mods.forEach(function (m) {
        var st = moduleState(m, mods, s);
        var a = el("a", "dp-log__row dp-node dp-node--" + st + " " + clsMap[st]);
        a.href = root() + m.id + "/";
        a.setAttribute("role", "listitem");
        a.innerHTML = '<span class="st dp-log__st">' + stMap[st] + '</span>' +
          '<span class="mid dp-log__id">' + m.id.toUpperCase() + '</span>' +
          '<span class="name dp-log__title">' + m.title + '</span>' +
          '<span class="hrs dp-log__hrs">' + m.hours + " ч</span>" +
          '<span class="wk dp-log__wk">' + (m.weeks || "") + "</span>";
        box.appendChild(a);
      });
    });
  }

  /* Страница прогресса */
  function initProgress() {
    var box = document.getElementById("dp-progress"); if (!box) return;
    var s = load(), r = rankOf(s.xp), nx = nextRank(s.xp);
    var pct = nx ? Math.round((s.xp - r.xp) / (nx.xp - r.xp) * 100) : 100;
    var quizzes = Object.keys(s.quiz).filter(function (k) { return s.quiz[k] >= PASS; }).length;
    box.innerHTML =
      '<div class="dp-stats">' +
      '<div class="dp-stat"><b>' + r.icon + " " + r.name + "</b><span>ранг</span></div>" +
      '<div class="dp-stat"><b>' + s.xp + "</b><span>XP</span></div>" +
      '<div class="dp-stat"><b>' + quizzes + "</b><span>квизов сдано</span></div>" +
      '<div class="dp-stat"><b>' + streak(s) + "</b><span>дней подряд</span></div></div>" +
      '<div class="dp-bar"><div style="width:' + pct + '%"></div></div>' +
      '<p class="dp-muted">' + (nx ? "До ранга «" + nx.name + "»: " + (nx.xp - s.xp) + " XP" : "Максимальный ранг. Пора на собеседования!") + "</p>";
    var tools = el("p", "dp-tools");
    var exp = el("button", "md-button", "Скачать прогресс (JSON)");
    exp.onclick = function () {
      var a = el("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(load(), null, 1)], { type: "application/json" }));
      a.download = "devops-path-progress.json"; a.click();
    };
    var imp = el("button", "md-button", "Загрузить прогресс");
    imp.onclick = function () {
      var f = el("input"); f.type = "file"; f.accept = "application/json";
      f.onchange = function () {
        if (!f.files || !f.files[0]) return;
        f.files[0].text().then(function (t) {
          var d;
          try { d = JSON.parse(t); } catch (e) { d = null; }
          if (!isProgress(d)) { toast("Файл не похож на прогресс devops-path — ничего не изменено"); return; }
          try {
            var cur = localStorage.getItem(KEY);
            if (cur) localStorage.setItem(KEY + ":bak", cur);
            var dev = ensureDevice(); if (dev) d.device = dev;
            if (!Array.isArray(d.days)) d.days = [];
            note(d, "import"); save(d, "import");
            toast("Прогресс загружен, прежний сохранён в резервной копии");
            setTimeout(function () { location.reload(); }, 800);
          } catch (e) { toast("Не удалось сохранить — прогресс не изменён"); }
        });
      };
      f.click();
    };
    var rst = el("button", "md-button dp-danger", "Сбросить");
    rst.onclick = function () { if (confirm("Стереть весь прогресс в этом браузере?")) { localStorage.removeItem(KEY); location.reload(); } };
    tools.appendChild(exp); tools.appendChild(imp); tools.appendChild(rst); box.appendChild(tools);
    var dev = s.device || ensureDevice();
    if (dev) box.appendChild(el("p", "dp-muted dp-device", "Код для наставника: <code>" + String(dev).slice(0, 8) + "</code>" +
      (SYNC ? " · копия прогресса отправляется наставнику" : "")));
  }


  /* Блок «Потренируйся»: внешние тренажёры модуля */
  function initTrainers() {
    document.querySelectorAll(".dp-train").forEach(function (box) {
      if (box.dataset.ready) return; box.dataset.ready = 1;
      var mid = box.dataset.module;
      fetch(root() + "assets/data/trainers.json").then(function (r) { return r.json(); }).then(function (list) {
        var items = list.filter(function (t) { return t.modules.indexOf(mid) >= 0; });
        if (!items.length) { box.innerHTML = '<p class="dp-muted">Тренажёры для модуля появятся позже.</p>'; return; }
        var grid = el("div", "dp-grid");
        items.forEach(function (t) {
          var id = "train:" + mid + ":" + t.id, c = el("div", "dp-card dp-trainer");
          c.innerHTML = '<h3><a href="' + t.url + '" target="_blank" rel="noopener">' + t.name + " ↗</a></h3><p>" + t.what + '</p><p class="dp-muted">' +
            t.level + " · " + (t.lang === "ru" ? "🇷🇺 рус." : "англ.") + " · " + t.access + "</p>";
          var b = el("button", "md-button dp-trainer__btn");
          var paint = function () { var ok = !!load().done[id]; b.textContent = ok ? "✓ Пройдено" : "Отметить пройденным · +10 XP"; b.disabled = ok; };
          b.onclick = function () { award(load(), id, 10, t.name); paint(); };
          c.appendChild(b); paint(); grid.appendChild(c);
        });
        box.appendChild(grid);
      });
    });
  }

  /* Мини-игры */
  var GAMES = {
    chmod: function (box) {
      var R = 8, round = 0, score = 0;
      var bits = ["r", "w", "x"], who = ["владелец", "группа", "остальные"];
      function toSym(o) { return o.split("").map(function (d) { d = +d; return (d & 4 ? "r" : "-") + (d & 2 ? "w" : "-") + (d & 1 ? "x" : "-"); }).join(""); }
      var pool = ["755", "644", "600", "700", "750", "640", "775", "664", "711", "444", "400", "550"];
      function next() {
        box.innerHTML = "";
        if (round === R) return finish();
        var oct = pool[Math.floor(Math.random() * pool.length)], mode = round % 2;
        box.appendChild(el("div", "dp-quiz__head", "<strong>🔐 Права chmod</strong><span>раунд " + (round + 1) + " из " + R + " · счёт " + score + "</span>"));
        var card = el("div", "dp-q"), out = el("div", "dp-q__expl");
        if (mode === 0) {
          card.appendChild(el("p", "dp-q__text", "Какое восьмеричное число соответствует правам <code>" + toSym(oct) + "</code>?"));
          var inp = el("input", "dp-input"); inp.maxLength = 3; inp.inputMode = "numeric"; inp.placeholder = "например 644";
          var ok = el("button", "md-button md-button--primary", "Проверить");
          var check = function () { done(inp.value.trim() === oct); };
          ok.onclick = check; inp.onkeydown = function (e) { if (e.key === "Enter") check(); };
          var row = el("div", "dp-row"); row.appendChild(inp); row.appendChild(ok); card.appendChild(row);
          setTimeout(function () { inp.focus(); }, 50);
        } else {
          card.appendChild(el("p", "dp-q__text", "Отметьте права для <code>chmod " + oct + "</code>:"));
          var grid = el("div", "dp-perm");
          who.forEach(function (w, i) {
            var r = el("div", "dp-perm__row", "<span>" + w + "</span>");
            bits.forEach(function (b) { var l = el("label", "dp-perm__bit"); l.innerHTML = '<input type="checkbox" data-i="' + i + '" data-b="' + b + '"> ' + b; r.appendChild(l); });
            grid.appendChild(r);
          });
          card.appendChild(grid);
          var ok2 = el("button", "md-button md-button--primary", "Проверить");
          ok2.onclick = function () {
            var d = [0, 0, 0];
            grid.querySelectorAll("input").forEach(function (c) { if (c.checked) d[+c.dataset.i] += { r: 4, w: 2, x: 1 }[c.dataset.b]; });
            done(d.join("") === oct);
          };
          card.appendChild(ok2);
        }
        function done(right) {
          if (card.dataset.done) return; card.dataset.done = 1; if (right) score++;
          out.innerHTML = (right ? "✅ Верно! " : "❌ Нет. ") + "<code>" + oct + "</code> = <code>" + toSym(oct) + "</code>: r=4, w=2, x=1, цифры по порядку — владелец, группа, остальные.";
          out.classList.add("dp-q__expl--show");
          var n = el("button", "md-button", round + 1 === R ? "Итог" : "Дальше →"); n.onclick = function () { round++; next(); };
          card.appendChild(n); setTimeout(function () { n.focus(); }, 50);
        }
        card.appendChild(out); box.appendChild(card);
      }
      function finish() { result(box, "chmod", score, R, 6, function () { round = 0; score = 0; next(); }); }
      next();
    },
    predict: function (box) {
      var set = box.dataset.set || "bash", R = 8, round = 0, score = 0, tasks = [];
      var title = set === "python" ? "🐍 Что выведет Python?" : "💲 Что выведет Bash?";
      function norm(v) { return v.trim().replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/"/g, "'"); }
      function next() {
        box.innerHTML = "";
        if (round === R) return result(box, "predict-" + set, score, R, 6, function () { round = 0; score = 0; start(); });
        var t = tasks[round];
        box.appendChild(el("div", "dp-quiz__head", "<strong>" + title + "</strong><span>задача " + (round + 1) + " из " + R + " · счёт " + score + "</span>"));
        var card = el("div", "dp-q"), out = el("div", "dp-q__expl"), pre = el("div", "dp-pred");
        pre.textContent = t[0]; card.appendChild(el("p", "dp-q__text", "Что напечатает этот код? Введите вывод точно."));
        card.appendChild(pre);
        var inp = el("input", "dp-input dp-input--wide"); inp.placeholder = "вывод"; inp.spellcheck = false; inp.autocapitalize = "off";
        var ok = el("button", "md-button md-button--primary", "Проверить");
        var check = function () {
          if (card.dataset.done) return; card.dataset.done = 1;
          var right = norm(inp.value) === norm(t[1]); if (right) score++;
          var code = el("code"); code.textContent = t[1];
          out.innerHTML = (right ? "✅ Верно! " : "❌ Нет. Правильно: ") + code.outerHTML + " — " + t[2];
          out.classList.add("dp-q__expl--show");
          var n = el("button", "md-button", round + 1 === R ? "Итог" : "Дальше →"); n.onclick = function () { round++; next(); };
          card.appendChild(n); setTimeout(function () { n.focus(); }, 50);
        };
        ok.onclick = check; inp.onkeydown = function (e) { if (e.key === "Enter") check(); };
        var row = el("div", "dp-row"); row.appendChild(inp); row.appendChild(ok); card.appendChild(row); card.appendChild(out); box.appendChild(card);
        setTimeout(function () { inp.focus(); }, 50);
      }
      function start() {
        fetch(root() + "assets/data/predict.json").then(function (r) { return r.json(); }).then(function (d) {
          tasks = shuffle(d[set].slice()).slice(0, R); next();
        }).catch(function () { box.innerHTML = '<p class="dp-muted">Не удалось загрузить задачи игры.</p>'; });
      }
      start();
    },
    http: function (box) {
      var P = [
        ["Страница есть, всё работает", "200", "OK — успешный ответ."],
        ["Запрос на http:// — сервер навсегда отправляет на https://", "301", "301 Moved Permanently: постоянный редирект, браузер и поисковики запомнят новый адрес."],
        ["Файл на месте, но у nginx нет прав его прочитать (Permission denied в error.log)", "403", "403 Forbidden: доступ запрещён. Проверьте права на файл и на все каталоги по пути (x на каталогах)."],
        ["Такого пути нет, try_files дошёл до =404", "404", "404 Not Found."],
        ["nginx не смог подключиться к бэкенду: connect() failed (111: Connection refused)", "502", "502 Bad Gateway: прокси не получил корректный ответ от upstream — бэкенд не запущен, не тот порт или он упал."],
        ["Бэкенд принял запрос, но не ответил за proxy_read_timeout", "504", "504 Gateway Timeout: upstream слишком долго молчит. Ищите медленный запрос в приложении или базе."],
        ["Приложение упало с исключением при обращении к базе", "500", "500 Internal Server Error: ошибка в самом приложении. nginx просто передал его ответ."],
        ["Пользователь загружает файл 20 МБ, а client_max_body_size 1m", "413", "413 Content Too Large: тело запроса больше лимита. Поднимите client_max_body_size."],
        ["API требует токен, а клиент его не прислал", "401", "401 Unauthorized: нужна аутентификация. 403 — когда вы известны, но прав нет."],
        ["Сработал limit_req: клиент шлёт слишком много запросов", "503", "По умолчанию limit_req отвечает 503; через limit_req_status обычно ставят 429 Too Many Requests."],
        ["Бэкенд на обслуживании, nginx отдаёт заглушку «Сервис временно недоступен»", "503", "503 Service Unavailable: временно недоступен. Можно добавить заголовок Retry-After."],
        ["Браузер прислал If-None-Match, файл не изменился", "304", "304 Not Modified: тело не передаётся, браузер берёт копию из кэша."],
        ["Метод DELETE на статический файл", "405", "405 Method Not Allowed: метод не поддерживается для ресурса."],
        ["Временный редирект на страницу входа", "302", "302 Found: временный редирект (или 307, если метод должен сохраниться)."]
      ];
      var CODES = ["200", "301", "302", "304", "401", "403", "404", "405", "413", "500", "502", "503", "504"];
      var R = 8, round = 0, score = 0, tasks = shuffle(P.slice()).slice(0, R);
      function next() {
        box.innerHTML = "";
        if (round === R) return result(box, "http", score, R, 6, function () { round = 0; score = 0; tasks = shuffle(P.slice()).slice(0, R); next(); });
        var t = tasks[round];
        box.appendChild(el("div", "dp-quiz__head", "<strong>🚦 Какой код ответа?</strong><span>ситуация " + (round + 1) + " из " + R + " · счёт " + score + "</span>"));
        var card = el("div", "dp-q"), out = el("div", "dp-q__expl"), list = el("div", "dp-q__opts");
        card.appendChild(el("p", "dp-q__text", t[0]));
        var opts = shuffle(CODES.filter(function (c) { return c !== t[1]; })).slice(0, 3).concat([t[1]]);
        shuffle(opts).forEach(function (c) {
          var b = el("button", "dp-opt", c);
          b.onclick = function () {
            if (card.dataset.done) return; card.dataset.done = 1;
            var right = c === t[1]; if (right) score++;
            list.querySelectorAll(".dp-opt").forEach(function (x) { x.disabled = true; if (x.textContent === t[1]) x.classList.add("dp-opt--ok"); });
            if (!right) b.classList.add("dp-opt--bad");
            out.innerHTML = (right ? "✅ Верно! " : "❌ Правильно: <code>" + t[1] + "</code>. ") + t[2];
            out.classList.add("dp-q__expl--show");
            var n = el("button", "md-button", round + 1 === R ? "Итог" : "Дальше →"); n.onclick = function () { round++; next(); };
            card.appendChild(n); setTimeout(function () { n.focus(); }, 50);
          };
          list.appendChild(b);
        });
        card.appendChild(list); card.appendChild(out); box.appendChild(card);
      }
      next();
    },
    subnet: function (box) {
      var R = 8, round = 0, score = 0;
      function ip2n(a) { return a.split(".").reduce(function (n, o) { return n * 256 + +o; }, 0); }
      function n2ip(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."); }
      function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
      function task() {
        var p = rnd(20, 30), ip = [[10, rnd(0, 255)], [172, rnd(16, 31)], [192, 168]][rnd(0, 2)];
        var addr = ip.concat([rnd(0, 255), rnd(0, 255)]).slice(0, 4).join("."), n = ip2n(addr);
        var size = Math.pow(2, 32 - p), net = n - (n % size), bc = net + size - 1, t = rnd(0, 3);
        if (t === 0) return ["Сколько адресов можно выдать хостам в сети <code>/" + p + "</code>?", String(size - 2), "2^(32−" + p + ") = " + size + " адресов, минус адрес сети и broadcast."];
        if (t === 1) return ["Адрес сети для <code>" + addr + "/" + p + "</code>?", n2ip(net), "Блок /" + p + " = " + size + " адресов. Сеть: " + n2ip(net) + " — " + n2ip(bc) + "."];
        if (t === 2) return ["Broadcast (последний адрес) сети <code>" + addr + "/" + p + "</code>?", n2ip(bc), "Сеть " + n2ip(net) + "/" + p + " содержит " + size + " адресов, последний — " + n2ip(bc) + "."];
        var other = rnd(0, 1) ? n2ip(net + rnd(1, size - 2)) : n2ip(bc + rnd(1, 300));
        var inside = ip2n(other) >= net && ip2n(other) <= bc;
        return ["Входит ли <code>" + other + "</code> в сеть <code>" + n2ip(net) + "/" + p + "</code>? Ответ: да или нет", inside ? "да" : "нет", "Диапазон сети: " + n2ip(net) + " — " + n2ip(bc) + "."];
      }
      function next() {
        box.innerHTML = "";
        if (round === R) return result(box, "subnet", score, R, 6, function () { round = 0; score = 0; next(); });
        var t = task();
        box.appendChild(el("div", "dp-quiz__head", "<strong>🧮 Подсети</strong><span>задача " + (round + 1) + " из " + R + " · счёт " + score + "</span>"));
        var card = el("div", "dp-q"), out = el("div", "dp-q__expl");
        card.appendChild(el("p", "dp-q__text", t[0]));
        var inp = el("input", "dp-input dp-input--wide"); inp.placeholder = "ответ"; inp.spellcheck = false;
        var ok = el("button", "md-button md-button--primary", "Проверить");
        var check = function () {
          if (card.dataset.done) return; card.dataset.done = 1;
          var right = inp.value.trim().toLowerCase() === t[1]; if (right) score++;
          out.innerHTML = (right ? "✅ Верно! " : "❌ Нет. Ответ: <code>" + t[1] + "</code>. ") + t[2];
          out.classList.add("dp-q__expl--show");
          var n = el("button", "md-button", round + 1 === R ? "Итог" : "Дальше →"); n.onclick = function () { round++; next(); };
          card.appendChild(n); setTimeout(function () { n.focus(); }, 50);
        };
        ok.onclick = check; inp.onkeydown = function (e) { if (e.key === "Enter") check(); };
        var row = el("div", "dp-row"); row.appendChild(inp); row.appendChild(ok); card.appendChild(row); card.appendChild(out); box.appendChild(card);
        setTimeout(function () { inp.focus(); }, 50);
      }
      next();
    },
    cmd: function (box) {
      var T = [
        ["Показать, в какой папке вы находитесь", [/^pwd$/], "pwd"],
        ["Показать все файлы, включая скрытые, в подробном виде", [/^ls (-la|-al|-l -a|-a -l|-lah|-alh)( \.)?$/], "ls -la"],
        ["Создать вложенные папки a/b/c одной командой", [/^mkdir (-p|--parents) a\/b\/c\/?$/], "mkdir -p a/b/c"],
        ["Найти строку error во всех файлах /var/log рекурсивно", [/^grep (-[a-z]*r[a-z]*|-[a-z]*R[a-z]*)( -[a-z]+)* ["']?error["']? \/var\/log\/?$/], "grep -r error /var/log"],
        ["Показать последние 20 строк файла app.log", [/^tail (-n ?20|-20) app\.log$/], "tail -n 20 app.log"],
        ["Следить за app.log в реальном времени", [/^tail (-f|-F|--follow) app\.log$/], "tail -f app.log"],
        ["Показать свободное место на дисках в «человеческих» единицах", [/^df -h$/, /^df -hT$/, /^df -Th$/], "df -h"],
        ["Показать версию ядра Linux", [/^uname (-r|--kernel-release)$/], "uname -r"],
        ["Показать файлы с номерами inode в подробном виде", [/^ls (-li|-il|-l -i|-i -l|-l --inode|--inode -l)$/], "ls -li"],
        ["Создать символическую ссылку link на файл report.txt", [/^ln (-s|--symbolic) report\.txt link$/], "ln -s report.txt link"],
        ["Показать, сколько inode свободно на дисках", [/^df (-i|--inodes)( -h)?$/, /^df -hi$/, /^df -ih$/], "df -i"],
        ["Найти в домашней папке все файлы с расширением .log", [/^find ~ -name ["']\*\.log["']$/, /^find ~\/? -type f -name ["']\*\.log["']$/], "find ~ -name \"*.log\""],
        ["Посчитать строки в файле access.log", [/^wc (-l|--lines) access\.log$/], "wc -l access.log"],
        ["Показать первые 5 строк файла access.log", [/^head (-n ?5|-5|--lines=5) access\.log$/], "head -n 5 access.log"],
        ["Посчитать строки с кодом 500 в конце в access.log", [/^grep (-c|--count) (["'])( ?)500\$\2 access\.log$/], "grep -c ' 500$' access.log"],
        ["Найти в / файлы больше 100 МБ", [/^find \/ (-type f )?-size \+100M( -type f)?( 2>\/dev\/null)?$/], "find / -type f -size +100M"]
      ];
      var SETS = {
        git: ["🌿 Угадай git-команду", "cmd-git", [
        ["Посмотреть, какие файлы изменены и что готово к коммиту", [/^git status( -s| --short)?$/], "git status"],
        ["Добавить в индекс все изменения в текущей папке", [/^git add (\.|-A|--all)$/], "git add ."],
        ["Создать коммит с сообщением «fix: typo»", [/^git commit -m ["']fix: typo["']$/], "git commit -m \"fix: typo\""],
        ["Создать ветку feature/login и сразу переключиться на неё", [/^git (switch -c|checkout -b) feature\/login$/], "git switch -c feature/login"],
        ["Показать историю одной строкой на коммит с графом веток", [/^git log( --oneline| --graph| --all| --decorate)+$/], "git log --oneline --graph --all"],
        ["Влить ветку feature/login в текущую", [/^git merge feature\/login$/], "git merge feature/login"],
        ["Переписать текущую ветку поверх свежего main", [/^git rebase main$/], "git rebase main"],
        ["Отменить запушенный коммит abc123 новым «обратным» коммитом", [/^git revert abc123$/], "git revert abc123"],
        ["Перенести один коммит abc123 в текущую ветку", [/^git cherry-pick abc123$/], "git cherry-pick abc123"],
        ["Исправить сообщение последнего (ещё не запушенного) коммита", [/^git commit --amend( -m .+)?$/], "git commit --amend"],
        ["Вернуть файл app.py к состоянию последнего коммита", [/^git (restore|checkout --) app\.py$/], "git restore app.py"],
        ["Показать журнал перемещений HEAD, чтобы найти «потерянный» коммит", [/^git reflog( show)?$/], "git reflog"],
        ["Поставить аннотированный тег v1.0.0 с сообщением «Release 1.0.0»", [/^git tag -a v1\.0\.0 -m ["']Release 1\.0\.0["']$/], "git tag -a v1.0.0 -m \"Release 1.0.0\""],
        ["Отправить ветку feature/login на origin и связать с ней локальную", [/^git push (-u|--set-upstream) origin feature\/login$/], "git push -u origin feature/login"],
        ["Временно спрятать незакоммиченные изменения", [/^git stash( push)?$/], "git stash"]
      ]],
        docker: ["🐳 Угадай docker-команду", "cmd-docker", [
          ["Скачать образ nginx:1.28-alpine", [/^docker (image )?pull nginx:1\.28-alpine$/], "docker pull nginx:1.28-alpine"],
          ["Запустить nginx в фоне с именем web и пробросить порт 8080 хоста на 80 контейнера", [/^docker (container )?run (-d --name web -p 8080:80|-d -p 8080:80 --name web|--name web -d -p 8080:80|--name web -p 8080:80 -d|-p 8080:80 -d --name web|-p 8080:80 --name web -d) nginx(:\S+)?$/], "docker run -d --name web -p 8080:80 nginx"],
          ["Показать все контейнеры, включая остановленные", [/^docker (ps -a|ps --all|container ls -a|container ls --all)$/], "docker ps -a"],
          ["Следить за логами контейнера web", [/^docker (container )?logs (-f|--follow) web$/], "docker logs -f web"],
          ["Открыть shell внутри работающего контейнера web", [/^docker (container )?exec -it web (sh|bash|\/bin\/sh|\/bin\/bash)$/], "docker exec -it web sh"],
          ["Собрать образ из Dockerfile в текущей папке с тегом app:1.0", [/^docker (image )?build (-t|--tag) app:1\.0 \.$/, /^docker buildx build (-t|--tag) app:1\.0 \.$/], "docker build -t app:1.0 ."],
          ["Показать слои образа app:1.0 и их размер", [/^docker (image )?history app:1\.0$/], "docker history app:1.0"],
          ["Остановить и удалить контейнер web одной командой", [/^docker (container )?rm (-f|--force) web$/], "docker rm -f web"],
          ["Создать именованный том pgdata", [/^docker volume create pgdata$/], "docker volume create pgdata"],
          ["Создать пользовательскую сеть backend", [/^docker network create backend$/], "docker network create backend"],
          ["Посмотреть, сколько CPU и памяти едят контейнеры прямо сейчас", [/^docker (container )?stats( --no-stream)?$/], "docker stats"],
          ["Поднять все сервисы из compose.yaml в фоне", [/^docker compose up -d$/, /^docker-compose up -d$/], "docker compose up -d"],
          ["Остановить compose-проект и удалить его тома", [/^docker compose down (-v|--volumes)$/, /^docker-compose down (-v|--volumes)$/], "docker compose down -v"],
          ["Добавить образу app:1.0 тег ghcr.io/user/app:1.0", [/^docker (image )?tag app:1\.0 ghcr\.io\/user\/app:1\.0$/], "docker tag app:1.0 ghcr.io/user/app:1.0"],
          ["Удалить все неиспользуемые образы, контейнеры и сети", [/^docker system prune( -a| -f| --all| --force)*$/], "docker system prune"]
        ]],
        psql: ["🐘 Угадай команду psql/SQL", "cmd-psql", [
          ["В psql: показать список баз данных", [/^\\l\+?$/, /^\\list$/], "\\l"],
          ["В psql: подключиться к базе shop", [/^\\c(onnect)? shop$/], "\\c shop"],
          ["В psql: показать таблицы текущей базы", [/^\\dt\+?$/], "\\dt"],
          ["В psql: показать роли (пользователей)", [/^\\du\+?$/, /^\\dg\+?$/], "\\du"],
          ["В psql: описать структуру таблицы orders", [/^\\d\+? orders$/], "\\d orders"],
          ["В psql: выйти", [/^\\q$/, /^exit$/, /^quit$/], "\\q"],
          ["SQL: создать роль app с правом входа и паролем secret", [/^create (role app (with )?login password 'secret'|user app (with )?password 'secret');?$/i], "CREATE ROLE app LOGIN PASSWORD 'secret';"],
          ["SQL: создать базу shop с владельцем app", [/^create database shop (with )?owner (=)?app;?$/i], "CREATE DATABASE shop OWNER app;"],
          ["SQL: выдать роли ro право читать все таблицы схемы public", [/^grant select on all tables in schema public to ro;?$/i], "GRANT SELECT ON ALL TABLES IN SCHEMA public TO ro;"],
          ["SQL: посчитать строки в таблице orders", [/^select count\((\*|1|id)\) from orders;?$/i], "SELECT count(*) FROM orders;"],
          ["SQL: создать индекс orders_customer_idx по колонке customer таблицы orders", [/^create index orders_customer_idx on orders ?\(customer\);?$/i], "CREATE INDEX orders_customer_idx ON orders (customer);"],
          ["SQL: показать план запроса SELECT * FROM orders WHERE id = 1", [/^explain (analyze )?select \* from orders where id ?= ?1;?$/i], "EXPLAIN SELECT * FROM orders WHERE id = 1;"],
          ["Shell: сделать дамп базы shop в custom-формате в файл shop.dump", [/^pg_dump (-Fc -f shop\.dump shop|-Fc shop -f shop\.dump|-Fc shop > ?shop\.dump|-Fc -f shop\.dump -d shop|-d shop -Fc -f shop\.dump|--format=custom -f shop\.dump shop)$/], "pg_dump -Fc -f shop.dump shop"],
          ["Shell: восстановить shop.dump в базу shop_restore", [/^pg_restore (-d|--dbname=?) ?shop_restore shop\.dump$/], "pg_restore -d shop_restore shop.dump"],
          ["Shell: перечитать конфиг PostgreSQL без рестарта (через SQL-функцию)", [/^select pg_reload_conf\(\);?$/i], "SELECT pg_reload_conf();"]
        ]],
        ci: ["⚙️ Угадай строку CI (GitHub Actions и GitLab CI)", "cmd-ci", [
          ["GitLab: джоба запускается только по кнопке", [/^when: ?manual$/], "when: manual"],
          ["GitLab: джоба выполняется, даже если предыдущие упали", [/^when: ?always$/], "when: always"],
          ["GitLab: взять настройки из скрытого шаблона .python", [/^extends: ?(\.python|\[ ?\.python ?\]|"\.python"|'\.python')$/], "extends: .python"],
          ["GitLab: стартовать сразу после джобы build, не дожидаясь конца стадии", [/^needs: ?(\[ ?"?build"? ?\]|build|"build")$/], "needs: [build]"],
          ["GitLab: хранить артефакты одну неделю", [/^expire_in: ?"?1 ?(week|weeks|w)"?$/], "expire_in: 1 week"],
          ["GitLab: встроенная переменная с именем ветки коммита", [/^\$?\{?CI_COMMIT_BRANCH\}?$/], "$CI_COMMIT_BRANCH"],
          ["GitLab: правило «только ветка по умолчанию» (строка с if)", [/^(- )?if: ?\$CI_COMMIT_BRANCH ?== ?\$CI_DEFAULT_BRANCH$/, /^(- )?if: ?\$CI_DEFAULT_BRANCH ?== ?\$CI_COMMIT_BRANCH$/], "- if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH"],
          ["GitHub: условие шага «только для тегов v*»", [/^if: ?\$?\{?\{? ?startsWith\(github\.ref, ?'refs\/tags\/v'\) ?\}?\}?$/], "if: startsWith(github.ref, 'refs/tags/v')"],
          ["GitHub: условие «только ветка main» (полное имя ref)", [/^if: ?github\.ref ?== ?'refs\/heads\/main'$/, /^if: ?\$\{\{ ?github\.ref ?== ?'refs\/heads\/main' ?\}\}$/], "if: github.ref == 'refs/heads/main'"],
          ["GitHub: право токена на публикацию в GHCR (строка внутри permissions)", [/^packages: ?write$/], "packages: write"],
          ["GitHub: джоб ждёт окончания lint и build", [/^needs: ?\[ ?lint, ?build ?\]$/, /^needs: ?\[ ?build, ?lint ?\]$/], "needs: [lint, build]"],
          ["GitHub: отменять старый запуск той же ветки (строка внутри concurrency)", [/^cancel-in-progress: ?true$/], "cancel-in-progress: true"],
          ["GitHub: триггер для кнопки Run workflow", [/^workflow_dispatch:?$/, /^on: ?workflow_dispatch$/], "workflow_dispatch:"],
          ["GitHub: разрешить джобу получить OIDC-токен (строка внутри permissions)", [/^id-token: ?write$/], "id-token: write"]
        ]],
        tf: ["🏗 Угадай команду Terraform", "cmd-tf", [
          ["Скачать провайдеры и подключить backend", [/^terraform init$/], "terraform init"],
          ["Проверить синтаксис и ссылки без обращения к облаку", [/^terraform validate$/], "terraform validate"],
          ["Отформатировать все .tf файлы, включая модули", [/^terraform fmt (-recursive|--recursive)$/], "terraform fmt -recursive"],
          ["Показать план и сохранить его в файл tfplan", [/^terraform plan -out[= ]?tfplan$/], "terraform plan -out=tfplan"],
          ["Применить ранее сохранённый план tfplan", [/^terraform apply tfplan$/], "terraform apply tfplan"],
          ["Показать все ресурсы в state", [/^terraform state list$/], "terraform state list"],
          ["Показать атрибуты ресурса cloudru_evolution_vpc_vpc.lab из state", [/^terraform state show '?cloudru_evolution_vpc_vpc\.lab'?$/], "terraform state show cloudru_evolution_vpc_vpc.lab"],
          ["Переименовать адрес в state: terraform_data.vm[0] → terraform_data.vm[\"bastion\"]", [/^terraform state mv '?terraform_data\.vm\[0\]'? '?terraform_data\.vm\["bastion"\]'?$/], "terraform state mv 'terraform_data.vm[0]' 'terraform_data.vm[\"bastion\"]'"],
          ["Пересоздать одну ВМ module.vm[\"mirror\"] при следующем apply (вместо taint)", [/^terraform (apply|plan) -replace[= ]'?module\.vm\["mirror"\]\.cloudru_evolution_compute_vm\.this'?$/, /^terraform (apply|plan) -replace[= ]'?module\.vm\["mirror"\]'?$/], "terraform apply -replace='module.vm[\"mirror\"].cloudru_evolution_compute_vm.this'"],
          ["Показать значения outputs в JSON", [/^terraform output -json$/], "terraform output -json"],
          ["Создать workspace stage", [/^terraform workspace new stage$/], "terraform workspace new stage"],
          ["Подключить новый backend и перенести в него state", [/^terraform init -migrate-state$/], "terraform init -migrate-state"],
          ["План, который только сверяет state с облаком, без изменений конфигурации", [/^terraform plan -refresh-only$/], "terraform plan -refresh-only"],
          ["Забыть terraform_data.vm[\"monitor\"] в state, не удаляя его в облаке", [/^terraform state rm '?terraform_data\.vm\["monitor"\]'?$/], "terraform state rm 'terraform_data.vm[\"monitor\"]'"],
          ["Удалить всё, что описано в конфигурации", [/^terraform destroy$/], "terraform destroy"]
        ]],
        ans: ["🅰️ Угадай команду Ansible", "cmd-ans", [
          ["Проверить связь со всеми хостами группы web", [/^ansible web -m (ansible\.builtin\.)?ping$/], "ansible web -m ping"],
          ["Показать дерево групп и хостов инвентаря", [/^ansible-inventory --graph$/], "ansible-inventory --graph"],
          ["Запустить плейбук site.yml", [/^ansible-playbook site\.yml$/], "ansible-playbook site.yml"],
          ["Прогнать site.yml без изменений и показать разницу в файлах", [/^ansible-playbook (site\.yml --check --diff|site\.yml --diff --check|--check --diff site\.yml|--diff --check site\.yml|-C -D site\.yml|site\.yml -C -D)$/], "ansible-playbook site.yml --check --diff"],
          ["Запустить site.yml только на хосте web1", [/^ansible-playbook (site\.yml (--limit|-l) web1|(--limit|-l) web1 site\.yml)$/], "ansible-playbook site.yml --limit web1"],
          ["Проверить синтаксис site.yml без запуска", [/^ansible-playbook (site\.yml --syntax-check|--syntax-check site\.yml)$/], "ansible-playbook site.yml --syntax-check"],
          ["Показать задачи плейбука site.yml, не выполняя их", [/^ansible-playbook (site\.yml --list-tasks|--list-tasks site\.yml)$/], "ansible-playbook site.yml --list-tasks"],
          ["Выполнить только задачи с тегом nginx из site.yml", [/^ansible-playbook (site\.yml (--tags|-t) nginx|(--tags|-t) nginx site\.yml)$/], "ansible-playbook site.yml --tags nginx"],
          ["Собрать факты хоста web1 (модуль setup)", [/^ansible web1 -m (ansible\.builtin\.)?setup$/], "ansible web1 -m setup"],
          ["Создать каркас роли web", [/^ansible-galaxy (role )?init web$/], "ansible-galaxy role init web"],
          ["Установить коллекции из requirements.yml", [/^ansible-galaxy collection install -r requirements\.yml$/], "ansible-galaxy collection install -r requirements.yml"],
          ["Зашифровать файл secrets.yml", [/^ansible-vault encrypt secrets\.yml$/], "ansible-vault encrypt secrets.yml"],
          ["Открыть зашифрованный secrets.yml в редакторе", [/^ansible-vault edit secrets\.yml$/], "ansible-vault edit secrets.yml"],
          ["Зашифровать одну строку и назвать переменную db_password", [/^ansible-vault encrypt_string .*--name '?db_password'?.*$/], "ansible-vault encrypt_string --name db_password"],
          ["Проверить плейбук и роли линтером", [/^ansible-lint( site\.yml)?( roles)?$/], "ansible-lint"],
          ["Найти описание модуля ansible.builtin.template в терминале", [/^ansible-doc (ansible\.builtin\.)?template$/], "ansible-doc ansible.builtin.template"]
        ]],
        k8s: ["☸️ Угадай команду kubectl и helm", "cmd-k8s", [
          ["Показать узлы кластера", [/^kubectl get (nodes|node|no)$/], "kubectl get nodes"],
          ["Показать поды во всех неймспейсах", [/^kubectl get (pods|pod|po) (-A|--all-namespaces)$/], "kubectl get pods -A"],
          ["Подробности и события пода site-abc", [/^kubectl describe (pod|pods|po) site-abc$/, /^kubectl describe (pod|po)\/site-abc$/], "kubectl describe pod site-abc"],
          ["Логи предыдущего (упавшего) контейнера пода site-abc", [/^kubectl logs site-abc (-p|--previous)$/, /^kubectl logs (-p|--previous) site-abc$/], "kubectl logs site-abc --previous"],
          ["Применить манифест deploy.yaml", [/^kubectl apply -f deploy\.yaml$/], "kubectl apply -f deploy.yaml"],
          ["Масштабировать deployment site до 3 реплик", [/^kubectl scale (deployment|deploy)[ \/]site --replicas[= ]3$/], "kubectl scale deployment site --replicas=3"],
          ["Дождаться окончания выката deployment site", [/^kubectl rollout status (deployment|deploy)[ \/]site$/], "kubectl rollout status deployment/site"],
          ["Откатить deployment site на прошлую ревизию", [/^kubectl rollout undo (deployment|deploy)[ \/]site$/], "kubectl rollout undo deployment/site"],
          ["Пробросить порт 8080 к сервису site (порт 80)", [/^kubectl port-forward (svc|service)\/site 8080:80$/], "kubectl port-forward svc/site 8080:80"],
          ["Открыть shell в поде site-abc", [/^kubectl exec (-it|-ti|-i -t|-t -i) site-abc -- (sh|\/bin\/sh|bash|\/bin\/bash)$/], "kubectl exec -it site-abc -- sh"],
          ["События текущего неймспейса по времени", [/^kubectl (get )?events --sort-by[= ]'?\.(lastTimestamp|metadata\.creationTimestamp)'?$/, /^kubectl events$/], "kubectl events"],
          ["Сделать неймспейс devops-path текущим", [/^kubectl config set-context --current --namespace[= ]devops-path$/], "kubectl config set-context --current --namespace=devops-path"],
          ["Установить или обновить релиз site из чарта ./devops-path", [/^helm upgrade (--install|-i) site \.\/devops-path$/, /^helm upgrade site \.\/devops-path (--install|-i)$/], "helm upgrade --install site ./devops-path"],
          ["Отрендерить шаблоны чарта ./devops-path без установки", [/^helm template site \.\/devops-path$/, /^helm template \.\/devops-path$/], "helm template site ./devops-path"],
          ["История ревизий релиза site", [/^helm history site$/], "helm history site"],
          ["Откатить релиз site на ревизию 1", [/^helm rollback site 1$/], "helm rollback site 1"],
          ["Проверить чарт ./devops-path линтером", [/^helm lint \.\/devops-path$/], "helm lint ./devops-path"]
        ]]
      };
      var S = SETS[box.dataset.set];
      if (S) T = S[2];
      var title = S ? S[0] : "⌨️ Угадай команду", gid = S ? S[1] : "cmd";
      var R = 10, round = 0, score = 0, tasks = shuffle(T.slice()).slice(0, R);
      function norm(v) { return v.trim().replace(/\s+/g, " ").replace(/^sudo /, ""); }
      function hint(a) {
        var w = a.replace(/^sudo /, "").split(" "), n = S ? 2 : 1;
        if (w.length > n) return w.slice(0, n).join(" ");
        return w.length > 1 ? w[0] : w[0].slice(0, Math.max(1, w[0].length - 2)) + "…";
      }
      function next() {
        box.innerHTML = "";
        if (round === R) return result(box, gid, score, R, 7, function () { round = 0; score = 0; tasks = shuffle(T.slice()).slice(0, R); next(); });
        var t = tasks[round], tries = 0;
        box.appendChild(el("div", "dp-quiz__head", "<strong>" + title + "</strong><span>задача " + (round + 1) + " из " + R + " · счёт " + score + "</span>"));
        var card = el("div", "dp-q"), out = el("div", "dp-q__expl");
        card.appendChild(el("p", "dp-q__text", t[0]));
        var inp = el("input", "dp-input dp-input--wide"); inp.placeholder = "$ введите команду"; inp.spellcheck = false; inp.autocapitalize = "off";
        var ok = el("button", "md-button md-button--primary", "Enter");
        var check = function () {
          if (card.dataset.done) return;
          var v = norm(inp.value), right = t[1].some(function (re) { return re.test(v); });
          tries++;
          if (right || tries >= 2) {
            card.dataset.done = 1; if (right && tries === 1) score++;
            out.innerHTML = (right ? (tries === 1 ? "✅ Верно! " : "✅ Верно со второй попытки (без очка). ") : "❌ Ответ: ") + "<code>" + t[2] + "</code>";
            var n = el("button", "md-button", round + 1 === R ? "Итог" : "Дальше →"); n.onclick = function () { round++; next(); };
            card.appendChild(n); setTimeout(function () { n.focus(); }, 50);
          } else out.innerHTML = "🤔 Не совсем. Подсказка: команда начинается с <code>" + hint(t[2]) + "</code>.";
          out.classList.add("dp-q__expl--show");
        };
        ok.onclick = check; inp.onkeydown = function (e) { if (e.key === "Enter") check(); };
        var row = el("div", "dp-row"); row.appendChild(inp); row.appendChild(ok); card.appendChild(row); card.appendChild(out); box.appendChild(card);
        setTimeout(function () { inp.focus(); }, 50);
      }
      next();
    }
  };
  function result(box, id, score, total, need, again) {
    box.innerHTML = "";
    var pass = score >= need, s = load();
    s.quiz["game-" + id] = Math.max(s.quiz["game-" + id] || 0, score / total); touchDay(s); note(s, "game", id); save(s, "game");
    var res = el("div", "dp-quiz__res " + (pass ? "dp-quiz__res--ok" : "dp-quiz__res--bad"), "Счёт: " + score + " из " + total + ". " + (pass ? "Отлично!" : "Нужно " + need + " — попробуйте ещё."));
    var b = el("button", "md-button", "Сыграть ещё"); b.onclick = again; res.appendChild(b); box.appendChild(res);
    if (pass) award(load(), "game:" + id, 30, "Мини-игра пройдена");
  }
  function initGames() {
    document.querySelectorAll(".dp-game").forEach(function (box) {
      if (box.dataset.ready || !GAMES[box.dataset.game]) return; box.dataset.ready = 1;
      var start = el("button", "md-button md-button--primary", "▶ Играть · +30 XP за победу");
      start.onclick = function () { GAMES[box.dataset.game](box); };
      box.appendChild(start);
    });
  }

  window.dpProgress = { load: load, isProgress: isProgress, startSession: startSession, endSession: endSession, loadSession: loadSess };
  function init() {
    ensureDevice(); renderHud();
    try {
      if (loadSess() && sessIdle()) endSession("auto");
      else if (loadSess()) startWarm();
      renderSession();
    } catch (e) { /* сессия не критична */ }
    trackOpen(); initDone(); initQuizzes(); initSkillMap(); initProgress(); initTrainers(); initGames();
  }
  if (window.document$ && window.document$.subscribe) window.document$.subscribe(init);
  else document.addEventListener("DOMContentLoaded", init);
})();
