# 4. ConfigMap, Secret, пробы и ресурсы

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: пробы, ресурсы пода, почему Secret небезопасен, Evicted</span>

## Термин

- **ConfigMap** — настройки отдельно от образа: переменные окружения или файлы, смонтированные в контейнер.
- **Secret** — то же для паролей и токенов. По умолчанию значения только **закодированы в base64**, а не зашифрованы: кто может читать Secret в неймспейсе, видит пароль.
- **Пробы:** `startupProbe` — «приложение запустилось?» (пока нет, остальные пробы не проверяются); `readinessProbe` — «готов принимать трафик?» (нет — под убирается из Service, но не перезапускается); `livenessProbe` — «живой?» (нет — kubelet перезапускает контейнер).
- **requests** — сколько CPU и памяти под гарантированно получает, по ним scheduler выбирает узел. **limits** — потолок: превышение памяти — `OOMKilled`, CPU — притормаживание (throttling).
- **QoS-класс** — `Guaranteed` (requests = limits), `Burstable` (requests меньше limits), `BestEffort` (ничего не задано, такой под выселяют первым).

!!! example "Аналогия"
    ConfigMap — табличка с настройками на двери кухни, Secret — сейф (но по умолчанию прозрачный). readiness — «повар уже на смене?», liveness — «повар не упал в обморок?». requests — забронированный столик, limits — максимальный счёт, после которого официант остановит заказ.

## Зачем

Один образ — для dev, stage и prod: отличаются только ConfigMap и Secret. Без проб Kubernetes будет слать трафик в под, который ещё грузится, и не перезапустит зависший. Без ресурсов один под съест память узла, и выселят соседей.

## Схема

```mermaid
flowchart LR
  CM["ConfigMap site-config"] -- "envFrom" --> C["контейнер site"]
  CM -- "volume → banner.html" --> C
  S["Secret site-secret"] -- "env API_TOKEN" --> C
  K["kubelet"] -- "startup → readiness → liveness" --> C
  C -- "readiness ok" --> SVC["Service: под в EndpointSlice"]
```

## Практика (5 ч)

1. **Манифест** `app.yaml` — всё в одном файле, объекты разделены `---`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: site-config
data:
  SITE_ENV: "dev"
  banner.html: |
    <p>Среда: dev. Собрано в Kubernetes.</p>
---
apiVersion: v1
kind: Secret
metadata:
  name: site-secret
type: Opaque
stringData:
  API_TOKEN: "demo-token-123"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: site
  labels:
    app: site
spec:
  replicas: 2
  selector:
    matchLabels:
      app: site
  template:
    metadata:
      labels:
        app: site
    spec:
      containers:
        - name: site
          image: devops-path:0.10.0
          ports:
            - name: http
              containerPort: 8080
          envFrom:
            - configMapRef:
                name: site-config
          env:
            - name: API_TOKEN
              valueFrom:
                secretKeyRef:
                  name: site-secret
                  key: API_TOKEN
          volumeMounts:
            - name: config
              mountPath: /usr/share/nginx/html/banner.html
              subPath: banner.html
          startupProbe:
            httpGet:
              path: /healthz
              port: http
            failureThreshold: 30
            periodSeconds: 2
          readinessProbe:
            httpGet:
              path: /healthz
              port: http
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /healthz
              port: http
            periodSeconds: 10
            failureThreshold: 3
          resources:
            requests:
              cpu: 50m
              memory: 32Mi
            limits:
              memory: 64Mi
      volumes:
        - name: config
          configMap:
            name: site-config
```

```bash
kubectl apply -f app.yaml && kubectl rollout status deployment/site
kubectl exec deploy/site -- sh -c 'echo $SITE_ENV $API_TOKEN'           # dev demo-token-123
kubectl exec deploy/site -- wget -qO- 127.0.0.1:8080/banner.html         # файл из ConfigMap
kubectl get secret site-secret -o jsonpath='{.data.API_TOKEN}' | base64 -d   # demo-token-123 — вот и вся «защита»
kubectl get pod -l app=site -o jsonpath='{.items[0].status.qosClass}'    # Burstable
```

Внутри пода используйте `127.0.0.1`, а не `localhost`: wget в образе сначала пробует IPv6 `::1`, а nginx слушает только IPv4, и вы получите `Connection refused`. Мы наткнулись на это при проверке урока.

2. **Обновление конфига.** Поменяйте `SITE_ENV` на `stage` и примените. Переменные окружения в запущенных подах не изменятся: `kubectl rollout restart deployment/site`. Файл, смонтированный целиком (без `subPath`), kubelet обновит сам через минуту-другую; с `subPath` — тоже только после рестарта.
3. **Сломайте readiness.** Поставьте у `readinessProbe` `path: /nope` и примените. Новый под будет `Running`, но `0/1 READY`, а `kubectl describe pod` покажет `Readiness probe failed: HTTP probe failed with statuscode: 404`. Старые поды продолжат обслуживать трафик — выкат просто встанет. Верните `/healthz`.
4. **Секреты правильно.** В Git кладут не Secret, а его зашифрованную версию (Sealed Secrets, SOPS) или ссылку на внешнее хранилище (External Secrets Operator + HashiCorp Vault или Lockbox). В самом кластере включают шифрование etcd и RBAC, чтобы Secret читали только нужные сервисные аккаунты. Подробнее — в M12.

!!! warning "Частые ошибки"
    - **Liveness = readiness с тем же порогом.** При временной перегрузке kubelet начнёт перезапускать все поды, и станет только хуже. Liveness — мягче и проверяет «процесс жив», а не «база доступна».
    - **Нет startupProbe у медленного приложения.** Liveness убивает контейнер раньше, чем тот успел стартовать — вечный CrashLoopBackOff.
    - **Лимит памяти впритык.** `OOMKilled`, Exit Code 137 в `describe pod`. Смотрите реальное потребление (`kubectl top pod` с metrics-server) и ставьте запас.
    - **Secret в Git «потому что base64».** base64 — это кодировка, раскодирует любой.

## Квиз

<div class="dp-quiz" data-quiz="m10-04"></div>

## На собеседовании

??? question "Для чего нужны startup, readiness и liveness пробы? Чем отличаются?"
    **Хороший ответ.** startup — для медленного старта: пока она не прошла, readiness и liveness не запускаются. readiness — готов ли под принимать трафик: при провале под исключается из EndpointSlice сервиса, но не перезапускается; это защищает пользователей во время старта, прогрева и перегрузки. liveness — живо ли приложение: при провале kubelet перезапускает контейнер; ловит дедлоки. Проверки бывают httpGet, tcpSocket, exec и grpc.

??? question "Как регулировать ресурсы в поде? Как сделать, чтобы поды не уходили в Evicted?"
    **Хороший ответ.** `resources.requests` и `limits` для CPU и памяти у каждого контейнера; на уровне неймспейса — LimitRange (значения по умолчанию) и ResourceQuota (общий потолок). Evicted случается, когда на узле кончается память или диск: kubelet выселяет сначала BestEffort, затем Burstable, превысившие requests. Защита: requests = limits (класс Guaranteed) для важных подов, реалистичные requests, PriorityClass для критичных сервисов, мониторинг узлов и PodDisruptionBudget для добровольных выселений.

??? question "Почему Secret небезопасен по умолчанию и как хранить секреты в Kubernetes?"
    **Хороший ответ.** Значения Secret хранятся в etcd в base64 — без шифрования, если не включено encryption at rest, и их видит любой, у кого есть права `get secrets` в неймспейсе, а также тот, кто может создать под с этим Secret. Защита: шифрование etcd через KMS-провайдер, строгий RBAC, отдельные сервисные аккаунты, секреты не в env, а в файлах; в Git — Sealed Secrets или SOPS; лучше — внешнее хранилище (HashiCorp Vault, облачный Secret Manager) и External Secrets Operator.

<div class="dp-done" data-id="m10-04"></div>

**Источники:** [ConfigMap](https://kubernetes.io/docs/concepts/configuration/configmap/), [Secret](https://kubernetes.io/docs/concepts/configuration/secret/), [Хорошие практики для Secret](https://kubernetes.io/docs/concepts/security/secrets-good-practices/), [Пробы](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/), [Ресурсы контейнеров](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/), [QoS-классы](https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/), [Выселение при нехватке ресурсов](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/).
