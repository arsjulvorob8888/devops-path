# 6. Квест-инцидент «Кто сломал main?»

<span class="dp-chip">⏱ 2 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, WSL2</span>

!!! danger "Пятница, 18:30. Сообщение в чате"
    «Калькулятор считает 2 + 3 = −1, тесты красные. И я случайно удалил ветку `feature/pay` с работой за два дня. Помогите!» Задачи: найти коммит, который сломал сложение, **не переписывая историю** откатить его в `main`, вернуть удалённую ветку и выпустить исправленную версию с тегом `v1.0.1`.

## Подготовка (1 мин)

Всё создаётся в `~/quest-m4`, это отдельный учебный репозиторий.

```bash
rm -rf ~/quest-m4 && mkdir -p ~/quest-m4 && cd ~/quest-m4 && git init -q -b main
git config user.name "Коллега"; git config user.email "colleague@example.com"
c() { git add -A && git commit -qm "$1"; }
printf '#!/usr/bin/env bash\nadd() { echo $(( $1 + $2 )); }\nmul() { echo $(( $1 * $2 )); }\n"$@"\n' > calc.sh; chmod +x calc.sh
printf '#!/usr/bin/env bash\n[ "$(./calc.sh add 2 3)" = 5 ] && [ "$(./calc.sh mul 2 3)" = 6 ]\n' > test.sh; chmod +x test.sh
c "feat: calc add и mul"
for i in 1 2 3 4; do echo "Заметка $i" >> NOTES.md; c "docs: заметка $i"; done
sed -i 's/\$1 + \$2/$1 - $2/' calc.sh; c "refactor: причесал calc"
for i in 5 6 7 8 9; do echo "Заметка $i" >> NOTES.md; c "docs: заметка $i"; done
git switch -qc feature/pay; echo "pay() { echo оплата; }" > pay.sh; c "feat: pay"; echo "# оплата" >> pay.sh; c "feat: pay — комментарий"
git switch -q main; git branch -qD feature/pay
cat > ~/quest-m4/.git/quest-check <<'SH'
#!/usr/bin/env bash
cd ~/quest-m4 || exit 1; fail=0; ok() { echo "✅ $1"; }; bad() { echo "❌ $1"; fail=1; }
BAD=$(git log --all --format='%H %s' | awk '/refactor: причесал calc/{print $1; exit}')
[ "$(git branch --show-current)" = main ] || bad "переключитесь на main"
./test.sh && ok "test.sh зелёный на main" || bad "test.sh красный на main"
git merge-base --is-ancestor "$BAD" main 2>/dev/null && ok "история main не переписана (плохой коммит на месте)" || bad "история main переписана — нужен revert, а не reset"
git log main --format=%s | grep -q '^Revert "refactor: причесал calc"' && ok "есть revert-коммит" || bad "нет коммита Revert \"refactor: причесал calc\""
git log feature/pay --format=%s 2>/dev/null | grep -q '^feat: pay — комментарий' && ok "ветка feature/pay восстановлена целиком" || bad "ветки feature/pay нет (или не все коммиты)"
[ "$(git cat-file -t v1.0.1 2>/dev/null)" = tag ] && [ "$(git rev-parse v1.0.1^{commit})" = "$(git rev-parse main)" ] && ok "аннотированный тег v1.0.1 на main" || bad "нет аннотированного тега v1.0.1 на вершине main"
[ "$fail" -eq 0 ] && echo "🏆 Квест пройден!" || echo "Есть что чинить."
exit "$fail"
SH
chmod +x ~/quest-m4/.git/quest-check
echo "Готово: cd ~/quest-m4 && ./test.sh; echo \$?   Проверка: ~/quest-m4/.git/quest-check"
```

```bash
cd ~/quest-m4 && ./test.sh; echo "код: $?"   # 1 — тест красный
git log --oneline | head -15
~/quest-m4/.git/quest-check
```

## Подсказки

??? tip "Подсказка 1: как найти виноватый коммит среди 11?"
    Бинарный поиск: `git bisect start`, `git bisect bad` (текущий), `git bisect good <самый первый коммит>`. Или позвольте тесту сделать всё самому: `git bisect run ./test.sh`. В конце не забудьте `git bisect reset`.

??? tip "Подсказка 2: почему нельзя reset?"
    `main` — общая ветка. Её уже скачали коллеги. Нужен коммит, который отменяет изменения, — какая команда его создаёт?

??? tip "Подсказка 3: где искать удалённую ветку?"
    Git помнит, куда ходил HEAD: `git reflog`. Найдите последний коммит ветки и создайте на нём ветку с тем же именем.

??? success "Разбор (откройте после попытки)"
    ```bash
    cd ~/quest-m4
    git bisect start HEAD "$(git rev-list --max-parents=0 HEAD)"
    git bisect run ./test.sh            # → «refactor: причесал calc» is the first bad commit
    BAD=$(git rev-parse refs/bisect/bad); git bisect reset
    git revert --no-edit "$BAD"         # новый коммит Revert "refactor: причесал calc"
    git reflog | grep "feat: pay"       # находим последний коммит ветки
    git branch feature/pay <хеш>        # восстанавливаем
    git tag -a v1.0.1 -m "Hotfix: сложение"
    ~/quest-m4/.git/quest-check
    ```

    Почему так: `revert` не трогает чужую историю, `bisect` находит виновника за log2(N) шагов, `reflog` хранит «потерянные» коммиты около 90 дней. Профилактика: обязательный CI в PR, и тогда сломанное сложение не попало бы в `main`.

<div class="dp-done" data-id="m4-quest" data-xp="100" data-label="Квест «Кто сломал main?» пройден"></div>

## 🏁 Веха проекта M4

!!! success "Что сделать в своём репозитории DevOps-MyPath"
    1. `.github/pull_request_template.md` и хотя бы 2 смерженных PR с зелёным CI (урок 3).
    2. Ruleset для `main`: PR обязателен, CI обязателен, force-push запрещён (урок 3, когда будете готовы работать только через PR).
    3. `CHANGELOG.md` в формате Keep a Changelog, аннотированный тег `v0.4.0` и GitHub Release (урок 5).
    4. Коммиты в формате Conventional Commits.
    5. По желанию: `.pre-commit-config.yaml` (урок 4) и зеркало в GitLab (урок 5).

<div class="dp-done" data-id="m4-milestone" data-xp="100" data-label="Веха M4: PR-процесс, защита main, релиз v0.4.0"></div>

## Постмортем (15 мин)

Запишите `notes/postmortem-m4.md`: что сломалось, как нашли (bisect), как исправили (revert), почему не поймали раньше (не было обязательного CI), какие действия (ruleset, тесты в PR).

## Уборка

```bash
rm -rf ~/quest-m4
```

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m4-06"></div>

## На собеседовании

??? question "После релиза что-то сломалось. Как быстро найти, какой коммит виноват?"
    **Хороший ответ.** Если есть воспроизводимый тест — `git bisect run` между последним хорошим тегом и текущим состоянием. Иначе — `git log v1.0.0..v1.1.0 --oneline`, `git diff` по подозрительным путям, корреляция с метриками и временем деплоя. Сначала восстановить сервис (откат на предыдущий тег), потом искать причину.

??? question "Как откатить релиз в проде?"
    **Хороший ответ.** Задеплоить предыдущую версию: предыдущий тег или образ, `helm rollback`, кнопка Rollback в CI или на Render. В Git — `revert` проблемного изменения, чтобы `main` снова был корректным. Не переписывать историю общей ветки.

<div class="dp-done" data-id="m4-06"></div>

**Источники:** `git help bisect` (раздел bisect run, коды выхода), `git help revert`, `git help reflog`, `git help tag`.
