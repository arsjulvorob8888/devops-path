# 2. Поды, ReplicaSet и Deployment

<span class="dp-chip">⏱ 8 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: что такое Pod, Deployment и ReplicaSet, сколько контейнеров в поде</span>

## Термин

- **Pod** — наименьшая единица запуска: один или несколько контейнеров с общей сетью (один IP, общий `localhost`) и общими томами. Обычно один основной контейнер; вспомогательные (sidecar, init) — по необходимости.
- **pause-контейнер** — служебный контейнер, который держит сетевой namespace пода, пока основные контейнеры перезапускаются.
- **ReplicaSet** — следит, чтобы подов с нужными метками было ровно N.
- **Deployment** — управляет ReplicaSet-ами и выкатом: при смене образа создаёт новый ReplicaSet и постепенно переносит на него поды (**rolling update**), хранит историю для отката.
- **Метки (labels) и селекторы** — по меткам Deployment находит свои поды, Service — куда слать трафик. Опечатка в метке — самая частая причина «ничего не работает».

!!! example "Аналогия"
    Под — грузовик с водителем и экспедитором (контейнеры), у которых общая кабина и рация (сеть). ReplicaSet — диспетчер: «на линии должно быть 3 грузовика». Deployment — начальник автопарка: меняет старые грузовики на новые по одному, чтобы перевозки не останавливались.

## Зачем

Сами по себе поды не лечатся: удалили — пропал. В реальной работе вы почти всегда пишете Deployment, а он уже создаёт поды. Выкат без простоя и откат одной командой — главная причина, по которой компании переходят в Kubernetes.

## Схема

```mermaid
flowchart TB
  D["Deployment site<br/>replicas: 3, image 0.10.1"] --> RS2["ReplicaSet (новый)<br/>0 → 3"]
  D --> RS1["ReplicaSet (старый)<br/>3 → 0"]
  RS2 --> P4["pod"] & P5["pod"] & P6["pod"]
  RS1 -. "гасятся по одному после readiness новых" .-> P1["pod"]
```

## Практика (7 ч)

1. **Образ сайта в кластер.** kind не видит образы вашего Docker — их нужно загрузить:

```bash
cd ~/projects/DevOps-MyPath && docker build -t devops-path:0.10.0 .
kind load docker-image devops-path:0.10.0 --name devops-path
```

2. **Голый под** `pod.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: hello
  labels:
    app: hello
spec:
  containers:
    - name: site
      image: devops-path:0.10.0
      ports:
        - containerPort: 8080
```

```bash
kubectl apply -f pod.yaml && kubectl get pod hello -o wide
kubectl port-forward pod/hello 8080:8080     # в другом терминале: curl localhost:8080/healthz → ok
kubectl delete pod hello                     # и всё: никто его не вернёт
```

3. **Deployment** `deploy.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: site
  labels:
    app: site
spec:
  replicas: 3
  selector:
    matchLabels:
      app: site
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  template:
    metadata:
      labels:
        app: site
    spec:
      containers:
        - name: site
          image: devops-path:0.10.0
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
```

```bash
kubectl apply -f deploy.yaml && kubectl rollout status deployment/site
kubectl get deploy,rs,pods -l app=site
kubectl delete pod -l app=site --wait=false && kubectl get pods -l app=site   # ReplicaSet сразу создаёт новые
kubectl scale deployment site --replicas=5
```

4. **Выкат и откат.** Сделайте «новую версию» — тот же образ с другим тегом — и выкатите:

```bash
docker tag devops-path:0.10.0 devops-path:0.10.1 && kind load docker-image devops-path:0.10.1 --name devops-path
kubectl set image deployment/site site=devops-path:0.10.1
kubectl rollout status deployment/site      # новые поды поднимаются по одному
kubectl rollout history deployment/site     # ревизии 1 и 2
kubectl rollout undo deployment/site        # обратно на 0.10.0
```

5. **Сломанный выкат.** `kubectl set image deployment/site site=devops-path:9.9.9`. Новый под уходит в `ErrImagePull`, а `kubectl get deploy site` по-прежнему показывает `3/3`: благодаря `maxUnavailable: 0` старые поды не гасятся, пока новые не готовы. Мы проверили это на kind. Верните рабочую версию через `rollout undo`.
6. **Сыграйте в игру** ниже — команды kubectl и helm на весь модуль.

## Мини-игра

<div class="dp-game" data-game="cmd" data-set="k8s"></div>

!!! warning "Частые ошибки"
    - **Селектор не совпадает с метками шаблона.** API отклонит Deployment: `selector does not match template labels`. А `spec.selector` после создания менять нельзя — только пересоздать.
    - **Тег `latest`.** Непонятно, какая версия запущена, и откат ничего не откатит. Тег — номер версии или SHA коммита.
    - **`kubectl edit` в проде.** Правка руками расходится с YAML в Git и пропадёт при следующем `apply` или `helm upgrade`. Меняйте файл и применяйте его.
    - **`rollout undo` после `kubectl apply`.** kubectl предупредит: `Rolling back will not update the kubectl.kubernetes.io/last-applied-configuration annotation`. Следующий `apply` старого файла снова поставит сломанную версию — исправьте и YAML.

## Квиз

<div class="dp-quiz" data-quiz="m10-02"></div>

## На собеседовании

??? question "Что такое Pod? Сколько контейнеров в нём запускается? Зачем pause-контейнер?"
    **Хороший ответ.** Pod — минимальная единица планирования: один или несколько контейнеров, которые всегда на одном узле и делят сетевой namespace (IP, порты, `localhost`) и тома. Обычно один прикладной контейнер плюс, при необходимости, init-контейнеры и sidecar-ы (прокси, сборщик логов). pause-контейнер создаётся первым и держит namespaces пода, поэтому перезапуск прикладного контейнера не меняет IP пода. Разнести контейнеры одного пода по разным узлам нельзя — это будут разные поды.

??? question "Чем Deployment отличается от ReplicaSet?"
    **Хороший ответ.** ReplicaSet только поддерживает нужное число подов по селектору. Deployment управляет ReplicaSet-ами: при изменении шаблона создаёт новый ReplicaSet и по стратегии RollingUpdate (`maxSurge`, `maxUnavailable`) переносит на него поды, хранит старые ReplicaSet-ы для `rollout undo` (`revisionHistoryLimit`), умеет паузу и статус выката. Напрямую ReplicaSet почти не создают.

??? question "Под в CrashLoopBackOff — ваши действия?"
    **Хороший ответ.** Контейнер стартует и падает, kubelet перезапускает его с растущей задержкой. Смотрю `kubectl describe pod` (Last State, Exit Code, события), `kubectl logs <pod> --previous` — логи упавшего запуска. Exit code 137 — OOMKilled или убит liveness-пробой; 1 — ошибка приложения: конфиг, переменные, недоступная база. Проверяю команду запуска, ConfigMap и Secret, лимиты памяти, liveness-пробу. Если контейнер падает мгновенно, запускаю отладочную копию: `kubectl debug <pod> -it --copy-to=dbg --container=site -- sh`.

<div class="dp-done" data-id="m10-02"></div>

**Источники:** [Pods](https://kubernetes.io/docs/concepts/workloads/pods/), [Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/), [ReplicaSet](https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/), [Labels и селекторы](https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/), [kind: загрузка образов](https://kind.sigs.k8s.io/docs/user/quick-start/#loading-an-image-into-your-cluster), [Отладка подов](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/).
