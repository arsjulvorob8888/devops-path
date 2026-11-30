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
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function typewrite() {
    $all("[data-type]").forEach(function (el) {
      var text = el.getAttribute("data-type") || el.textContent;
      if (reduce) { el.textContent = text; return; }
      el.textContent = "";
      var i = 0;
      (function tick() {
        i += 1;
        el.textContent = text.slice(0, i);
        if (i < text.length) setTimeout(tick, 26);
      })();
    });
  }

  function paintXp(xp) {
    $all("[data-xp]").forEach(function (el) { el.textContent = String(xp) + " XP"; });
    $all("[data-rank]").forEach(function (el) { el.textContent = RANK.icon + " " + RANK.name; });
    $all("[data-xp-left]").forEach(function (el) {
      var left = Math.max(0, RANK.need - xp);
      el.textContent = left ? ("До ранга «" + RANK.next + "»: " + left + " XP") : "Ранг обновлён";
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

  function plaque(msg) {
    var host = $("[data-plaques]");
    if (!host) { toast(msg); return; }
    var el = document.createElement("div");
    el.className = "pop-plaque";
    el.textContent = msg;
    host.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("is-show"); });
    setTimeout(function () { el.classList.add("is-out"); setTimeout(function () { el.remove(); }, 400); }, 2400);
  }

  function initQuiz() {
    $all("[data-quiz]").forEach(function (box) {
      box.innerHTML = "";
      var score = 0, answered = 0;
      QUESTIONS.forEach(function (item, qi) {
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
              plaque("+10 XP · квиз M1");
            }
            if (answered === QUESTIONS.length) {
              var res = document.createElement("p");
              res.className = "quiz-res" + (score === QUESTIONS.length ? " is-ok" : "");
              res.textContent = "Результат: " + score + " из " + QUESTIONS.length +
                (score === QUESTIONS.length ? " — зачёт (нужно от 70 %)." : " — можно пройти ещё раз после обновления страницы.");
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

  function initPath() {
    var svg = $("#modpath");
    if (!svg) return;
    var dot = svg.querySelector(".path-dot");
    var line = svg.querySelector(".path-line");
    if (!dot || !line) return;
    var len = line.getTotalLength();
    line.style.strokeDasharray = String(len);
    if (reduce) {
      line.style.strokeDashoffset = "0";
      var end = line.getPointAtLength(len);
      dot.setAttribute("cx", end.x);
      dot.setAttribute("cy", end.y);
      return;
    }
    line.style.strokeDashoffset = String(len);
    var t0 = performance.now();
    var dur = 4200;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      line.style.strokeDashoffset = String(len * (1 - e));
      var pt = line.getPointAtLength(len * e);
      dot.setAttribute("cx", pt.x);
      dot.setAttribute("cy", pt.y);
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  typewrite();
  paintXp(START_XP);
  initQuiz();
  initPath();
})();
