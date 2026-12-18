-- Отдельная роль для веб-приложения с минимально нужными правами
-- (не суперпользователь: не может DROP/ALTER таблиц, читать чужие БД и т.п.)
--
-- Пароль роли в скрипте НЕ хранится — он берётся из окружения (.env → DB_PASSWORD).
-- Запуск:
--   bash:     psql -d avtoservis -v app_password="$DB_PASSWORD" -f db/02_rol_prilozheniya.sql
--   PowerShell: psql -d avtoservis -v app_password="$env:DB_PASSWORD" -f db/02_rol_prilozheniya.sql
--   (или подставить пароль из .env вручную: -v app_password=ваш_пароль)
-- Если переменная не задана — скрипт ничего не делает и печатает подсказку.

\if :{?app_password}
\else
  \echo 'ОШИБКА: не задан пароль роли. Запустите: psql -d avtoservis -v app_password="$DB_PASSWORD" -f db/02_rol_prilozheniya.sql'
  \quit
\endif

-- роль создаётся, только если её ещё нет; пароль %L — psql сам безопасно заключит его в кавычки
SELECT format('CREATE ROLE avtoservis_app LOGIN PASSWORD %L', :'app_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'avtoservis_app')
\gexec

-- если роль уже была — просто выставляем пароль из .env
ALTER ROLE avtoservis_app PASSWORD :'app_password';

GRANT CONNECT ON DATABASE avtoservis TO avtoservis_app;
GRANT USAGE, CREATE ON SCHEMA public TO avtoservis_app;  -- CREATE нужен только для служебных таблиц Django (вход, сессии)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO avtoservis_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO avtoservis_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO avtoservis_app;
GRANT SELECT ON mv_zakaz_stoimost TO avtoservis_app;
