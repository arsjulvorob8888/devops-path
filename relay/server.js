/* Реле сигналов прогресса: страница курса -> это реле -> вебхук рутины наставника.
   Зачем: сайт статический, секрет в его JS положить нельзя, а вебхук не пускает браузер (CORS).
   Реле хранит Bearer только в переменной окружения PROGRESS_PING_BEARER и никогда его не печатает.
   Без зависимостей, Node 18+. Ошибка вебхука не ломает ответ реле: страница шлёт «выстрелил и забыл». */
"use strict";
const http = require("http");

const KINDS = new Set(["open", "quiz", "done", "train", "session_start", "session_end"]);
const MAX_BODY = 8192;
const HOOK_TIMEOUT_MS = 3000;
const RATE_PER_MIN = 30;

function cleanInt(v, max) { return Number.isInteger(v) && v >= 0 && v <= max ? v : undefined; }
function cleanStr(v, max, re) { return typeof v === "string" && v.length > 0 && v.length <= max && re.test(v) ? v : undefined; }

/* Только известные поля и жёсткие границы: полный state и произвольный текст дальше не уходят. */
function sanitize(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return null;
  if (!KINDS.has(b.kind)) return null;
  const device = cleanStr(b.device, 8, /^[0-9a-zA-Z-]+$/);
  const path = cleanStr(b.path, 200, /^\/[\w\-./%]*$/);
  if (!device || !path) return null;
  const out = { source: "devops-path", kind: b.kind, path, device };
  const xp = cleanInt(b.xp, 1000000); if (xp !== undefined) out.xp = xp;
  const id = cleanStr(b.id, 80, /^[\w:.\-]+$/); if (id) out.id = id;
  if (typeof b.pass === "boolean") out.pass = b.pass;
  const mins = cleanInt(b.mins, 10080); if (mins !== undefined) out.mins = mins;
  const gained = cleanInt(b.gained, 1000000); if (gained !== undefined) out.gained = gained;
  if (b.auto === true) out.auto = true;
  if (Array.isArray(b.lessons)) {
    const lessons = b.lessons.map((id) => cleanStr(id, 80, /^[\w:.\-]+$/)).filter(Boolean).slice(0, 40);
    if (lessons.length) out.lessons = lessons;
  }
  if (Array.isArray(b.quizzes)) {
    const quizzes = b.quizzes.map((q) => {
      if (!q || typeof q !== "object" || Array.isArray(q)) return null;
      const item = {};
      const qid = cleanStr(q.id, 80, /^[\w:.\-]+$/); if (qid) item.id = qid;
      const c = cleanInt(q.correct, 1000), t = cleanInt(q.total, 1000);
      if (c !== undefined) item.correct = c;
      if (t !== undefined) item.total = t;
      if (typeof q.pass === "boolean") item.pass = q.pass;
      return Object.keys(item).length ? item : null;
    }).filter(Boolean).slice(0, 20);
    if (quizzes.length) out.quizzes = quizzes;
  }
  if (b.now && typeof b.now === "object" && !Array.isArray(b.now)) {
    const np = cleanStr(b.now.path, 200, /^\/[\w\-./%]*$/);
    const title = typeof b.now.title === "string" ? b.now.title.replace(/[\r\n\x00]/g, "").trim().slice(0, 120) : "";
    if (np || title) {
      out.now = {};
      if (np) out.now.path = np;
      if (title) out.now.title = title;
    }
  }
  const r = b.run;
  if (r && typeof r === "object" && !Array.isArray(r)) {
    const run = {};
    const rid = cleanStr(r.id, 80, /^[\w:.\-]+$/); if (rid) run.id = rid;
    const c = cleanInt(r.correct, 1000), t = cleanInt(r.total, 1000);
    if (c !== undefined) run.correct = c;
    if (t !== undefined) run.total = t;
    if (Array.isArray(r.wrong)) run.wrong = r.wrong.slice(0, 50).map((n) => cleanInt(n, 1000)).filter((n) => n !== undefined);
    if (Object.keys(run).length) out.run = run;
  }
  return out;
}

/* Origin браузера — схема и хост. fromService иногда отдаёт голый hostname без https://. */
function normalizeOrigin(value) {
  let v = String(value || "").trim().replace(/\/+$/, "");
  if (!v) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    const https = u.protocol === "https:";
    const http = u.protocol === "http:";
    if (u.username || u.password || (!https && !http)) return "";
    const drop = (https && u.port === "443") || (http && u.port === "80");
    const port = u.port && !drop ? ":" + u.port : "";
    return u.protocol + "//" + u.hostname.toLowerCase() + port;
  } catch (e) {
    return "";
  }
}

function createServer(env, fetchImpl) {
  const hookUrl = (env.PROGRESS_PING_URL || "").trim();
  const bearer = (env.PROGRESS_PING_BEARER || "").trim();
  const origin = normalizeOrigin(env.ALLOWED_ORIGIN) || "https://devops-path-f3e3.onrender.com";
  const doFetch = fetchImpl || fetch;
  let stamps = [];

  function cors(res) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  function send(res, code, obj) {
    cors(res);
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
  }
  function limited() {
    const now = Date.now();
    stamps = stamps.filter((t) => now - t < 60000);
    if (stamps.length >= RATE_PER_MIN) return true;
    stamps.push(now); return false;
  }

  return http.createServer((req, res) => {
    const url = (req.url || "/").split("?")[0];
    if (req.method === "OPTIONS") { cors(res); res.statusCode = 204; return res.end(); }
    if (req.method === "GET" && (url === "/healthz" || url === "/")) {
      return send(res, 200, { ok: true, configured: !!(hookUrl && bearer) });
    }
    if (req.method !== "POST" || url !== "/signal") return send(res, 404, { ok: false });
    const o = req.headers.origin;
    if (o && normalizeOrigin(o) !== origin) return send(res, 403, { ok: false, error: "origin" });
    let size = 0; const chunks = []; let dead = false;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { dead = true; send(res, 413, { ok: false }); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", async () => {
      if (dead) return;
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch (e) { return send(res, 400, { ok: false, error: "json" }); }
      const msg = sanitize(body);
      if (!msg) return send(res, 400, { ok: false, error: "fields" });
      if (limited()) return send(res, 429, { ok: false, error: "rate" });
      if (!hookUrl || !bearer) return send(res, 202, { ok: true, hook: "not_configured" });
      try {
        const r = await doFetch(hookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + bearer },
          body: JSON.stringify(msg),
          signal: AbortSignal.timeout(HOOK_TIMEOUT_MS),
        });
        console.log("signal", msg.kind, msg.device, "hook", r.status);
        return send(res, 202, { ok: true, hook: r.status });
      } catch (e) {
        console.log("signal", msg.kind, msg.device, "hook error", e && e.name);
        return send(res, 202, { ok: true, hook: "error" });
      }
    });
  });
}

module.exports = { createServer, sanitize };

if (require.main === module) {
  const port = Number(process.env.PORT) || 10000;
  createServer(process.env).listen(port, "0.0.0.0", () => console.log("relay on", port));
}
