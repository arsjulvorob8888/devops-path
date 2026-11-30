/* devops-path: игровой слой без сервера. Прогресс хранится только в localStorage браузера. */
(function () {
  "use strict";
  var KEY = "devops-path:v1";
  var RANKS = [
    { xp: 0, name: "Стажёр", icon: "🌱" },
    { xp: 300, name: "Младший инженер", icon: "🔧" },
    { xp: 1500, name: "Junior", icon: "🚀" },
    { xp: 3000, name: "Junior+", icon: "🏆" }
  ];
  var PASS = 0.7;

  function load() {
    try { return Object.assign({ xp: 0, done: {}, quiz: {}, days: [] }, JSON.parse(localStorage.getItem(KEY) || "{}")); }
    catch (e) { return { xp: 0, done: {}, quiz: {}, days: [] }; }
  }
  function save(s) { localStorage.setItem(KEY, JSON.stringify(s)); renderHud(); }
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
    s.done[id] = xp; s.xp += xp; touchDay(s); save(s); toast("+" + xp + " XP · " + label);
    return true;
  }
  function toast(text) {
    var t = el("div", "dp-toast", text); document.body.appendChild(t);
    setTimeout(function () { t.classList.add("dp-toast--show"); }, 10);
    setTimeout(function () { t.classList.remove("dp-toast--show"); setTimeout(function () { t.remove(); }, 400); }, 2600);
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
      b.onclick = function () { award(load(), id, xp, label); paint(); };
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
    var answered = 0, right = 0;
    q.questions.forEach(function (item, n) {
      var card = el("div", "dp-q");
      card.appendChild(el("p", "dp-q__text", "<b>" + (n + 1) + ".</b> " + md(item.q)));
      var opts = shuffle(item.options.map(function (o, i) { return { text: o, ok: i === item.answer }; }));
      var list = el("div", "dp-q__opts"), expl = el("div", "dp-q__expl");
      opts.forEach(function (o) {
        var b = el("button", "dp-opt", md(o.text));
        b.onclick = function () {
          if (card.dataset.done) return; card.dataset.done = 1; answered++;
          if (o.ok) right++;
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
      var pct = right / q.questions.length, s = load();
      s.quiz[id] = Math.max(s.quiz[id] || 0, pct); touchDay(s); save(s);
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
      var s = load(), labels = { open: "открыт", done: "пройден", locked: "закрыт", soon: "скоро" };
      mods.forEach(function (m) {
        var st = moduleState(m, mods, s);
        var a = el("a", "dp-node dp-node--" + st);
        a.href = root() + m.id + "/";
        a.innerHTML = '<span class="dp-node__icon">' + m.icon + '</span><span class="dp-node__id">' + m.id.toUpperCase() +
          '</span><span class="dp-node__title">' + m.title + '</span><span class="dp-node__meta">' + m.hours + " ч · " + labels[st] + "</span>";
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
      f.onchange = function () { f.files[0].text().then(function (t) { try { localStorage.setItem(KEY, JSON.stringify(JSON.parse(t))); location.reload(); } catch (e) { toast("Файл не похож на прогресс devops-path"); } }); };
      f.click();
    };
    var rst = el("button", "md-button dp-danger", "Сбросить");
    rst.onclick = function () { if (confirm("Стереть весь прогресс в этом браузере?")) { localStorage.removeItem(KEY); location.reload(); } };
    tools.appendChild(exp); tools.appendChild(imp); tools.appendChild(rst); box.appendChild(tools);
  }

  function init() { renderHud(); initDone(); initQuizzes(); initSkillMap(); initProgress(); }
  if (window.document$ && window.document$.subscribe) window.document$.subscribe(init);
  else document.addEventListener("DOMContentLoaded", init);
})();
