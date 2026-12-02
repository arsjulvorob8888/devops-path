# 5. SemVer, теги, релизы, CHANGELOG и зеркало в GitLab

<span class="dp-chip">⏱ 2 ч</span> <span class="dp-chip">🏁 часть вехи: v0.4.0</span> <span class="dp-chip">🎤 вопросы: SemVer, зачем теги в CI</span>

## Термин

- **SemVer 2.0.0**: версия `MAJOR.MINOR.PATCH`. `MAJOR` растёт при несовместимых изменениях, `MINOR` — при новой обратно совместимой функциональности, `PATCH` — при совместимых исправлениях. Пре-релизы — `1.0.0-rc.1`. Версии `0.y.z` — ранняя разработка, где возможно всё.
- **CHANGELOG.md** — человекочитаемый список изменений по версиям. Популярный формат — [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/): разделы Added, Changed, Fixed, Removed и блок Unreleased.
- **Релиз на GitHub** — страница для тега с описанием и файлами. Релизы GitLab устроены так же.
- **GitLab** — вторая по популярности платформа после GitHub, а в российских компаниях часто основная (self-managed). В вакансиях из нашей выборки hh.ru GitLab CI упоминается в 65 %.
- **Зеркалирование**: в GitLab **push-зеркало** (GitLab → другое место) доступно бесплатно, а **pull-зеркало** (другое место → GitLab) — только в Premium и Ultimate. Поэтому, если главный репозиторий на GitHub, проще всего пушить из своего клона в оба места сразу.

!!! example "Аналогия"
    SemVer — маркировка на коробке с запчастью. Сменилась первая цифра — деталь другой формы, к старой машине не подойдёт. Вторая — добавили новые крепления, старые тоже на месте. Третья — та же деталь, исправлен брак. CHANGELOG — вкладыш «что изменилось в этой партии».

## Зачем

Версии и теги — основа релизного процесса в CI/CD: по тегу `v1.2.0` собирается образ `app:1.2.0` (M6, M7), Helm-чарт получает версию (M10), откат — это просто деплой предыдущего тега. Понятный CHANGELOG показывает работодателю, что проект живой и управляемый.

## Схема

```mermaid
flowchart LR
  F["feat: тренажёры M3"] --> U["CHANGELOG: Unreleased"]
  U --> T["git tag -a v0.4.0"] --> P["git push --tags"] --> R["GitHub Release v0.4.0"]
  P --> CI["CI: сборка по тегу (M7)"]
```

## Практика (1,5 ч)

```markdown title="CHANGELOG.md"
# Changelog
Формат — [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/), версии — [SemVer](https://semver.org/lang/ru/).

## [Unreleased]

## [0.4.0] - 2026-12-15
### Added
- Модуль M4: защита main, шаблон PR, CHANGELOG.
### Fixed
- Опечатки в M3.
```

```bash
cd ~/projects/DevOps-MyPath
git switch -c docs/changelog && git add CHANGELOG.md && git commit -m "docs: CHANGELOG 0.4.0"
git push -u origin docs/changelog   # → PR → мерж
git switch main && git pull
git tag -a v0.4.0 -m "M4: Git в команде" && git push origin v0.4.0
gh release create v0.4.0 --notes-from-tag   # или вручную: GitHub → Releases → Draft a new release
```

### GitLab: аккаунт и зеркало (0,5 ч)

1. Зарегистрируйтесь на [gitlab.com](https://gitlab.com/users/sign_up) (бесплатный план). Включите двухфакторную аутентификацию.
2. Добавьте SSH-ключ из урока M3.6: **User settings → SSH Keys**.
3. Создайте пустой проект `DevOps-MyPath` (**New project → Create blank project**, без README). Имя совпадает с репозиторием практики на GitHub.
4. Настройте пуш сразу в два места:

    ```bash
    git remote set-url --add --push origin git@github.com:ВАШ_ЛОГИН/DevOps-MyPath.git
    git remote set-url --add --push origin git@gitlab.com:ВАШ_ЛОГИН/DevOps-MyPath.git
    git remote -v                # у origin два push-адреса
    git push origin main --tags  # улетит и в GitHub, и в GitLab
    ```

    Важно: первая команда обязательна. Как только вы добавите хоть один push-адрес, Git перестанет пушить по исходному URL.

!!! warning "Частые ошибки"
    - **Передвинуть опубликованный тег.** Все, кто его скачал, получат расхождение. Ошиблись — выпустите `v0.4.1`.
    - **Лёгкие теги для релизов.** У них нет автора, даты и сообщения. Для релизов используйте `-a` (или `-s` с подписью).
    - **`git push` не отправляет теги.** Нужен `git push origin v0.4.0` или `--tags`.

## Квиз

<div class="dp-quiz" data-quiz="m4-05"></div>

## На собеседовании

??? question "Что такое семантическое версионирование?"
    **Хороший ответ.** Схема `MAJOR.MINOR.PATCH`: MAJOR — ломающие изменения API, MINOR — новые совместимые возможности, PATCH — совместимые исправления. Есть пре-релизы (`-rc.1`) и метаданные сборки (`+build.5`). Ценность SemVer — договорённость: по номеру видно, безопасно ли обновляться. Версии можно генерировать автоматически из Conventional Commits.

??? question "Зачем в CI/CD теги?"
    **Хороший ответ.** Тег — неизменяемая точка релиза. По нему собирают и помечают артефакты (образ `app:1.4.2`), деплоят конкретную версию и откатываются на предыдущую. Тег запускает релизный пайплайн, а история релизов видна прямо в Git.

<div class="dp-done" data-id="m4-05"></div>

**Источники:** [SemVer 2.0.0 (рус.)](https://semver.org/lang/ru/), [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/), [GitLab: repository mirroring](https://docs.gitlab.com/user/project/repository/mirror/), [GitHub: about releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), `git help tag`, `git help remote` (`set-url --add --push`).
