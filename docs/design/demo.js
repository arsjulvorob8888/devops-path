(function () {
  "use strict";

  var QUESTIONS = [
    {
      q: "Что такое Linux в строгом смысле?",
      options: [
        "Ядро операционной системы",
        "Дистрибутив Ubuntu",
        "Оболочка bash",
        "Графический интерфейс"
      ],
      answer: 0,
      explain: "Linux — ядро. Дистрибутив — это ядро плюс утилиты, пакеты и настройки."
    },
    {
      q: "Где обычно лежат настройки системы и сервисов?",
      options: ["/usr/bin", "/etc", "/home", "/dev"],
      answer: 1,
      explain: "/etc — конфигурация, /var/log — журналы."
    }
  ];

  var START_XP = 180;
  var RANK = { name: "Стажёр", icon: "🌱", next: "Младший инженер", need: 300 };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function themeKey() {
    return "dp-design-theme-" + (document.documentElement.getAttribute("data-variant") || "x");
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme;
    $all("[data-theme-toggle]").forEach(function (btn) {
      var light = theme === "light";
      btn.setAttribute("aria-pressed", String(light));
      btn.setAttribute("aria-label", light ? "Включить тёмную тему" : "Включить светлую тему");
      var label = $("[data-theme-label]", btn);
      if (label) label.textContent = light ? "Тёмная" : "Светлая";
    });
    try { localStorage.setItem(themeKey(), theme); } catch (e) {}
  }

  function initTheme() {
    var q = new URLSearchParams(location.search).get("theme");
    var saved = null;
    try { saved = localStorage.getItem(themeKey()); } catch (e) {}
    var theme = (q === "light" || q === "dark") ? q : (saved === "light" || saved === "dark") ? saved : "dark";
    applyTheme(theme);
    $all("[data-theme-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyTheme(document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light");
      });
    });
  }

  function paintXp(xp) {
    $all("[data-xp]").forEach(function (el) { el.textContent = String(xp) + " XP"; });
    $all("[data-rank]").forEach(function (el) {
      el.textContent = RANK.icon + " " + RANK.name;
    });
    $all("[data-xp-left]").forEach(function (el) {
      var left = Math.max(0, RANK.need - xp);
      el.textContent = left ? ("До ранга «" + RANK.next + "»: " + left + " XP") : "Ранг обновлён";
    });
    $all("[data-xp-bar]").forEach(function (el) {
      var pct = Math.max(0, Math.min(100, Math.round(xp / RANK.need * 100)));
      el.style.width = pct + "%";
      el.parentElement && el.parentElement.setAttribute("aria-valuenow", String(xp));
    });
  }

  function initQuiz() {
    $all("[data-quiz]").forEach(function (box) {
      var asked = QUESTIONS.slice();
      box.innerHTML = "";
      var score = 0;
      var answered = 0;
      asked.forEach(function (item, qi) {
        var card = document.createElement("div");
        card.className = "quiz-q";
        var title = document.createElement("p");
        title.className = "quiz-q__text";
        title.textContent = (qi + 1) + ". " + item.q;
        var list = document.createElement("div");
        list.className = "quiz-q__opts";
        var expl = document.createElement("p");
        expl.className = "quiz-q__expl";
        expl.hidden = true;
        item.options.forEach(function (opt, oi) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "quiz-opt";
          b.textContent = opt;
          b.addEventListener("click", function () {
            if (card.getAttribute("data-done")) return;
            card.setAttribute("data-done", "1");
            var ok = oi === item.answer;
            $all(".quiz-opt", card).forEach(function (x, i) {
              x.disabled = true;
              if (i === item.answer) x.classList.add("is-ok");
            });
            if (!ok) b.classList.add("is-bad");
            expl.hidden = false;
            expl.textContent = (ok ? "Верно. " : "Неверно. ") + item.explain;
            answered += 1;
            if (ok) {
              score += 1;
              START_XP += 10;
              paintXp(START_XP);
              toast("+10 XP · квиз M1");
            }
            if (answered === asked.length) {
              var res = document.createElement("p");
              res.className = "quiz-res" + (score === asked.length ? " is-ok" : "");
              res.textContent = "Результат: " + score + " из " + asked.length +
                (score === asked.length ? " — зачёт (нужно от 70 %)." : " — можно пройти ещё раз после обновления страницы.");
              box.appendChild(res);
            }
          });
          list.appendChild(b);
        });
        card.appendChild(title);
        card.appendChild(list);
        card.appendChild(expl);
        box.appendChild(card);
      });
    });
  }

  function toast(msg) {
    var el = document.createElement("div");
    el.className = "dp-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("is-show"); });
    setTimeout(function () {
      el.classList.remove("is-show");
      setTimeout(function () { el.remove(); }, 350);
    }, 2200);
  }

  function initSphere() {
    var canvas = $("#sphere");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var t0 = performance.now();

    function resize() {
      var wrap = canvas.parentElement;
      var size = Math.min(wrap ? wrap.clientWidth : 420, 420);
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = size + "px";
      canvas.style.height = size + "px";
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(now) {
      var w = parseFloat(canvas.style.width) || 420;
      var h = w;
      var cx = w / 2, cy = h / 2, r = w * 0.32;
      var t = (now - t0) / 1000;
      if (reduce) t = 0.8;
      var light = document.documentElement.getAttribute("data-theme") === "light";
      ctx.clearRect(0, 0, w, h);

      var glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.05);
      if (light) {
        glow.addColorStop(0, "rgba(30,143,181,.35)");
        glow.addColorStop(0.45, "rgba(47,90,58,.12)");
        glow.addColorStop(1, "rgba(244,241,236,0)");
      } else {
        glow.addColorStop(0, "rgba(123,63,242,.45)");
        glow.addColorStop(0.4, "rgba(30,143,181,.18)");
        glow.addColorStop(1, "rgba(0,0,0,0)");
      }
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      var lx = cx - r * 0.38, ly = cy - r * 0.42;
      var ball = ctx.createRadialGradient(lx, ly, r * 0.08, cx, cy, r);
      if (light) {
        ball.addColorStop(0, "#F7FBFF");
        ball.addColorStop(0.35, "#7EC8DC");
        ball.addColorStop(0.75, "#1E8FB5");
        ball.addColorStop(1, "#143A48");
      } else {
        ball.addColorStop(0, "#F4F0FF");
        ball.addColorStop(0.28, "#8B6CFF");
        ball.addColorStop(0.62, "#4A1F9E");
        ball.addColorStop(1, "#12081F");
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = ball;
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = light ? 0.28 : 0.4;
      ctx.strokeStyle = light ? "rgba(244,241,236,.8)" : "rgba(197,179,255,.7)";
      ctx.lineWidth = 1;
      for (var i = -3; i <= 3; i++) {
        ctx.beginPath();
        var tilt = t * 0.35;
        for (var a = 0; a <= 64; a++) {
          var lon = (a / 64) * Math.PI * 2;
          var lat = i * 0.32;
          var x = Math.cos(lat) * Math.cos(lon + tilt);
          var y = Math.sin(lat);
          var z = Math.cos(lat) * Math.sin(lon + tilt);
          var px = cx + r * x;
          var py = cy + r * (y * 0.95 - z * 0.15);
          if (z < -0.05 && a > 0) { ctx.moveTo(px, py); continue; }
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();

      // orbit ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(0.55 + t * 0.25);
      ctx.scale(1, 0.38);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      ctx.strokeStyle = light ? "rgba(14,106,136,.55)" : "rgba(196,168,255,.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
      var ang = t * 1.1;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r * 1.45, Math.sin(ang) * r * 1.45, 5, 0, Math.PI * 2);
      ctx.fillStyle = light ? "#0E6A88" : "#F5E600";
      ctx.fill();
      ctx.restore();

      // specular
      ctx.beginPath();
      ctx.ellipse(lx, ly, r * 0.18, r * 0.12, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = light ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.55)";
      ctx.fill();

      if (!reduce) requestAnimationFrame(draw);
    }

    resize();
    draw(performance.now());
    window.addEventListener("resize", function () {
      resize();
      if (reduce) draw(performance.now());
    });
  }

  initTheme();
  paintXp(START_XP);
  initQuiz();
  initSphere();
})();
