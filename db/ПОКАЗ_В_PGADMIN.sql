-- =====================================================================
-- ПОКАЗ: данные с сайта действительно меняются в базе.
-- Курсор на запрос → F5 (или кнопка ▶). Выполняется только выделенное.
-- =====================================================================

-- 1. ЖУРНАЛ: последние действия с сайта (что, где, когда, было → стало)
SELECT vremya::timestamp(0) AS "Когда", tablica AS "Таблица", deystvie AS "Действие",
       id_zapisi AS "id записи", bylo AS "Было", stalo AS "Стало"
FROM zhurnal_izmeneniy
ORDER BY id DESC
LIMIT 20;


-- 2. КЛИЕНТЫ: последние добавленные (новый клиент с сайта — первой строкой)
SELECT id_klienta, familiya, imya, otchestvo, telefon, tip_klienta, data_registracii
FROM klient
ORDER BY id_klienta DESC
LIMIT 5;


-- 3. КЛИЕНТ И ВСЁ ЕГО (подставьте id из запроса 2): автомобили и наряды
SELECT k.id_klienta, k.familiya || ' ' || k.imya AS klient,
       a.id_avtomobilya, a.gos_nomer,
       z.id_zakaza, z.data_priema, z.status_zakaza, z.status_oplaty
FROM klient k
LEFT JOIN avtomobil a ON a.id_klienta = k.id_klienta
LEFT JOIN zakaz z     ON z.id_avtomobilya = a.id_avtomobilya
WHERE k.id_klienta = (SELECT max(id_klienta) FROM klient);   -- или = 123


-- 4. НАРЯДЫ: последние (приём автомобиля, смена статуса, оплата)
SELECT id_zakaza, id_avtomobilya, data_priema, status_zakaza,
       status_oplaty, skidka_percent, nomer_scheta
FROM zakaz
ORDER BY id_zakaza DESC
LIMIT 5;


-- 5. ПОСЛЕ УДАЛЕНИЯ КЛИЕНТА с сайта: подставьте его id — должно быть 0 везде
--    (каскад удалил автомобили, наряды и позиции)
SELECT
  (SELECT count(*) FROM klient    WHERE id_klienta = 123)                       AS klientov,
  (SELECT count(*) FROM avtomobil WHERE id_klienta = 123)                       AS avtomobiley,
  (SELECT count(*) FROM zhurnal_izmeneniy
    WHERE deystvie = 'УДАЛЕНИЕ' AND vremya > (now() AT TIME ZONE 'Europe/Saratov') - interval '10 minutes')     AS udaleno_strok_za_10_min;


-- 6. ВВОД ЧЕРЕЗ ПРЕДСТАВЛЕНИЯ: та же запись видна и в представлении, и в таблице
SELECT * FROM v_klient_avtomobil ORDER BY id_avtomobilya DESC LIMIT 5;
SELECT * FROM v_zakaz_info       ORDER BY id_zakaza      DESC LIMIT 5;


-- 7. ВСЕ ИЗМЕНЕНИЯ ОДНОЙ ЗАПИСИ (история): таблица + id
SELECT vremya::timestamp(0), deystvie, bylo, stalo
FROM zhurnal_izmeneniy
WHERE tablica = 'zakaz' AND id_zapisi = 1
ORDER BY id;
