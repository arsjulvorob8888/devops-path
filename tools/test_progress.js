// Проверка: новый game.js читает сегодняшний прогресс (старый JSON без новых полей) и ничего не теряет.
// Запуск: node tools/test_progress.js. Без браузера: минимальные заглушки window/document/localStorage.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const KEY = "devops-path:v1";
const src = fs.readFileSync(path.join(__dirname, "../docs/assets/js/game.js"), "utf8");
const fixtureText = fs.readFileSync(path.join(__dirname, "fixtures/progress-v1.json"), "utf8");
const fixture = JSON.parse(fixtureText);

function run(opts) {
  const store = new Map(opts.store || []), session = new Map(), timers = [], calls = [];
  const storage = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  let ready = null;
  const document = {
    addEventListener: (ev, fn) => { if (ev === "DOMContentLoaded") ready = fn; },
    querySelector: (q) => (q.indexOf("logo") >= 0 ? { getAttribute: () => "/" } : null), querySelectorAll: () => [], getElementById: () => null, title: "Урок 2 · devops-path",
  };
  const location = { href: "https://example.org/" + opts.page, pathname: "/" + opts.page };
  const win = { DP_SYNC: opts.sync || null, crypto: require("crypto").webcrypto };
  const ctx = {
    window: win, document, location, localStorage: storage(store), sessionStorage: storage(session),
    setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
    fetch: (url, init) => { calls.push({ url, init }); return opts.fetchFails ? Promise.reject(new Error("offline")) : Promise.resolve({ ok: true }); },
    crypto: win.crypto, URL, console, Uint8Array, Promise, JSON, Math, Date, Array, String, Object, isFinite, parseInt,
  };
  win.document = document;
  vm.runInNewContext(src, ctx);
  assert.ok(ready, "game.js должен ждать DOMContentLoaded");
  ready();
  while (timers.length) timers.shift()();
  return { store, calls, api: win.dpProgress };
}

// 1. Старый прогресс без новых полей, страница урока, синхронизация выключена.
let r = run({ store: [[KEY, fixtureText]], page: "m1/02-fs/" });
let s = JSON.parse(r.store.get(KEY));
for (const k of ["xp", "done", "quiz", "days"]) assert.deepStrictEqual(s[k], fixture[k], `поле ${k} изменилось`);
assert.match(s.device, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/, "device — uuid v4");
assert.strictEqual(s.now.path, "/m1/02-fs/");
assert.strictEqual(s.log.length, 1); assert.strictEqual(s.log[0].k, "open");
assert.strictEqual(r.calls.length, 0, "без PROGRESS_WRITER_URI отправки нет");
const dev = s.device;

// 2. Тот же браузер, вторая загрузка: device не меняется, данные те же.
r = run({ store: [[KEY, JSON.stringify(s)]], page: "m1/" });
s = JSON.parse(r.store.get(KEY));
assert.strictEqual(s.device, dev); assert.strictEqual(s.xp, fixture.xp); assert.strictEqual(s.log.length, 2);

// 3. Синхронизация включена, сеть падает: прогресс сохранён полностью, исключений нет.
const sync = { url: "https://ep-x.neon.tech/sql", conn: "postgresql://progress_writer:x@ep-x.neon.tech/progress" };
r = run({ store: [[KEY, fixtureText]], page: "m2/01-intro/", sync, fetchFails: true });
s = JSON.parse(r.store.get(KEY));
for (const k of ["xp", "done", "quiz", "days"]) assert.deepStrictEqual(s[k], fixture[k]);
assert.strictEqual(r.calls.length, 1);
const body = JSON.parse(r.calls[0].init.body);
assert.ok(/^INSERT INTO progress_copy/.test(body.query) && !/RETURNING/i.test(body.query));
assert.strictEqual(body.params[0], s.device); assert.strictEqual(body.params[2], "open"); assert.strictEqual(body.params[3], 160);
assert.deepStrictEqual(JSON.parse(body.params[4]).done, fixture.done);
assert.strictEqual(r.calls[0].init.headers["Neon-Connection-String"], sync.conn);

// 4. Не урок (главная) — ничего не пишется, кроме device.
r = run({ store: [[KEY, fixtureText]], page: "" });
s = JSON.parse(r.store.get(KEY));
assert.ok(!s.now && !s.log);

// 5. Пустой браузер и битый JSON не ломают загрузку.
r = run({ page: "m0/" }); assert.strictEqual(JSON.parse(r.store.get(KEY)).xp, 0);
r = run({ store: [[KEY, "{битый"]], page: "about/" }); assert.strictEqual(r.api.load().xp, 0);

// 6. Проверка файла импорта.
const ok = r.api.isProgress;
assert.ok(ok(fixture)); assert.ok(ok({ xp: 0, done: {}, quiz: {} }));
for (const bad of [null, [], 5, "x", {}, { xp: "1", done: {}, quiz: {} }, { xp: 1, done: [], quiz: {} }, { xp: 1, done: {}, quiz: {}, days: "x" }, { xp: -1, done: {}, quiz: {} }])
  assert.ok(!ok(bad), "должен отклонить " + JSON.stringify(bad));

console.log("OK: старый прогресс читается, xp/done/quiz/days сохранены, device и журнал добавлены, сбой сети не трогает localStorage, импорт проверяется");
