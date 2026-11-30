# 3. Service, Ingress и Gateway API

<span class="dp-chip">⏱ 8 ч</span> <span class="dp-chip">💸 0 ₽</span> <span class="dp-chip">🎤 вопросы: как работает Service, kube-proxy, Ingress vs Gateway API, NodePort</span>

## Термин

- **Service** — постоянный адрес и DNS-имя для группы подов с нужными метками. Поды умирают и меняют IP, а `http://site` работает всегда.
- **Типы Service:** `ClusterIP` (адрес только внутри кластера, по умолчанию), `NodePort` (порт 30000–32767 на каждом узле), `LoadBalancer` (внешний IP от облака или, в kind, от cloud-provider-kind), `ExternalName` (DNS-псевдоним внешнего имени), headless (`clusterIP: None` — DNS отдаёт IP подов напрямую, для StatefulSet).
- **EndpointSlice** — список готовых (прошедших readiness) подов за Service. Пустой — значит, трафик идти некуда.
- **kube-proxy** — на каждом узле превращает Service в правила iptables, nftables или IPVS: пакет на ClusterIP подменяется на IP одного из подов.
- **Ingress** — правила HTTP-маршрутизации «домен и путь → Service». Сам по себе ничего не делает, нужен **Ingress-контроллер**.
- **Gateway API** — новый стандарт вместо Ingress: `GatewayClass` (какой контроллер), `Gateway` (точка входа, слушатели — зона админа), `HTTPRoute` (маршруты — зона команды приложения).

!!! danger "Ingress NGINX больше не поддерживается"
    Популярный контроллер Ingress NGINX (`kubernetes/ingress-nginx`) Kubernetes вывел из поддержки в марте 2026: нет ни релизов, ни исправлений уязвимостей. Старые инструкции «поставьте ingress-nginx» устарели. Для новых проектов — Gateway API или другой поддерживаемый контроллер; для переноса есть инструмент Ingress2Gateway.

!!! example "Аналогия"
    Service — номер колл-центра: звоните на один номер, а ответит свободный оператор (под). Ingress или Gateway — ресепшен бизнес-центра: «вам в бухгалтерию — 3 этаж, в поддержку — 5 этаж».

## Зачем

Без Service поды друг друга не найдут, без Ingress или Gateway сайт не увидит внешний мир. Вопросы про устройство Service и kube-proxy — классика собеседований.

## Схема

```mermaid
flowchart LR
  C["curl http://172.18.0.x/"] --> G["Gateway / Ingress<br/>cloud-provider-kind (Envoy)"]
  G --> R["HTTPRoute: / → site:80"]
  R --> S["Service site<br/>ClusterIP 10.96.x.x:80"]
  S -- "kube-proxy: DNAT" --> P1["pod :8080"]
  S --> P2["pod :8080"]
```

## Практика (7 ч)

Работаем с Deployment `site` из урока 2.

1. **ClusterIP** `svc.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: site
spec:
  selector:
    app: site
  ports:
    - name: http
      port: 80
      targetPort: 8080
```

```bash
kubectl apply -f svc.yaml
kubectl get endpointslices -l kubernetes.io/service-name=site    # IP подов на порту 8080
kubectl run curl --rm -i --restart=Never --image=devops-path:0.10.0 --command -- \
  sh -c 'wget -qO- http://site/healthz; nslookup site.devops-path.svc.cluster.local | tail -2'
```

Ответ `ok` и адрес из диапазона `10.96.x.x` — это ClusterIP. Полное имя сервиса — `<имя>.<неймспейс>.svc.cluster.local`, внутри неймспейса хватает `site`.

2. **NodePort:** `kubectl patch svc site -p '{"spec":{"type":"NodePort"}}'`, затем `kubectl get svc site` покажет `80:3xxxx/TCP`. Узнайте IP узла (`kubectl get nodes -o wide`) и выполните `curl http://<IP узла>:3xxxx/healthz`.
3. **LoadBalancer и Ingress в kind.** Облачного балансировщика в kind нет, его роль играет [cloud-provider-kind](https://github.com/kubernetes-sigs/cloud-provider-kind). Он же реализует Ingress и Gateway API. Запустите его в отдельном терминале и оставьте работать:

```bash
curl -fsSL https://github.com/kubernetes-sigs/cloud-provider-kind/releases/download/v0.12.0/cloud-provider-kind_0.12.0_linux_amd64.tar.gz \
  | tar -xz cloud-provider-kind && sudo install -m 755 cloud-provider-kind /usr/local/bin/
sudo cloud-provider-kind        # нужен доступ к docker.sock
```

```bash
kubectl patch svc site -p '{"spec":{"type":"LoadBalancer"}}'
kubectl get svc site            # EXTERNAL-IP 172.x.x.x через несколько секунд
kubectl get ingressclass,gatewayclass   # класс cloud-provider-kind
```

4. **Ingress:**

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: site
spec:
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: site
                port:
                  name: http
```

```bash
kubectl apply -f ingress.yaml
IP=$(kubectl get ingress site -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
curl -s http://$IP/healthz      # ok
```

5. **Gateway API** — тот же маршрут по-новому. Gateway описывает вход, HTTPRoute — куда вести:

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: web
spec:
  gatewayClassName: cloud-provider-kind
  listeners:
    - name: http
      protocol: HTTP
      port: 80
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: site
spec:
  parentRefs:
    - name: web
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: site
          port: 80
```

```bash
kubectl apply -f gateway.yaml
kubectl wait --for=condition=Programmed gateway/web --timeout=90s
curl -s http://$(kubectl get gateway web -o jsonpath='{.status.addresses[0].value}')/healthz   # ok
kubectl get httproute site -o jsonpath='{.status.parents[0].conditions[*].type}'          # Accepted ResolvedRefs
```

Мы проверили все шаги этого урока на kind v0.33 с cloud-provider-kind v0.12: ClusterIP, NodePort, LoadBalancer, Ingress и Gateway отвечают `ok`. Эти же проверки Ingress и Gateway выполняет джоб `k8s` в CI курса.

!!! warning "Частые ошибки"
    - **Пустой EndpointSlice.** Селектор Service не совпадает с метками подов или поды не прошли readiness. `kubectl get pods --show-labels` и `kubectl describe svc site`.
    - **`port` и `targetPort` перепутаны.** `port` — порт сервиса (80), `targetPort` — порт контейнера (8080). Именованный порт (`targetPort: http`) защищает от расхождений.
    - **Ingress без контроллера.** Объект создаётся, но `ADDRESS` пустой и никто не слушает. Проверьте `kubectl get ingressclass`.
    - **У Ingress нет адреса в kind.** Не запущен `cloud-provider-kind` — без него в kind нет ни LoadBalancer, ни Ingress.

## Квиз

<div class="dp-quiz" data-quiz="m10-03"></div>

## На собеседовании

??? question "Как работает Service под капотом? За что отвечает kube-proxy?"
    **Хороший ответ.** Service получает виртуальный ClusterIP, которого нет ни на одном интерфейсе. Контроллер EndpointSlice следит за подами по селектору и записывает IP готовых подов. kube-proxy на каждом узле смотрит на Service и EndpointSlice и программирует правила iptables, nftables или IPVS: пакет на ClusterIP:port подменяется (DNAT) на IP:targetPort случайного готового пода. CoreDNS выдаёт имя `site.ns.svc.cluster.local` → ClusterIP. Некоторые CNI, например Cilium на eBPF, заменяют kube-proxy полностью.

??? question "Ingress или Gateway API — в чём разница?"
    **Хороший ответ.** Ingress — простой API: хосты, пути и TLS в одном объекте, всё остальное — аннотации конкретного контроллера, поэтому переносимость слабая. Gateway API разделяет роли: GatewayClass выбирает реализацию, Gateway (зона инфраструктуры) описывает слушатели и TLS, HTTPRoute (зона команды приложения) — маршруты, плюс веса для канареек, заголовки, переписывание путей, TCP и gRPC в стандарте. Для новых проектов выбирают Gateway API, тем более что Ingress NGINX выведен из поддержки в марте 2026.

??? question "Что такое NodePort, Headless и ExternalName сервисы?"
    **Хороший ответ.** NodePort открывает один порт из диапазона 30000–32767 на всех узлах и ведёт его на Service — так работают LoadBalancer-ы облаков под капотом. Headless (`clusterIP: None`) не получает виртуальный IP: DNS возвращает адреса подов, а у подов StatefulSet появляются стабильные имена `db-0.db`. ExternalName — DNS-запись CNAME на внешнее имя, без проксирования: удобно звать внешнюю базу по внутреннему имени.

<div class="dp-done" data-id="m10-03"></div>

**Источники:** [Service](https://kubernetes.io/docs/concepts/services-networking/service/), [Ingress](https://kubernetes.io/docs/concepts/services-networking/ingress/), [Gateway API](https://gateway-api.sigs.k8s.io/), [kind: Ingress](https://kind.sigs.k8s.io/docs/user/ingress/), [Выход Ingress NGINX из поддержки](https://kubernetes.io/blog/2026/01/29/ingress-nginx-statement/), [Ingress2Gateway 1.0](https://kubernetes.io/blog/2026/03/20/ingress2gateway-1-0-release/), [Virtual IPs и kube-proxy](https://kubernetes.io/docs/reference/networking/virtual-ips/).
