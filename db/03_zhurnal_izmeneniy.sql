-- Журнал изменений: каждое добавление, изменение и удаление
-- в таблицах автосервиса записывается сюда триггером.
CREATE TABLE IF NOT EXISTS zhurnal_izmeneniy (
    id          BIGSERIAL PRIMARY KEY,
    vremya      TIMESTAMP NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Saratov'),
    tablica     TEXT NOT NULL,
    deystvie    TEXT NOT NULL,          -- ДОБАВЛЕНИЕ / ИЗМЕНЕНИЕ / УДАЛЕНИЕ
    id_zapisi   INTEGER,
    bylo        JSONB,                  -- строка до изменения
    stalo       JSONB                   -- строка после изменения
);

CREATE OR REPLACE FUNCTION trg_zhurnal() RETURNS trigger AS $$
DECLARE
    v_old JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
    v_new JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
BEGIN
    INSERT INTO zhurnal_izmeneniy (tablica, deystvie, id_zapisi, bylo, stalo)
    VALUES (TG_TABLE_NAME,
            CASE TG_OP WHEN 'INSERT' THEN 'ДОБАВЛЕНИЕ' WHEN 'UPDATE' THEN 'ИЗМЕНЕНИЕ' ELSE 'УДАЛЕНИЕ' END,
            (COALESCE(v_new, v_old) ->> TG_ARGV[0])::INTEGER,
            v_old, v_new);
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t RECORD;
BEGIN
    FOR t IN SELECT * FROM (VALUES
        ('marca_avto','id_marki'), ('model','id_modeli'),
        ('kategoriya_uslug','id_kategorii_uslug'), ('usluga','id_uslugi'),
        ('kategoriya_detaley','id_kategorii_detaley'), ('proizvoditel','id_proizvoditelya'),
        ('detal','id_detali'), ('dolzhnost','id_dolzhnosti'), ('sotrudnik','id_sotrudnika'),
        ('klient','id_klienta'), ('avtomobil','id_avtomobilya'), ('zakaz','id_zakaza'),
        ('poziciya_zakaza_usluga','id_pozicii'), ('poziciya_zakaza_detal','id_pozicii')
    ) AS x(tbl, pk)
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS zhurnal ON %I', t.tbl);
        EXECUTE format('CREATE TRIGGER zhurnal AFTER INSERT OR UPDATE OR DELETE ON %I
                        FOR EACH ROW EXECUTE FUNCTION trg_zhurnal(%L)', t.tbl, t.pk);
    END LOOP;
END $$;

GRANT SELECT, INSERT ON zhurnal_izmeneniy TO avtoservis_app;
GRANT USAGE ON SEQUENCE zhurnal_izmeneniy_id_seq TO avtoservis_app;
ALTER TABLE zhurnal_izmeneniy ALTER COLUMN vremya SET DEFAULT (now() AT TIME ZONE 'Europe/Saratov');
