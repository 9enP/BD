"""Модели поверх существующей БД avtoservis (managed = False: таблицы
созданы SQL-скриптами курса, Django их не создаёт и не меняет)."""
from django.db import models


class MarcaAvto(models.Model):
    id_marki = models.AutoField(primary_key=True)
    nazvanie = models.CharField(max_length=50)
    strana = models.CharField(max_length=50)

    class Meta:
        managed = False
        db_table = 'marca_avto'

    def __str__(self):
        return self.nazvanie


class Model(models.Model):
    id_modeli = models.AutoField(primary_key=True)
    id_marki = models.ForeignKey(MarcaAvto, models.CASCADE, db_column='id_marki')
    nazvanie = models.CharField(max_length=100)
    tip_kuzova = models.CharField(max_length=50, null=True, blank=True)
    obem_dvig = models.DecimalField(max_digits=3, decimal_places=1, null=True, blank=True)
    god_nach = models.IntegerField(null=True, blank=True)
    god_kon = models.IntegerField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'model'

    def __str__(self):
        return f'{self.id_marki.nazvanie} {self.nazvanie}'


class KategoriyaUslug(models.Model):
    id_kategorii_uslug = models.AutoField(primary_key=True)
    nazvanie = models.CharField(max_length=100)
    opisanie = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'kategoriya_uslug'

    def __str__(self):
        return self.nazvanie


class KategoriyaDetaley(models.Model):
    id_kategorii_detaley = models.AutoField(primary_key=True)
    nazvanie = models.CharField(max_length=100)
    opisanie = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'kategoriya_detaley'

    def __str__(self):
        return self.nazvanie


class Proizvoditel(models.Model):
    id_proizvoditelya = models.AutoField(primary_key=True)
    nazvanie = models.CharField(max_length=100)
    strana = models.CharField(max_length=50, null=True, blank=True)
    sayt = models.CharField(max_length=150, null=True, blank=True)
    kontaktny_email = models.CharField(max_length=100, null=True, blank=True)
    telefon = models.CharField(max_length=20, null=True, blank=True)
    opisanie = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'proizvoditel'

    def __str__(self):
        return self.nazvanie


class Dolzhnost(models.Model):
    id_dolzhnosti = models.AutoField(primary_key=True)
    nazvanie = models.CharField(max_length=100)
    bazovaya_stavka = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'dolzhnost'

    def __str__(self):
        return self.nazvanie


class Klient(models.Model):
    id_klienta = models.AutoField(primary_key=True)
    familiya = models.CharField(max_length=50)
    imya = models.CharField(max_length=50)
    otchestvo = models.CharField(max_length=50, null=True, blank=True)
    telefon = models.CharField(max_length=20)
    email = models.CharField(max_length=100, null=True, blank=True)
    adres = models.TextField(null=True, blank=True)
    data_registracii = models.DateField(null=True, blank=True)
    tip_klienta = models.CharField(max_length=20, default='физлицо')
    inn = models.CharField(max_length=12, null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'klient'

    def __str__(self):
        return f'{self.familiya} {self.imya}' + (f' {self.otchestvo}' if self.otchestvo else '') + f', {self.telefon}'


class Usluga(models.Model):
    id_uslugi = models.AutoField(primary_key=True)
    id_kategorii_uslug = models.ForeignKey(KategoriyaUslug, models.PROTECT, db_column='id_kategorii_uslug')
    nazvanie = models.CharField(max_length=150)
    normo_chasy = models.DecimalField(max_digits=5, decimal_places=2)
    stoimost = models.DecimalField(max_digits=10, decimal_places=2)
    ed_izmereniya = models.CharField(max_length=30, default='шт')

    class Meta:
        managed = False
        db_table = 'usluga'

    def __str__(self):
        return self.nazvanie


class Detal(models.Model):
    id_detali = models.AutoField(primary_key=True)
    id_kategorii_detaley = models.ForeignKey(KategoriyaDetaley, models.PROTECT, db_column='id_kategorii_detaley')
    id_proizvoditelya = models.ForeignKey(Proizvoditel, models.PROTECT, db_column='id_proizvoditelya')
    artikul = models.CharField(max_length=50, unique=True)
    nazvanie = models.CharField(max_length=150)
    ed_izmereniya = models.CharField(max_length=20, default='шт')
    cena_prodazhi = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        managed = False
        db_table = 'detal'

    def __str__(self):
        return f'{self.nazvanie} ({self.artikul})'


class Sotrudnik(models.Model):
    id_sotrudnika = models.AutoField(primary_key=True)
    id_dolzhnosti = models.ForeignKey(Dolzhnost, models.PROTECT, db_column='id_dolzhnosti')
    familiya = models.CharField(max_length=50)
    imya = models.CharField(max_length=50)
    otchestvo = models.CharField(max_length=50, null=True, blank=True)
    telefon = models.CharField(max_length=20, null=True, blank=True)
    data_nayma = models.DateField(null=True, blank=True)
    stavka_v_chas = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, default='активен')

    class Meta:
        managed = False
        db_table = 'sotrudnik'

    def __str__(self):
        return f'{self.familiya} {self.imya}' + (f' {self.otchestvo}' if self.otchestvo else '')


class Avtomobil(models.Model):
    id_avtomobilya = models.AutoField(primary_key=True)
    id_klienta = models.ForeignKey(Klient, models.CASCADE, db_column='id_klienta')
    id_modeli = models.ForeignKey(Model, models.PROTECT, db_column='id_modeli')
    gos_nomer = models.CharField(max_length=15, unique=True)
    vin = models.CharField(max_length=17, unique=True)
    cvet = models.CharField(max_length=30, null=True, blank=True)
    god_vypuska = models.IntegerField()
    probeg = models.IntegerField(default=0)

    class Meta:
        managed = False
        db_table = 'avtomobil'

    def __str__(self):
        return f'{self.gos_nomer} — {self.id_modeli}'


class Zakaz(models.Model):
    id_zakaza = models.AutoField(primary_key=True)
    id_avtomobilya = models.ForeignKey(Avtomobil, models.CASCADE, db_column='id_avtomobilya')
    id_sotr_priemshika = models.ForeignKey(Sotrudnik, models.PROTECT, db_column='id_sotr_priemshika')
    data_priema = models.DateTimeField(null=True, blank=True)
    data_plan_gotovnosti = models.DateTimeField(null=True, blank=True)
    data_fact_vydachi = models.DateTimeField(null=True, blank=True)
    status_zakaza = models.CharField(max_length=30, default='принят')
    probeg_pri_prieme = models.IntegerField(null=True, blank=True)
    skidka_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    nomer_scheta = models.CharField(max_length=30, null=True, blank=True)
    status_oplaty = models.CharField(max_length=20, default='не оплачен')
    data_oplaty = models.DateField(null=True, blank=True)
    forma_oplaty = models.CharField(max_length=20, null=True, blank=True)

    class Meta:
        managed = False
        db_table = 'zakaz'

    def __str__(self):
        d = self.data_priema.strftime('%d.%m.%Y') if self.data_priema else ''
        return f'Наряд № {self.id_zakaza} от {d}'


class PoziciyaUsluga(models.Model):
    id_pozicii = models.AutoField(primary_key=True)
    id_zakaza = models.ForeignKey(Zakaz, models.CASCADE, db_column='id_zakaza')
    id_uslugi = models.ForeignKey(Usluga, models.PROTECT, db_column='id_uslugi')
    id_sotrudnika = models.ForeignKey(Sotrudnik, models.PROTECT, db_column='id_sotrudnika')
    kolichestvo = models.IntegerField(default=1)
    cena_za_ed = models.DecimalField(max_digits=10, decimal_places=2)
    summa = models.DecimalField(max_digits=10, decimal_places=2)
    vremya_fact = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    status_vypolneniya = models.CharField(max_length=20, default='ожидает')

    class Meta:
        managed = False
        db_table = 'poziciya_zakaza_usluga'


class PoziciyaDetal(models.Model):
    id_pozicii = models.AutoField(primary_key=True)
    id_zakaza = models.ForeignKey(Zakaz, models.CASCADE, db_column='id_zakaza')
    id_detali = models.ForeignKey(Detal, models.PROTECT, db_column='id_detali')
    kolichestvo = models.IntegerField(default=1)
    cena_za_ed = models.DecimalField(max_digits=10, decimal_places=2)
    summa = models.DecimalField(max_digits=10, decimal_places=2)
    garantiya_dney = models.IntegerField(default=0)

    class Meta:
        managed = False
        db_table = 'poziciya_zakaza_detal'
