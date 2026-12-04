// Проверка: новый game.js читает сегодняшний прогресс (старый JSON без новых полей) и ничего не теряет.
// Финиш квиза дописывает quizRun — этот запуск (верно/всего, доля, зачёт, ошибки), не затирая quiz[id].
// Запуск: node tools/test_progress.js. Без браузера: минимальные заглушки window/document/localStorage.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const KEY = "devops-path:v1";
const src = fs.readFileSync(path.join(__dirname, "../docs/assets/js/game.js"), "utf8");
const fixtureText = fs.readFileSync(path.join(__dirname, "fixtures/progress-v1.json"), "utf8");
const fixture = JSON.parse(fixtureText);
const PING_URL = "https://devops-path-relay.onrender.com/signal";
const PING_TOKEN = "ping-test-token";

function element(tag) {
  const el = {
    tag, className: "", id: "", dataset: {}, children: [], disabled: false, type: "", accept: "",
    _html: "", onclick: null, onkeydown: null, parentNode: null,
  };
  el.classList = {
    add: (...names) => { for (const n of names) el.classList.toggle(n, true); },
    toggle: (name, force) => {
      const parts = String(el.className || "").split(/\s+/).filter(Boolean);
      const has = parts.includes(name);
      const on = force === undefined ? !has : !!force;
      const next = parts.filter((p) => p !== name);
      if (on) next.push(name);
      el.className = next.join(" ");
      return on;
    },
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return el._html; },
    set(v) {
      el._html = v == null ? "" : String(v);
      if (el._html === "") el.children.length = 0;
    },
  });
  el.appendChild = (c) => { el.children.push(c); c.parentNode = el; return c; };
  el.insertBefore = (c, ref) => {
    const i = ref ? el.children.indexOf(ref) : -1;
    if (i >= 0) el.children.splice(i, 0, c); else el.children.push(c);
    c.parentNode = el; return c;
  };
  el.getAttribute = (n) => (n === "href" ? el.href : el[n] || null);
  el.querySelector = (sel) => el.querySelectorAll(sel)[0] || el.children.find((c) => (sel.startsWith("#") && c.id === sel.slice(1)) || (sel.startsWith(".") && String(c.className || "").split(/\s+/).includes(sel.slice(1)))) || null;
  Object.defineProperty(el, "textContent", {
    get() { return el._html.replace(/<[^>]+>/g, ""); },
    set(v) { el.innerHTML = v == null ? "" : String(v); el.children.length = 0; },
  });
  el.querySelectorAll = (sel) => {
    const want = sel.startsWith(".") ? sel.slice(1) : sel;
    const out = [];
    (function walk(n) {
      for (const ch of n.children) {
        if (String(ch.className || "").split(/\s+/).includes(want)) out.push(ch);
        walk(ch);
      }
    })(el);
    return out;
  };
  el.remove = () => { if (el.parentNode) el.parentNode.children = el.parentNode.children.filter((c) => c !== el); el.parentNode = null; };
  el.focus = () => {};
  return el;
}

function run(opts) {
  const store = new Map(opts.store || []), session = new Map(), timers = [], intervals = [], calls = [];
  const storage = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  let ready = null;
  const quizBox = opts.quiz ? element("div") : null;
  if (quizBox) quizBox.dataset.quiz = opts.quiz.id;
  const doneBox = opts.done ? element("div") : null;
  if (doneBox) {
    doneBox.dataset.id = opts.done.id;
    doneBox.dataset.xp = String(opts.done.xp || 10);
    doneBox.dataset.label = opts.done.label || "Урок пройден";
  }
  const headerInner = element("div");
  headerInner.className = "md-header__inner";
  const search = element("div"); search.className = "md-search";
  headerInner.appendChild(search);
  const nextLink = opts.next ? element("a") : null;
  if (nextLink) {
    nextLink.className = "md-footer__link md-footer__link--next";
    nextLink.href = opts.next.href;
    const ell = element("span"); ell.className = "md-ellipsis"; ell.textContent = opts.next.title;
    nextLink.appendChild(ell);
  }
  function findById(id, root) {
    if (root && root.id === id) return root;
    for (const ch of (root && root.children) || []) { const f = findById(id, ch); if (f) return f; }
    return null;
  }
  const document = {
    addEventListener: (ev, fn) => { if (ev === "DOMContentLoaded") ready = fn; },
    querySelector: (q) => {
      if (q.indexOf("logo") >= 0) return { getAttribute: () => "/" };
      if (q === ".md-header__inner") return headerInner;
      if (q === "a.md-footer__link--next" || q === ".md-footer__link--next" || q === "a.md-footer__link--next, .md-footer__link--next") return nextLink;
      if (q.indexOf("article h1") >= 0) return { textContent: "Урок 2" };
      return null;
    },
    querySelectorAll: (q) => {
      if (q === ".dp-quiz" && quizBox) return [quizBox];
      if (q === ".dp-done" && doneBox) return [doneBox];
      return [];
    },
    getElementById: (id) => findById(id, headerInner) || findById(id, doneBox) || findById(id, quizBox),
    createElement: (tag) => element(tag), body: element("body"), title: "Урок 2 · devops-path",
  };
  const location = { href: "https://example.org/" + opts.page, pathname: "/" + opts.page };
  const win = { DP_SYNC: opts.sync || null, DP_PING: opts.ping || null, crypto: require("crypto").webcrypto };
  const ctx = {
    window: win, document, location, localStorage: storage(store), sessionStorage: storage(session),
    setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: (id) => { if (id) intervals[id - 1] = null; },
    fetch: (url, init) => {
      calls.push({ url, init });
      const u = String(url);
      if (opts.quiz && u.includes("/assets/data/quizzes/")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve(opts.quiz.data) });
      }
      if (opts.fetchFails) return Promise.reject(new Error("offline"));
      if (opts.neonFails && u.includes("neon.tech")) return Promise.reject(new Error("neon"));
      if (opts.neonOk === false && u.includes("neon.tech")) return Promise.resolve({ ok: false });
      if (opts.pingFails && u.includes("devops-path-relay")) return Promise.reject(new Error("ping"));
      return Promise.resolve({ ok: true });
    },
    crypto: win.crypto, URL, console, Uint8Array, Promise, JSON, Math, Date, Array, String, Object, isFinite, parseInt,
  };
  win.document = document;
  vm.runInNewContext(src, ctx);
  assert.ok(ready, "game.js должен ждать DOMContentLoaded");
  ready();
  while (timers.length) timers.shift()();
  return { store, calls, api: win.dpProgress, quizBox, doneBox, headerInner, intervals };
}

function drain() {
  return new Promise((r) => setImmediate(r));
}

function stateOf(r) { return JSON.parse(r.store.get(KEY)); }

function clickOption(card, text) {
  const buttons = card.querySelectorAll(".dp-opt");
  const b = buttons.find((x) => x.innerHTML === text);
  assert.ok(b, "нет варианта «" + text + "»: " + buttons.map((x) => x.innerHTML).join(" | "));
  b.onclick();
}

function answerQuiz(box, spec) {
  const cards = box.querySelectorAll(".dp-q");
  assert.strictEqual(cards.length, spec.data.questions.length, "число карточек");
  spec.data.questions.forEach((item, i) => {
    const text = spec.picks[i];
    assert.ok(item.options.includes(text), "вариант не из квиза");
    clickOption(cards[i], text);
  });
}

function quizOf(partial) {
  return {
    id: partial.id,
    picks: partial.picks,
    data: { title: partial.title || "Квиз", questions: partial.questions },
  };
}

const sync = { url: "https://ep-x.neon.tech/sql", conn: "postgresql://progress_writer:x@ep-x.neon.tech/progress" };
const ping = { url: PING_URL };

// 1. Старый прогресс без новых полей, страница урока, синхронизация выключена.
let r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/" });
let s = stateOf(r);
for (const k of ["xp", "done", "quiz", "days"]) assert.deepStrictEqual(s[k], fixture[k], `поле ${k} изменилось`);
assert.ok(!s.quizRun, "открытие урока не придумывает результат квиза");
assert.match(s.device, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, "device — uuid v4");
assert.strictEqual(s.now.path, "/m1/02-fs/");
assert.strictEqual(s.log.length, 1); assert.strictEqual(s.log[0].k, "open");
assert.strictEqual(r.calls.length, 0, "без PROGRESS_WRITER_URI отправки нет");
const dev = s.device;

// 2. Тот же браузер, вторая загрузка: device не меняется, данные те же.
r = run({ store: [[KEY, JSON.stringify(s)]], page: "m1/" });
s = stateOf(r);
assert.strictEqual(s.device, dev); assert.strictEqual(s.xp, fixture.xp); assert.strictEqual(s.log.length, 2);

// 3. Синхронизация включена, сеть падает: прогресс сохранён полностью, исключений нет.
r = run({ store: [[KEY, fixtureText]], page: "m2/01-intro/", sync, fetchFails: true });
s = stateOf(r);
for (const k of ["xp", "done", "quiz", "days"]) assert.deepStrictEqual(s[k], fixture[k]);
assert.strictEqual(r.calls.length, 1);
const body = JSON.parse(r.calls[0].init.body);
assert.ok(/^INSERT INTO progress_copy/.test(body.query) && !/RETURNING/i.test(body.query));
assert.strictEqual(body.params[0], s.device); assert.strictEqual(body.params[2], "open"); assert.strictEqual(body.params[3], 160);
assert.deepStrictEqual(JSON.parse(body.params[4]).done, fixture.done);
assert.strictEqual(r.calls[0].init.headers["Neon-Connection-String"], sync.conn);

// 4. Не урок (главная) — ничего не пишется, кроме device.
r = run({ store: [[KEY, fixtureText]], page: "" });
s = stateOf(r);
assert.ok(!s.now && !s.log);

// 5. Пустой браузер и битый JSON не ломают загрузку.
r = run({ page: "m0/" }); assert.strictEqual(stateOf(r).xp, 0);
r = run({ store: [[KEY, "{битый"]], page: "about/" }); assert.strictEqual(r.api.load().xp, 0);

// 6. Проверка файла импорта. Старый файл без quizRun принимается, новый с quizRun — тоже.
const ok = r.api.isProgress;
assert.ok(ok(fixture)); assert.ok(ok({ xp: 0, done: {}, quiz: {} }));
assert.ok(ok(Object.assign({ quizRun: { id: "m0-01", correct: 1, total: 4, ratio: 0.25, passed: false, wrong: [] } }, fixture)));
for (const bad of [null, [], 5, "x", {}, { xp: "1", done: {}, quiz: {} }, { xp: 1, done: [], quiz: {} }, { xp: 1, done: {}, quiz: {}, days: "x" }, { xp: -1, done: {}, quiz: {} }])
  assert.ok(!ok(bad), "должен отклонить " + JSON.stringify(bad));

function neonBodies(calls) {
  return calls.filter((c) => String(c.url).includes("neon.tech")).map((c) => JSON.parse(c.init.body));
}
function pingBodies(calls) {
  return calls.filter((c) => String(c.url).includes("/signal") && c.init && c.init.body).map((c) => ({ body: JSON.parse(c.init.body), init: c.init }));
}

(async () => {
  const base = JSON.parse(fixtureText);
  base.quiz = Object.assign({}, base.quiz, { "m-miss": 0.9 });
  const miss = quizOf({
    id: "m-miss",
    questions: [
      { q: "Вопрос 1", options: ["альфа", "бета"], answer: 0, explain: "e1" },
      { q: "Где имя файла, а не в `inode`?", options: ["пёс", "кот"], answer: 1, explain: "e2" },
      { q: "Вопрос 3", options: ["inode", "каталог"], answer: 0, explain: "e3" },
    ],
    picks: ["альфа", "пёс", "inode"],
  });

  // 7. Ошибка в квизе: в state этот запуск, лучший quiz[id] не занижается, старые поля целы.
  r = run({ store: [[KEY, JSON.stringify(base)]], page: "about/", quiz: miss, sync, ping });
  await drain();
  answerQuiz(r.quizBox, miss);
  await drain();
  s = stateOf(r);
  for (const k of ["xp", "done"]) assert.deepStrictEqual(s[k], fixture[k], k);
  for (const k of Object.keys(fixture.quiz)) assert.strictEqual(s.quiz[k], fixture.quiz[k], k);
  assert.strictEqual(s.quiz["m-miss"], 0.9, "quiz[id] остаётся лучшей долей");
  assert.deepStrictEqual(fixture.days, s.days.slice(0, fixture.days.length));
  assert.deepStrictEqual(s.quizRun, {
    id: "m-miss", correct: 2, total: 3, ratio: 2 / 3, passed: false,
    wrong: [{ n: 2, q: "Где имя файла, а не в `inode`?", picked: "пёс", right: "кот" }],
  });
  assert.ok(!JSON.stringify(s.quizRun).includes("<code>"), "в state сырой текст, не HTML");
  let nb = neonBodies(r.calls);
  assert.strictEqual(nb.length, 1);
  assert.strictEqual(nb[0].params[2], "quiz");
  assert.deepStrictEqual(JSON.parse(nb[0].params[4]).quizRun, s.quizRun);
  let pb = pingBodies(r.calls);
  assert.strictEqual(pb.length, 1, "сигнал после принятой копии");
  assert.ok(r.calls.findIndex((c) => String(c.url).includes("neon.tech")) < r.calls.findIndex((c) => String(c.url).includes("devops-path-relay")));
  assert.deepStrictEqual(pb[0].body, {
    kind: "quiz", path: "/about/", device: s.device.slice(0, 8), xp: fixture.xp, id: "m-miss", pass: false,
    run: { id: "m-miss", correct: 2, total: 3, wrong: [2] },
  });
  assert.ok(!pb[0].init.headers || !pb[0].init.headers.Authorization, "Bearer в браузер не попадает");
  assert.ok(!JSON.stringify(pb[0].init).includes(PING_TOKEN));
  assert.strictEqual(pb[0].init.credentials, "omit");
  assert.strictEqual(pb[0].init.keepalive, true);
  assert.ok(!pb[0].init.headers || !pb[0].init.headers["Content-Type"]);
  assert.ok(!JSON.stringify(pb[0].body).includes("пёс"), "в сигнале нет текста ответов");
  const shown = JSON.stringify(s.quizRun);

  // Повторный запуск другой: quizRun заменяется на этот, лучший quiz[id] не падает.
  const again = r.quizBox.querySelectorAll(".md-button").find((n) => n.innerHTML === "Пройти ещё раз");
  assert.ok(again, "кнопка повтора");
  again.onclick();
  answerQuiz(r.quizBox, Object.assign({}, miss, { picks: ["бета", "пёс", "каталог"] }));
  await drain();
  s = stateOf(r);
  assert.strictEqual(s.quiz["m-miss"], 0.9);
  assert.strictEqual(s.quizRun.correct, 0);
  assert.strictEqual(s.quizRun.passed, false);
  assert.strictEqual(s.quizRun.wrong.length, 3);
  assert.deepStrictEqual(s.quizRun.wrong.map((w) => w.n), [1, 2, 3]);
  nb = neonBodies(r.calls);
  assert.strictEqual(JSON.parse(nb[nb.length - 1].params[4]).quizRun.correct, 0);
  assert.strictEqual(s.xp, fixture.xp);

  // 8. Порог 0.7: 7/10 сдано, 6/10 нет. Доля этого запуска, даже если раньше было хуже.
  function scale(id, total, wrongAt) {
    const questions = [], picks = [];
    for (let i = 0; i < total; i++) {
      questions.push({ q: "Q" + (i + 1), options: ["yes-" + i, "no-" + i], answer: 0, explain: "e" });
      picks.push(wrongAt.includes(i) ? "no-" + i : "yes-" + i);
    }
    return quizOf({ id, questions, picks });
  }
  const seven = scale("m-seven", 10, [7, 8, 9]);
  const prior = JSON.parse(fixtureText);
  prior.quiz = Object.assign({}, prior.quiz, { "m-seven": 0.5 });
  r = run({ store: [[KEY, JSON.stringify(prior)]], page: "about/", quiz: seven });
  await drain();
  answerQuiz(r.quizBox, seven);
  s = stateOf(r);
  assert.strictEqual(s.quizRun.correct, 7);
  assert.strictEqual(s.quizRun.total, 10);
  assert.strictEqual(s.quizRun.ratio, 0.7);
  assert.strictEqual(s.quizRun.passed, true);
  assert.deepStrictEqual(s.quizRun.wrong.map((w) => w.n), [8, 9, 10]);
  assert.strictEqual(s.quiz["m-seven"], 0.7);
  assert.strictEqual(s.xp, fixture.xp + 20);
  assert.strictEqual(s.done["quiz:m-seven"], 20);
  for (const k of Object.keys(fixture.done)) assert.strictEqual(s.done[k], fixture.done[k]);

  const six = scale("m-six", 10, [6, 7, 8, 9]);
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, sync, ping });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  s = stateOf(r);
  assert.strictEqual(s.quizRun.ratio, 0.6);
  assert.strictEqual(s.quizRun.passed, false);
  assert.strictEqual(s.xp, fixture.xp, "ниже 0.7 XP не начисляется");
  pb = pingBodies(r.calls);
  assert.strictEqual(pb.length, 1);
  assert.strictEqual(pb[0].body.pass, false);
  assert.strictEqual(pb[0].body.kind, "quiz");

  // 9. Сдан с одной ошибкой: сигнал pass=true один раз (начисление XP не шлёт второй).
  const passed = quizOf({
    id: "m-pass",
    questions: [
      { q: "A", options: ["a-yes", "a-no"], answer: 0, explain: "" },
      { q: "B", options: ["b-yes", "b-no"], answer: 0, explain: "" },
      { q: "C", options: ["c-yes", "c-no"], answer: 0, explain: "" },
      { q: "D", options: ["d-wrong", "d-right"], answer: 1, explain: "" },
    ],
    picks: ["a-yes", "b-yes", "c-yes", "d-wrong"],
  });
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: passed, sync, ping });
  await drain();
  answerQuiz(r.quizBox, passed);
  await drain();
  s = stateOf(r);
  assert.strictEqual(s.quizRun.passed, true);
  assert.strictEqual(s.quizRun.ratio, 0.75);
  assert.deepStrictEqual(s.quizRun.wrong, [{ n: 4, q: "D", picked: "d-wrong", right: "d-right" }]);
  assert.strictEqual(s.quiz["m-pass"], 0.75);
  assert.strictEqual(s.xp, fixture.xp + 20);
  nb = neonBodies(r.calls);
  assert.strictEqual(nb.length, 2, "финиш квиза и начисление XP");
  assert.strictEqual(JSON.parse(nb[0].params[4]).quizRun.passed, true);
  assert.strictEqual(nb[0].params[3], fixture.xp);
  assert.strictEqual(nb[1].params[3], fixture.xp + 20);
  pb = pingBodies(r.calls);
  assert.strictEqual(pb.length, 1);
  assert.deepStrictEqual(pb[0].body, {
    kind: "quiz", path: "/about/", device: s.device.slice(0, 8), xp: fixture.xp, id: "m-pass", pass: true,
    run: { id: "m-pass", correct: 3, total: 4, wrong: [4] },
  });

  // 10. Без конфига сигнала запроса к реле нет. Без Neon сигнал всё равно уходит.
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, sync });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  assert.strictEqual(pingBodies(r.calls).length, 0);
  assert.strictEqual(neonBodies(r.calls).length, 1);
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, ping });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  assert.strictEqual(neonBodies(r.calls).length, 0, "без базы копии нет");
  pb = pingBodies(r.calls);
  assert.strictEqual(pb.length, 1, "без Neon сигнал наставнику уходит");
  assert.strictEqual(pb[0].body.kind, "quiz");
  assert.strictEqual(pb[0].body.id, "m-six");
  assert.ok(!JSON.stringify(pb[0].init).includes("Bearer"));
  assert.ok(stateOf(r).quizRun && stateOf(r).quizRun.passed === false);

  // 11. Копия не дошла или Neon ответил не ok — сигнал всё равно уходит. Сигнал упал — локальный прогресс на месте.
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, sync, ping, neonFails: true });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  assert.strictEqual(pingBodies(r.calls).length, 1, "ошибка сети Neon не глушит сигнал");
  assert.strictEqual(neonBodies(r.calls).length, 1);
  assert.strictEqual(stateOf(r).quizRun.correct, 6);
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, sync, ping, neonOk: false });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  assert.strictEqual(pingBodies(r.calls).length, 1, "ответ Neon не ok не глушит сигнал");
  assert.strictEqual(stateOf(r).quizRun.correct, 6);
  r = run({ store: [[KEY, fixtureText]], page: "about/", quiz: six, sync, ping, pingFails: true });
  await drain();
  answerQuiz(r.quizBox, six);
  await drain();
  s = stateOf(r);
  assert.strictEqual(s.quizRun.id, "m-six");
  assert.deepStrictEqual(s.done, fixture.done);

  // 12. Открытие урока и отметка «пройден» — отдельные короткие сигналы.
  r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/", sync, ping });
  await drain();
  s = stateOf(r);
  for (const k of ["xp", "done", "quiz", "days"]) assert.deepStrictEqual(s[k], fixture[k]);
  pb = pingBodies(r.calls);
  assert.deepStrictEqual(pb[0].body, { kind: "open", path: "/m1/02-fs/", device: s.device.slice(0, 8), xp: fixture.xp });
  assert.ok(!("pass" in pb[0].body));
  assert.strictEqual(r.calls[0].init && JSON.parse(r.calls[0].init.body).params[2], "open");

  r = run({ store: [[KEY, fixtureText]], page: "about/", done: { id: "m1-02" }, sync, ping });
  r.doneBox.querySelectorAll(".dp-done__btn")[0].onclick();
  await drain();
  s = stateOf(r);
  assert.strictEqual(s.done["m1-02"], 10);
  assert.strictEqual(s.xp, fixture.xp + 10);
  for (const k of Object.keys(fixture.done)) assert.strictEqual(s.done[k], fixture.done[k]);
  nb = neonBodies(r.calls);
  assert.strictEqual(nb.length, 1);
  assert.strictEqual(nb[0].params[2], "done");
  pb = pingBodies(r.calls);
  assert.deepStrictEqual(pb[0].body, { kind: "done", path: "/about/", device: s.device.slice(0, 8), xp: fixture.xp + 10, id: "m1-02" });

  // Повторная отметка не шлёт ещё один сигнал.
  const before = r.calls.length;
  r.doneBox.querySelectorAll(".dp-done__btn")[0].onclick();
  await drain();
  assert.strictEqual(r.calls.length, before);

  // 13. Учебная сессия: кнопка в шапке, сигнал start/end, прогрев /healthz, выбор после «Урок пройден».
  const SESS = "devops-path:session";
  r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/", done: { id: "m1-02" }, next: { href: "/m1/03-users/", title: "Права" }, sync, ping });
  await drain();
  const startBtn = r.headerInner.querySelectorAll(".dp-sess__start")[0];
  assert.ok(startBtn, "кнопка «Начал изучение» в шапке");
  assert.strictEqual(startBtn.textContent, "Начал изучение");
  startBtn.onclick();
  await drain();
  assert.ok(r.store.get(SESS), "сессия записана в отдельный ключ");
  assert.ok(!JSON.parse(r.store.get(KEY)).started, "сессия не попала в прогресс");
  let nbS = neonBodies(r.calls).filter((b) => b.params[2] === "session_start");
  assert.strictEqual(nbS.length, 1);
  let pbS = pingBodies(r.calls).filter((c) => c.body.kind === "session_start");
  assert.strictEqual(pbS.length, 1);
  assert.deepStrictEqual(pbS[0].body, { kind: "session_start", path: "/m1/02-fs/", device: stateOf(r).device.slice(0, 8), xp: fixture.xp });
  assert.ok(r.calls.some((c) => String(c.url).endsWith("/healthz") && (!c.init || c.init.method === "GET")));
  assert.ok(r.intervals.some((i) => i && i.ms === 10 * 60 * 1000), "прогрев раз в 10 мин");

  r.doneBox.querySelectorAll(".dp-done__btn")[0].onclick();
  await drain();
  const choice = r.doneBox.querySelectorAll(".dp-sess-choice")[0];
  assert.ok(choice, "после «Урок пройден» есть выбор");
  const cont = choice.children.find((c) => c.tag === "a");
  assert.ok(cont && cont.href === "/m1/03-users/" && /Продолжить: Права/.test(cont.textContent));
  const sess = JSON.parse(r.store.get(SESS));
  assert.ok(sess.events.some((e) => e.k === "done" && e.id === "m1-02"));

  const endBtn = choice.children.find((c) => c.tag === "button" && c.textContent === "Закончить на сегодня");
  assert.ok(endBtn); endBtn.onclick();
  await drain();
  assert.ok(!r.store.has(SESS), "сессия снята");
  const pbE = pingBodies(r.calls).filter((c) => c.body.kind === "session_end");
  assert.strictEqual(pbE.length, 1);
  assert.strictEqual(pbE[0].body.kind, "session_end");
  assert.strictEqual(pbE[0].body.gained, 10);
  assert.deepStrictEqual(pbE[0].body.lessons, ["m1-02"]);
  assert.strictEqual(pbE[0].body.mins, 0);
  assert.ok(!pbE[0].body.auto);
  assert.deepStrictEqual(pbE[0].body.now, { path: "/m1/02-fs/", title: "Урок 2" });
  assert.ok(r.headerInner.querySelectorAll(".dp-sess__start")[0], "кнопка снова «Начал изучение»");

  // Без сессии после «Урок пройден» — только переход дальше, без session_end.
  r = run({ store: [[KEY, fixtureText]], page: "about/", done: { id: "m1-02" }, next: { href: "/m1/03-users/", title: "Права" }, sync, ping });
  r.doneBox.querySelectorAll(".dp-done__btn")[0].onclick();
  await drain();
  const only = r.doneBox.querySelectorAll(".dp-sess-choice")[0];
  assert.ok(only);
  assert.ok(only.children.some((c) => c.tag === "a" && /^Дальше:/.test(c.textContent)));
  assert.ok(!only.children.some((c) => c.textContent === "Закончить на сегодня"));
  assert.strictEqual(pingBodies(r.calls).filter((c) => c.body.kind === "session_end").length, 0);

  // Автозавершение после 4 ч без активности: не шлём healthz, помечаем auto.
  const stale = { started: Date.now() - 5 * 60 * 60 * 1000, at: Date.now() - 5 * 60 * 60 * 1000, xp0: fixture.xp, events: [] };
  r = run({ store: [[KEY, fixtureText], [SESS, JSON.stringify(stale)]], page: "m1/02-fs/", sync, ping });
  await drain();
  assert.ok(!r.store.has(SESS), "сессия снята");
  const auto = pingBodies(r.calls).filter((c) => c.body.kind === "session_end");
  assert.strictEqual(auto.length, 1);
  assert.strictEqual(auto[0].body.auto, true);
  assert.ok(!r.calls.some((c) => String(c.url).endsWith("/healthz")), "после автостопов прогрев не идёт");

  // Тик прогрева на живой сессии бьёт только /healthz, не вебхук.
  r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/", sync, ping });
  r.api.startSession();
  await drain();
  const beforeWarm = r.calls.length;
  const warm = r.intervals.find((i) => i && i.ms === 10 * 60 * 1000);
  assert.ok(warm); warm.fn();
  const added = r.calls.slice(beforeWarm);
  assert.ok(added.some((c) => String(c.url) === "https://devops-path-relay.onrender.com/healthz"));
  assert.ok(!added.some((c) => String(c.url).includes("/signal")));

  // Сигнал «Начал изучение» без Neon и когда запись в Neon не удалась.
  r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/", ping });
  await drain();
  const startOnly = r.headerInner.querySelectorAll(".dp-sess__start")[0];
  assert.ok(startOnly, "кнопка «Начал изучение» есть и без базы");
  startOnly.onclick();
  await drain();
  const started = pingBodies(r.calls).filter((c) => c.body.kind === "session_start");
  assert.strictEqual(started.length, 1, "«Начал изучение» без Neon шлёт session_start");
  assert.strictEqual(neonBodies(r.calls).length, 0);
  assert.deepStrictEqual(started[0].body, {
    kind: "session_start", path: "/m1/02-fs/", device: stateOf(r).device.slice(0, 8), xp: fixture.xp,
  });
  assert.ok(pingBodies(r.calls).some((c) => c.body.kind === "open"), "открытие урока тоже будит наставника без базы");

  r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/", sync, ping, neonFails: true });
  await drain();
  r.headerInner.querySelectorAll(".dp-sess__start")[0].onclick();
  await drain();
  assert.strictEqual(pingBodies(r.calls).filter((c) => c.body.kind === "session_start").length, 1, "сбой записи в Neon не отменяет «Начал изучение»");
  assert.ok(neonBodies(r.calls).some((b) => b.params[2] === "session_start"));
  assert.strictEqual(stateOf(r).xp, fixture.xp);

  console.log("OK: старый прогресс читается, xp/done/quiz/days сохранены, device и журнал добавлены, сбой сети не трогает localStorage, импорт проверяется");
  console.log("OK: ping без Neon и при ошибке записи в Neon");
  console.log("quizRun при ошибке:", shown);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
