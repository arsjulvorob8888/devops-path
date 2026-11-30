# 2. Ветки, merge, rebase и конфликты

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎮 игра «Угадай git-команду» · +30 XP</span> <span class="dp-chip">🎤 вопросы: merge vs rebase, перенос коммита, конфликт</span>

## Термин

- **Merge** объединяет ветки. **Fast-forward** — если `main` не ушёл вперёд, указатель просто передвигается. Иначе создаётся **merge-коммит** с двумя родителями, а история сохраняется как была.
- **Rebase** переносит ваши коммиты поверх другой ветки: создаёт **новые** коммиты с новыми хешами. История становится линейной.
- **Squash** — склеить несколько коммитов в один (часто при мерже PR).
- **Cherry-pick** — скопировать один конкретный коммит в текущую ветку.
- **Конфликт** возникает, когда обе ветки изменили одни и те же строки. Git ставит маркеры `<<<<<<<`, `=======`, `>>>>>>>`, а решает человек.
- **Золотое правило rebase**: не переписывайте историю, которую уже запушили и которой пользуются другие.

!!! example "Аналогия"
    Две бригады строили разные этажи по копиям одного чертежа. Merge — подшить оба комплекта изменений в общий журнал с пометкой «объединено 30.11». Rebase — переписать изменения второй бригады так, будто она начала работу уже после первой: журнал аккуратный, но это новая копия записей. Конфликт — обе бригады передвинули одну и ту же стену, и прораб решает, какая версия верная.

## Зачем

В команде одновременно живут десятки веток. Нужно уметь влить свою, обновиться от `main`, разрешить конфликт и не сломать чужую работу. На собеседовании про merge и rebase спрашивают почти всегда.

## Схема

```mermaid
gitGraph
  commit id: "A"
  commit id: "B"
  branch feature
  commit id: "C"
  commit id: "D"
  checkout main
  commit id: "E"
  checkout feature
  merge main id: "обновились от main"
  checkout main
  merge feature id: "PR смержен"
```

## Практика (3 ч)

```bash
cd ~/m4/lab
git switch -c feature/greet
echo 'echo "Привет"' > greet.sh && git add . && git commit -m "feat: greet"
git switch main
echo 'echo "Hello"' > greet.sh && git add . && git commit -m "feat: greet en"
git merge feature/greet          # CONFLICT (add/add) in greet.sh
git status                       # both added: greet.sh
cat greet.sh                     # маркеры конфликта
# отредактируйте файл: оставьте нужное, удалите маркеры
git add greet.sh && git commit --no-edit
git log --oneline --graph --all
```

Тот же сценарий через rebase:

```bash
git switch -c feature/bye main~1          # ветка от коммита до «greet en»
echo 'echo "Пока"' > bye.sh && git add . && git commit -m "feat: bye"
git rebase main                           # переносим feature/bye поверх main
git log --oneline --graph --all           # линейно, хеш «feat: bye» новый
git switch main && git merge --ff-only feature/bye   # fast-forward без merge-коммита
```

Интерактивно поиграйте с ветками в [Learn Git Branching](https://learngitbranching.js.org/?locale=ru_RU): разделы «Основы» и «Продвинутые».

## Мини-игра

Опишите действие командой Git. Ответ засчитывается с первой попытки, победа — от 7 из 10.

<div class="dp-game" data-game="cmd" data-set="git"></div>

!!! warning "Частые ошибки"
    - **`git push --force` в общую ветку после rebase.** Затирает чужие коммиты. Если без принудительного пуша не обойтись, используйте `--force-with-lease`, и только в свою ветку.
    - **Мерж, не обновив `main`.** Сначала `git fetch` или `git pull`, иначе вы работаете со старой картиной.
    - **Закоммитить маркеры конфликта.** Перед `git add` поищите их: `grep -rn '<<<<<<<' .`

## Квиз

<div class="dp-quiz" data-quiz="m4-02"></div>

## На собеседовании

??? question "Merge vs rebase — чем отличаются и когда что?"
    **Хороший ответ.** Merge сохраняет историю как есть и добавляет merge-коммит. Это безопасно для общих веток, но граф становится сложнее. Rebase переписывает ваши коммиты поверх целевой ветки: история линейная, но хеши меняются, поэтому rebase делают только для локальных или своих веток до публикации. Типичный подход: свою feature-ветку обновлять через `rebase main`, а в `main` вливать через PR (merge или squash).

??? question "В ветке develop есть коммит, который нужно перенести в master. Как?"
    **Хороший ответ.** `git switch master && git cherry-pick <хеш>`. Если коммитов несколько — диапазон `A^..B`. При конфликте решить его, затем `git cherry-pick --continue`. Если нужно всё содержимое ветки — merge.

??? question "Как разрешить конфликт слияния?"
    **Хороший ответ.** `git status` покажет файлы в конфликте. В каждом выберите нужный вариант между маркерами (или объедините оба), удалите маркеры, проверьте сборку и тесты, затем `git add` и `git commit` (или `git rebase --continue`). Отменить всё — `git merge --abort`. Помогают `git mergetool` и редактор VS Code.

??? question "Что такое fast-forward merge?"
    **Хороший ответ.** Целевая ветка не имеет новых коммитов, поэтому её указатель просто перемещается на конец вливаемой ветки, без merge-коммита. `--ff-only` запрещает любой другой вариант, `--no-ff` принудительно создаёт merge-коммит.

<div class="dp-done" data-id="m4-02"></div>

**Источники:** [Pro Git: ветвление](https://git-scm.com/book/ru/v2/Ветвление-в-Git-Основы-ветвления-и-слияния), [Pro Git: перебазирование](https://git-scm.com/book/ru/v2/Ветвление-в-Git-Перебазирование), `git help merge`, `git help rebase`, `git help cherry-pick`.
