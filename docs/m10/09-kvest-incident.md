# 9. Квест-инцидент «Магазин не открывается после выката»

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">🚨 квест · +100 XP</span> <span class="dp-chip">💸 0 ₽, нужен только kind</span>

!!! danger "Пятница, 19:10. Сообщение дежурного"
    «Выкатили новый манифест магазина — поды не поднимаются, а те, что поднимались на стенде, не получали трафик. Сервис отвечает таймаутом. Нужно вернуть магазин до конца смены.» Задачи: оба пода `shop` готовы, за Service `shop` стоят адреса подов, `http://shop/healthz` изнутри кластера отвечает `ok`.

## Подготовка (5 мин)

Нужен кластер kind из [урока 1](01-zachem-kubernetes.md) с загруженным образом `devops-path:0.10.0` ([урок 2](02-pody-i-deployment.md)). Скрипт создаёт `~/quest-m10/shop.yaml` и применяет его в неймспейс `quest-m10`.

```bash
# Квест M10: создаёт ~/quest-m10 и «сломанный» магазин в неймспейсе quest-m10
set -e
kubectl delete namespace quest-m10 --ignore-not-found --wait   # чистый старт при повторе
Q=~/quest-m10; rm -rf "$Q"; mkdir -p "$Q"; cd "$Q"
cat > shop.yaml <<'YML'
apiVersion: v1
kind: Namespace
metadata:
  name: quest-m10
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
  namespace: quest-m10
spec:
  replicas: 2
  selector:
    matchLabels:
      app: shop
  template:
    metadata:
      labels:
        app: shop
    spec:
      containers:
        - name: web
          image: devops-path:0.1.0
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 80
            periodSeconds: 3
          securityContext:
            runAsUser: 100
            runAsNonRoot: true
            allowPrivilegeEscalation: false
---
apiVersion: v1
kind: Service
metadata:
  name: shop
  namespace: quest-m10
spec:
  selector:
    app: shop-web
  ports:
    - port: 80
      targetPort: 8080
YML
cat > .quest-check <<'CHK'
#!/usr/bin/env bash
ns=quest-m10; ok=1
kubectl -n $ns rollout status deploy/shop --timeout=60s >/dev/null 2>&1
ready=$(kubectl -n $ns get deploy shop -o jsonpath='{.status.readyReplicas}' 2>/dev/null)
if [ "${ready:-0}" -ge 2 ]; then echo "✅ Deployment shop: готово $ready из 2"
else echo "❌ Deployment shop: готово ${ready:-0} из 2 — смотрите kubectl -n $ns get pods и describe"; ok=0; fi
eps=$(kubectl -n $ns get endpointslices -l kubernetes.io/service-name=shop -o jsonpath='{range .items[*].endpoints[*]}{.addresses[0]}{" "}{end}' 2>/dev/null | wc -w)
if [ "$eps" -ge 2 ]; then echo "✅ У Service shop $eps адреса подов"
else echo "❌ У Service shop нет готовых подов за ним (адресов: $eps)"; ok=0; fi
if [ "$ok" = 1 ] && kubectl -n $ns exec deploy/shop -- wget -qO- -T 3 http://shop/healthz 2>/dev/null | grep -q ok; then echo "✅ http://shop/healthz отвечает ok изнутри кластера"
else echo "❌ http://shop/healthz изнутри кластера не отвечает"; ok=0; fi
[ $ok = 1 ] && echo "🎉 Магазин снова работает. Квест пройден!" || echo "Ещё не всё 🙂"
CHK
chmod +x .quest-check
kubectl apply -f shop.yaml
echo "Готово: kubectl -n quest-m10 get pods,svc,endpointslices"
```

```bash
cd ~/quest-m10
kubectl -n quest-m10 get pods,svc,endpointslices
~/quest-m10/.quest-check
```

Чините файл `shop.yaml` и применяйте его заново: `kubectl apply -f shop.yaml`. Ошибок три, и каждая видна своей командой из [урока 8](08-otladka-i-praktiki.md).

## Подсказки

??? tip "Подсказка 1: почему поды не стартуют"
    `kubectl -n quest-m10 describe pod <имя> | grep Failed`. Какие теги образа загружены в kind? `docker exec devops-path-control-plane crictl images | grep devops-path`.

??? tip "Подсказка 2: поды Running, но 0/1 READY"
    `kubectl -n quest-m10 describe pod <имя> | grep Readiness`. На каком порту слушает nginx в образе и какой порт спрашивает проба?

??? tip "Подсказка 3: у Service нет адресов"
    `kubectl -n quest-m10 get endpointslices` пуст? Сравните `spec.selector` сервиса с `metadata.labels` подов: `kubectl -n quest-m10 get pods --show-labels`.

??? success "Разбор (откройте после попытки)"
    В `shop.yaml` три правки:

    ```yaml
              image: devops-path:0.10.0       # было 0.1.0 — такого образа нет ни в kind, ни в Docker Hub
    ...
              readinessProbe:
                httpGet:
                  path: /healthz
                  port: 8080                  # было 80 — nginx в образе слушает 8080
    ...
      selector:
        app: shop                             # было shop-web — ни один под не подходил
    ```

    ```bash
    kubectl apply -f shop.yaml
    ~/quest-m10/.quest-check     # 🎉 Магазин снова работает. Квест пройден!
    ```

    Почему так. Неверный тег — `ErrImagePull` и `ImagePullBackOff`: kubelet не нашёл образ на узле и пошёл в `docker.io/library/devops-path`. Неверный порт пробы — под `Running`, но `0/1 READY`, и Service его не использует: readiness защищает пользователей, но выкат «зависает». Неверный selector — Service создан, но EndpointSlice пуст, и запросы уходят в никуда; Kubernetes не считает это ошибкой. Профилактика: чарт вместо ручных манифестов (метки и порты из одного места в `_helpers.tpl` и values), `helm lint` и kind в CI (урок 7), `helm upgrade --rollback-on-failure`, мониторинг готовых реплик и пустых EndpointSlice (M11).

<div class="dp-done" data-id="m10-quest" data-xp="100" data-label="Квест «магазин не открывается» пройден"></div>

## 🏁 Веха проекта M10

!!! success "Helm-чарт сайта в kind или k3s"
    1. Каталог `charts/devops-path/` по образцу [курса](https://github.com/arsjulvorob8888/devops-path/tree/main/charts/devops-path): Deployment с пробами и `maxUnavailable: 0`, Service, Ingress и HTTPRoute по флагам, PDB, securityContext профиля restricted, `helm test`.
    2. `k8s/kind.yaml` для кластера из двух узлов и `k8s/gateway.yaml` для Gateway API.
    3. Джоб `k8s` в CI: kind, `helm upgrade --install --wait`, `helm test`, curl через Ingress и через Gateway.
    4. README: «Запуск в Kubernetes» — три команды. В CHANGELOG — запись и тег `v0.10.0`.
    5. По желанию: тот же чарт на k3s на ВМ из M8 — `curl -sfL https://get.k3s.io | sh -`, дальше `helm upgrade --install` с `KUBECONFIG=/etc/rancher/k3s/k3s.yaml`. Не забудьте удалить ВМ после проверки.

<div class="dp-done" data-id="m10-milestone" data-xp="100" data-label="Веха M10: Helm-чарт сайта в kind/k3s"></div>

## Постмортем (15 мин)

`notes/postmortem-m10.md`: какая из трёх ошибок была бы самой дорогой в проде и почему, по какой метрике дежурный узнал бы о каждой раньше пользователей, что в чарте и CI не даст повторить их.

## Уборка

```bash
kubectl delete namespace quest-m10 && rm -rf ~/quest-m10
kind delete cluster --name devops-path     # когда кластер больше не нужен
```

Если запускали `cloud-provider-kind`, остановите его (`Ctrl+C` в его терминале) — он создавал контейнеры балансировщиков; `kind delete cluster` их не удаляет, проверьте `docker ps`.

## Итоговый квиз модуля

<div class="dp-quiz" data-quiz="m10-09"></div>

## На собеседовании

??? question "Сервис в Kubernetes не отвечает. Как будете искать причину?"
    **Хороший ответ.** Снизу вверх. Поды: `kubectl get pods` — Running и READY? Если нет — `describe` и `logs`. Service: `kubectl get endpointslices -l kubernetes.io/service-name=<svc>` — есть ли адреса; если пусто, сравнить selector с метками подов и проверить readiness. Порты: `port` → `targetPort` совпадает с портом контейнера? Изнутри кластера: `kubectl exec` или debug-под, `wget http://<svc>.<ns>/` — DNS и ответ. Затем Ingress или Gateway: класс, правила, статус адреса, логи контроллера. И NetworkPolicy, если они есть.

??? question "Чем отличаются Deployment, StatefulSet и DaemonSet?"
    **Хороший ответ.** Deployment — взаимозаменяемые stateless-поды, rolling update, откат через ReplicaSet. StatefulSet — поды с постоянными именами и собственными томами, упорядоченный старт и обновление, для баз и кластеров. DaemonSet — один под на каждом (подходящем) узле, для агентов логов, метрик и сети. Отдельно Job и CronJob — задачи до завершения и по расписанию.

??? question "Что происходит, когда вы выполняете kubectl apply -f deployment.yaml?"
    **Хороший ответ.** kubectl отправляет объект в kube-apiserver (аутентификация, авторизация RBAC, admission-контроллеры, валидация), тот сохраняет его в etcd. Deployment-контроллер в controller-manager создаёт или обновляет ReplicaSet, тот — объекты Pod. Scheduler выбирает узел по ресурсам, affinity и taints и записывает `nodeName`. kubelet на узле через container runtime скачивает образ и запускает контейнеры, монтирует тома, запускает пробы. Когда readiness проходит, под попадает в EndpointSlice сервиса, и kube-proxy настраивает правила на узлах.

<div class="dp-done" data-id="m10-09"></div>

**Источники:** [Отладка сервисов](https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/), [EndpointSlice](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/), [Образы и ImagePullBackOff](https://kubernetes.io/docs/concepts/containers/images/), [Пробы](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/), [k3s Quick Start](https://docs.k3s.io/quick-start), [Компоненты Kubernetes](https://kubernetes.io/docs/concepts/overview/components/).
