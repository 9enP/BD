from django.contrib.auth.models import User, Group
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = 'Создать учётные записи администратора и пользователя (мастер-приёмщик)'

    def handle(self, *args, **kw):
        g, _ = Group.objects.get_or_create(name='Администраторы')
        for login, pwd, first, last, adm in [
            ('admin', 'Admin2026!', 'Елена', 'Смирнова', True),
            ('master', 'Master2026!', 'Алексей', 'Иванов', False),
        ]:
            u, _ = User.objects.get_or_create(username=login)
            u.first_name, u.last_name = first, last
            u.set_password(pwd)
            u.save()
            if adm:
                u.groups.add(g)
            else:
                u.groups.remove(g)
        self.stdout.write('Готово: admin / Admin2026!  и  master / Master2026!')
