# 1. Контейнеры: что это и первый запуск

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🎮 игра «Угадай docker-команду» · +30 XP</span> <span class="dp-chip">🎤 вопросы: контейнер vs ВМ, образ vs контейнер, что происходит при docker run, exit 137</span>

## Термин

- **Контейнер** — обычный процесс Linux, которому ядро показывает «свой» мир. **Namespaces** изолируют, что процесс видит: PID, сеть, точки монтирования, hostname, пользователей. **Cgroups** ограничивают, сколько он может потребить: CPU, память, I/O. Ядро общее с хостом, поэтому контейнер стартует за доли секунды и весит мегабайты.
- **Виртуальная машина** эмулирует целый компьютер со своим ядром через гипервизор. Изоляция сильнее, но старт — секунды или минуты, а образ весит гигабайты.
- **Образ** (image) — неизменяемый шаблон: слои файловой системы плюс метаданные (команда запуска, переменные, порт). **Контейнер** — запущенный экземпляр образа с тонким слоем для записи сверху. Аналогия из программирования: образ — класс, контейнер — объект.
- **Docker** — набор инструментов: CLI `docker`, демон `dockerd`, под ним **containerd** и **runc** (стандарт OCI). Kubernetes (M10) запускает контейнеры через containerd или CRI-O, а сам Docker ему не нужен. Образы при этом те же самые, OCI.
- **Реестр** — хранилище образов: Docker Hub, GitHub Container Registry, Cloud.ru Artifact Registry (урок 7).

!!! example "Аналогия"
    ВМ — отдельный дом со своим фундаментом и коммуникациями. Контейнер — квартира в общем доме: фундамент (ядро) общий, но у каждой квартиры свои стены (namespaces) и счётчики (cgroups). Образ — типовой проект квартиры, по которому их строят сколько угодно.

## Схема

```mermaid
flowchart TB
  subgraph VM["Виртуальные машины"]
    H1["Железо"] --> HV["Гипервизор"] --> G1["Ядро + ОС + app"] & G2["Ядро + ОС + app"]
  end
  subgraph CT["Контейнеры"]
    H2["Железо"] --> K["Одно ядро Linux<br/>namespaces + cgroups"] --> C1["app + библиотеки"] & C2["app + библиотеки"]
  end
```

## Установка (1 ч)

- **Windows**: Docker Desktop с бэкендом WSL2. Бесплатен для личного использования, обучения и небольших компаний (меньше 250 сотрудников **и** меньше $10 млн выручки). Другой путь — Docker Engine прямо в Ubuntu под WSL2.
- **Ubuntu 24.04** (WSL2 или ВМ) — пакеты из репозитория Ubuntu, без внешних источников:

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 docker-buildx
sudo usermod -aG docker "$USER"      # перелогиньтесь (в WSL: wsl --shutdown)
docker version && docker compose version
docker run --rm hello-world
```

!!! info "Docker Hub из России"
    В мае 2024 года Docker Hub закрывал доступ с российских IP-адресов. На конец ноября 2026 года, по независимому мониторингу, он снова отвечает из России, но у отдельных провайдеров результат может отличаться. Если `docker pull` падает с 403 или по таймауту, подключите зеркало в `/etc/docker/daemon.json` (Docker Desktop: **Settings → Docker Engine**) и перезапустите Docker:

    ```json
    { "registry-mirrors": ["https://dh-mirror.gitverse.ru", "https://mirror.gcr.io"] }
    ```

    `dh-mirror.gitverse.ru` — зеркало от GitVerse (Сбер), `mirror.gcr.io` — кэш Google. Зеркало работает только для образов Docker Hub.

## Практика (3 ч)

```bash
docker pull nginx:1.30-alpine
docker run -d --name web -p 8080:80 nginx:1.30-alpine   # -d — в фоне, -p хост:контейнер
docker ps                                                 # работает
curl -I http://127.0.0.1:8080/
docker logs -f web                                        # Ctrl+C — выйти из просмотра
docker exec -it web sh                                    # внутри: ps aux, hostname, cat /etc/os-release, exit
docker stats --no-stream web                              # CPU и память
docker inspect web --format '{{.State.Status}} {{.NetworkSettings.IPAddress}}'
docker stop web && docker ps -a                           # Exited (0)
docker rm web
```

Лимиты и коды выхода:

```bash
docker run --rm -m 20m python:3.12-slim python -c "a = bytearray(200*1024*1024)"; echo "exit=$?"   # 137: OOM killer
docker run -d --name t1 python:3.12-slim python -c "import time; time.sleep(600)"
time docker stop t1           # ~10 с: PID 1 не обработал SIGTERM, через 10 с пришёл SIGKILL → 137
docker run -d --name t2 --init python:3.12-slim python -c "import time; time.sleep(600)"
time docker stop t2           # доли секунды: tini передал SIGTERM, код 143
docker rm -f t1 t2
```

Что происходит при `docker run`: CLI отправляет запрос демону → если образа нет локально, он скачивается из реестра → создаётся контейнер (слой для записи, сеть, тома) → containerd и runc создают namespaces и cgroups → запускается процесс из `ENTRYPOINT`/`CMD` как PID 1.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="docker"></div>

!!! warning "Частые ошибки"
    - **`-p 8080:80` наоборот.** Сначала порт хоста, потом контейнера.
    - **Запуск всего от root и `--privileged` «чтобы заработало».** Это почти доступ к хосту.
    - **`docker exec` и правка файлов внутри контейнера.** После пересоздания всё исчезнет. Меняйте образ или конфиг в томе.
    - **Тег `latest` в продакшене.** Непонятно, что именно запущено. Указывайте версию.

## Квиз

<div class="dp-quiz" data-quiz="m6-01"></div>

## На собеседовании

??? question "Чем контейнер отличается от виртуальной машины?"
    **Хороший ответ.** ВМ виртуализирует железо: у каждой своё ядро и ОС поверх гипервизора, изоляция сильная, накладные расходы большие. Контейнер — изолированный процесс на общем ядре хоста (namespaces + cgroups): стартует быстро, весит мало, плотность выше, но изоляция слабее и ядро общее (Linux-контейнер не запустить на «чистом» ядре Windows без ВМ). На практике их сочетают: контейнеры внутри облачных ВМ.

??? question "Чем образ отличается от контейнера?"
    **Хороший ответ.** Образ — неизменяемый набор слоёв и метаданных, шаблон. Контейнер — запущенный (или остановленный) экземпляр образа со своим записываемым слоем, сетью и процессом. Из одного образа можно запустить много контейнеров. Удалили контейнер — его записываемый слой пропал, образ остался.

??? question "Почему контейнер завершился с кодом 137?"
    **Хороший ответ.** 137 = 128 + 9, процесс убит SIGKILL. Чаще всего это OOM killer: контейнер превысил лимит памяти (`docker inspect` → `State.OOMKilled: true`, в Kubernetes — `OOMKilled`). Второй вариант — `docker stop`: приложение не завершилось по SIGTERM за 10 секунд и было убито. Лечение: увеличить лимит или найти утечку; корректно обрабатывать SIGTERM.

??? question "Почему контейнер останавливается ровно 10 секунд?"
    **Хороший ответ.** `docker stop` шлёт SIGTERM, ждёт 10 секунд (в Kubernetes `terminationGracePeriodSeconds` — 30) и шлёт SIGKILL. Процесс как PID 1 не получает действие по умолчанию для сигналов: если приложение само не обрабатывает SIGTERM, оно его игнорирует. Ещё причина — shell-форма `CMD npm start`: PID 1 становится `sh`, который не передаёт сигнал дальше. Решения: exec-форма `CMD ["node", "app.js"]`, обработчик SIGTERM в приложении, `--init` (tini) или `exec` в entrypoint-скрипте.

<div class="dp-done" data-id="m6-01"></div>

**Источники:** [Docker: What is a container](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/), [docker run](https://docs.docker.com/reference/cli/docker/container/run/), [docker stop](https://docs.docker.com/reference/cli/docker/container/stop/), [Docker Desktop: лицензия](https://docs.docker.com/subscription/desktop-license/), [Docker: registry mirror](https://docs.docker.com/docker-hub/image-library/mirror/), [GitVerse: зеркало Docker Hub](https://gitverse.ru/docs/artifactory/registry-mirrors/dh-mirror), `man 7 namespaces`, `man 7 cgroups`.
