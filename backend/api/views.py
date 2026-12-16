"""API автосервиса. Все ответы и сообщения об ошибках — на русском.

Защита (подробно — в ЗАЩИТА.md):
  * SQL-запросы только через ORM или с параметрами (%s) — никакой склейки строк;
  * права проверяются на сервере в каждом запросе (а не только скрытием кнопок);
  * CSRF-токен на каждый изменяющий запрос; сессия в httpOnly-cookie;
  * сервер принимает только поля из белого списка registry.TABLES;
  * ограничение попыток входа.
"""
import datetime
import json
from decimal import Decimal, InvalidOperation

from django.contrib.auth import authenticate, login, logout
from django.core.cache import cache
from django.core.exceptions import ObjectDoesNotExist
from django.db import connection, transaction, DatabaseError, IntegrityError
from django.db.models import Q
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .registry import TABLES, CASCADE, BIG
from . import models as m

PAGE = 25


# ---------------------------------------------------------------- служебное

def err(text, status=400):
    return JsonResponse({'oshibka': text}, status=status)


def is_admin(user):
    return user.is_authenticated and (user.is_superuser or user.groups.filter(name='Администраторы').exists())


def role(user):
    return 'admin' if is_admin(user) else 'user'


def need_login(fn):
    def wrap(request, *a, **kw):
        if not request.user.is_authenticated:
            return err('Войдите в систему', 401)
        return fn(request, *a, **kw)
    return wrap


def need_admin(fn):
    def wrap(request, *a, **kw):
        if not request.user.is_authenticated:
            return err('Войдите в систему', 401)
        if not is_admin(request.user):
            return err('Это действие доступно только администратору', 403)
        return fn(request, *a, **kw)
    return wrap


def body(request):
    try:
        return json.loads(request.body or b'{}')
    except ValueError:
        return None


def db_error_text(e):
    """Понятный текст вместо технического сообщения СУБД."""
    raw = str(getattr(e, '__cause__', None) or e)
    first = raw.strip().split('\n')[0]
    if 'violates foreign key constraint' in raw:
        return 'Запись нельзя удалить или изменить: на неё ссылаются другие данные (например, наряды)'
    if 'duplicate key' in raw or 'unique constraint' in raw.lower():
        return 'Такое значение уже есть в базе (госномер, VIN или артикул должны быть уникальны)'
    if 'violates check constraint' in raw:
        return 'Значение не подходит под правила базы данных'
    if 'violates not-null' in raw:
        return 'Не заполнено обязательное поле'
    if 'value too long' in raw:
        return 'Слишком длинное значение'
    if 'check option' in raw.lower():
        return 'Изменение отклонено: после него запись перестала бы удовлетворять условию представления'
    # сообщения из наших RAISE EXCEPTION уже на русском
    if any('а' <= ch.lower() <= 'я' for ch in first):
        return first.replace('ERROR:', '').strip()
    return 'Ошибка базы данных. Проверьте введённые данные'


def fmt(v):
    if v is None:
        return None
    if isinstance(v, datetime.datetime):
        if timezone.is_aware(v):
            v = timezone.localtime(v)
        return v.strftime('%Y-%m-%dT%H:%M')
    if isinstance(v, datetime.date):
        return v.isoformat()
    if isinstance(v, Decimal):
        return str(v)
    return v


def visible_fields(cfg, user):
    adm = is_admin(user)
    return [f for f in cfg['fields'] if adm or not f[3].get('admin')]


def related_for(cfg):
    rel = list(cfg.get('related', []))
    for name, _l, typ, opt in cfg['fields']:
        if typ == 'fk':
            if opt['to'] == 'avtomobil':
                rel.append(f'{name}__id_modeli__id_marki')
            if opt['to'] == 'model':
                rel.append(f'{name}__id_marki')
            if opt['to'] == 'zakaz':
                rel.append(f'{name}__id_avtomobilya')
    return list(dict.fromkeys(rel))


def row_out(obj, cfg, user):
    out = {'id': obj.pk}
    for name, _l, typ, _o in visible_fields(cfg, user):
        if typ == 'fk':
            out[name] = getattr(obj, name + '_id')
            out[name + '__text'] = str(getattr(obj, name))
        else:
            out[name] = fmt(getattr(obj, name))
    return out


def meta_out(key, cfg, user):
    fields = []
    for name, label, typ, opt in visible_fields(cfg, user):
        f = {'name': name, 'label': label, 'type': typ}
        for k in ('req', 'max', 'min', 'maxv', 'choices', 'to', 'auto', 'hint', 'minlen', 'upper', 'digits'):
            if k in opt:
                f[k] = opt[k]
        fields.append(f)
    children = [{'table': t, 'fk': fk, 'title': title, 'one': TABLES[t]['one']}
                for t, fk, title in cfg.get('children', [])
                if is_admin(user) or not TABLES[t].get('admin_only')]
    return {'key': key, 'title': cfg['title'], 'one': cfg['one'], 'group': cfg['group'],
            'fields': fields, 'children': children, 'cascade': key in CASCADE}


# ---------------------------------------------------------------- вход/выход

@ensure_csrf_cookie
def me(request):
    u = request.user
    if not u.is_authenticated:
        return JsonResponse({'voshel': False})
    return JsonResponse({'voshel': True, 'login': u.username,
                         'imya': u.get_full_name() or u.username, 'rol': role(u)})


@require_http_methods(['POST'])
def do_login(request):
    data = body(request) or {}
    ip = request.META.get('REMOTE_ADDR', '')
    key = f'login-fail:{ip}'
    fails = cache.get(key, 0)
    if fails >= 5:
        return err('Слишком много неудачных попыток. Подождите 5 минут', 429)
    user = authenticate(request, username=str(data.get('login', ''))[:150],
                        password=str(data.get('parol', ''))[:200])
    if user is None:
        cache.set(key, fails + 1, 300)
        return err('Неверный логин или пароль', 400)
    cache.delete(key)
    login(request, user)
    return me(request)


@require_http_methods(['POST'])
def do_logout(request):
    logout(request)
    return JsonResponse({'voshel': False})


# ---------------------------------------------------------------- справочники

@need_login
def tables_meta(request):
    res = []
    for key, cfg in TABLES.items():
        if cfg.get('admin_only') and not is_admin(request.user):
            continue
        res.append(meta_out(key, cfg, request.user))
    return JsonResponse({'tablicy': res})


def get_cfg(request, table):
    cfg = TABLES.get(table)
    if cfg is None or (cfg.get('admin_only') and not is_admin(request.user)):
        return None
    return cfg


def estimate_count(table):
    with connection.cursor() as c:
        c.execute('SELECT reltuples::bigint FROM pg_class WHERE oid = %s::regclass', [table])
        r = c.fetchone()
        return max(int(r[0]), 0) if r else 0


@need_login
@require_http_methods(['GET', 'POST'])
def table_list(request, table):
    cfg = get_cfg(request, table)
    if cfg is None:
        return err('Справочник не найден', 404)
    if request.method == 'POST':
        return save_row(request, table, cfg, None)

    qs = cfg['model'].objects.select_related(*related_for(cfg))
    q = request.GET.get('poisk', '').strip()[:100]
    if q:
        cond = Q()
        for f in cfg['search']:
            cond |= Q(**{f + '__icontains': q})   # ORM → параметризованный ILIKE
        qs = qs.filter(cond)

    # фильтр по родителю (форма «один ко многим»)
    parent_fk = request.GET.get('rod_pole')
    parent_id = request.GET.get('rod_id')
    if parent_fk and parent_id:
        allowed = {n for n, _l, t, _o in cfg['fields'] if t == 'fk'}
        if parent_fk not in allowed or not parent_id.isdigit():
            return err('Неверный фильтр')
        qs = qs.filter(**{parent_fk + '_id': int(parent_id)})

    # сортировка — только по разрешённым видимым полям
    sort = request.GET.get('sort', '')
    names = {f[0] for f in visible_fields(cfg, request.user)}
    if sort.lstrip('-') in names:
        qs = qs.order_by(sort, '-pk')
    else:
        qs = qs.order_by(*cfg['order'])

    try:
        page = max(1, int(request.GET.get('str', 1)))
    except ValueError:
        page = 1

    if table in BIG and not q and not parent_id:
        total, approx = estimate_count(table), True
    else:
        total = qs[:10001].count()
        approx = total > 10000
    rows = [row_out(o, cfg, request.user) for o in qs[(page - 1) * PAGE: page * PAGE]]
    return JsonResponse({'stroki': rows, 'vsego': total, 'primerno': approx,
                         'stranica': page, 'na_stranice': PAGE})


@need_login
@require_http_methods(['GET', 'PUT', 'DELETE'])
def table_row(request, table, pk):
    cfg = get_cfg(request, table)
    if cfg is None:
        return err('Справочник не найден', 404)
    try:
        obj = cfg['model'].objects.select_related(*related_for(cfg)).get(pk=pk)
    except ObjectDoesNotExist:
        return err('Запись не найдена (возможно, её уже удалили)', 404)

    if request.method == 'GET':
        res = row_out(obj, cfg, request.user)
        res['__text'] = str(obj) if hasattr(obj, '__str__') else ''
        return JsonResponse(res)
    if not is_admin(request.user):
        return err('Изменять и удалять записи может только администратор', 403)
    if request.method == 'PUT':
        return save_row(request, table, cfg, obj)
    return delete_row(request, table, cfg, obj)


def clean_value(typ, opt, raw, label):
    """Проверка одного поля. Возвращает (значение, ошибка)."""
    if raw is None or (isinstance(raw, str) and raw.strip() == ''):
        if opt.get('req'):
            return None, f'Заполните поле «{label}»'
        return None, None
    try:
        if typ in ('str', 'text', 'email', 'phone', 'choice'):
            v = str(raw).strip()
            if opt.get('upper'):
                v = v.upper()
            if 'max' in opt and len(v) > opt['max']:
                return None, f'«{label}»: не длиннее {opt["max"]} символов'
            if 'minlen' in opt and len(v) < opt['minlen']:
                return None, f'«{label}»: должно быть ровно {opt["minlen"]} символов'
            if typ == 'choice' and v not in opt['choices']:
                return None, f'«{label}»: выберите значение из списка'
            if typ == 'email' and ('@' not in v or '.' not in v.split('@')[-1]):
                return None, f'«{label}»: неверный адрес электронной почты'
            if typ == 'phone' and not all(ch.isdigit() or ch in '+-() ' for ch in v):
                return None, f'«{label}»: телефон может содержать только цифры, пробел, +, -, скобки'
            if opt.get('digits') and not v.isdigit():
                return None, f'«{label}»: только цифры'
            return v, None
        if typ == 'int':
            v = int(str(raw).strip())
        elif typ == 'dec':
            v = Decimal(str(raw).replace(',', '.').strip())
            if not v.is_finite():
                raise InvalidOperation
        elif typ == 'date':
            return datetime.date.fromisoformat(str(raw)[:10]), None
        elif typ == 'datetime':
            d = datetime.datetime.fromisoformat(str(raw)[:16])
            return timezone.make_aware(d) if timezone.is_naive(d) else d, None
        elif typ == 'fk':
            v = int(raw)
            model = TABLES[opt['to']]['model']
            if not model.objects.filter(pk=v).exists():
                return None, f'«{label}»: выбранная запись не найдена'
            return v, None
        else:
            return None, 'Неизвестный тип поля'
    except (ValueError, InvalidOperation, TypeError):
        return None, f'«{label}»: неверный формат'
    if 'min' in opt and v < Decimal(str(opt['min'])):
        return None, f'«{label}»: не меньше {opt["min"]}'
    if 'maxv' in opt and v > Decimal(str(opt['maxv'])):
        return None, f'«{label}»: не больше {opt["maxv"]}'
    return v, None


def save_row(request, table, cfg, obj):
    if not is_admin(request.user):
        return err('Добавлять записи в справочники может только администратор', 403)
    data = body(request)
    if not isinstance(data, dict):
        return err('Неверные данные')
    errors, values = {}, {}
    # берём ТОЛЬКО поля из белого списка; лишние ключи игнорируются
    for name, label, typ, opt in cfg['fields']:
        if opt.get('auto'):
            continue
        val, e = clean_value(typ, opt, data.get(name), label)
        if e:
            errors[name] = e
        else:
            values[name + '_id' if typ == 'fk' else name] = val

    # предметные проверки
    if table == 'model' and values.get('god_nach') and values.get('god_kon') \
            and values['god_kon'] < values['god_nach']:
        errors['god_kon'] = 'Год окончания выпуска не может быть раньше года начала'
    if table == 'zakaz':
        if values.get('data_plan_gotovnosti') and values.get('data_priema') \
                and values['data_plan_gotovnosti'] < values['data_priema']:
            errors['data_plan_gotovnosti'] = 'Плановая готовность не может быть раньше приёма'
        if values.get('status_oplaty') == 'оплачен' and not values.get('data_oplaty'):
            errors['data_oplaty'] = 'Для оплаченного наряда укажите дату оплаты'
    if table == 'klient' and values.get('tip_klienta') == 'юрлицо' and not values.get('inn') \
            and 'inn' in data:
        errors['inn'] = 'Для юридического лица укажите ИНН'
    if table in ('poziciya_zakaza_usluga', 'poziciya_zakaza_detal'):
        if values.get('cena_za_ed') is None and not errors:
            if table == 'poziciya_zakaza_usluga':
                values['cena_za_ed'] = m.Usluga.objects.get(pk=values['id_uslugi_id']).stoimost
            else:
                values['cena_za_ed'] = m.Detal.objects.get(pk=values['id_detali_id']).cena_prodazhi
        if not errors:
            values['summa'] = values['cena_za_ed'] * values['kolichestvo']
    if errors:
        return JsonResponse({'oshibka': 'Исправьте ошибки в форме', 'polya': errors}, status=400)

    try:
        with transaction.atomic():
            if obj is None:
                obj = cfg['model'](**values)
                obj.save(force_insert=True)
            else:
                for k, v in values.items():
                    setattr(obj, k, v)
                obj.save()
    except (IntegrityError, DatabaseError) as e:
        return err(db_error_text(e))
    obj = cfg['model'].objects.select_related(*related_for(cfg)).get(pk=obj.pk)
    return JsonResponse(row_out(obj, cfg, request.user), status=201)


def cascade_count(table, pk):
    """Что будет удалено вместе с записью (для предупреждения)."""
    res = []
    level = [(table, [pk])]
    while level:
        nxt = []
        for t, ids in level:
            for child, fk in CASCADE.get(t, []):
                child_ids = list(TABLES[child]['model'].objects
                                 .filter(**{fk + '__in': ids}).values_list('pk', flat=True)[:100000])
                if child_ids:
                    res.append({'tablica': TABLES[child]['title'], 'kolichestvo': len(child_ids)})
                    nxt.append((child, child_ids))
        level = nxt
    return res


@need_admin
def delete_preview(request, table, pk):
    if table not in TABLES:
        return err('Справочник не найден', 404)
    return JsonResponse({'svyazannye': cascade_count(table, pk)})


def delete_row(request, table, cfg, obj):
    data = body(request) or {}
    if data.get('podtverzhdenie') != 'УДАЛИТЬ':
        return err('Удаление не подтверждено')
    try:
        with transaction.atomic():
            # удаляем SQL-командой: каскад выполняет сама СУБД (ON DELETE CASCADE)
            meta = cfg['model']._meta
            with connection.cursor() as c:
                # имя таблицы и ключа — из описания модели (не от пользователя), id — параметром
                c.execute(f'DELETE FROM {meta.db_table} WHERE {meta.pk.column} = %s', [obj.pk])
    except (IntegrityError, DatabaseError) as e:
        return err(db_error_text(e))
    return JsonResponse({'udaleno': True})


@need_login
def options(request, table):
    """Варианты для выпадающих списков с поиском (внешние ключи)."""
    cfg = get_cfg(request, table)
    if cfg is None:
        return err('Справочник не найден', 404)
    qs = cfg['model'].objects.select_related(*related_for(cfg))
    q = request.GET.get('poisk', '').strip()[:100]
    if q:
        cond = Q()
        for f in cfg['search']:
            cond |= Q(**{f + '__icontains': q})
        if q.isdigit() and table == 'zakaz':
            cond |= Q(pk=int(q))
        qs = qs.filter(cond)
    if table == 'sotrudnik':
        qs = qs.filter(status='активен')
    qs = qs.order_by(*cfg['order'])[:30]
    return JsonResponse({'varianty': [{'id': o.pk, 'text': str(o)} for o in qs]})


# ---------------------------------------------------------------- клиент и все его заказы

@need_login
def client_card(request, pk):
    try:
        k = m.Klient.objects.get(pk=pk)
    except ObjectDoesNotExist:
        return err('Клиент не найден', 404)
    avto = list(m.Avtomobil.objects.filter(id_klienta=k).select_related('id_modeli__id_marki')
                .order_by('gos_nomer'))
    with connection.cursor() as c:
        # функция из темы 7 — параметр передаётся отдельно (%s), не склейкой
        c.execute('''SELECT f.zakaz_id, f.data_priema, f.status_zakaza, f.total,
                            a.gos_nomer, z.status_oplaty, z.nomer_scheta
                       FROM fn_client_orders(%s) f
                       JOIN zakaz z ON z.id_zakaza = f.zakaz_id
                       JOIN avtomobil a ON a.id_avtomobilya = z.id_avtomobilya
                      ORDER BY f.data_priema DESC''', [k.pk])
        zakazy = [dict(id=r[0], data=fmt(r[1]), status=r[2], summa=fmt(r[3]), gos_nomer=r[4],
                       oplata=r[5], schet=r[6]) for r in c.fetchall()]
    adm = is_admin(request.user)
    return JsonResponse({
        'klient': {'id': k.pk, 'fio': ' '.join(x for x in [k.familiya, k.imya, k.otchestvo] if x),
                   'telefon': k.telefon, 'tip': k.tip_klienta, 'data': fmt(k.data_registracii),
                   'email': k.email if adm else None, 'adres': k.adres if adm else None},
        'avtomobili': [{'id': a.pk, 'gos_nomer': a.gos_nomer,
                        'model': str(a.id_modeli), 'god': a.god_vypuska, 'probeg': a.probeg,
                        'cvet': a.cvet} for a in avto],
        'zakazy': zakazy,
        'itogo': fmt(sum((Decimal(z['summa']) for z in zakazy), Decimal('0'))),
    })


@need_login
def order_card(request, pk):
    try:
        z = m.Zakaz.objects.select_related('id_avtomobilya__id_klienta', 'id_avtomobilya__id_modeli__id_marki',
                                           'id_sotr_priemshika').get(pk=pk)
    except ObjectDoesNotExist:
        return err('Наряд не найден', 404)
    with connection.cursor() as c:
        c.execute('SELECT uslugi_cost, detali_cost, total FROM fn_order_total(%s)', [pk])
        u, d, t = c.fetchone()
    us = m.PoziciyaUsluga.objects.filter(id_zakaza=z).select_related('id_uslugi', 'id_sotrudnika').order_by('pk')
    ds = m.PoziciyaDetal.objects.filter(id_zakaza=z).select_related('id_detali').order_by('pk')
    a = z.id_avtomobilya
    return JsonResponse({
        'zakaz': {'id': z.pk, 'schet': z.nomer_scheta, 'data': fmt(z.data_priema),
                  'plan': fmt(z.data_plan_gotovnosti), 'status': z.status_zakaza,
                  'oplata': z.status_oplaty, 'skidka': fmt(z.skidka_percent),
                  'priemshik': str(z.id_sotr_priemshika),
                  'klient': str(a.id_klienta), 'klient_id': a.id_klienta_id,
                  'avto': f'{a.gos_nomer} — {a.id_modeli}'},
        'uslugi': [{'id': p.pk, 'nazvanie': p.id_uslugi.nazvanie, 'master': str(p.id_sotrudnika),
                    'kol': p.kolichestvo, 'cena': fmt(p.cena_za_ed), 'summa': fmt(p.summa),
                    'status': p.status_vypolneniya} for p in us],
        'detali': [{'id': p.pk, 'nazvanie': p.id_detali.nazvanie, 'artikul': p.id_detali.artikul,
                    'kol': p.kolichestvo, 'cena': fmt(p.cena_za_ed), 'summa': fmt(p.summa),
                    'garantiya': p.garantiya_dney} for p in ds],
        'itog': {'uslugi': fmt(u), 'detali': fmt(d), 'vsego': fmt(t)},
    })


# ---------------------------------------------------------------- отчёты (функции темы 7)

def parse_date(s, label):
    try:
        return datetime.date.fromisoformat(str(s)), None
    except (ValueError, TypeError):
        return None, f'Укажите дату «{label}»'


def run_sql(sql, params):
    with connection.cursor() as c:
        c.execute(sql, params)
        return [list(map(fmt, r)) for r in c.fetchall()]


@need_login
def report(request, name):
    g = request.GET
    try:
        if name == 'summa_naryada':
            if not str(g.get('zakaz', '')).isdigit():
                return err('Выберите наряд')
            rows = run_sql('SELECT uslugi_cost, detali_cost, total FROM fn_order_total(%s)', [int(g['zakaz'])])
            return JsonResponse({'kolonki': ['Услуги, ₽', 'Детали, ₽', 'Итого со скидкой, ₽'],
                                 'tipy': ['den', 'den', 'den'], 'stroki': rows})

        if name == 'svobodny_master':
            d, e = parse_date(g.get('data'), 'Дата')
            if e:
                return err(e)
            rows = run_sql('''SELECT s.familiya || ' ' || s.imya || COALESCE(' ' || s.otchestvo, ''),
                                     d.nazvanie, s.telefon
                                FROM sotrudnik s JOIN dolzhnost d ON d.id_dolzhnosti = s.id_dolzhnosti
                               WHERE s.id_sotrudnika = fn_first_free_master(%s)''', [d])
            return JsonResponse({'kolonki': ['Мастер', 'Должность', 'Телефон'], 'tipy': ['', '', ''],
                                 'stroki': rows,
                                 'pusto': 'На эту дату свободных мастеров нет — выберите другую дату'})

        if name == 'zakazy_klienta':
            if not str(g.get('klient', '')).isdigit():
                return err('Выберите клиента')
            rows = run_sql('SELECT data_priema, status_zakaza, total FROM fn_client_orders(%s) ORDER BY data_priema DESC',
                           [int(g['klient'])])
            return JsonResponse({'kolonki': ['Дата приёма', 'Статус', 'Сумма, ₽'], 'tipy': ['data', '', 'den'],
                                 'stroki': rows, 'itogo': 2})

        d1, e1 = parse_date(g.get('s'), 'с')
        d2, e2 = parse_date(g.get('po'), 'по')
        if e1 or e2:
            return err(e1 or e2)
        if d2 < d1:
            return err('Дата окончания периода не может быть раньше даты начала')
        if (d2 - d1).days > 400:
            return err('Выберите период не больше года — отчёт строится по миллионам записей')

        if name == 'vyruchka':
            rows = run_sql('SELECT fn_service_revenue(%s, %s)', [d1, d2])
            return JsonResponse({'kolonki': ['Выручка по выполненным услугам, ₽'], 'tipy': ['den'], 'stroki': rows})

        if name == 'dorogie_naryady':
            try:
                mn = Decimal(str(g.get('summa', '')).replace(',', '.'))
                if not mn.is_finite() or mn < 0:
                    raise InvalidOperation
            except InvalidOperation:
                return err('Укажите минимальную сумму числом')
            rows = run_sql('''SELECT klient, gos_nomer, data_priema, status, total
                                FROM fn_big_orders(%s, %s, %s) LIMIT 200''', [mn, d1, d2])
            return JsonResponse({'kolonki': ['Клиент', 'Госномер', 'Дата приёма', 'Статус', 'Сумма, ₽'],
                                 'tipy': ['', '', 'data', '', 'den'], 'stroki': rows, 'itogo': 4,
                                 'primechanie': 'Показаны первые 200 самых дорогих нарядов'})

        if name == 'top_mastera':
            rows = run_sql('SELECT master, dolzhnost, rabot, vyruchka FROM fn_top3_masters(%s, %s)', [d1, d2])
            return JsonResponse({'kolonki': ['Мастер', 'Должность', 'Выполнено работ', 'Выручка, ₽'],
                                 'tipy': ['', '', 'chislo', 'den'], 'stroki': rows, 'mesta': True})

        if name == 'top_uslugi':
            rows = run_sql('SELECT usluga, kategoriya, raz, vyruchka FROM fn_top3_uslugi(%s, %s)', [d1, d2])
            return JsonResponse({'kolonki': ['Услуга', 'Категория', 'Заказана раз', 'Выручка, ₽'],
                                 'tipy': ['', '', 'chislo', 'den'], 'stroki': rows, 'mesta': True})
    except DatabaseError as e:
        return err(db_error_text(e))
    return err('Отчёт не найден', 404)


# ---------------------------------------------------------------- поиск по соединению таблиц

@need_login
def search(request):
    """Поиск нарядов по соединению zakaz–avtomobil–klient–model–marca_avto–sotrudnik.
    Каждое условие добавляется как ФРАГМЕНТ С ПАРАМЕТРОМ, значения — отдельно."""
    g = request.GET
    where, params = [], []

    def like(col, key):
        v = g.get(key, '').strip()[:60]
        if v:
            where.append(f'{col} ILIKE %s')
            params.append('%' + v.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%')

    like("k.familiya || ' ' || k.imya", 'klient')
    like('k.telefon', 'telefon')
    like('a.gos_nomer', 'gos_nomer')
    like('ma.nazvanie', 'marka')
    like('mo.nazvanie', 'model')
    like("s.familiya || ' ' || s.imya", 'priemshik')
    st = g.get('status', '')
    if st:
        if st not in ('принят', 'в работе', 'готов', 'выдан', 'отменён'):
            return err('Неверный статус')
        where.append('z.status_zakaza = %s')
        params.append(st)
    op = g.get('oplata', '')
    if op:
        if op not in ('не оплачен', 'оплачен', 'частично'):
            return err('Неверный статус оплаты')
        where.append('z.status_oplaty = %s')
        params.append(op)
    for key, cond in (('s', 'z.data_priema >= %s'), ('po', 'z.data_priema < %s::date + 1')):
        if g.get(key):
            d, e = parse_date(g.get(key), key)
            if e:
                return err('Неверная дата')
            where.append(cond)
            params.append(d)
    if not where:
        return err('Заполните хотя бы одно условие поиска')

    sql = f'''
        SELECT z.id_zakaza, z.data_priema, k.familiya || ' ' || k.imya, k.telefon,
               ma.nazvanie || ' ' || mo.nazvanie, a.gos_nomer,
               s.familiya || ' ' || s.imya, z.status_zakaza, z.status_oplaty, k.id_klienta
          FROM zakaz z
          JOIN avtomobil a   ON a.id_avtomobilya = z.id_avtomobilya
          JOIN klient k      ON k.id_klienta = a.id_klienta
          JOIN model mo      ON mo.id_modeli = a.id_modeli
          JOIN marca_avto ma ON ma.id_marki = mo.id_marki
          JOIN sotrudnik s   ON s.id_sotrudnika = z.id_sotr_priemshika
         WHERE {' AND '.join(where)}
         ORDER BY z.data_priema DESC
         LIMIT 100'''
    try:
        with connection.cursor() as c:
            c.execute(sql, params)
            rows = [dict(id=r[0], data=fmt(r[1]), klient=r[2], telefon=r[3], avto=r[4], gos_nomer=r[5],
                         priemshik=r[6], status=r[7], oplata=r[8], klient_id=r[9]) for r in c.fetchall()]
    except DatabaseError as e:
        return err(db_error_text(e))
    return JsonResponse({'stroki': rows})


# ---------------------------------------------------------------- ввод через представления (тема 5)

def view_rows(sql, params, cols):
    with connection.cursor() as c:
        c.execute(sql, params)
        return [dict(zip(cols, map(fmt, r))) for r in c.fetchall()]


@need_login
@require_http_methods(['GET', 'POST'])
def v_klient_avtomobil(request):
    """Новый клиент с автомобилем — INSERT в представление (INSTEAD OF-триггер)."""
    if request.method == 'GET':
        q = request.GET.get('poisk', '').strip()[:60]
        cols = ['id_avto', 'id_klienta', 'klient', 'telefon', 'tip', 'marka', 'model', 'gos_nomer', 'god', 'probeg']
        sql = '''SELECT id_avtomobilya, id_klienta, klient, telefon, tip_klienta, marka, model,
                        gos_nomer, god_vypuska, probeg FROM v_klient_avtomobil'''
        params = []
        if q:
            sql += ' WHERE gos_nomer ILIKE %s OR telefon ILIKE %s'
            params = [f'%{q}%', f'%{q}%']
        sql += ' ORDER BY id_avtomobilya DESC LIMIT 25'
        return JsonResponse({'stroki': view_rows(sql, params, cols)})

    d = body(request) or {}
    errors = {}
    fam = str(d.get('familiya', '')).strip()
    imya = str(d.get('imya', '')).strip()
    otch = str(d.get('otchestvo', '')).strip()
    tel = str(d.get('telefon', '')).strip()
    marka = str(d.get('marka', '')).strip()
    model = str(d.get('model', '')).strip()
    nomer = str(d.get('gos_nomer', '')).strip().upper()
    vin = str(d.get('vin', '')).strip().upper()
    tip = d.get('tip_klienta') or 'физлицо'
    if not fam or ' ' in fam or len(fam) > 50: errors['familiya'] = 'Укажите фамилию одним словом'
    if not imya or len(imya) > 50: errors['imya'] = 'Укажите имя'
    if len(otch) > 50: errors['otchestvo'] = 'Слишком длинное отчество'
    if not tel or len(tel) > 20 or not all(ch.isdigit() or ch in '+-() ' for ch in tel):
        errors['telefon'] = 'Телефон: только цифры, пробел, +, -, скобки'
    if tip not in ('физлицо', 'юрлицо'): errors['tip_klienta'] = 'Выберите тип клиента'
    if not marka: errors['marka'] = 'Выберите марку'
    if not model: errors['model'] = 'Выберите модель'
    if not nomer or len(nomer) > 15: errors['gos_nomer'] = 'Укажите госномер (до 15 символов)'
    if len(vin) != 17 or not vin.isalnum(): errors['vin'] = 'Идентификационный номер — ровно 17 латинских букв и цифр'
    try:
        god = int(d.get('god_vypuska'))
        if not 1900 <= god <= datetime.date.today().year + 1:
            raise ValueError
    except (TypeError, ValueError):
        errors['god_vypuska'] = 'Укажите год выпуска'
    try:
        probeg = int(d.get('probeg') or 0)
        if probeg < 0: raise ValueError
    except (TypeError, ValueError):
        errors['probeg'] = 'Пробег — целое неотрицательное число'
    if errors:
        return JsonResponse({'oshibka': 'Исправьте ошибки в форме', 'polya': errors}, status=400)
    try:
        with transaction.atomic(), connection.cursor() as c:
            c.execute('''INSERT INTO v_klient_avtomobil
                           (klient, otchestvo, telefon, tip_klienta, marka, model, gos_nomer, vin, god_vypuska, probeg)
                         VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                         RETURNING id_klienta, id_avtomobilya''',
                      [f'{fam} {imya}', otch, tel, tip, marka, model, nomer, vin, god, probeg])
            kid, aid = c.fetchone()
    except DatabaseError as e:
        return err(db_error_text(e))
    return JsonResponse({'id_klienta': kid, 'id_avtomobilya': aid}, status=201)


@need_login
@require_http_methods(['GET', 'POST'])
def v_zakaz_info(request):
    """Приём автомобиля (INSERT) и журнал нарядов — через представление v_zakaz_info."""
    if request.method == 'GET':
        q = request.GET.get('poisk', '').strip()[:60]
        cols = ['id', 'schet', 'klient', 'avto', 'gos_nomer', 'data', 'plan', 'status', 'oplata']
        sql = '''SELECT id_zakaza, nomer_scheta, klient, avtomobil, gos_nomer, data_priema,
                        plan_vydachi, status_zakaza, status_oplaty FROM v_zakaz_info'''
        params = []
        if q:
            sql += ' WHERE gos_nomer ILIKE %s OR nomer_scheta ILIKE %s'
            params = [f'%{q}%', f'%{q}%']
        sql += ' ORDER BY id_zakaza DESC LIMIT 25'
        return JsonResponse({'stroki': view_rows(sql, params, cols)})

    d = body(request) or {}
    errors = {}
    nomer = str(d.get('gos_nomer', '')).strip().upper()
    if not nomer: errors['gos_nomer'] = 'Укажите госномер автомобиля'
    if not str(d.get('priemshik', '')).isdigit(): errors['priemshik'] = 'Выберите приёмщика'
    plan = None
    if d.get('plan'):
        plan, e = parse_date(d.get('plan'), 'План')
        if e or plan < datetime.date.today():
            errors['plan'] = 'Плановая дата не может быть в прошлом'
    schet = str(d.get('schet', '')).strip()
    if len(schet) > 30: errors['schet'] = 'Не длиннее 30 символов'
    if errors:
        return JsonResponse({'oshibka': 'Исправьте ошибки в форме', 'polya': errors}, status=400)
    try:
        with transaction.atomic(), connection.cursor() as c:
            c.execute('''INSERT INTO v_zakaz_info (gos_nomer, id_sotr_priemshika, plan_vydachi, nomer_scheta)
                         VALUES (%s, %s, %s, %s) RETURNING id_zakaza''',
                      [nomer, int(d['priemshik']), plan, schet])
            zid = c.fetchone()[0]
    except DatabaseError as e:
        return err(db_error_text(e))
    return JsonResponse({'id_zakaza': zid}, status=201)


@need_login
@require_http_methods(['PUT'])
def v_zakaz_info_status(request, pk):
    """Смена статуса наряда через представление (INSTEAD OF UPDATE)."""
    d = body(request) or {}
    st, op = d.get('status'), d.get('oplata')
    if st not in ('принят', 'в работе', 'готов', 'выдан', 'отменён') or op not in ('не оплачен', 'оплачен', 'частично'):
        return err('Выберите статус из списка')
    try:
        with transaction.atomic(), connection.cursor() as c:
            if op == 'оплачен':   # дата оплаты обязательна для выдачи (триггер темы 6)
                c.execute('UPDATE zakaz SET data_oplaty = COALESCE(data_oplaty, CURRENT_DATE) WHERE id_zakaza = %s', [pk])
            c.execute('''UPDATE v_zakaz_info SET status_zakaza = %s, status_oplaty = %s
                          WHERE id_zakaza = %s''', [st, op, pk])
            if c.rowcount == 0:
                return err('Наряд не найден', 404)
    except DatabaseError as e:
        return err(db_error_text(e))
    return JsonResponse({'ok': True})


@need_login
def v_zakaz_stoimost(request, pk):
    """Счёт по наряду: чтение из v_zakaz_stoimost; скидка — UPDATE представления (админ)."""
    cols = ['id', 'schet', 'klient', 'telefon', 'avto', 'gos_nomer', 'data', 'uslugi', 'detali',
            'bez_skidki', 'skidka', 'summa_skidki', 'k_oplate', 'oplata']
    sql = '''SELECT id_zakaza, nomer_scheta, klient, telefon, avtomobil, gos_nomer, data_priema,
                    summa_uslug, summa_detaley, itogo_bez_skidki, skidka_percent, summa_skidki,
                    itogo_k_oplaty, status_oplaty FROM v_zakaz_stoimost WHERE id_zakaza = %s'''
    if request.method == 'PUT':
        if not is_admin(request.user):
            return err('Скидку может менять только администратор', 403)
        d = body(request) or {}
        try:
            sk = Decimal(str(d.get('skidka', '')).replace(',', '.'))
            if not sk.is_finite(): raise InvalidOperation
        except InvalidOperation:
            return err('Скидка — число от 0 до 50')
        op = d.get('oplata')
        if op not in ('не оплачен', 'оплачен', 'частично'):
            return err('Выберите статус оплаты')
        try:
            with transaction.atomic(), connection.cursor() as c:
                c.execute('UPDATE v_zakaz_stoimost SET skidka_percent = %s, status_oplaty = %s WHERE id_zakaza = %s',
                          [sk, op, pk])
        except DatabaseError as e:
            return err(db_error_text(e))
    rows = view_rows(sql, [pk], cols)
    if not rows:
        return err('Наряд не найден', 404)
    return JsonResponse(rows[0])


VYD_VIEWS = {
    'v_zakaz_vydannye': 'Выданные наряды',
    'v_zakaz_opl_local': 'Выданные и оплаченные (проверка LOCAL)',
    'v_zakaz_opl_cascaded': 'Выданные и оплаченные (проверка CASCADED)',
}


@need_admin
@require_http_methods(['GET', 'PUT'])
def v_vydannye(request, view):
    """Корректировка оплаты выданных нарядов через обновляемые представления с CHECK OPTION."""
    if view not in VYD_VIEWS:      # имя представления — только из белого списка
        return err('Представление не найдено', 404)
    if request.method == 'GET':
        q = request.GET.get('poisk', '').strip()[:30]
        cols = ['id', 'schet', 'data', 'status', 'oplata', 'data_oplaty', 'forma', 'skidka']
        sql = f'''SELECT id_zakaza, nomer_scheta, data_priema, status_zakaza, status_oplaty,
                         data_oplaty, forma_oplaty, skidka_percent FROM {view}'''
        params = []
        if q:
            sql += ' WHERE nomer_scheta ILIKE %s'
            params.append(f'%{q}%')
        sql += ' ORDER BY id_zakaza DESC LIMIT 25'
        return JsonResponse({'stroki': view_rows(sql, params, cols)})
    d = body(request) or {}
    if not str(d.get('id', '')).isdigit():
        return err('Не выбран наряд')
    op, forma = d.get('oplata'), d.get('forma') or None
    if op not in ('не оплачен', 'оплачен', 'частично'):
        return err('Выберите статус оплаты')
    if forma not in (None, 'наличные', 'карта', 'перевод'):
        return err('Выберите форму оплаты')
    dop, e = parse_date(d.get('data_oplaty'), 'Дата оплаты') if d.get('data_oplaty') else (None, None)
    if e:
        return err(e)
    try:
        with transaction.atomic(), connection.cursor() as c:
            c.execute(f'''UPDATE {view} SET status_oplaty = %s, forma_oplaty = %s, data_oplaty = %s
                           WHERE id_zakaza = %s''', [op, forma, dop, int(d['id'])])
            if c.rowcount == 0:
                return err('Наряд не найден в этом представлении')
    except DatabaseError as e:
        return err(db_error_text(e))
    return JsonResponse({'ok': True})


# ---------------------------------------------------------------- демонстрация уязвимости

@need_login
def demo_injection(request):
    """Сравнение уязвимого и защищённого поиска клиента по фамилии.
    Уязвимый вариант выполняется в транзакции ТОЛЬКО ДЛЯ ЧТЕНИЯ с откатом,
    поэтому демонстрация не может испортить данные."""
    from django.conf import settings
    fam = request.GET.get('familiya', '')[:300]
    mode = request.GET.get('rezhim', 'zashchita')
    if mode == 'uyazvimo':
        if not settings.DEBUG:
            return err('Демонстрация уязвимости отключена на рабочем сервере', 403)
        sql = ("SELECT familiya || ' ' || imya, telefon, COALESCE(email, '') FROM klient "
               "WHERE familiya = '" + fam + "' LIMIT 50")          # ← ТАК ДЕЛАТЬ НЕЛЬЗЯ
        params = None
    else:
        sql = ("SELECT familiya || ' ' || imya, telefon, COALESCE(email, '') FROM klient "
               "WHERE familiya = %s LIMIT 50")                    # ← параметризованный запрос
        params = [fam]
    try:
        with transaction.atomic(), connection.cursor() as c:
            c.execute('SET TRANSACTION READ ONLY')
            c.execute(sql, params)
            rows = [list(r) for r in c.fetchall()]
            transaction.set_rollback(True)
    except DatabaseError as e:
        return JsonResponse({'sql': sql, 'stroki': [], 'oshibka_bd': db_error_text(e)})
    return JsonResponse({'sql': sql if params is None else sql.replace('%s', '$1') + f'   ← $1 = «{fam}»',
                         'stroki': rows})
