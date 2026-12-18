import os

from django.contrib.auth.models import User, Group
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = 'Создать учётные записи администратора и пользователя (мастер-приёмщик). Пароли — из .env'

    def handle(self, *args, **kw):
        try:
            admin_pwd = os.environ['ADMIN_PASSWORD']
            master_pwd = os.environ['MASTER_PASSWORD']
        except KeyError as e:
            raise CommandError(
                f'Не задана переменная окружения {e.args[0]}. '
                'Добавьте ADMIN_PASSWORD и MASTER_PASSWORD в файл .env (см. .env.example)')

        g, _ = Group.objects.get_or_create(name='Администраторы')
        for login, pwd, first, last, adm in [
            ('admin', admin_pwd, 'Елена', 'Смирнова', True),
            ('master', master_pwd, 'Алексей', 'Иванов', False),
        ]:
            u, _ = User.objects.get_or_create(username=login)
            u.first_name, u.last_name = first, last
            u.set_password(pwd)
            u.save()
            if adm:
                u.groups.add(g)
            else:
                u.groups.remove(g)
        self.stdout.write('Готово: учётные записи admin и master обновлены (пароли взяты из .env)')
