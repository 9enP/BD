import { useState } from 'react';
import { api } from '../../utils/api';
import { formatDate, formatMoney, formatNumber, today } from '../../utils/format';
import RefSelect from '../../components/RefSelect/RefSelect';
import './Reports.css';

// Каждый отчёт — вызов хранимой функции из темы 7 (+ 2 отчёта «топ-3»)
const REPORTS = [
  { key: 'vyruchka', icon: '💰', title: 'Выручка за период', text: 'Сумма по всем выполненным услугам нарядов, принятых в выбранный период', params: ['period'] },
  { key: 'dorogie_naryady', icon: '📈', title: 'Дорогие наряды', text: 'Наряды дороже заданной суммы за период — для маркетинга и отчётности', params: ['period', 'summa'] },
  { key: 'top_mastera', icon: '🏆', title: 'Топ-3 мастера', text: 'Три мастера с наибольшей выручкой по выполненным работам за период', params: ['period'] },
  { key: 'top_uslugi', icon: '⭐', title: 'Топ-3 услуги', text: 'Три самые доходные услуги за период', params: ['period'] },
  { key: 'summa_naryada', icon: '🧾', title: 'Расчёт суммы наряда', text: 'Раскладывает наряд на услуги, детали и итог со скидкой', params: ['zakaz'] },
  { key: 'zakazy_klienta', icon: '👤', title: 'Заказы клиента', text: 'Все наряды выбранного клиента с датами, статусами и суммами', params: ['klient'] },
  { key: 'svobodny_master', icon: '🔧', title: 'Свободный мастер на дату', text: 'Первый активный мастер без незавершённых работ на выбранную дату', params: ['data'] },
];

function cell(v, type) {
  if (type === 'den') return formatMoney(v);
  if (type === 'data') return formatDate(v);
  if (type === 'chislo') return formatNumber(v);
  return v ?? '—';
}

function ReportCard({ rep }) {
  const [p, setP] = useState({ s: '2024-03-01', po: '2024-03-31', summa: '5000', data: today() });
  const [refText, setRefText] = useState('');
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));

  const run = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setRes(null);
    try {
      setRes(await api(`otchet/${rep.key}/`, { params: p }));
    } catch (er) {
      setError(er.message);
    } finally {
      setBusy(false);
    }
  };

  const total = res && res.itogo !== undefined
    ? res.stroki.reduce((s, r) => s + Number(r[res.itogo] || 0), 0) : null;

  return (
    <article className="report panel">
      <h2 className="report__title">{rep.icon} {rep.title}</h2>
      <p className="report__text">{rep.text}</p>
      <form className="report__form" onSubmit={run}>
        {rep.params.includes('period') && (
          <>
            <label className="report__param">С даты<input type="date" className="field__input" value={p.s} onChange={(e) => set('s', e.target.value)} required /></label>
            <label className="report__param">По дату<input type="date" className="field__input" value={p.po} onChange={(e) => set('po', e.target.value)} required /></label>
          </>
        )}
        {rep.params.includes('summa') && (
          <label className="report__param">Сумма от, ₽<input type="number" min="0" step="100" className="field__input" value={p.summa} onChange={(e) => set('summa', e.target.value)} required /></label>
        )}
        {rep.params.includes('data') && (
          <label className="report__param">Дата<input type="date" className="field__input" min={today()} value={p.data} onChange={(e) => set('data', e.target.value)} required /></label>
        )}
        {rep.params.includes('zakaz') && (
          <div className="report__param report__param_wide">Наряд (номер или счёт)
            <RefSelect table="zakaz" value={p.zakaz} text={refText} onChange={(v, t) => { set('zakaz', v); setRefText(t); }} />
          </div>
        )}
        {rep.params.includes('klient') && (
          <div className="report__param report__param_wide">Клиент (фамилия или телефон)
            <RefSelect table="klient" value={p.klient} text={refText} onChange={(v, t) => { set('klient', v); setRefText(t); }} />
          </div>
        )}
        <button type="submit" className="button button_type_primary report__run" disabled={busy}>
          {busy ? 'Формирование…' : 'Сформировать отчёт'}
        </button>
      </form>

      {error && <p className="alert alert_type_error">{error}</p>}
      {res && res.stroki.length === 0 && <p className="alert alert_type_info">{res.pusto || 'По выбранным условиям данных нет'}</p>}
      {res && res.stroki.length > 0 && res.stroki.length === 1 && res.kolonki.length <= 3 && !res.mesta ? (
        <div className="report__big">
          {res.kolonki.map((k, i) => (
            <div key={k} className="report__big-item"><span>{k}</span><strong>{cell(res.stroki[0][i], res.tipy[i])}</strong></div>
          ))}
        </div>
      ) : res && res.stroki.length > 0 && (
        <div className="data-table__scroll report__table">
          <table className="data-table__table">
            <thead><tr>{res.mesta && <th>Место</th>}{res.kolonki.map((k, i) => <th key={k} className={res.tipy[i] === 'den' || res.tipy[i] === 'chislo' ? 'data-table__num' : ''}>{k}</th>)}</tr></thead>
            <tbody>
              {res.stroki.map((r, j) => (
                <tr key={j}>
                  {res.mesta && <td className="report__place">{['🥇', '🥈', '🥉'][j] || j + 1}</td>}
                  {r.map((v, i) => <td key={i} className={res.tipy[i] === 'den' || res.tipy[i] === 'chislo' ? 'data-table__num' : ''}>{cell(v, res.tipy[i])}</td>)}
                </tr>
              ))}
            </tbody>
            {total !== null && (
              <tfoot><tr><th colSpan={res.itogo}>Итого ({formatNumber(res.stroki.length)})</th><th className="data-table__num">{formatMoney(total)}</th>{res.kolonki.length > res.itogo + 1 && <th colSpan={res.kolonki.length - res.itogo - 1} />}</tr></tfoot>
            )}
          </table>
        </div>
      )}
      {res?.primechanie && res.stroki.length >= 200 && <p className="field__hint">{res.primechanie}</p>}
    </article>
  );
}

export default function Reports() {
  return (
    <>
      <h1>Отчёты</h1>
      <p className="page__lead">Выберите параметры и нажмите «Сформировать отчёт». В базе есть данные за период с октября 2023 года.</p>
      <div className="reports">
        {REPORTS.map((r) => <ReportCard key={r.key} rep={r} />)}
      </div>
    </>
  );
}
