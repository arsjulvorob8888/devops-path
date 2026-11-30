# 8. Отладка и практики: describe, logs, events, debug, RBAC

<span class="dp-chip">⏱ 5 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: под в Pending, CrashLoopBackOff, RBAC</span>

## Термин

- **Pending** — под принят, но не запланирован на узел: не хватает ресурсов, мешает taint, не привязан PVC.
- **CrashLoopBackOff** — контейнер стартует и падает, kubelet перезапускает его с растущей паузой (до 5 минут).
- **ImagePullBackOff / ErrImagePull** — образ не скачивается: опечатка в теге, нет доступа к реестру, нет секрета для приватного реестра.
- **Events** — журнал кластера: планировщик, kubelet и контроллеры пишут туда, что пошло не так. Хранятся около часа.
- **`kubectl debug`** — добавляет в работающий под временный (ephemeral) контейнер с нужными утилитами.
- **RBAC** — права: Role (что можно в неймспейсе) + RoleBinding (кому). ClusterRole и ClusterRoleBinding — то же на весь кластер. **ServiceAccount** — «учётка» для программ: CI, операторов, подов.

!!! example "Аналогия"
    Pending — гость стоит у входа, свободных столиков нет. CrashLoopBackOff — гость садится, сразу встаёт и уходит, и так по кругу. ImagePullBackOff — меню не доставили. Events — журнал администратора зала, `describe` — карточка гостя с выпиской из журнала.

## Зачем

На собеседовании почти всегда просят «разобрать сломанный под». В работе 90 % проблем решаются тремя командами: `kubectl get`, `kubectl describe`, `kubectl logs`. Порядок важен: статус → события → логи. А RBAC нужен, чтобы CI мог выкатывать, но не читал секреты соседей.

## Схема

```mermaid
flowchart TD
  S["kubectl get pods: STATUS"] --> P{"какой?"}
  P -- "Pending" --> D1["describe pod → Events: FailedScheduling"]
  P -- "ImagePullBackOff" --> D2["describe pod → Failed to pull image"]
  P -- "CrashLoopBackOff / Error" --> D3["logs --previous, describe → Exit Code"]
  P -- "Running, 0/1 READY" --> D4["describe → Readiness probe failed"]
  P -- "Running, но не работает" --> D5["exec / debug, endpoints Service"]
```

## Практика (4 ч)

```bash
kubectl create namespace l8 && kubectl config set-context --current --namespace=l8
```

### 1. Три сломанных пода

`broken.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: greedy
spec:
  containers:
    - name: app
      image: devops-path:0.10.0
      resources:
        requests:
          memory: 64Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: crashy
spec:
  containers:
    - name: app
      image: devops-path:0.10.0
      command: ["sh", "-c", "echo нет файла /etc/app.conf; exit 1"]
---
apiVersion: v1
kind: Pod
metadata:
  name: typo
spec:
  containers:
    - name: app
      image: devops-path:0.10.9
```

```bash
kubectl apply -f broken.yaml && sleep 25 && kubectl get pods
# crashy   0/1  Error              2   — потом CrashLoopBackOff
# greedy   0/1  Pending            0
# typo     0/1  ImagePullBackOff   0
```

**greedy (Pending).**

```bash
kubectl describe pod greedy | grep FailedScheduling
# 0/2 nodes are available: 1 Insufficient memory, 1 node(s) had untolerated taint(s).
```

Узел-воркер не вмещает 64 GiB, а на control-plane не пускает taint. Лечение — реалистичные `requests` или больше узлов.

**crashy (CrashLoopBackOff).**

```bash
kubectl logs crashy                 # нет файла /etc/app.conf
kubectl logs crashy --previous      # лог предыдущего запуска — когда текущий уже перезапущен
kubectl describe pod crashy | grep -A3 "Last State"
#   Last State: Terminated  Reason: Error  Exit Code: 1
```

Exit Code подсказывает причину: `1` — ошибка приложения, `137` — убит сигналом KILL (часто `OOMKilled`), `127` — команда не найдена.

**typo (ImagePullBackOff).**

```bash
kubectl describe pod typo | grep Failed
# Failed to pull image "devops-path:0.10.9": ... failed to resolve reference "docker.io/library/devops-path:0.10.9"
```

Тега `0.10.9` нет на узле, и kubelet пошёл в Docker Hub. Имя без реестра всегда означает `docker.io/library/…`.

**События всего неймспейса** по времени: `kubectl get events --sort-by=.lastTimestamp`.

### 2. kubectl debug

В минимальном образе может не быть нужных утилит, а у пода с `readOnlyRootFilesystem` нельзя ничего поставить. Ephemeral-контейнер подключается к процессам работающего пода:

```bash
kubectl run web --image=devops-path:0.10.0 --image-pull-policy=IfNotPresent
kubectl debug web -it --image=devops-path:0.10.0 --image-pull-policy=IfNotPresent \
  --target=web --profile=general -- sh -c 'ps; ls /proc/1/root/etc/nginx'
```

`--target` делит пространство процессов с контейнером `web`: `ps` показывает воркеры nginx, а файлы чужого контейнера видны через `/proc/1/root`. В обычной работе вместо нашего образа берут `busybox` или `nicolaka/netshoot`. Для узла: `kubectl debug node/<имя> -it --image=…`.

### 3. RBAC для CI

`rbac.yaml` — сервисный аккаунт, который может выкатывать Deployment и читать логи, но не секреты:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: ci-deployer
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: deployer
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch", "create", "update", "patch"]
  - apiGroups: [""]
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: ci-deployer
subjects:
  - kind: ServiceAccount
    name: ci-deployer
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: deployer
```

```bash
kubectl apply -f rbac.yaml
SA=system:serviceaccount:l8:ci-deployer
kubectl auth can-i patch deployments --as=$SA          # yes
kubectl auth can-i get secrets --as=$SA                # no
kubectl auth can-i delete deployments --as=$SA         # no
kubectl auth can-i patch deployments --as=$SA -n default   # no — Role действует только в l8
```

`kubectl auth can-i` — первый инструмент при ошибке `Forbidden`. Принцип наименьших привилегий: CI получает Role в своём неймспейсе, а не `cluster-admin`.

### 4. Привычки

- Отдельный неймспейс на приложение и среду, ResourceQuota и LimitRange на неймспейс.
- Метки `app.kubernetes.io/*` на всех объектах — по ним ищут, мониторят и чистят.
- Всё в Git, `kubectl apply` руками — только в учебном кластере.
- Не `latest`, а точный тег или digest.

Уберите: `kubectl delete namespace l8 && kubectl config set-context --current --namespace=devops-path`.

!!! warning "Частые ошибки"
    - **Сразу смотреть логи.** У пода в Pending или ImagePullBackOff логов нет — контейнер не стартовал. Сначала `describe`.
    - **Не смотреть `--previous`.** После перезапуска `kubectl logs` показывает новый запуск, а причина падения — в предыдущем.
    - **Опоздать к событиям.** Events живут около часа; для расследований их собирают в систему логов (M11).
    - **Давать CI `cluster-admin`.** Утечка токена из CI = захват кластера.

## Мини-игра

Тренируйте команды в игре «Угадай команду kubectl и helm» из [урока 2](02-pody-i-deployment.md#мини-игра).

## Квиз

<div class="dp-quiz" data-quiz="m10-08"></div>

## На собеседовании

??? question "Под висит в Pending. Ваши действия?"
    **Хороший ответ.** `kubectl describe pod` и смотреть Events: FailedScheduling объясняет причину — Insufficient cpu или memory (уменьшить requests, добавить узлы, проверить квоты), taints без tolerations, nodeSelector или affinity без подходящих узлов, PVC не привязан (нет StorageClass, диск в другой зоне). Проверить `kubectl get nodes` и `kubectl describe node` (Allocatable, Allocated resources), ResourceQuota неймспейса, работу кластер-автоскейлера.

??? question "Под в CrashLoopBackOff. Как найти причину?"
    **Хороший ответ.** `kubectl logs <pod> --previous` — лог упавшего запуска; `kubectl describe pod` — Last State, Exit Code и Reason (OOMKilled, Error), события. Частые причины: ошибка конфигурации или переменной окружения, нет доступа к базе, неправильная команда, нехватка памяти (137), слишком строгая livenessProbe или отсутствие startupProbe. Для разбора — запустить копию с другой командой (`kubectl debug --copy-to … -- sh`) или ephemeral-контейнер.

??? question "Как устроен RBAC в Kubernetes?"
    **Хороший ответ.** Субъекты: User, Group, ServiceAccount. Роли: Role (в неймспейсе) и ClusterRole (на кластер или как шаблон) — списки правил apiGroups, resources, verbs. Привязки: RoleBinding и ClusterRoleBinding связывают субъекты с ролями. Права только разрешающие, запретов нет. Проверка — `kubectl auth can-i … --as=…`. Принцип наименьших привилегий, отдельный ServiceAccount на приложение, `automountServiceAccountToken: false`, если API не нужен.

<div class="dp-done" data-id="m10-08"></div>

**Источники:** [Отладка подов](https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/), [Отладка работающего пода](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/), [Ephemeral containers](https://kubernetes.io/docs/concepts/workloads/pods/ephemeral-containers/), [Жизненный цикл пода](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/), [RBAC](https://kubernetes.io/docs/reference/access-authn-authz/rbac/), [kubectl auth can-i](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_auth/kubectl_auth_can-i/), [Taints и tolerations](https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/).
