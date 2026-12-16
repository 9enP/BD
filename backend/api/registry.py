"""Описание всех таблиц для интерфейса: русские подписи, типы полей,
что видно пользователю, связи «один ко многим».

Поле: (имя, подпись, тип, параметры)
  тип: str, text, int, dec, date, datetime, choice, fk, email, phone
  параметры: req — обязательное; admin — только администратору;
             max — макс. длина; min/maxv — диапазон чисел; choices;
             to — таблица для fk; auto — вычисляется сервером (только чтение)
"""
from . import models as m

KUZOV = ['седан', 'кроссовер', 'хэтчбек', 'универсал', 'пикап', 'купе', 'минивэн', 'фургон']
STATUS_SOTR = ['активен', 'в отпуске', 'уволен']
STATUS_ZAKAZ = ['принят', 'в работе', 'готов', 'выдан', 'отменён']
STATUS_OPL = ['не оплачен', 'оплачен', 'частично']
FORMA_OPL = ['наличные', 'карта', 'перевод']
STATUS_RAB = ['ожидает', 'в процессе', 'выполнено']
TIP_KL = ['физлицо', 'юрлицо']

TABLES = {
    'marca_avto': dict(
        model=m.MarcaAvto, title='Марки автомобилей', one='марку', group='Автомобили',
        fields=[
            ('nazvanie', 'Название', 'str', dict(req=True, max=50)),
            ('strana', 'Страна', 'str', dict(req=True, max=50)),
        ],
        search=['nazvanie', 'strana'], order=['nazvanie'],
        children=[('model', 'id_marki', 'Модели этой марки')],
    ),
    'model': dict(
        model=m.Model, title='Модели автомобилей', one='модель', group='Автомобили',
        fields=[
            ('id_marki', 'Марка', 'fk', dict(req=True, to='marca_avto')),
            ('nazvanie', 'Модель', 'str', dict(req=True, max=100)),
            ('tip_kuzova', 'Тип кузова', 'choice', dict(choices=KUZOV)),
            ('obem_dvig', 'Объём двигателя, л', 'dec', dict(min=0.5, maxv=9.9)),
            ('god_nach', 'Выпускается с (год)', 'int', dict(min=1900, maxv=2100)),
            ('god_kon', 'Выпускалась до (год)', 'int', dict(min=1900, maxv=2100)),
        ],
        related=['id_marki'], search=['nazvanie', 'id_marki__nazvanie'], order=['id_marki__nazvanie', 'nazvanie'],
        children=[('avtomobil', 'id_modeli', 'Автомобили этой модели')],
    ),
    'kategoriya_uslug': dict(
        model=m.KategoriyaUslug, title='Категории услуг', one='категорию услуг', group='Услуги и детали',
        fields=[
            ('nazvanie', 'Название', 'str', dict(req=True, max=100)),
            ('opisanie', 'Описание', 'text', {}),
        ],
        search=['nazvanie'], order=['nazvanie'],
        children=[('usluga', 'id_kategorii_uslug', 'Услуги этой категории')],
    ),
    'usluga': dict(
        model=m.Usluga, title='Услуги (прайс-лист)', one='услугу', group='Услуги и детали',
        fields=[
            ('id_kategorii_uslug', 'Категория', 'fk', dict(req=True, to='kategoriya_uslug')),
            ('nazvanie', 'Услуга', 'str', dict(req=True, max=150)),
            ('normo_chasy', 'Нормо-часы', 'dec', dict(req=True, min=0, maxv=999)),
            ('stoimost', 'Стоимость, ₽', 'dec', dict(req=True, min=0, maxv=99999999)),
            ('ed_izmereniya', 'Единица измерения', 'str', dict(req=True, max=30)),
        ],
        related=['id_kategorii_uslug'], search=['nazvanie', 'id_kategorii_uslug__nazvanie'],
        order=['id_kategorii_uslug__nazvanie', 'nazvanie'],
        children=[('poziciya_zakaza_usluga', 'id_uslugi', 'В каких нарядах выполнялась')],
    ),
    'kategoriya_detaley': dict(
        model=m.KategoriyaDetaley, title='Категории деталей', one='категорию деталей', group='Услуги и детали',
        fields=[
            ('nazvanie', 'Название', 'str', dict(req=True, max=100)),
            ('opisanie', 'Описание', 'text', {}),
        ],
        search=['nazvanie'], order=['nazvanie'],
        children=[('detal', 'id_kategorii_detaley', 'Детали этой категории')],
    ),
    'proizvoditel': dict(
        model=m.Proizvoditel, title='Производители деталей', one='производителя', group='Услуги и детали',
        fields=[
            ('nazvanie', 'Название', 'str', dict(req=True, max=100)),
            ('strana', 'Страна', 'str', dict(max=50)),
            ('sayt', 'Сайт', 'str', dict(max=150, admin=True)),
            ('kontaktny_email', 'Электронная почта', 'email', dict(max=100, admin=True)),
            ('telefon', 'Телефон', 'phone', dict(max=20, admin=True)),
            ('opisanie', 'Описание', 'text', {}),
        ],
        search=['nazvanie', 'strana'], order=['nazvanie'],
        children=[('detal', 'id_proizvoditelya', 'Детали этого производителя')],
    ),
    'detal': dict(
        model=m.Detal, title='Детали (склад)', one='деталь', group='Услуги и детали',
        fields=[
            ('id_kategorii_detaley', 'Категория', 'fk', dict(req=True, to='kategoriya_detaley')),
            ('id_proizvoditelya', 'Производитель', 'fk', dict(req=True, to='proizvoditel')),
            ('artikul', 'Артикул', 'str', dict(req=True, max=50)),
            ('nazvanie', 'Деталь', 'str', dict(req=True, max=150)),
            ('ed_izmereniya', 'Единица измерения', 'str', dict(req=True, max=20)),
            ('cena_prodazhi', 'Цена продажи, ₽', 'dec', dict(req=True, min=0, maxv=99999999)),
        ],
        related=['id_kategorii_detaley', 'id_proizvoditelya'],
        search=['artikul', 'nazvanie'], order=['-id_detali'],
        children=[('poziciya_zakaza_detal', 'id_detali', 'В каких нарядах использовалась')],
    ),
    'dolzhnost': dict(
        model=m.Dolzhnost, title='Должности', one='должность', group='Персонал', admin_only=True,
        fields=[
            ('nazvanie', 'Должность', 'str', dict(req=True, max=100)),
            ('bazovaya_stavka', 'Базовая ставка, ₽/ч', 'dec', dict(req=True, min=0, maxv=99999999)),
        ],
        search=['nazvanie'], order=['nazvanie'],
        children=[('sotrudnik', 'id_dolzhnosti', 'Сотрудники на этой должности')],
    ),
    'sotrudnik': dict(
        model=m.Sotrudnik, title='Сотрудники', one='сотрудника', group='Персонал',
        fields=[
            ('familiya', 'Фамилия', 'str', dict(req=True, max=50)),
            ('imya', 'Имя', 'str', dict(req=True, max=50)),
            ('otchestvo', 'Отчество', 'str', dict(max=50)),
            ('id_dolzhnosti', 'Должность', 'fk', dict(req=True, to='dolzhnost')),
            ('telefon', 'Телефон', 'phone', dict(max=20, admin=True)),
            ('data_nayma', 'Дата найма', 'date', dict(req=True, admin=True)),
            ('stavka_v_chas', 'Ставка, ₽/ч', 'dec', dict(req=True, min=0, maxv=99999999, admin=True)),
            ('status', 'Статус', 'choice', dict(req=True, choices=STATUS_SOTR)),
        ],
        related=['id_dolzhnosti'], search=['familiya', 'imya'], order=['familiya', 'imya'],
        children=[('poziciya_zakaza_usluga', 'id_sotrudnika', 'Работы, выполненные сотрудником'),
                  ('zakaz', 'id_sotr_priemshika', 'Наряды, принятые сотрудником')],
    ),
    'klient': dict(
        model=m.Klient, title='Клиенты', one='клиента', group='Клиенты и заказы',
        fields=[
            ('familiya', 'Фамилия / название', 'str', dict(req=True, max=50)),
            ('imya', 'Имя / форма', 'str', dict(req=True, max=50)),
            ('otchestvo', 'Отчество', 'str', dict(max=50)),
            ('telefon', 'Телефон', 'phone', dict(req=True, max=20)),
            ('email', 'Электронная почта', 'email', dict(max=100, admin=True)),
            ('adres', 'Адрес', 'text', dict(admin=True)),
            ('data_registracii', 'Дата регистрации', 'date', dict(req=True)),
            ('tip_klienta', 'Тип клиента', 'choice', dict(req=True, choices=TIP_KL)),
            ('inn', 'ИНН', 'str', dict(max=12, admin=True, digits=True)),
        ],
        search=['familiya', 'imya', 'telefon'], order=['-id_klienta'],
        children=[('avtomobil', 'id_klienta', 'Автомобили клиента')],
    ),
    'avtomobil': dict(
        model=m.Avtomobil, title='Автомобили', one='автомобиль', group='Клиенты и заказы',
        fields=[
            ('gos_nomer', 'Госномер', 'str', dict(req=True, max=15, upper=True)),
            ('id_klienta', 'Владелец', 'fk', dict(req=True, to='klient')),
            ('id_modeli', 'Модель', 'fk', dict(req=True, to='model')),
            ('vin', 'Идентификационный номер (17 знаков)', 'str', dict(req=True, max=17, minlen=17, upper=True)),
            ('cvet', 'Цвет', 'str', dict(max=30)),
            ('god_vypuska', 'Год выпуска', 'int', dict(req=True, min=1900, maxv=2100)),
            ('probeg', 'Пробег, км', 'int', dict(req=True, min=0, maxv=9999999)),
        ],
        related=['id_klienta', 'id_modeli', 'id_modeli__id_marki'],
        search=['gos_nomer', 'vin', 'id_klienta__familiya'], order=['-id_avtomobilya'],
        children=[('zakaz', 'id_avtomobilya', 'Заказы-наряды по автомобилю')],
    ),
    'zakaz': dict(
        model=m.Zakaz, title='Заказы-наряды', one='заказ-наряд', group='Клиенты и заказы',
        fields=[
            ('id_avtomobilya', 'Автомобиль', 'fk', dict(req=True, to='avtomobil')),
            ('id_sotr_priemshika', 'Приёмщик', 'fk', dict(req=True, to='sotrudnik')),
            ('data_priema', 'Дата приёма', 'datetime', dict(req=True)),
            ('data_plan_gotovnosti', 'Плановая готовность', 'datetime', {}),
            ('data_fact_vydachi', 'Фактическая выдача', 'datetime', {}),
            ('status_zakaza', 'Статус', 'choice', dict(req=True, choices=STATUS_ZAKAZ)),
            ('probeg_pri_prieme', 'Пробег при приёме, км', 'int', dict(min=0, maxv=9999999)),
            ('skidka_percent', 'Скидка, %', 'dec', dict(req=True, min=0, maxv=50)),
            ('nomer_scheta', 'Номер счёта', 'str', dict(max=30)),
            ('status_oplaty', 'Оплата', 'choice', dict(req=True, choices=STATUS_OPL)),
            ('data_oplaty', 'Дата оплаты', 'date', {}),
            ('forma_oplaty', 'Форма оплаты', 'choice', dict(choices=FORMA_OPL)),
        ],
        related=['id_avtomobilya', 'id_sotr_priemshika'],
        search=['nomer_scheta', 'id_avtomobilya__gos_nomer'], order=['-id_zakaza'],
        children=[('poziciya_zakaza_usluga', 'id_zakaza', 'Услуги в наряде'),
                  ('poziciya_zakaza_detal', 'id_zakaza', 'Детали в наряде')],
    ),
    'poziciya_zakaza_usluga': dict(
        model=m.PoziciyaUsluga, title='Услуги в нарядах', one='услугу в наряд', group='Клиенты и заказы',
        fields=[
            ('id_zakaza', 'Заказ-наряд', 'fk', dict(req=True, to='zakaz')),
            ('id_uslugi', 'Услуга', 'fk', dict(req=True, to='usluga')),
            ('id_sotrudnika', 'Исполнитель', 'fk', dict(req=True, to='sotrudnik')),
            ('kolichestvo', 'Количество', 'int', dict(req=True, min=1, maxv=1000)),
            ('cena_za_ed', 'Цена за единицу, ₽', 'dec', dict(min=0, maxv=99999999,
                                                             hint='Если не указать — возьмётся из прайс-листа')),
            ('summa', 'Сумма, ₽', 'dec', dict(auto=True)),
            ('vremya_fact', 'Фактическое время, ч', 'dec', dict(min=0, maxv=999)),
            ('status_vypolneniya', 'Статус работы', 'choice', dict(req=True, choices=STATUS_RAB)),
        ],
        related=['id_zakaza', 'id_zakaza__id_avtomobilya', 'id_uslugi', 'id_sotrudnika'],
        search=['id_uslugi__nazvanie'], order=['-id_pozicii'],
    ),
    'poziciya_zakaza_detal': dict(
        model=m.PoziciyaDetal, title='Детали в нарядах', one='деталь в наряд', group='Клиенты и заказы',
        fields=[
            ('id_zakaza', 'Заказ-наряд', 'fk', dict(req=True, to='zakaz')),
            ('id_detali', 'Деталь', 'fk', dict(req=True, to='detal')),
            ('kolichestvo', 'Количество', 'int', dict(req=True, min=1, maxv=1000)),
            ('cena_za_ed', 'Цена за единицу, ₽', 'dec', dict(min=0, maxv=99999999,
                                                             hint='Если не указать — возьмётся из склада')),
            ('summa', 'Сумма, ₽', 'dec', dict(auto=True)),
            ('garantiya_dney', 'Гарантия, дней', 'int', dict(req=True, min=0, maxv=3650)),
        ],
        related=['id_zakaza', 'id_zakaza__id_avtomobilya', 'id_detali'],
        search=['id_detali__nazvanie', 'id_detali__artikul'], order=['-id_pozicii'],
    ),
}

# Удаление каскадом (так настроены внешние ключи в БД, см. db/01_*.sql)
CASCADE = {
    'klient': [('avtomobil', 'id_klienta')],
    'avtomobil': [('zakaz', 'id_avtomobilya')],
    'zakaz': [('poziciya_zakaza_usluga', 'id_zakaza'), ('poziciya_zakaza_detal', 'id_zakaza')],
    'marca_avto': [('model', 'id_marki')],
}

# Сколько строк в «больших» таблицах — для них не считаем точное количество
BIG = {'klient', 'avtomobil', 'zakaz', 'poziciya_zakaza_usluga', 'poziciya_zakaza_detal', 'detal'}
