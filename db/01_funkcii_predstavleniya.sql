-- =====================================================================
-- Подготовка БД avtoservis для веб-приложения.
-- 1) функции из темы 7 (5 шт.) + 2 отчёта «топ-3»
-- 2) INSTEAD OF-триггеры, чтобы вводить данные через ВСЕ представления
-- 3) каскадное удаление по цепочке клиент → автомобиль → наряд → позиции
-- 4) индексы под экранные формы
-- Скрипт идемпотентен: можно запускать повторно.
-- =====================================================================

-- ---------- 1. ФУНКЦИИ ТЕМЫ 7 ----------

CREATE OR REPLACE FUNCTION fn_order_total(
    p_zakaz_id INTEGER,
    OUT uslugi_cost NUMERIC, OUT detali_cost NUMERIC, OUT total NUMERIC
) AS $$
DECLARE v_skidka NUMERIC(5,2);
BEGIN
    SELECT z.skidka_percent INTO v_skidka FROM zakaz z WHERE z.id_zakaza = p_zakaz_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Наряд % не найден', p_zakaz_id;
    END IF;
    SELECT COALESCE(SUM(pu.summa), 0) INTO uslugi_cost
      FROM poziciya_zakaza_usluga pu WHERE pu.id_zakaza = p_zakaz_id;
    SELECT COALESCE(SUM(pd.summa), 0) INTO detali_cost
      FROM poziciya_zakaza_detal pd WHERE pd.id_zakaza = p_zakaz_id;
    total := ROUND((uslugi_cost + detali_cost) * (1 - v_skidka / 100), 2);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_service_revenue(p_from DATE, p_to DATE)
RETURNS NUMERIC AS $$
DECLARE v_itog NUMERIC;
BEGIN
    IF p_to < p_from THEN
        RAISE EXCEPTION 'Ошибка: дата окончания (%) должна быть не раньше даты начала (%)', p_to, p_from;
    END IF;
    SELECT COALESCE(SUM(pu.summa), 0) INTO v_itog
      FROM poziciya_zakaza_usluga pu
      JOIN zakaz z ON z.id_zakaza = pu.id_zakaza
     WHERE pu.status_vypolneniya = 'выполнено'
       AND z.data_priema >= p_from AND z.data_priema < p_to + 1;
    RETURN v_itog;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_client_orders(p_klient_id INTEGER)
RETURNS TABLE (zakaz_id INTEGER, data_priema DATE, status_zakaza VARCHAR, total NUMERIC) AS $$
    SELECT z.id_zakaza, z.data_priema::DATE, z.status_zakaza,
           ROUND((COALESCE(pu.summa, 0) + COALESCE(pd.summa, 0)) * (1 - z.skidka_percent / 100), 2)
      FROM zakaz z
      JOIN avtomobil a ON a.id_avtomobilya = z.id_avtomobilya
      LEFT JOIN LATERAL (SELECT SUM(p.summa) AS summa FROM poziciya_zakaza_usluga p
                          WHERE p.id_zakaza = z.id_zakaza) pu ON true
      LEFT JOIN LATERAL (SELECT SUM(p.summa) AS summa FROM poziciya_zakaza_detal p
                          WHERE p.id_zakaza = z.id_zakaza) pd ON true
     WHERE a.id_klienta = p_klient_id
     ORDER BY z.data_priema;
$$ LANGUAGE sql;

DROP TYPE IF EXISTS tip_zakaz_report CASCADE;
CREATE TYPE tip_zakaz_report AS (
    zakaz_id INTEGER, klient TEXT, gos_nomer VARCHAR,
    data_priema DATE, status VARCHAR, total NUMERIC
);

CREATE OR REPLACE FUNCTION fn_big_orders(p_min_sum NUMERIC, p_from DATE, p_to DATE)
RETURNS SETOF tip_zakaz_report AS $$
BEGIN
    IF p_to < p_from THEN
        RAISE EXCEPTION 'Ошибка: дата окончания (%) должна быть не раньше даты начала (%)', p_to, p_from;
    END IF;
    RETURN QUERY
    SELECT z.id_zakaza, k.familiya || ' ' || k.imya, a.gos_nomer,
           z.data_priema::DATE, z.status_zakaza,
           ROUND((COALESCE(pu.summa, 0) + COALESCE(pd.summa, 0)) * (1 - z.skidka_percent / 100), 2)
      FROM zakaz z
      JOIN avtomobil a ON a.id_avtomobilya = z.id_avtomobilya
      JOIN klient k    ON k.id_klienta = a.id_klienta
      LEFT JOIN LATERAL (SELECT SUM(p.summa) AS summa FROM poziciya_zakaza_usluga p
                          WHERE p.id_zakaza = z.id_zakaza) pu ON true
      LEFT JOIN LATERAL (SELECT SUM(p.summa) AS summa FROM poziciya_zakaza_detal p
                          WHERE p.id_zakaza = z.id_zakaza) pd ON true
     WHERE z.data_priema >= p_from AND z.data_priema < p_to + 1
       AND (COALESCE(pu.summa, 0) + COALESCE(pd.summa, 0)) * (1 - z.skidka_percent / 100) >= p_min_sum
     ORDER BY 6 DESC;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_first_free_master(p_date DATE)
RETURNS INTEGER AS $$
DECLARE v_master_id INTEGER;
BEGIN
    IF p_date IS NULL THEN
        RAISE EXCEPTION 'Ошибка: дата не задана';
    END IF;
    IF p_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'Ошибка: дата (%) уже в прошлом, запись невозможна', p_date;
    END IF;
    FOR v_master_id IN
        SELECT s.id_sotrudnika FROM sotrudnik s
         WHERE s.status = 'активен'
           AND EXISTS (SELECT 1 FROM poziciya_zakaza_usluga pu WHERE pu.id_sotrudnika = s.id_sotrudnika)
           AND NOT EXISTS (
               SELECT 1 FROM poziciya_zakaza_usluga pu
                 JOIN zakaz z ON z.id_zakaza = pu.id_zakaza
                WHERE pu.id_sotrudnika = s.id_sotrudnika
                  AND pu.status_vypolneniya IN ('ожидает', 'в процессе')
                  AND z.data_priema >= p_date AND z.data_priema < p_date + 1)
         ORDER BY s.id_sotrudnika
    LOOP
        RETURN v_master_id;
    END LOOP;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- ---------- 1а. Дополнительные отчёты «топ-3» ----------

CREATE OR REPLACE FUNCTION fn_top3_masters(p_from DATE, p_to DATE)
RETURNS TABLE (master TEXT, dolzhnost VARCHAR, rabot BIGINT, vyruchka NUMERIC) AS $$
BEGIN
    IF p_to < p_from THEN
        RAISE EXCEPTION 'Ошибка: дата окончания (%) должна быть не раньше даты начала (%)', p_to, p_from;
    END IF;
    RETURN QUERY
    SELECT s.familiya || ' ' || s.imya || COALESCE(' ' || s.otchestvo, ''),
           d.nazvanie, COUNT(*), SUM(pu.summa)
      FROM poziciya_zakaza_usluga pu
      JOIN zakaz z     ON z.id_zakaza = pu.id_zakaza
      JOIN sotrudnik s ON s.id_sotrudnika = pu.id_sotrudnika
      JOIN dolzhnost d ON d.id_dolzhnosti = s.id_dolzhnosti
     WHERE pu.status_vypolneniya = 'выполнено'
       AND z.data_priema >= p_from AND z.data_priema < p_to + 1
     GROUP BY s.id_sotrudnika, s.familiya, s.imya, s.otchestvo, d.nazvanie
     ORDER BY 4 DESC
     LIMIT 3;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION fn_top3_uslugi(p_from DATE, p_to DATE)
RETURNS TABLE (usluga VARCHAR, kategoriya VARCHAR, raz BIGINT, vyruchka NUMERIC) AS $$
BEGIN
    IF p_to < p_from THEN
        RAISE EXCEPTION 'Ошибка: дата окончания (%) должна быть не раньше даты начала (%)', p_to, p_from;
    END IF;
    RETURN QUERY
    SELECT u.nazvanie, ku.nazvanie, COUNT(*), SUM(pu.summa)
      FROM poziciya_zakaza_usluga pu
      JOIN zakaz z ON z.id_zakaza = pu.id_zakaza
      JOIN usluga u ON u.id_uslugi = pu.id_uslugi
      JOIN kategoriya_uslug ku ON ku.id_kategorii_uslug = u.id_kategorii_uslug
     WHERE z.data_priema >= p_from AND z.data_priema < p_to + 1
     GROUP BY u.id_uslugi, u.nazvanie, ku.nazvanie
     ORDER BY 4 DESC
     LIMIT 3;
END;
$$ LANGUAGE plpgsql;

-- ---------- 2. ВВОД ДАННЫХ ЧЕРЕЗ ПРЕДСТАВЛЕНИЯ ----------
-- В v_klient_avtomobil и v_zakaz_info добавляем в КОНЕЦ недостающие
-- для ввода столбцы (VIN обязателен, приёмщик обязателен).

CREATE OR REPLACE VIEW v_klient_avtomobil AS
SELECT k.id_klienta,
       k.familiya || ' ' || k.imya  AS klient,
       k.telefon, k.tip_klienta,
       ma.nazvanie AS marka, mo.nazvanie AS model,
       a.gos_nomer, a.god_vypuska, a.probeg,
       a.vin, k.otchestvo, a.id_avtomobilya
FROM klient k
JOIN avtomobil a   ON a.id_klienta = k.id_klienta
JOIN model mo      ON mo.id_modeli = a.id_modeli
JOIN marca_avto ma ON ma.id_marki  = mo.id_marki;

CREATE OR REPLACE VIEW v_zakaz_info AS
SELECT z.id_zakaza, z.nomer_scheta,
       k.familiya || ' ' || k.imya       AS klient,
       ma.nazvanie || ' ' || mo.nazvanie AS avtomobil,
       a.gos_nomer,
       z.data_priema::date               AS data_priema,
       z.data_plan_gotovnosti::date      AS plan_vydachi,
       z.status_zakaza, z.status_oplaty,
       z.id_sotr_priemshika
FROM zakaz z
JOIN avtomobil a   ON a.id_avtomobilya = z.id_avtomobilya
JOIN klient k      ON k.id_klienta     = a.id_klienta
JOIN model mo      ON mo.id_modeli     = a.id_modeli
JOIN marca_avto ma ON ma.id_marki      = mo.id_marki;

-- 2.1 v_klient_avtomobil: «новый клиент с автомобилем».
-- Клиент ищется по телефону: если уже есть — машина добавляется к нему.
CREATE OR REPLACE FUNCTION trg_v_klient_avtomobil_ins() RETURNS trigger AS $$
DECLARE
    v_klient INTEGER;
    v_model  INTEGER;
    v_fam    TEXT;
    v_imya   TEXT;
BEGIN
    v_fam  := split_part(btrim(NEW.klient), ' ', 1);
    v_imya := btrim(substr(btrim(NEW.klient), length(v_fam) + 1));
    IF v_fam = '' OR v_imya = '' THEN
        RAISE EXCEPTION 'Укажите фамилию и имя клиента через пробел';
    END IF;

    SELECT mo.id_modeli INTO v_model
      FROM model mo JOIN marca_avto ma ON ma.id_marki = mo.id_marki
     WHERE ma.nazvanie = NEW.marka AND mo.nazvanie = NEW.model
     LIMIT 1;
    IF v_model IS NULL THEN
        RAISE EXCEPTION 'Модель «% %» не найдена в справочнике', NEW.marka, NEW.model;
    END IF;

    SELECT id_klienta INTO v_klient FROM klient WHERE telefon = NEW.telefon LIMIT 1;
    IF v_klient IS NULL THEN
        INSERT INTO klient (familiya, imya, otchestvo, telefon, tip_klienta)
        VALUES (v_fam, v_imya, NULLIF(NEW.otchestvo, ''), NEW.telefon,
                COALESCE(NEW.tip_klienta, 'физлицо'))
        RETURNING id_klienta INTO v_klient;
    END IF;

    INSERT INTO avtomobil (id_klienta, id_modeli, gos_nomer, vin, god_vypuska, probeg)
    VALUES (v_klient, v_model, upper(NEW.gos_nomer), upper(NEW.vin),
            NEW.god_vypuska, COALESCE(NEW.probeg, 0))
    RETURNING id_avtomobilya INTO NEW.id_avtomobilya;
    NEW.id_klienta := v_klient;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS v_klient_avtomobil_ins ON v_klient_avtomobil;
CREATE TRIGGER v_klient_avtomobil_ins INSTEAD OF INSERT ON v_klient_avtomobil
FOR EACH ROW EXECUTE FUNCTION trg_v_klient_avtomobil_ins();

-- 2.2 v_zakaz_info: «приём автомобиля» (новый наряд по госномеру)
--     и изменение статусов наряда.
CREATE OR REPLACE FUNCTION trg_v_zakaz_info_ins() RETURNS trigger AS $$
DECLARE v_avto INTEGER;
BEGIN
    SELECT id_avtomobilya INTO v_avto FROM avtomobil WHERE gos_nomer = upper(btrim(NEW.gos_nomer));
    IF v_avto IS NULL THEN
        RAISE EXCEPTION 'Автомобиль с госномером % не найден', NEW.gos_nomer;
    END IF;
    INSERT INTO zakaz (id_avtomobilya, id_sotr_priemshika, data_priema,
                       data_plan_gotovnosti, status_zakaza, nomer_scheta)
    VALUES (v_avto, NEW.id_sotr_priemshika, now(), NEW.plan_vydachi,
            COALESCE(NEW.status_zakaza, 'принят'), NULLIF(NEW.nomer_scheta, ''))
    RETURNING id_zakaza INTO NEW.id_zakaza;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION trg_v_zakaz_info_upd() RETURNS trigger AS $$
BEGIN
    UPDATE zakaz
       SET status_zakaza        = NEW.status_zakaza,
           status_oplaty        = NEW.status_oplaty,
           data_plan_gotovnosti = NEW.plan_vydachi,
           nomer_scheta         = NULLIF(NEW.nomer_scheta, '')
     WHERE id_zakaza = OLD.id_zakaza;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS v_zakaz_info_ins ON v_zakaz_info;
CREATE TRIGGER v_zakaz_info_ins INSTEAD OF INSERT ON v_zakaz_info
FOR EACH ROW EXECUTE FUNCTION trg_v_zakaz_info_ins();
DROP TRIGGER IF EXISTS v_zakaz_info_upd ON v_zakaz_info;
CREATE TRIGGER v_zakaz_info_upd INSTEAD OF UPDATE ON v_zakaz_info
FOR EACH ROW EXECUTE FUNCTION trg_v_zakaz_info_upd();

-- 2.3 v_zakaz_stoimost: скидка и статус оплаты (суммы считаются сами)
CREATE OR REPLACE FUNCTION trg_v_zakaz_stoimost_upd() RETURNS trigger AS $$
BEGIN
    IF NEW.skidka_percent < 0 OR NEW.skidka_percent > 50 THEN
        RAISE EXCEPTION 'Скидка должна быть от 0 до 50 процентов';
    END IF;
    UPDATE zakaz
       SET skidka_percent = NEW.skidka_percent,
           status_oplaty  = NEW.status_oplaty
     WHERE id_zakaza = OLD.id_zakaza;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS v_zakaz_stoimost_upd ON v_zakaz_stoimost;
CREATE TRIGGER v_zakaz_stoimost_upd INSTEAD OF UPDATE ON v_zakaz_stoimost
FOR EACH ROW EXECUTE FUNCTION trg_v_zakaz_stoimost_upd();

-- 2.4–2.6 v_zakaz_vydannye, v_zakaz_opl_local, v_zakaz_opl_cascaded —
-- автоматически обновляемые, триггеры не нужны (CHECK OPTION работает сам).

-- ---------- 3. КАСКАДНОЕ УДАЛЕНИЕ ----------
-- клиент → автомобили → наряды → позиции; марка → модели.
-- Остальные связи (услуга, деталь, сотрудник в нарядах) оставлены
-- запрещающими: удалять историю работ из-за правки прайса нельзя.

ALTER TABLE avtomobil DROP CONSTRAINT IF EXISTS fk_avtomobil_klient,
  ADD CONSTRAINT fk_avtomobil_klient FOREIGN KEY (id_klienta)
      REFERENCES klient(id_klienta) ON DELETE CASCADE;
ALTER TABLE zakaz DROP CONSTRAINT IF EXISTS fk_zakaz_avtomobil,
  ADD CONSTRAINT fk_zakaz_avtomobil FOREIGN KEY (id_avtomobilya)
      REFERENCES avtomobil(id_avtomobilya) ON DELETE CASCADE;
ALTER TABLE poziciya_zakaza_usluga DROP CONSTRAINT IF EXISTS fk_pzu_zakaz,
  ADD CONSTRAINT fk_pzu_zakaz FOREIGN KEY (id_zakaza)
      REFERENCES zakaz(id_zakaza) ON DELETE CASCADE;
ALTER TABLE poziciya_zakaza_detal DROP CONSTRAINT IF EXISTS fk_pzd_zakaz,
  ADD CONSTRAINT fk_pzd_zakaz FOREIGN KEY (id_zakaza)
      REFERENCES zakaz(id_zakaza) ON DELETE CASCADE;
ALTER TABLE model DROP CONSTRAINT IF EXISTS fk_model_marca,
  ADD CONSTRAINT fk_model_marca FOREIGN KEY (id_marki)
      REFERENCES marca_avto(id_marki) ON DELETE CASCADE;

-- ---------- 4. ИНДЕКСЫ ДЛЯ ЭКРАННЫХ ФОРМ ----------
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_avtomobil_klient ON avtomobil (id_klienta);
CREATE INDEX IF NOT EXISTS idx_avtomobil_model  ON avtomobil (id_modeli);
CREATE INDEX IF NOT EXISTS idx_zakaz_avtomobil  ON zakaz (id_avtomobilya);
CREATE INDEX IF NOT EXISTS idx_zakaz_data       ON zakaz (data_priema);
CREATE INDEX IF NOT EXISTS idx_zakaz_sotr       ON zakaz (id_sotr_priemshika);
CREATE INDEX IF NOT EXISTS idx_pzu_zakaz        ON poziciya_zakaza_usluga (id_zakaza);
CREATE INDEX IF NOT EXISTS idx_pzu_sotr         ON poziciya_zakaza_usluga (id_sotrudnika);
CREATE INDEX IF NOT EXISTS idx_pzu_usluga       ON poziciya_zakaza_usluga (id_uslugi);
CREATE INDEX IF NOT EXISTS idx_pzd_zakaz        ON poziciya_zakaza_detal (id_zakaza);
CREATE INDEX IF NOT EXISTS idx_pzd_detal        ON poziciya_zakaza_detal (id_detali);
CREATE INDEX IF NOT EXISTS idx_model_marka      ON model (id_marki);
CREATE INDEX IF NOT EXISTS idx_detal_kat        ON detal (id_kategorii_detaley);
CREATE INDEX IF NOT EXISTS idx_detal_proizv     ON detal (id_proizvoditelya);
CREATE INDEX IF NOT EXISTS idx_usluga_kat       ON usluga (id_kategorii_uslug);
CREATE INDEX IF NOT EXISTS idx_sotr_dolzh       ON sotrudnik (id_dolzhnosti);
CREATE INDEX IF NOT EXISTS idx_klient_fio_trgm  ON klient
    USING gin ((familiya || ' ' || imya || ' ' || telefon) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_avto_nomer_trgm  ON avtomobil USING gin (gos_nomer gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_zakaz_schet_trgm ON zakaz USING gin (nomer_scheta gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_detal_trgm       ON detal USING gin ((artikul || ' ' || nazvanie) gin_trgm_ops);
ANALYZE;
