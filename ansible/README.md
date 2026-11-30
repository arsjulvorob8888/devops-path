# ansible/ — роль web для сайта devops-path

Роль `web` ставит nginx, разворачивает собранный сайт (`site.tar.gz` из `mkdocs build`), включает заголовки безопасности и `/healthz`, а на настоящих ВМ — ufw (открыты только 22 и 80). Разбор — в [модуле M9](https://devops-path-f3e3.onrender.com/m9/).

## Учебный стенд в Docker

```bash
ssh-keygen -t ed25519 -N '' -f ~/.ssh/ansible_lab
cp ~/.ssh/ansible_lab.pub lab/id_ed25519.pub
docker build -t ansible-lab:24.04 lab/
for i in 1 2; do docker run -d --name web$i --hostname web$i -p 127.0.0.1:222$i:22 -p 127.0.0.1:1808$i:80 ansible-lab:24.04; done
ansible-galaxy collection install -r requirements.yml
ansible web -m ping
```

## Деплой

```bash
(cd .. && mkdocs build && tar -czf /tmp/site.tar.gz -C site .)
ansible-playbook site.yml -e web_site_archive=/tmp/site.tar.gz
ansible-playbook site.yml -e web_site_archive=/tmp/site.tar.gz   # второй прогон: changed=0
curl -s localhost:18081/healthz
```

Для ВМ Cloud.ru из M8 скопируйте `inventory/cloudru.ini.example` в `inventory/cloudru.ini` и запускайте с `-i inventory/cloudru.ini`.
