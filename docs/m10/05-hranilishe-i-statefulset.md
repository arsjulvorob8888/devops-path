# 5. Хранилище, StatefulSet, Job, CronJob, DaemonSet

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: StatefulSet и Deployment, PV и PVC, DaemonSet</span>

## Термин

- **PersistentVolumeClaim (PVC)** — заявка «мне нужно 100 МиБ диска». **PersistentVolume (PV)** — сам диск. **StorageClass** — «фабрика» дисков: по заявке создаёт PV автоматически. В kind это `standard` с провайдером `rancher.io/local-path` (папка на узле), в облаке — сетевой диск.
- **StatefulSet** — как Deployment, но для приложений с состоянием: у подов постоянные имена (`db-0`, `db-1`), свой диск у каждого (`volumeClaimTemplates`), запуск и остановка по порядку, DNS-имя `db-0.db` через headless Service.
- **Job** — запустить под до успешного завершения (миграция базы, отчёт). **CronJob** — Job по расписанию в формате cron.
- **DaemonSet** — по одному поду на каждом узле: агенты логов и метрик, сетевые плагины.

!!! example "Аналогия"
    Deployment — официанты: любые взаимозаменяемы. StatefulSet — повара со своим постоянным местом и личным ящиком с ножами. Job — разовая уборка после банкета, CronJob — уборка каждую ночь, DaemonSet — охранник на каждом этаже.

## Зачем

Под можно убить в любой момент, и всё, что он записал в свою файловую систему, пропадёт. Базам данных, очередям и кешам нужен диск, который переживает под, и стабильное имя. Регулярные задачи и агенты на узлах тоже нужны любой команде — их проще держать в том же кластере.

## Схема

```mermaid
flowchart LR
  P["Pod writer"] -- "claimName: data" --> PVC["PVC data 100Mi"]
  PVC -- "StorageClass standard" --> PV["PV (папка на узле)"]
  STS["StatefulSet db"] --> D0["db-0 → PVC data-db-0"]
  STS --> D1["db-1 → PVC data-db-1"]
  HS["headless Service db"] -. "DNS db-0.db" .-> D0
```

## Практика (5 ч)

Каждый пункт проверен на kind из урока 1. Сделайте отдельный неймспейс, чтобы потом удалить всё одной командой: `kubectl create namespace l5 && kubectl config set-context --current --namespace=l5`.

1. **PVC и под.** `pvc.yaml`:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data
spec:
  accessModes: ["ReadWriteOnce"]
  resources:
    requests:
      storage: 100Mi
---
apiVersion: v1
kind: Pod
metadata:
  name: writer
spec:
  containers:
    - name: app
      image: devops-path:0.10.0
      command: ["sh", "-c", "date >> /data/log.txt; cat /data/log.txt; sleep 3600"]
      volumeMounts:
        - name: data
          mountPath: /data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: data
```

```bash
kubectl get storageclass            # standard (default)  rancher.io/local-path  WaitForFirstConsumer
kubectl apply -f pvc.yaml
kubectl get pvc                     # data  Bound  100Mi
kubectl delete pod writer && kubectl apply -f pvc.yaml
kubectl logs writer                 # две строки с датой: файл пережил под
```

`WaitForFirstConsumer` значит: диск создаётся только когда появляется под, на том узле, где под запланирован. До этого PVC в статусе `Pending` — это нормально. Время в логе в UTC: в контейнере нет вашего часового пояса.

2. **StatefulSet.** `sts.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: db
spec:
  clusterIP: None
  selector:
    app: db
  ports:
    - port: 8080
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: db
spec:
  serviceName: db
  replicas: 2
  selector:
    matchLabels:
      app: db
  template:
    metadata:
      labels:
        app: db
    spec:
      containers:
        - name: db
          image: devops-path:0.10.0
          command: ["sh", "-c", "hostname > /data/id; sleep 3600"]
          volumeMounts:
            - name: data
              mountPath: /data
  volumeClaimTemplates:
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        resources:
          requests:
            storage: 50Mi
```

```bash
kubectl apply -f sts.yaml && kubectl rollout status statefulset/db
kubectl get pvc                     # data-db-0, data-db-1 — по диску на под
kubectl exec db-1 -- cat /data/id   # db-1
kubectl exec writer -- getent hosts db-0.db   # адрес конкретного пода
kubectl delete pod db-0             # вернётся под тем же именем и с тем же диском
```

`clusterIP: None` делает Service «безголовым» (headless): у него нет общего адреса, DNS отдаёт адреса подов. Удаление StatefulSet не удаляет его PVC — данные берегут; удаляйте их вручную.

3. **Job и CronJob.** `jobs.yaml`:

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: hello
spec:
  backoffLimit: 2
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: hello
          image: devops-path:0.10.0
          command: ["sh", "-c", "echo готово: $(date +%T)"]
---
apiVersion: batch/v1
kind: CronJob
metadata:
  name: tick
spec:
  schedule: "*/1 * * * *"
  successfulJobsHistoryLimit: 2
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: tick
              image: devops-path:0.10.0
              command: ["sh", "-c", "echo tick $(date +%T)"]
```

```bash
kubectl apply -f jobs.yaml
kubectl wait --for=condition=complete job/hello && kubectl logs job/hello
kubectl get cronjob,jobs            # через минуту появится job tick-<число>
```

`restartPolicy: Never` или `OnFailure` у Job обязателен. `backoffLimit` — сколько раз повторить при ошибке.

4. **DaemonSet.** `ds.yaml`:

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: node-agent
spec:
  selector:
    matchLabels:
      app: node-agent
  template:
    metadata:
      labels:
        app: node-agent
    spec:
      containers:
        - name: agent
          image: devops-path:0.10.0
          command: ["sh", "-c", "echo агент на $NODE; sleep 3600"]
          env:
            - name: NODE
              valueFrom:
                fieldRef:
                  fieldPath: spec.nodeName
```

```bash
kubectl apply -f ds.yaml && kubectl get pods -l app=node-agent -o wide
```

Под будет **один**, на `devops-path-worker`. На control-plane он не попадёт: на этом узле стоит taint `node-role.kubernetes.io/control-plane:NoSchedule`. Чтобы агент работал и там, добавьте в шаблон `tolerations` с этим ключом.

5. Уберите за собой: `kubectl delete namespace l5 && kubectl config set-context --current --namespace=devops-path`.

!!! warning "Частые ошибки"
    - **База в Deployment с одним PVC и 2 репликами.** `ReadWriteOnce` — диск монтируется только на одном узле, второй под зависнет в `ContainerCreating`. Для баз — StatefulSet, а в проде чаще управляемая БД или оператор (CloudNativePG).
    - **Ждать, что `kubectl delete statefulset` удалит данные.** PVC остаются, место в облаке тоже оплачивается.
    - **CronJob без `concurrencyPolicy`.** Долгая задача накладывается на следующую. `Forbid` запрещает параллельный запуск.
    - **«DaemonSet не запускается на всех узлах».** Проверьте taints узлов: `kubectl describe node | grep Taints`.

## Квиз

<div class="dp-quiz" data-quiz="m10-05"></div>

## На собеседовании

??? question "Чем StatefulSet отличается от Deployment?"
    **Хороший ответ.** Поды Deployment взаимозаменяемы: случайные имена, общий PVC (если есть), запуск в любом порядке. У StatefulSet — стабильные имена с номером (`db-0`), у каждого пода свой PVC из `volumeClaimTemplates`, который остаётся с ним после перезапуска, упорядоченный запуск и обновление, стабильное DNS-имя через headless Service. Нужен для баз, брокеров, кластеров с лидером.

??? question "Что такое PV, PVC и StorageClass?"
    **Хороший ответ.** PV — ресурс кластера, конкретный том (диск в облаке, NFS, локальная папка). PVC — запрос пользователя на объём и режим доступа (RWO, ROX, RWX), его привязывают к подходящему PV. StorageClass описывает, как создавать PV динамически (провайдер, тип диска, reclaimPolicy Delete или Retain, volumeBindingMode). Обычно разработчик пишет только PVC, а PV создаётся сам.

??? question "Что такое DaemonSet и где его используют?"
    **Хороший ответ.** Контроллер, который держит ровно один под на каждом подходящем узле, при добавлении узла создаёт под и на нём. Применяется для агентов: сбор логов (Fluent Bit, Vector), метрик (node-exporter), сетевые плагины CNI, kube-proxy, CSI-драйверы. Ограничить узлы можно через nodeSelector или affinity, попасть на узлы с taint — через tolerations.

<div class="dp-done" data-id="m10-05"></div>

**Источники:** [Persistent Volumes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/), [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/), [StatefulSet](https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/), [Job](https://kubernetes.io/docs/concepts/workloads/controllers/job/), [CronJob](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/), [DaemonSet](https://kubernetes.io/docs/concepts/workloads/controllers/daemonset/), [local-path-provisioner](https://github.com/rancher/local-path-provisioner).
