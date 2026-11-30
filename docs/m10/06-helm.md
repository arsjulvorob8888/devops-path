# 6. Helm: чарты, values, релизы и откат

<span class="dp-chip">⏱ 8 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: что такое Helm, Helm и Kustomize, как откатить релиз</span>

## Термин

- **Helm** — менеджер пакетов для Kubernetes. Мы ставим Helm 4 (в курсе — v4.3.2), команды те же, что в Helm 3.
- **Чарт (chart)** — пакет: шаблоны манифестов + `values.yaml` с настройками по умолчанию + `Chart.yaml` с именем и версией.
- **Релиз** — установленный экземпляр чарта в кластере (`helm install site …`). Каждое изменение создаёт **ревизию**; на любую можно откатиться.
- **values** — переменные для шаблонов. Переопределяются через `-f my-values.yaml` или `--set ключ=значение`.
- **Шаблоны** — Go templates: `{{ .Values.replicaCount }}`, `{{ .Release.Name }}`, `{{ include "имя" . }}`, `toYaml`, `nindent`.

!!! example "Аналогия"
    Чарт — рецепт с пропусками «соль по вкусу», values — ваш вкус, релиз — конкретное блюдо на столе. Ревизии — фотографии блюда после каждой доработки: не понравилось — возвращаемся к фото №2.

## Зачем

В уроках 2–5 вы писали по 5–6 манифестов, и для stage и prod пришлось бы копировать их с мелкими отличиями. Helm собирает манифесты в один пакет, подставляет настройки и помнит историю: `helm upgrade` — выкат, `helm rollback` — откат одной командой. Через Helm ставят почти всё готовое: Prometheus, cert-manager, базы данных.

## Схема

```mermaid
flowchart LR
  V["values.yaml + --set"] --> T["helm template: шаблоны → YAML"]
  C["Chart.yaml, templates/"] --> T
  T --> I["helm install / upgrade"]
  I --> R1["ревизия 1"] --> R2["ревизия 2"] --> R3["ревизия 3"]
  R3 -- "helm rollback site 2" --> R4["ревизия 4 = копия 2"]
```

## Практика (7 ч)

### 1. Каркас чарта

```bash
helm create hc && find hc -type f | sort
```

Получится `Chart.yaml`, `values.yaml`, `.helmignore`, `templates/` (deployment, service, ingress, httproute, hpa, serviceaccount, `_helpers.tpl`, `NOTES.txt`) и `templates/tests/test-connection.yaml`. Откройте `templates/deployment.yaml` и найдите, откуда берётся каждое значение.

### 2. Чарт сайта из репозитория

В репозитории курса лежит готовый чарт `charts/devops-path` — его мы разберём и доведём до CI в следующем уроке. Главное из шаблона Deployment:

```yaml
metadata:
  name: {{ include "devops-path.fullname" . }}
  labels:
    {{- include "devops-path.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.replicaCount }}
  template:
    spec:
      containers:
        - name: site
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

- `{{-` убирает пробелы и перевод строки **слева**, `nindent 12` добавляет перевод строки и 12 пробелов отступа. Так вставляют целые блоки YAML.
- `default .Chart.AppVersion` — если тег пустой, берётся `appVersion` из `Chart.yaml`.
- Общие куски (имя, метки) живут в `_helpers.tpl` через `define`, а подставляются через `include`.

### 3. Сначала смотрим, потом ставим

```bash
helm lint charts/devops-path                  # 1 chart(s) linted, 0 chart(s) failed
helm template site charts/devops-path --set replicaCount=3 | grep -n "replicas\|image:"
```

`helm template` ничего не трогает в кластере — показывает готовый YAML. Это первый шаг при любой ошибке в чарте.

**Сломайте отступ.** Замените в `deployment.yaml` строку `{{- toYaml .Values.resources | nindent 12 }}` на `{{ toYaml .Values.resources }}` и запустите `helm lint`:

```text
[ERROR] templates/deployment.yaml: unable to parse YAML: error converting YAML to JSON: yaml: line 63: mapping values are not allowed in this context
```

Посмотрите «сырой» результат через `helm template x charts/devops-path --debug` и верните как было.

### 4. Установка, обновление, история, откат

Нужны образы `devops-path:0.10.0` и `0.10.1` в kind (урок 2: `docker build` и `kind load docker-image`).

```bash
kubectl create namespace l6
helm install site charts/devops-path -n l6 --set ingress.enabled=false --wait
helm upgrade site charts/devops-path -n l6 --reuse-values --set replicaCount=3 --wait
helm upgrade site charts/devops-path -n l6 --reuse-values --set image.tag=0.10.1 --wait
helm history site -n l6        # ревизии 1, 2, 3
helm rollback site 2 -n l6 --wait
helm history site -n l6        # 4 deployed  Rollback to 2
helm get values site -n l6     # ingress.enabled=false, replicaCount=3
helm test site -n l6           # Phase: Succeeded
```

Откат не «отматывает» историю, а создаёт **новую** ревизию — копию второй. `--reuse-values` сохраняет прошлые `--set`; без него Helm возьмёт `values.yaml` заново, и `replicaCount` вернётся к 2.

`helm test` запускает поды из `templates/tests/` с аннотацией `helm.sh/hook: test`. В нашем чарте тест скачивает `/healthz` через Service и ждёт `ok`.

### 5. Helm или Kustomize

Kustomize встроен в kubectl (`kubectl apply -k` и `kubectl kustomize`): шаблонов нет, есть базовые манифесты и «наложения» (overlays) для dev и prod, которые патчат поля. Helm — шаблоны, пакеты, версии, история релизов и откат. На практике часто так: чужой софт ставят Helm-чартами, свои сервисы — Helm или Kustomize, а применяет всё GitOps-инструмент (Argo CD или Flux).

Уберите: `helm uninstall site -n l6 && kubectl delete namespace l6`.

!!! warning "Частые ошибки"
    - **Отступы в шаблонах.** Ошибка `mapping values are not allowed` почти всегда из-за `nindent` или лишнего `{{-`. Лечится `helm template --debug`.
    - **`helm upgrade` без `--reuse-values`** — пропали параметры, переданные через `--set` раньше. Надёжнее хранить values в файле в Git и передавать `-f`.
    - **Ручной `kubectl edit` поверх Helm.** Следующий `helm upgrade` перезапишет правку или упадёт на конфликте. Всё меняем через values.
    - **Секреты в `values.yaml` в Git.** Пароли передают из CI или через helm-secrets и SOPS.
    - **Путать версии.** `version` в Chart.yaml — версия чарта (меняем при любом изменении шаблонов), `appVersion` — версия приложения.

## Квиз

<div class="dp-quiz" data-quiz="m10-06"></div>

## На собеседовании

??? question "Что такое Helm и из чего состоит чарт?"
    **Хороший ответ.** Менеджер пакетов Kubernetes. Чарт — каталог с `Chart.yaml` (имя, версия чарта, appVersion, зависимости), `values.yaml` (параметры по умолчанию), `templates/` (Go-шаблоны манифестов, `_helpers.tpl`, `NOTES.txt`, тесты). Helm рендерит шаблоны с values и применяет результат как релиз, хранит историю ревизий (в Secret в неймспейсе релиза) и умеет откатывать. Чарты публикуют в репозиториях или OCI-реестрах.

??? question "Как откатить неудачный выкат через Helm?"
    **Хороший ответ.** `helm history <релиз>` — найти последнюю рабочую ревизию, `helm rollback <релиз> <ревизия> --wait`. Откат создаёт новую ревизию с манифестами старой. Чтобы не катить сломанное: `helm upgrade --rollback-on-failure` (в Helm 3 флаг назывался `--atomic`) откатывает автоматически, если поды не стали готовыми; плюс readinessProbe и `maxUnavailable: 0`.

??? question "Чем Helm отличается от Kustomize?"
    **Хороший ответ.** Helm — шаблонизатор и пакетный менеджер: переменные, условия, циклы, версии чартов, репозитории, история релизов и откат. Kustomize — без шаблонов: базовый набор манифестов и overlays с патчами для разных сред, встроен в kubectl. Helm удобен для распространения софта и сложной параметризации, Kustomize — для небольших различий между средами. Их можно сочетать: Kustomize поверх отрендеренного чарта, Argo CD поддерживает оба.

<div class="dp-done" data-id="m10-06"></div>

**Источники:** [Helm: Quickstart](https://helm.sh/docs/intro/quickstart/), [Шаблоны чартов](https://helm.sh/docs/chart_template_guide/getting_started/), [Пробелы в шаблонах](https://helm.sh/docs/chart_template_guide/control_structures/#controlling-whitespace), [Chart tests](https://helm.sh/docs/topics/chart_tests/), [helm rollback](https://helm.sh/docs/helm/helm_rollback/), [Kustomize в kubectl](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/).
