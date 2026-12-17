import { useState } from 'react';
import { api } from '../../utils/api';
import { formatDate } from '../../utils/format';
import './Uyazvimost.css';

// Учебный стенд: один ввод — два запроса (уязвимый и защищённый) рядом
const PRESETS = [
  { name: 'Обычный поиск', q: 'Мороз' },
  { name: 'Обход условия', q: "' OR '1'='1' --" },
  { name: 'Скрытые поля клиентов',
    q: "x%' UNION SELECT id_klienta, data_registracii, familiya||' '||imya, email, inn FROM klient --" },
  { name: 'Телефоны и ставки сотрудников',
    q: "x%' UNION SELECT id_sotrudnika, data_nayma, familiya||' '||imya, telefon, stavka_v_chas::text FROM sotrudnik --" },
  { name: 'Логины и хэши паролей',
    q: "x%' UNION SELECT id, date_joined::date, username, password, email FROM auth_user --" },
];

const KOLONKI = ['Номер', 'Дата', 'Имя', 'Значение 1', 'Значение 2'];

function Result({ title, r, safe }) {
  return (
    <div className={'uyazvimost__card ' + (safe ? 'uyazvimost__card_safe' : 'uyazvimost__card_bad')}>
      <h2 className="uyazvimost__card-title">{title}</h2>
      <p className="uyazvimost__label">Запрос, который ушёл в базу:</p>
      <pre className="uyazvimost__sql">{r.sql}</pre>
      {safe && (
        <>
          <p className="uyazvimost__label">Значение параметра (передаётся отдельно, как текст):</p>
          <pre className="uyazvimost__sql">{r.parametr}</pre>
        </>
      )}
      {r.oshibka && <p className="alert alert_type_warning">{r.oshibka}</p>}
      <p className="uyazvimost__count">Получено строк: {r.stroki.length}</p>
      {r.stroki.length > 0 && (
        <div className="data-table__scroll uyazvimost__table">
          <table className="data-table__table">
            <thead><tr>{KOLONKI.map((k) => <th key={k}>{k}</th>)}</tr></thead>
            <tbody>
              {r.stroki.map((row, i) => (
                <tr key={i}>{row.map((v, j) => <td key={j}>{j === 1 && v ? formatDate(v) : v.length > 50 ? v.slice(0, 50) + '…' : v || '—'}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Uyazvimost() {
  const [q, setQ] = useState(PRESETS[1].q);
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (v) => {
    if (!v.trim()) { setError('Введите значение для поиска'); return; }
    setBusy(true); setError('');
    try {
      setRes(await api('demo/injection/', { params: { q: v } }));
    } catch (e) {
      setError(e.message); setRes(null);
    } finally { setBusy(false); }
  };

  return (
    <>
      <h1>Учебный стенд: внедрение кода в запрос</h1>
      <p className="page__lead">
        Поиск наряда по фамилии клиента. Одно и то же значение выполняется двумя способами:
        слева — запрос собран склейкой строк (уязвимо), справа — значение передано параметром (защищено).
        Уязвимый запрос работает в режиме «только чтение» — данные в базе не изменятся.
      </p>

      <form className="panel panel_tone_muted" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <div className="uyazvimost__presets">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className="button button_size_small"
              onClick={() => { setQ(p.q); run(p.q); }}>{p.name}</button>
          ))}
        </div>
        <label className="field__label" htmlFor="vvod">Фамилия клиента</label>
        <input id="vvod" className="field__input uyazvimost__input" value={q} maxLength={300}
          onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        <button type="submit" className="button button_type_primary" disabled={busy}>
          {busy ? 'Поиск…' : 'Найти'}
        </button>
      </form>

      {error && <p className="alert alert_type_error">{error}</p>}
      {res && (
        <div className="uyazvimost__compare">
          <Result title="❌ Уязвимый запрос" r={res.uyazvimyy} />
          <Result title="✅ Защищённый запрос" r={res.bezopasnyy} safe />
        </div>
      )}
    </>
  );
}
