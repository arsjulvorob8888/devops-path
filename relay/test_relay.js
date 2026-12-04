/* Тест реле без сети наружу: фальшивый вебхук на localhost. Запуск: node relay/test_relay.js */
"use strict";
const assert = require("assert");
const http = require("http");
const { createServer } = require("./server");

const SECRET = "test-secret-do-not-leak";
const ORIGIN = "https://devops-path-f3e3.onrender.com";

function listen(srv) { return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv.address().port))); }
function req(port, method, path, body, headers) {
  return new Promise((ok, bad) => {
    const r = http.request({ host: "127.0.0.1", port, method, path, headers: Object.assign({ "Content-Type": "text/plain" }, headers || {}) }, (res) => {
      let t = ""; res.on("data", (c) => (t += c)); res.on("end", () => ok({ code: res.statusCode, text: t, headers: res.headers }));
    });
    r.on("error", bad); if (body !== undefined) r.write(typeof body === "string" ? body : JSON.stringify(body)); r.end();
  });
}

(async () => {
  const got = [];
  let mode = "ok";
  const hook = http.createServer((q, s) => {
    let t = ""; q.on("data", (c) => (t += c)); q.on("end", () => {
      got.push({ auth: q.headers.authorization, ct: q.headers["content-type"], body: JSON.parse(t) });
      if (mode === "hang") return; /* не отвечаем: проверяем таймаут */
      s.statusCode = mode === "500" ? 500 : 200; s.end("{}");
    });
  });
  const hp = await listen(hook);
  const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(" "));
  const env = { PROGRESS_PING_URL: `http://127.0.0.1:${hp}/hook`, PROGRESS_PING_BEARER: SECRET };
  const relay = createServer(env); const rp = await listen(relay);
  const good = { kind: "quiz", path: "/m1/02-fs/", device: "abcd1234", xp: 340, id: "m1-02", pass: true,
    run: { id: "m1-02", correct: 5, total: 5, wrong: [] }, state: { huge: "x" }, extra: "drop-me" };

  let r = await req(rp, "POST", "/signal", good, { Origin: ORIGIN });
  assert.strictEqual(r.code, 202); assert.strictEqual(JSON.parse(r.text).hook, 200);
  assert.strictEqual(r.headers["access-control-allow-origin"], ORIGIN);
  assert.strictEqual(got[0].auth, "Bearer " + SECRET);
  assert.deepStrictEqual(got[0].body, { source: "devops-path", kind: "quiz", path: "/m1/02-fs/", device: "abcd1234", xp: 340, id: "m1-02", pass: true, run: { id: "m1-02", correct: 5, total: 5, wrong: [] } });
  assert.ok(!("state" in got[0].body) && !("extra" in got[0].body));

  r = await req(rp, "POST", "/signal", Object.assign({}, good, { kind: "game" })); assert.strictEqual(r.code, 400);
  r = await req(rp, "POST", "/signal", Object.assign({}, good, { device: "x".repeat(20) })); assert.strictEqual(r.code, 400);
  r = await req(rp, "POST", "/signal", "{не json"); assert.strictEqual(r.code, 400);
  r = await req(rp, "POST", "/signal", good, { Origin: "https://evil.example" }); assert.strictEqual(r.code, 403);
  r = await req(rp, "POST", "/signal", "x".repeat(6000)); assert.ok(r.code === 413 || r.code === 0);
  r = await req(rp, "GET", "/healthz"); assert.deepStrictEqual(JSON.parse(r.text), { ok: true, configured: true });
  r = await req(rp, "OPTIONS", "/signal"); assert.strictEqual(r.code, 204);
  assert.strictEqual(got.length, 1, "плохие запросы не дошли до вебхука");

  mode = "500"; r = await req(rp, "POST", "/signal", good); assert.strictEqual(JSON.parse(r.text).hook, 500);
  mode = "hang"; const t0 = Date.now(); r = await req(rp, "POST", "/signal", good);
  assert.strictEqual(r.code, 202); assert.strictEqual(JSON.parse(r.text).hook, "error"); assert.ok(Date.now() - t0 < 5000, "таймаут ~3 с");

  const bare = createServer({}); const bp = await listen(bare);
  r = await req(bp, "POST", "/signal", good); assert.strictEqual(JSON.parse(r.text).hook, "not_configured");
  r = await req(bp, "GET", "/healthz"); assert.strictEqual(JSON.parse(r.text).configured, false);

  const lim = createServer(env); const lp = await listen(lim); mode = "ok"; let last;
  for (let i = 0; i < 31; i++) last = await req(lp, "POST", "/signal", good);
  assert.strictEqual(last.code, 429);

  console.log = orig;
  assert.ok(!logs.join("\n").includes(SECRET), "секрет попал в лог");
  console.log("OK: реле: поля отфильтрованы, Bearer только к вебхуку, таймаут 3 с, лимит, секрета в логах нет");
  [hook, relay, bare, lim].forEach((s) => s.close()); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
