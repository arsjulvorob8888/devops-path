# 1. Зачем Kubernetes и первый кластер

<span class="dp-chip">⏱ 6 ч</span> <span class="dp-chip">💸 0 ₽ (kind в Docker из M6)</span> <span class="dp-chip">🎤 вопросы: из чего состоит кластер, что на master и worker</span>

## Термин

- **Kubernetes (k8s)** — система, которая держит контейнеры в заданном состоянии на группе машин: запускает, перезапускает упавшие, раскидывает по узлам, обновляет без простоя.
- **Кластер** — **control plane** (мозг) и **worker-узлы** (руки). Control plane: `kube-apiserver` (единственная дверь, все ходят через него), `etcd` (база состояния), `kube-scheduler` (решает, на какой узел поставить под), `kube-controller-manager` (контроллеры, которые доводят реальность до желаемого).
- **На каждом узле:** `kubelet` (запускает поды через containerd), `kube-proxy` (правила для Service), сетевой плагин CNI.
- **Объект и манифест** — вы описываете в YAML *желаемое состояние* (`spec`), а контроллеры приводят к нему кластер и пишут *текущее* в `status`. Это декларативный подход, как Terraform в M8.
- **kind** (Kubernetes in Docker) — кластер, где каждый узел — Docker-контейнер. Бесплатно, локально, за минуту.
- **Namespace** — папка для объектов внутри кластера: `kube-system`, `default`, свой `devops-path`.

!!! example "Аналогия"
    Docker из M6 — вы сами стоите у плиты и готовите. Kubernetes — шеф ресторана: вы отдаёте заказ «три порции борща всегда горячие» (манифест), а шеф (control plane) распределяет повара (узлы), заменяет заболевшего и следит, чтобы порций было ровно три.

## Зачем

Kubernetes упоминается в 79 % вакансий нашей выборки hh.ru — это четвёртое место после CI/CD, Linux и Docker. В нашем банке собеседований 59 вопросов по Kubernetes, больше только по Linux.

## Схема

```mermaid
flowchart LR
  U["kubectl"] --> API["kube-apiserver"]
  subgraph CP["control plane"]
    API <--> E[("etcd")]
    S["scheduler"] --> API
    CM["controller-manager"] --> API
  end
  subgraph W1["worker"]
    K1["kubelet"] --> P1["поды"]
    KP1["kube-proxy"]
  end
  API <--> K1
```

## Практика (5 ч)

1. **Поставьте инструменты** в WSL2 (версии на 01.12.2026):

```bash
curl -fsSLo kind https://kind.sigs.k8s.io/dl/v0.33.0/kind-linux-amd64
curl -fsSLo kubectl https://dl.k8s.io/release/v1.37.3/bin/linux/amd64/kubectl
curl -fsSL https://get.helm.sh/helm-v4.3.2-linux-amd64.tar.gz | tar -xz --strip-components=1 linux-amd64/helm
sudo install -m 755 kind kubectl helm /usr/local/bin/ && rm kind kubectl helm
kind version && kubectl version --client && helm version --short
```

Контрольные суммы опубликованы рядом с файлами (`.sha256sum`, `.sha256`), CI курса сверяет их перед запуском.

2. **Кластер из двух узлов.** Файл `k8s/kind.yaml` есть в [репозитории курса](https://github.com/arsjulvorob8888/devops-path/blob/main/k8s/kind.yaml):

```yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
name: devops-path
nodes:
  - role: control-plane
  - role: worker
```

```bash
kind create cluster --config k8s/kind.yaml     # ~1 минута
kubectl get nodes                              # devops-path-control-plane, devops-path-worker — Ready
docker ps --format '{{.Names}}'                # узлы — это контейнеры
```

3. **Что внутри.** `kubectl get pods -n kube-system` покажет те самые компоненты: `etcd-…`, `kube-apiserver-…`, `kube-scheduler-…`, `kube-controller-manager-…`, `kube-proxy-…` на каждом узле, `coredns-…` (DNS кластера) и `kindnet-…` (сеть, CNI в kind).
4. **Первые команды kubectl:**

```bash
kubectl cluster-info
kubectl api-resources | head -20          # какие объекты знает кластер
kubectl explain deployment.spec.replicas  # справка по полям прямо из API
kubectl create namespace devops-path
kubectl config set-context --current --namespace=devops-path
kubectl run hello --image=devops-path:0.10.0 --restart=Never --dry-run=client -o yaml   # готовый YAML без создания
```

`--dry-run=client -o yaml` — лучший способ получить заготовку манифеста, не вспоминая все поля.

5. **Уборка, если нужно:** `kind delete cluster --name devops-path`. Кластер понадобится во всём модуле, так что лучше оставить.

!!! warning "Частые ошибки"
    - **`The connection to the server localhost:8080 was refused`.** У kubectl нет конфига: кластер не создан или `KUBECONFIG` указывает не туда. `kind get clusters`, `kubectl config get-contexts`.
    - **Объекты «пропали».** Вы в другом неймспейсе. `kubectl get pods -A` показывает все.
    - **Путают kind и продакшен.** kind — для учёбы и CI. В облаке берут управляемый кластер (Managed Kubernetes в Cloud.ru, Yandex Cloud) — control plane там обслуживает провайдер.

## Квиз

<div class="dp-quiz" data-quiz="m10-01"></div>

## На собеседовании

??? question "Из чего состоит кластер Kubernetes? Что находится на master и worker?"
    **Хороший ответ.** Control plane (master): `kube-apiserver` — REST API, через который ходят все, включая сами компоненты; `etcd` — распределённое хранилище состояния; `kube-scheduler` — выбирает узел для пода; `kube-controller-manager` — контроллеры Deployment, ReplicaSet, Node и другие, которые доводят текущее состояние до желаемого; в облаке ещё `cloud-controller-manager`. Worker: `kubelet` — получает поды от API и запускает их через container runtime (containerd); `kube-proxy` — правила iptables/nftables/IPVS для Service; CNI-плагин для сети подов.

??? question "Что произойдёт с подами, если отвалится etcd? Как защититься от потери etcd?"
    **Хороший ответ.** Уже запущенные поды продолжат работать: kubelet и контейнеры от etcd напрямую не зависят. Но API перестанет принимать изменения: нельзя задеплоить, масштабировать, упавший под не пересоздастся контроллером. Защита: etcd в кластере из 3 или 5 узлов (кворум), регулярные снапшоты `etcdctl snapshot save` во внешнее хранилище и проверенное восстановление. В управляемом Kubernetes это делает провайдер.

??? question "Что происходит при kubectl apply?"
    **Хороший ответ.** kubectl читает манифест, валидирует и отправляет в kube-apiserver. Тот проводит аутентификацию, авторизацию (RBAC), admission-контроллеры, затем сохраняет объект в etcd. Дальше подхватывают контроллеры: для Deployment создаётся ReplicaSet, он создаёт поды, scheduler назначает им узлы, kubelet на узле скачивает образ и запускает контейнеры. `apply` декларативный: kubectl сравнивает с прошлым применённым состоянием и шлёт только разницу.

<div class="dp-done" data-id="m10-01"></div>

**Источники:** [Компоненты Kubernetes](https://kubernetes.io/docs/concepts/overview/components/), [kind: Quick Start](https://kind.sigs.k8s.io/docs/user/quick-start/), [Установка kubectl](https://kubernetes.io/docs/tasks/tools/install-kubectl-linux/), [Установка Helm](https://helm.sh/docs/intro/install/), [Декларативное управление](https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/), [Бэкап etcd](https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/).
