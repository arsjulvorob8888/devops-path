# 2. Рабочее место на Windows

<span class="dp-chip">⏱ 4 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: Linux, общие</span>

## Термин

**WSL2** (Windows Subsystem for Linux 2) — это настоящее ядро Linux, которое работает в лёгкой виртуальной машине внутри Windows. В нём ставится дистрибутив, по умолчанию Ubuntu. Вы получаете Linux-терминал и привычные команды без второй операционной системы и без отдельной ВМ.

**Windows Terminal** — это терминал с вкладками: PowerShell, Ubuntu и cmd в одном окне.

**VS Code** — редактор кода. Расширение **WSL** позволяет открыть папку из Linux и работать с ней так, будто она лежит на этом же компьютере.

!!! example "Аналогия"
    WSL2 — это квартира-студия внутри офиса. Офис (Windows) живёт своей жизнью, а в студии (Linux) стоят все инструменты DevOps. VS Code — окно между ними: вы сидите в удобном кресле Windows, а руки работают в Linux.

## Зачем

Почти все серверы в вакансиях работают на Linux (88 % упоминаний). Docker, Ansible, Terraform и Kubernetes тоже рассчитаны на Linux-окружение. Если с первого дня работать в Linux-терминале, команды станут привычкой, а не шпаргалкой.

## Схема

```mermaid
flowchart TB
  subgraph Windows
    T[Windows Terminal] --> PS[PowerShell]
    VS[VS Code]
  end
  subgraph WSL2[WSL2: лёгкая ВМ]
    U[Ubuntu: bash, git, docker...]
    FS[(Файлы ~/projects)]
  end
  T --> U
  VS -- расширение WSL --> U
  U --> FS
```

## Практика

### Шаг 1. Установите WSL2 и Ubuntu (30 мин)

Нужна Windows 10 версии 2004 и новее (сборка 19041+) или Windows 11. Откройте **PowerShell от имени администратора** (правый клик → «Запуск от имени администратора») и выполните:

```powershell
wsl --install
```

Перезагрузите компьютер. При первом запуске Ubuntu попросит придумать имя пользователя и пароль Linux. Пароль при вводе не отображается — это нормально.

Проверьте результат:

```powershell
wsl -l -v
```

В колонке `VERSION` у Ubuntu должно стоять `2`.

??? tip "Если что-то пошло не так"
    - Вместо установки показывается справка WSL? Значит, WSL уже стоит. Выполните `wsl --list --online`, затем `wsl --install -d Ubuntu`.
    - Установка зависла на 0.0 %? Попробуйте `wsl --install --web-download -d Ubuntu`.
    - Ошибка про виртуализацию? Включите виртуализацию (Intel VT-x / AMD-V, SVM) в BIOS/UEFI.

### Шаг 2. Обновите Ubuntu (10 мин)

В терминале Ubuntu:

```bash
sudo apt update && sudo apt upgrade -y
mkdir -p ~/projects && cd ~/projects
pwd    # /home/<ваше_имя>/projects
```

### Шаг 3. Windows Terminal (10 мин)

В Windows 11 он уже установлен, в Windows 10 его можно поставить из Microsoft Store. Откройте **Параметры → Запуск → Профиль по умолчанию → Ubuntu**. Теперь новый терминал сразу открывается в Linux.

### Шаг 4. VS Code и расширение WSL (30 мин)

1. Скачайте VS Code с [code.visualstudio.com](https://code.visualstudio.com/) и установите. Оставьте галочку «Добавить в PATH».
2. Установите расширение **WSL** (Microsoft).
3. В терминале Ubuntu выполните:

```bash
cd ~/projects && code .
```

Слева внизу VS Code должна появиться зелёная плашка **WSL: Ubuntu**.

Полезно поставить ещё несколько расширений: Markdown All in One, YAML (Red Hat), HashiCorp Terraform, Docker. Ставьте их уже в режиме WSL.

### Шаг 5. Мини-тренировка терминала (1 ч)

```bash
whoami             # кто я
uname -a           # ядро Linux
cat /etc/os-release # версия Ubuntu
df -h ~            # сколько места
echo "hello devops" > hello.txt && cat hello.txt
ls -la             # список файлов вместе со скрытыми
```

Наберите каждую команду руками и объясните себе вслух, что она делает. Подробно команды разбираются в M1.

!!! warning "Частые ошибки"
    - **Проекты лежат в `/mnt/c/...`.** Работа через границу Windows ↔ Linux заметно медленнее. Microsoft рекомендует держать файлы проектов в файловой системе Linux (`~/projects`).
    - **Правка Linux-файлов программами Windows через `\\wsl$` без VS Code WSL.** Легко получить окончания строк CRLF, и тогда скрипты падают с `bad interpreter`.
    - **`sudo` на всё подряд.** `sudo` нужен для системных действий, например `apt`, а не для работы в своей домашней папке.

## Квиз

<div class="dp-quiz" data-quiz="m0-02"></div>

## На собеседовании

??? question "Чем WSL2 отличается от WSL1 и от обычной виртуальной машины?"
    **Хороший ответ.** WSL1 переводил системные вызовы Linux в вызовы Windows, и настоящего ядра там не было. WSL2 запускает настоящее ядро Linux в лёгкой управляемой ВМ, поэтому совместимость полная: работают Docker и systemd. В отличие от обычной ВМ, WSL2 быстро стартует, сам выделяет память и интегрирован с Windows: общий доступ к файлам и запуск `code .`.

??? question "Почему в DevOps почти всё работает на Linux?"
    **Хороший ответ.** Linux бесплатен и открыт, хорошо автоматизируется из командной строки, стабилен на серверах. На нём работают контейнеры: namespaces и cgroups — это механизмы ядра Linux. Большинство облачных образов и CI-раннеров тоже Linux.

<div class="dp-done" data-id="m0-02"></div>

**Источники:** [Установка WSL — Microsoft Learn](https://learn.microsoft.com/ru-ru/windows/wsl/install), [Файловые системы в WSL](https://learn.microsoft.com/ru-ru/windows/wsl/filesystems), [VS Code и WSL](https://code.visualstudio.com/docs/remote/wsl).
