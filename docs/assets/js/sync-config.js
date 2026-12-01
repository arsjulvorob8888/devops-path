/* Заглушка: синхронизация и сигнал наставнику выключены. При сборке на Render
   tools/write_sync_config.py перезаписывает site/assets/js/sync-config.js из
   PROGRESS_WRITER_URI и PROGRESS_PING_URL (Bearer — PROGRESS_PING_BEARER).
   В репозитории секретов нет. */
window.DP_SYNC = null;
window.DP_PING = null;
