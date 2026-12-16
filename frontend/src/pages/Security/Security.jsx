import { useState } from 'react';
import { api } from '../../utils/api';
import './Security.css';

const ATTACKS = [
  { title: 'Показать всех клиентов', value: "' OR '1'='1" },
  { title: 'Украсть логины и пароли сотрудников', value: "' UNION SELECT username, password, email FROM auth_user --" },
  { title: 'Узнать версию сервера базы', value: "' UNION SELECT version(), current_user, '' --" },
  { title: 'Обычный ввод', value: 'Морозов' },
];

export default function Security() {
  const [value, setValue] = useState(ATTACKS[0].value);
  const [res, setRes] = useState({});

  const run = async (rezhim) => {
    try {
      const r = await api('demo/inekciya/', { params: { familiya: value, rezhim } });
      setRes((x) => ({ ...x, [rezhim]: r }));
    } catch (e) {
      setRes((x) => ({ ...x, [rezhim]: { oshibka_bd: e.message, stroki: [] } }));
    }
  };

  const Result = ({ r, safe }) => r ? (
    <div className={'security__result ' + (safe ? 'security__result_safe' : 'security__result_bad')}>
      <p className="security__label">Запрос, который ушёл в базу:</p>
      <pre className="security__sql">{r.sql}</pre>
      {r.oshibka_bd && <p className="alert alert_type_warning">{r.oshibka_bd}</p>}
      <p><strong>Получено строк: {r.stroki.length}</strong></p>
      {r.stroki.length > 0 && (
        <table className="data-table__table security__table">
          <tbody>{r.stroki.slice(0, 8).map((s, i) => <tr key={i}>{s.map((v, j) => <td key={j}>{String(v).slice(0, 60)}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  ) : null;

  return (
    <>
      <h1>Защита от атак</h1>
      <p className="page__lead">Пример реалистичного ввода, которым можно было бы взломать это приложение, и способ защиты.</p>

      <section className="panel">
        <h2>Уязвимость: внедрение кода в запрос к базе данных (SQL-инъекция)</h2>
        <p>
          В приложении есть поиск клиента по фамилии. Если программист собирает запрос <strong>склейкой строк</strong>,
          например <code>"… WHERE familiya = '" + фамилия + "'"</code>, то кавычка во введённом тексте закрывает строку,
          а всё, что дальше, база выполняет как команду.
        </p>
        <p>Приёмщик (или посторонний, получивший доступ к форме) вводит в поле «Фамилия»:</p>
        <pre className="security__sql">{"' UNION SELECT username, password, email FROM auth_user --"}</pre>
        <p>
          В результате вместо клиентов он получит логины и хэши паролей всех сотрудников из служебной таблицы входа,
          а вводом <code>{"' OR '1'='1"}</code> — выгрузит контакты всей клиентской базы (200 тысяч человек: телефоны, почта, адреса).
        </p>

        <h3>Проверьте сами</h3>
        <div className="security__presets">
          {ATTACKS.map((a) => <button key={a.title} type="button" className="button button_size_small" onClick={() => setValue(a.value)}>{a.title}</button>)}
        </div>
        <label className="field__label" htmlFor="ataka">Значение поля «Фамилия»</label>
        <input id="ataka" className="field__input security__input" value={value} onChange={(e) => setValue(e.target.value)} />
        <div className="form-actions">
          <button type="button" className="button button_type_danger" onClick={() => run('uyazvimo')}>Искать уязвимым способом</button>
          <button type="button" className="button button_type_primary" onClick={() => run('zashchita')}>Искать защищённым способом</button>
        </div>
        <p className="field__hint">Уязвимый вариант выполняется только в учебном режиме и в транзакции «только чтение» с откатом — данные не пострадают.</p>
        <div className="security__compare">
          <Result r={res.uyazvimo} />
          <Result r={res.zashchita} safe />
        </div>
      </section>

      <section className="panel">
        <h2>Как защищено приложение</h2>
        <ol className="security__list">
          <li><strong>Параметризованные запросы.</strong> Во всём приложении значения передаются в базу отдельно от текста запроса (<code>%s</code> в Джанго, <code>$1</code> в базе) или через встроенные средства Джанго. Введённый текст всегда остаётся просто текстом — кавычки и слова <code>UNION</code>, <code>DROP</code> ничего не выполняют.</li>
          <li><strong>Белые списки.</strong> Имена таблиц, полей, сортировки и представлений принимаются только из заранее заданного списка; лишние поля в запросе игнорируются.</li>
          <li><strong>Проверка данных на сервере.</strong> Тип, длина, диапазон, допустимые значения статусов проверяются в Джанго, а затем ещё раз ограничениями базы и триггерами.</li>
          <li><strong>Права проверяются на сервере.</strong> Пользователь не может изменить или удалить запись, даже отправив запрос в обход интерфейса — сервер ответит «доступно только администратору».</li>
          <li><strong>Отдельная учётная запись базы</strong> <code>avtoservis_app</code> без прав суперпользователя: даже при ошибке нельзя удалить таблицы или прочитать другие базы.</li>
          <li><strong>Защита от подделки запросов</strong> (токен в каждом изменяющем запросе), сессия в недоступном для скриптов файле, запрет встраивания страницы в чужие сайты.</li>
          <li><strong>Защита от внедрения скриптов:</strong> Реакт выводит любые данные как текст, поэтому фамилия вида <code>{'<script>…</script>'}</code> отобразится буквально и не выполнится.</li>
          <li><strong>Ограничение попыток входа:</strong> после 5 неверных паролей вход блокируется на 5 минут.</li>
        </ol>
      </section>
    </>
  );
}
