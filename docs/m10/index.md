# ☸️ M10 · Kubernetes и Helm

<span class="dp-chip">⏱ 60 ч</span> <span class="dp-chip">📅 недели 18–21</span> <span class="dp-chip">💸 0 ₽ (кластер kind на своём компьютере)</span> <span class="dp-chip">🎤 Kubernetes: вопросы с ответами в каждом уроке</span>

Kubernetes упоминается в 79 % вакансий нашей выборки hh.ru — почти так же часто, как Docker. В M6 вы упаковали сайт в контейнер, в M8 и M9 научились создавать и настраивать серверы. Теперь контейнеры будет запускать, перезапускать и обновлять кластер. Весь модуль проходится на kind — Kubernetes в Docker-контейнерах на вашем компьютере, без облака и без оплаты.

| Урок | Время | Практика | Игра |
|---|---|---|---|
| [1. Зачем Kubernetes и кластер kind](01-zachem-kubernetes.md) | 6 ч | архитектура, kind из двух узлов, kubectl | — |
| [2. Pod, ReplicaSet, Deployment](02-pody-i-deployment.md) | 8 ч | свой образ в kind, rolling update, откат | ☸️ Угадай команду kubectl и helm |
| [3. Service, Ingress, Gateway API](03-service-ingress-gateway.md) | 8 ч | ClusterIP, NodePort, LoadBalancer, HTTPRoute | — |
| [4. ConfigMap, Secret, пробы, ресурсы](04-konfig-sekrety-proby.md) | 6 ч | конфиг в env и файлах, сломанная readiness | — |
| [5. Хранилище и StatefulSet](05-hranilishe-i-statefulset.md) | 6 ч | PVC, StatefulSet, Job, CronJob, DaemonSet | — |
| [6. Helm](06-helm.md) | 8 ч | template, install, upgrade, history, rollback | — |
| [7. Лаба: Helm-чарт сайта](07-laba-helm-chart-saita.md) | 8 ч | securityContext, PDB, джоб k8s в CI | +50 XP |
| [8. Отладка и RBAC](08-otladka-i-praktiki.md) | 5 ч | Pending, CrashLoopBackOff, debug, can-i | — |
| [9. Квест «магазин не открывается»](09-kvest-incident.md) | 5 ч | образ, проба, selector | +100 XP |

```mermaid
flowchart LR
  A["кластер kind"] --> B["Pod и Deployment"] --> C["Service, Ingress, Gateway"] --> D["конфиг, пробы"] --> E["хранилище"] --> F["Helm"] --> G["лаба + CI"] --> H["отладка"] --> I((Квест))
```

!!! success "Веха портфолио-проекта"
    Helm-чарт сайта в kind/k3s: `charts/devops-path` с пробами, securityContext, PDB, Ingress и HTTPRoute, `helm test` и джоб `k8s` в CI, который поднимает kind и проверяет сайт по HTTP. Подробно — в [уроке 9](09-kvest-incident.md#-веха-проекта-m10).

!!! warning "Ingress NGINX больше не поддерживается"
    С марта 2026 года проект Ingress NGINX закрыт, обновлений безопасности нет. В курсе Ingress показан как старый, но ещё распространённый API, а основной путь — Gateway API ([урок 3](03-service-ingress-gateway.md)).

## 🎮 Потренируйся

Отмечайте пройденные тренажёры и получайте XP. Полный список — в разделе [«Тренажёры»](../trainers.md).

<div class="dp-train" data-module="m10"></div>

## Чек-лист модуля

- [ ] Сданы 9 квизов (каждый от 70 %)
- [ ] Выиграна игра «Угадай команду kubectl и helm»
- [ ] Кластер kind из двух узлов, `kubectl get nodes` — оба Ready
- [ ] Сайт открывается через Ingress и через Gateway API
- [ ] Чарт проходит `helm lint` и `helm test`, откат через `helm rollback` проверен
- [ ] Джоб `k8s` в CI зелёный
- [ ] Квест решён, постмортем записан
