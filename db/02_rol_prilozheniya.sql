-- Отдельная роль для веб-приложения с минимально нужными правами
-- (не суперпользователь: не может DROP/ALTER таблиц, читать чужие БД и т.п.)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='avtoservis_app') THEN
    CREATE ROLE avtoservis_app LOGIN PASSWORD 'App_Avto2026';
  END IF; END $$;
GRANT CONNECT ON DATABASE avtoservis TO avtoservis_app;
GRANT USAGE, CREATE ON SCHEMA public TO avtoservis_app;  -- CREATE нужен только для служебных таблиц Django (вход, сессии)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO avtoservis_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO avtoservis_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO avtoservis_app;
GRANT SELECT ON mv_zakaz_stoimost TO avtoservis_app;
