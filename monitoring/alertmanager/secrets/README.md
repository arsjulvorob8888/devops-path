# Секреты стека мониторинга

Файлы в этом каталоге не попадают в Git (см. `.gitignore`). Создайте их сами:

```bash
printf '%s' '<токен от @BotFather>' > telegram_token
printf '%s' '<id чата>' > telegram_chat_id
printf '%s' "$(openssl rand -base64 18)" > grafana_admin_password
chmod 644 telegram_token telegram_chat_id grafana_admin_password
```

Права 644 нужны, потому что Alertmanager и Grafana в контейнерах работают не от вашего пользователя. На общем сервере вместо этого используйте секреты Docker или переменные CI.
