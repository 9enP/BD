import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../utils/api';
import { formatDateTime, STATUS_CLASS } from '../../utils/format';
import './Search.css';

const EMPTY = { klient: '', telefon: '', gos_nomer: '', marka: '', model: '', priemshik: '', status: '', oplata: '', s: '', po: '' };

// Поиск по соединению таблиц: наряды × автомобили × клиенты × модели × марки × сотрудники
export default function Search() {
  const [f, setF] = useState(EMPTY);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!Object.values(f).some((v) => v.trim())) {
      setError('Заполните хотя бы одно условие поиска');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setRows((await api('poisk/', { params: f })).stroki);
    } catch (er) {
      setError(er.message);
      setRows(null);
    } finally {
      setBusy(false);
    }
  };

  const text = (k, label, ph) => (
    <label className="search__field">{label}
      <input className="field__input" value={f[k]} onChange={set(k)} placeholder={ph} maxLength={60} />
    </label>
  );

  return (
    <>
      <h1>Поиск заказов-нарядов</h1>
      <p className="page__lead">Заполните любые поля — будут найдены наряды, подходящие под все условия сразу. Можно вводить часть слова.</p>

      <form className="panel panel_tone_muted" onSubmit={submit}>
        <div className="search__grid">
          {text('klient', 'Клиент (фамилия, имя)', 'например, Морозов')}
          {text('telefon', 'Телефон клиента', 'например, 911')}
          {text('gos_nomer', 'Госномер', 'например, А123')}
          {text('marka', 'Марка автомобиля', 'например, Toyota')}
          {text('model', 'Модель', 'например, Camry')}
          {text('priemshik', 'Приёмщик (фамилия)', 'например, Смирнова')}
          <label className="search__field">Статус наряда
            <select className="field__input" value={f.status} onChange={set('status')}>
              <option value="">любой</option>
              {['принят', 'в работе', 'готов', 'выдан', 'отменён'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="search__field">Оплата
            <select className="field__input" value={f.oplata} onChange={set('oplata')}>
              <option value="">любая</option>
              {['не оплачен', 'оплачен', 'частично'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="search__field">Принят с<input type="date" className="field__input" value={f.s} onChange={set('s')} /></label>
          <label className="search__field">Принят по<input type="date" className="field__input" value={f.po} onChange={set('po')} /></label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button button_type_primary" disabled={busy}>{busy ? 'Поиск…' : 'Найти'}</button>
          <button type="button" className="button" onClick={() => { setF(EMPTY); setRows(null); setError(''); }}>Очистить</button>
        </div>
      </form>

      {error && <p className="alert alert_type_error">{error}</p>}
      {rows && rows.length === 0 && <p className="empty">Ничего не найдено. Попробуйте ослабить условия.</p>}
      {rows && rows.length > 0 && (
        <>
          <p>Найдено: <strong>{rows.length}</strong>{rows.length === 100 ? ' (показаны первые 100 — уточните условия)' : ''}</p>
          <div className="data-table__scroll">
            <table className="data-table__table">
              <thead><tr><th>Дата приёма</th><th>Клиент</th><th>Телефон</th><th>Автомобиль</th><th>Госномер</th><th>Приёмщик</th><th>Статус</th><th>Оплата</th><th>Действия</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDateTime(r.data)}</td>
                    <td><Link to={`/klient/${r.klient_id}`}>{r.klient}</Link></td>
                    <td>{r.telefon}</td><td>{r.avto}</td><td>{r.gos_nomer}</td><td>{r.priemshik}</td>
                    <td><span className={'status ' + STATUS_CLASS[r.status]}>{r.status}</span></td>
                    <td><span className={'status ' + STATUS_CLASS[r.oplata]}>{r.oplata}</span></td>
                    <td><Link className="button button_size_small" to={`/naryad/${r.id}`}>Открыть</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
