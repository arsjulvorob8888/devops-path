# 7. Лаба: Helm-чарт сайта и джоб k8s в CI

<span class="dp-chip">⏱ 8 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🧪 лаба +50 XP</span> <span class="dp-chip">🎤 вопросы: securityContext, PDB, как тестировать чарт в CI</span>

## Термин

- **securityContext** — настройки безопасности пода и контейнера: от какого пользователя запускать (`runAsUser`, `runAsNonRoot`), запрет повышения прав, файловая система только для чтения, удаление Linux capabilities.
- **PodDisruptionBudget (PDB)** — «сколько подов должно остаться живыми» при плановых работах: `kubectl drain` узла не выселит под, если нарушит бюджет.
- **helm test** — проверка релиза после установки: под из `templates/tests/` должен завершиться успешно.
- **Эфемерный кластер в CI** — kind поднимается внутри джоба GitHub Actions, чарт ставится, проверяется и всё исчезает вместе с runner.

!!! example "Аналогия"
    Чарт — сборная мебель с инструкцией. securityContext — замки на ящиках, PDB — правило «хотя бы один кассир всегда на месте», а CI — сборка шкафа в шоуруме перед каждой отправкой покупателю.

## Зачем

Это веха M10: сайт курса из M5–M6 запускается в Kubernetes одним `helm install`, с безопасными настройками, пробами, PDB, Ingress и Gateway API. А чтобы чарт не сломался тихо, каждый пуш в `main` поднимает kind в CI и проверяет сайт через настоящий HTTP.

## Схема

```mermaid
flowchart LR
  P["git push"] --> L["helm lint"]
  L --> B["docker build devops-path:ci"]
  B --> K["kind create + kind load"]
  K --> H["helm upgrade --install --wait"]
  H --> T["helm test: /healthz = ok"]
  T --> I["curl через Ingress"]
  I --> G["curl через Gateway + HTTPRoute"]
```

## Практика (7 ч)

Нужны кластер kind из урока 1, запущенный `cloud-provider-kind` (урок 3) и образ `devops-path:0.10.0`, загруженный в kind (урок 2).

### 1. Прочитайте чарт целиком

```text
charts/devops-path/
├── Chart.yaml            # version: 0.1.0, appVersion: "0.10.0"
├── values.yaml           # реплики, образ, порт, ingress, httpRoute, ресурсы, безопасность, PDB
└── templates/
    ├── _helpers.tpl      # имя релиза и метки
    ├── deployment.yaml   # пробы /healthz, maxUnavailable: 0, emptyDir для nginx
    ├── service.yaml
    ├── ingress.yaml      # if .Values.ingress.enabled
    ├── httproute.yaml    # if .Values.httpRoute.enabled
    ├── pdb.yaml
    ├── NOTES.txt
    └── tests/test-healthz.yaml
```

Безопасность в `values.yaml`:

```yaml
podSecurityContext:
  runAsNonRoot: true
  # В образе USER nginx — имя, а не число; Kubernetes не может проверить runAsNonRoot без UID
  runAsUser: 100
  runAsGroup: 101
  seccompProfile:
    type: RuntimeDefault

securityContext:
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities:
    drop: [ALL]
```

С `readOnlyRootFilesystem` nginx не может писать никуда, поэтому в Deployment смонтированы пустые тома `emptyDir` в `/tmp`, `/run/nginx`, `/var/lib/nginx/tmp` и `/var/log/nginx`. Без последнего поды падают в CrashLoopBackOff — так и случилось при первой проверке этого чарта.

### 2. Установите сайт

```bash
helm upgrade --install site charts/devops-path -n lab --create-namespace --wait --timeout 3m
helm test site -n lab                                    # Phase: Succeeded
IP=$(kubectl -n lab get ingress site -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
curl -fsS "http://$IP/healthz"                           # ok
kubectl -n lab get pdb                                   # site  1  N/A  1
```

`upgrade --install` работает и для первой установки, и для обновления — поэтому в CI используют именно его. Адрес Ingress появится через несколько секунд, когда cloud-provider-kind создаст балансировщик; если пусто — повторите.

### 3. Сломайте и почините

Уберите UID из values и посмотрите, что скажет kubelet:

```bash
helm upgrade site charts/devops-path -n lab --reuse-values \
  --set podSecurityContext.runAsUser=null --set podSecurityContext.runAsGroup=null --wait --timeout 40s
# Error: context deadline exceeded
kubectl -n lab get pods          # новый под: CreateContainerConfigError, два старых Running
kubectl -n lab describe pod <новый под> | grep Error:
# Error: container has runAsNonRoot and image has non-numeric user (nginx), cannot verify user is non-root
helm rollback site 1 -n lab --wait
```

Сайт не упал ни на секунду: `maxUnavailable: 0` не даёт убрать старый под, пока новый не готов.

### 4. Джоб k8s в CI

В `.github/workflows/ci.yml` репозитория есть джоб `k8s`. Главное:

```yaml
  k8s:
    needs: [lint, build]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@... # v7.0.1
      - name: kind, kubectl, helm, cloud-provider-kind (сверка sha256)
        run: |
          # скачиваем фиксированные версии и проверяем sha256sum -c
      - run: helm lint charts/devops-path
      - name: Образ сайта и кластер kind
        run: |
          docker build -q -t devops-path:ci .
          kind create cluster --config k8s/kind.yaml --wait 120s
          kind load docker-image devops-path:ci --name devops-path
          nohup cloud-provider-kind > /tmp/cpk.log 2>&1 &
      - name: helm install и helm test
        run: |
          helm upgrade --install site charts/devops-path -n devops-path --create-namespace \
            --set image.tag=ci --wait --timeout 3m
          helm test site -n devops-path
      - name: Сайт через Ingress
        run: |
          for _ in $(seq 1 60); do
            IP=$(kubectl -n devops-path get ingress site -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
            [ -n "$IP" ] && curl -fsS -m 3 "http://$IP/healthz" && break
            sleep 2
          done
          curl -fsS "http://$IP/m10/" | grep -q '<title>'
      - name: Отладочная информация при падении
        if: failure()
        run: |
          kubectl get all,ingress,gateway,httproute -A || true
          kubectl -n devops-path describe pods || true
```

Обратите внимание:

- бинарники скачиваются по точной версии и сверяются по sha256 — так же, как провайдер Terraform в M8;
- образ не публикуется в реестр: `kind load` кладёт его прямо на узлы, поэтому `imagePullPolicy: IfNotPresent`;
- шаг `if: failure()` печатает состояние кластера — без него упавший джоб почти невозможно разобрать, ведь кластер исчезнет вместе с runner;
- изменения в `charts/` и `k8s/` не пересобирают сайт на Render: эти пути в `ignoredPaths` в `render.yaml`.

Сделайте то же у себя в форке, запушьте и найдите зелёный джоб «Kubernetes» во вкладке **Actions**.

### 5. Что сдать

- `helm lint` без ошибок, `helm test` — Succeeded;
- ссылку на зелёный прогон CI с джобом k8s;
- в README проекта — раздел «Запуск в Kubernetes» с тремя командами: создать кластер, загрузить образ, `helm upgrade --install`.

<div class="dp-done" data-id="m10-lab" data-xp="50" data-label="Лаба: Helm-чарт сайта и джоб k8s в CI"></div>

!!! warning "Частые ошибки"
    - **`runAsNonRoot` без числового UID**, когда в Dockerfile `USER nginx`. Либо `USER 100` в образе, либо `runAsUser` в чарте.
    - **`readOnlyRootFilesystem` без emptyDir** — приложение падает на первой записи во временный каталог.
    - **Тестовый под с метками selector.** Service начнёт слать в него трафик. В нашем `test-healthz.yaml` меток selector нет специально.
    - **`--wait` без `--timeout`** — по умолчанию 5 минут на каждое ожидание, CI долго висит на ошибке.
    - **Тег `latest` в kind.** Для `latest` по умолчанию `imagePullPolicy: Always`, и kubelet пытается скачать образ из интернета вместо загруженного через `kind load`.

## Квиз

<div class="dp-quiz" data-quiz="m10-07"></div>

## На собеседовании

??? question "Как вы проверяете Helm-чарт перед выкатом?"
    **Хороший ответ.** `helm lint` и `helm template` (рендер без кластера), при необходимости проверка схемы результата (kubeconform) и политик (Kyverno или Conftest). Затем эфемерный кластер в CI (kind или k3d): `helm upgrade --install --wait`, `helm test` и smoke-запрос к сервису через Ingress. В проде — `--rollback-on-failure` или прогрессивный выкат, плюс readiness-пробы.

??? question "Что такое PodDisruptionBudget?"
    **Хороший ответ.** Объект, ограничивающий добровольные нарушения работы (drain узла, обновление кластера, автоскейлер): `minAvailable` или `maxUnavailable` для подов по селектору. Eviction API отказывает, если выселение нарушит бюджет. От падения узла PDB не защищает — только от плановых операций. Ловушка: PDB с `minAvailable`, равным числу реплик, блокирует drain навсегда.

??? question "Какие настройки безопасности пода вы ставите по умолчанию?"
    **Хороший ответ.** `runAsNonRoot` с числовым UID, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true` с emptyDir для записи, `capabilities.drop: [ALL]`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, если под не обращается к API. Это профиль restricted из Pod Security Standards, его можно включить на неймспейс меткой `pod-security.kubernetes.io/enforce: restricted`. Плюс ресурсы, NetworkPolicy и образы по digest.

<div class="dp-done" data-id="m10-07"></div>

**Источники:** [securityContext](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/), [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/), [PodDisruptionBudget](https://kubernetes.io/docs/tasks/run-application/configure-pdb/), [Chart tests](https://helm.sh/docs/topics/chart_tests/), [kind: загрузка образа](https://kind.sigs.k8s.io/docs/user/quick-start/#loading-an-image-into-your-cluster), [cloud-provider-kind](https://github.com/kubernetes-sigs/cloud-provider-kind), [imagePullPolicy](https://kubernetes.io/docs/concepts/containers/images/#image-pull-policy).
