# Автосервис — веб-приложение (Django + React)

## Запуск
1. Запустить Docker с контейнером `avtoservis-db` (PostgreSQL, база `avtoservis`).
2. Один раз подготовить базу (уже выполнено):
   ```bash
   docker exec -i avtoservis-db psql -U postgres -d avtoservis < db/01_funkcii_predstavleniya.sql
   docker exec -i avtoservis-db psql -U postgres -d avtoservis -v app_password="$DB_PASSWORD" < db/02_rol_prilozheniya.sql
   cd backend && python3 manage.py migrate && python3 manage.py sozdat_polzovateley
   ```
3. Запуск: `./zapusk.sh` (или в VS Code: Терминал → Запустить задачу → «Запустить всё»).
4. Открыть http://localhost:5173

| Режим | Логин | Пароль |
|---|---|---|
| Администратор | admin | `ADMIN_PASSWORD` из `.env` |
| Пользователь (мастер-приёмщик) | master | `MASTER_PASSWORD` из `.env` |

## Настройка окружения (`.env`)

Все секреты и настройки окружения — в одном файле `.env` в корне репозитория.
В git он не попадает (см. `.gitignore`), шаблон — `.env.example`.

```bash
cp .env.example .env                                       # Windows: copy .env.example .env
python3 -c "from django.core.management.utils import get_random_secret_key as g; print(g())"
#  → вписать ключ в DJANGO_SECRET_KEY, прописать пароли БД и пользователей
pip install -r requirements.txt                            # django, psycopg2-binary, python-dotenv
```

| Переменная | Зачем |
|---|---|
| `DJANGO_SECRET_KEY` | подпись сессий и CSRF; без неё сервер не стартует |
| `DJANGO_DEBUG` | `1` — режим разработки, `0` — «боевой» (ошибки не показываются) |
| `DJANGO_ALLOWED_HOSTS` | через запятую: `127.0.0.1,localhost` |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | через запятую адреса фронтенда |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | подключение к PostgreSQL; пароль роли `avtoservis_app` |
| `ADMIN_PASSWORD`, `MASTER_PASSWORD` | пароли учётных записей для `manage.py sozdat_polzovateley` |

При переносе `db/02_rol_prilozheniya.sql` передавайте пароль роли переменной (в самом скрипте его больше нет):

```bash
psql -d avtoservis -v app_password="$DB_PASSWORD" -f db/02_rol_prilozheniya.sql
```

## Соответствие заданию
| № | Требование | Где |
|---|---|---|
| 1 | Два режима | Вход; сервер: `need_admin`, `visible_fields`. Пользователь: только просмотр, поиск и отчёты. Администратор: всё + добавление/изменение/удаление и ввод через представления |
| 2 | Формы ввода справочников | «Добавить …» в любом справочнике (`RecordForm`), выбор связей по названию с поиском |
| 3 | Формы просмотра с полями по режиму | `DataTable`; пользователю не приходят ставки, телефоны сотрудников, ИНН, почта, адрес клиентов |
| 4 | Один ко многим | Любой справочник: щелчок по строке → связанные записи снизу. Карточка клиента: автомобили + все заказы. |
| 5 | Отчёты по функциям темы 7 | «Отчёты»: все 5 функций (`fn_order_total`, `fn_service_revenue`, `fn_client_orders`, `fn_big_orders`, `fn_first_free_master`) — по кнопке на каждую |
| 6 | Ввод через представления — все | «Приём и оплата»: `v_klient_avtomobil` (INSERT), `v_zakaz_info` (INSERT/UPDATE), `v_zakaz_stoimost` (UPDATE), `v_zakaz_vydannye`, `v_zakaz_opl_local`, `v_zakaz_opl_cascaded` (UPDATE с CHECK OPTION) |
| 7 | Поиск по соединению таблиц | «Поиск»: zakaz × avtomobil × klient × model × marca_avto × sotrudnik |
| — | Защита | `ЗАЩИТА.md`; показ инъекции `' OR '1'='1' --` в поле «Клиент» на странице «Поиск» — `ИНЪЕКЦИЯ.md` |
| — | Каскадное удаление | `ON DELETE CASCADE` клиент → авто → наряды → позиции; 3 предупреждения |

## Проверка в pgAdmin (что изменения доходят до базы)
```sql
SELECT * FROM klient ORDER BY id_klienta DESC LIMIT 5;
SELECT * FROM zakaz  ORDER BY id_zakaza  DESC LIMIT 5;
SELECT * FROM v_klient_avtomobil ORDER BY id_avtomobilya DESC LIMIT 5;
```

Пароли в репозитории не хранятся: все секреты — в `.env` (см. «Настройка окружения»).
Сайт подключается отдельной ролью `avtoservis_app`.
