import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../utils/api';
import { formatDate, formatMoney, formatNumber, STATUS_CLASS, today } from '../../utils/format';
import RefSelect from '../../components/RefSelect/RefSelect';
import Modal from '../../components/Modal/Modal';
import '../Search/Search.css';
import './ViewsInput.css';

const STATUSES = ['принят', 'в работе', 'готов', 'выдан', 'отменён'];
const OPLATA = ['не оплачен', 'оплачен', 'частично'];

function Err({ e }) {
  return e ? <span className="field__error">{e}</span> : null;
}

// ---------- 1. Новый клиент с автомобилем (представление v_klient_avtomobil)
function NewClient() {
  const { notify } = useApp();
  const empty = { familiya: '', imya: '', otchestvo: '', telefon: '', tip_klienta: 'физлицо', marka: '', model: '', modelText: '', gos_nomer: '', vin: '', god_vypuska: '', probeg: '0' };
  const [f, setF] = useState(empty);
  const [errs, setErrs] = useState({});
  const [msg, setMsg] = useState('');
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setErrs((x) => ({ ...x, [k]: '' })); };

  const load = useCallback(() => api('pr/klient-avto/').then((r) => setList(r.stroki)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await api('pr/klient-avto/', { method: 'POST', data: f });
      notify('Клиент и автомобиль сохранены');
      setF(empty); setErrs({});
      load();
      setMsg(r.id_klienta);
    } catch (er) {
      setErrs(er.fields); setMsg('');
      notify(er.message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <section className="panel">
      <h2>🆕 Новый клиент с автомобилем</h2>
      <p className="page__lead">Если клиент с таким телефоном уже есть, автомобиль добавится к нему.</p>
      <form onSubmit={submit} noValidate>
        <div className="search__grid">
          <label className="search__field">Фамилия *<input className="field__input" value={f.familiya} onChange={set('familiya')} maxLength={50} /><Err e={errs.familiya} /></label>
          <label className="search__field">Имя *<input className="field__input" value={f.imya} onChange={set('imya')} maxLength={50} /><Err e={errs.imya} /></label>
          <label className="search__field">Отчество<input className="field__input" value={f.otchestvo} onChange={set('otchestvo')} maxLength={50} /></label>
          <label className="search__field">Телефон *<input className="field__input" type="tel" value={f.telefon} onChange={set('telefon')} placeholder="+7-900-123-45-67" maxLength={20} /><Err e={errs.telefon} /></label>
          <label className="search__field">Тип клиента
            <select className="field__input" value={f.tip_klienta} onChange={set('tip_klienta')}><option>физлицо</option><option>юрлицо</option></select>
          </label>
          <div className="search__field">Модель автомобиля *
            <RefSelect table="model" value={f.model} text={f.modelText} invalid={!!(errs.model || errs.marka)}
              onChange={async (id, t) => {
                const m = await api(`t/model/${id}/`);
                setF((x) => ({ ...x, marka: m.id_marki__text, model: m.nazvanie, modelText: t }));
                setErrs((x) => ({ ...x, model: '', marka: '' }));
              }} />
            <Err e={errs.model || errs.marka} />
          </div>
          <label className="search__field">Госномер *<input className="field__input" value={f.gos_nomer} onChange={(e) => set('gos_nomer')({ target: { value: e.target.value.toUpperCase() } })} placeholder="А123БВ77" maxLength={15} /><Err e={errs.gos_nomer} /></label>
          <label className="search__field">Идентификационный номер (17 знаков) *<input className="field__input" value={f.vin} onChange={(e) => set('vin')({ target: { value: e.target.value.toUpperCase() } })} maxLength={17} /><Err e={errs.vin} /></label>
          <label className="search__field">Год выпуска *<input className="field__input" type="number" min="1900" max="2100" value={f.god_vypuska} onChange={set('god_vypuska')} /><Err e={errs.god_vypuska} /></label>
          <label className="search__field">Пробег, км<input className="field__input" type="number" min="0" value={f.probeg} onChange={set('probeg')} /><Err e={errs.probeg} /></label>
        </div>
        <div className="form-actions">
          <button type="submit" className="button button_type_primary" disabled={busy}>{busy ? 'Сохранение…' : 'Сохранить клиента и автомобиль'}</button>
          {msg && <Link className="button" to={`/klient/${msg}`}>Открыть карточку клиента</Link>}
        </div>
      </form>
      <h3 className="views__subtitle">Последние добавленные</h3>
      <div className="data-table__scroll">
        <table className="data-table__table">
          <thead><tr><th>Клиент</th><th>Телефон</th><th>Тип</th><th>Автомобиль</th><th>Госномер</th><th>Год</th><th className="data-table__num">Пробег, км</th></tr></thead>
          <tbody>{list.slice(0, 5).map((r) => (
            <tr key={r.id_avto}><td><Link to={`/klient/${r.id_klienta}`}>{r.klient}</Link></td><td>{r.telefon}</td><td>{r.tip}</td>
              <td>{r.marka} {r.model}</td><td>{r.gos_nomer}</td><td>{r.god}</td><td className="data-table__num">{formatNumber(r.probeg)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- 2. Приём автомобиля и журнал нарядов (представление v_zakaz_info)
function Reception({ onOpenBill }) {
  const { notify } = useApp();
  const [f, setF] = useState({ gos_nomer: '', gosText: '', priemshik: '', priemText: '', plan: '', schet: '' });
  const [errs, setErrs] = useState({});
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback((poisk = '') => api('pr/zakaz-info/', { params: { poisk } }).then((r) => setList(r.stroki)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('pr/zakaz-info/', { method: 'POST', data: f });
      notify('Автомобиль принят в ремонт, наряд создан');
      setF({ gos_nomer: '', gosText: '', priemshik: f.priemshik, priemText: f.priemText, plan: '', schet: '' });
      setErrs({});
      load();
    } catch (er) {
      setErrs(er.fields);
      notify(er.message, 'error');
    }
  };

  const saveStatus = async () => {
    try {
      await api(`pr/zakaz-info/${editing.id}/`, { method: 'PUT', data: { status: editing.status, oplata: editing.oplata } });
      notify('Статус наряда изменён');
      setEditing(null);
      load(q);
    } catch (er) { notify(er.message, 'error'); }
  };

  return (
    <section className="panel">
      <h2>🚗 Приём автомобиля в ремонт</h2>
      <form onSubmit={submit} noValidate>
        <div className="search__grid">
          <div className="search__field">Автомобиль (госномер) *
            <RefSelect table="avtomobil" value={f.gos_nomer} text={f.gosText} invalid={!!errs.gos_nomer}
              onChange={(_id, t) => setF((x) => ({ ...x, gos_nomer: t.split(' — ')[0], gosText: t }))} />
            <Err e={errs.gos_nomer} />
          </div>
          <div className="search__field">Приёмщик *
            <RefSelect table="sotrudnik" value={f.priemshik} text={f.priemText} invalid={!!errs.priemshik}
              onChange={(id, t) => setF((x) => ({ ...x, priemshik: id, priemText: t }))} />
            <Err e={errs.priemshik} />
          </div>
          <label className="search__field">Плановая готовность<input type="date" min={today()} className="field__input" value={f.plan} onChange={(e) => setF((x) => ({ ...x, plan: e.target.value }))} /><Err e={errs.plan} /></label>
          <label className="search__field">Номер счёта<input className="field__input" value={f.schet} maxLength={30} onChange={(e) => setF((x) => ({ ...x, schet: e.target.value }))} placeholder="можно указать позже" /><Err e={errs.schet} /></label>
        </div>
        <button type="submit" className="button button_type_primary">Принять автомобиль</button>
      </form>

      <div className="panel__head views__subtitle">
        <h3>Журнал нарядов</h3>
        <form className="data-table__search" onSubmit={(e) => { e.preventDefault(); load(q); }}>
          <input className="field__input" type="search" placeholder="Госномер или номер счёта" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="button" type="submit">Найти</button>
        </form>
      </div>
      <div className="data-table__scroll">
        <table className="data-table__table">
          <thead><tr><th>Дата</th><th>Клиент</th><th>Автомобиль</th><th>Госномер</th><th>Счёт</th><th>План</th><th>Статус</th><th>Оплата</th><th>Действия</th></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id}><td>{formatDate(r.data)}</td><td>{r.klient}</td><td>{r.avto}</td><td>{r.gos_nomer}</td><td>{r.schet || '—'}</td><td>{formatDate(r.plan)}</td>
              <td><span className={'status ' + STATUS_CLASS[r.status]}>{r.status}</span></td>
              <td><span className={'status ' + STATUS_CLASS[r.oplata]}>{r.oplata}</span></td>
              <td className="data-table__actions">
                <button type="button" className="button button_size_small" onClick={() => setEditing({ ...r })}>Сменить статус</button>
                <button type="button" className="button button_size_small" onClick={() => onOpenBill(r.id)}>Счёт</button>
              </td></tr>
          ))}</tbody>
        </table>
      </div>
      {editing && (
        <Modal title="Статус наряда" onClose={() => setEditing(null)}>
          <p>{editing.klient}, {editing.avto} ({editing.gos_nomer}), принят {formatDate(editing.data)}</p>
          <label className="search__field">Статус<select className="field__input" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <br />
          <label className="search__field">Оплата<select className="field__input" value={editing.oplata} onChange={(e) => setEditing({ ...editing, oplata: e.target.value })}>{OPLATA.map((s) => <option key={s}>{s}</option>)}</select></label>
          <p className="field__hint">Выдать автомобиль можно только после оплаты.</p>
          <div className="form-actions"><button type="button" className="button button_type_primary" onClick={saveStatus}>Сохранить</button><button type="button" className="button" onClick={() => setEditing(null)}>Отмена</button></div>
        </Modal>
      )}
    </section>
  );
}

// ---------- 3. Счёт по наряду (представление v_zakaz_stoimost)
function Bill({ id, onClose }) {
  const { isAdmin, notify } = useApp();
  const [b, setB] = useState(null);
  const [sk, setSk] = useState('');
  const [op, setOp] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api(`pr/stoimost/${id}/`).then((r) => { setB(r); setSk(String(Number(r.skidka))); setOp(r.oplata); }).catch((e) => setError(e.message));
  }, [id]);

  const save = async () => {
    try {
      const r = await api(`pr/stoimost/${id}/`, { method: 'PUT', data: { skidka: sk, oplata: op } });
      setB(r); setError('');
      notify('Счёт пересчитан');
    } catch (e) { setError(e.message); }
  };

  return (
    <Modal title="Счёт по наряду" onClose={onClose}>
      {error && <p className="alert alert_type_error">{error}</p>}
      {!b ? <p>Загрузка…</p> : (
        <>
          <p><strong>{b.klient}</strong>, {b.telefon}<br />{b.avto}, {b.gos_nomer}<br />Принят {formatDate(b.data)}, счёт {b.schet || 'не выставлен'}</p>
          <table className="data-table__table views__bill">
            <tbody>
              <tr><td>Услуги</td><td className="data-table__num">{formatMoney(b.uslugi)}</td></tr>
              <tr><td>Детали</td><td className="data-table__num">{formatMoney(b.detali)}</td></tr>
              <tr><td>Итого без скидки</td><td className="data-table__num">{formatMoney(b.bez_skidki)}</td></tr>
              <tr><td>Скидка {Number(b.skidka)} %</td><td className="data-table__num">− {formatMoney(b.summa_skidki)}</td></tr>
              <tr><th>К оплате</th><th className="data-table__num">{formatMoney(b.k_oplate)}</th></tr>
            </tbody>
          </table>
          {isAdmin ? (
            <div className="search__grid views__bill-form">
              <label className="search__field">Скидка, %<input type="number" min="0" max="50" step="0.5" className="field__input" value={sk} onChange={(e) => setSk(e.target.value)} /></label>
              <label className="search__field">Оплата<select className="field__input" value={op} onChange={(e) => setOp(e.target.value)}>{OPLATA.map((s) => <option key={s}>{s}</option>)}</select></label>
              <button type="button" className="button button_type_primary" onClick={save}>Пересчитать и сохранить</button>
            </div>
          ) : <p className="field__hint">Скидку может изменить только администратор.</p>}
        </>
      )}
    </Modal>
  );
}

// ---------- 4–6. Выданные наряды: v_zakaz_vydannye / _opl_local / _opl_cascaded
const VYD = [
  { key: 'v_zakaz_vydannye', title: 'Все выданные', hint: 'Без проверки условия: после изменения наряд может пропасть из списка оплаченных.' },
  { key: 'v_zakaz_opl_local', title: 'Оплаченные (проверка местного условия)', hint: 'Нельзя снять отметку «оплачен», но можно сменить остальное.' },
  { key: 'v_zakaz_opl_cascaded', title: 'Оплаченные (каскадная проверка)', hint: 'Строгий режим: запись обязана остаться выданной и оплаченной.' },
];

function Issued() {
  const { notify } = useApp();
  const [view, setView] = useState(VYD[0].key);
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [ed, setEd] = useState(null);
  const load = useCallback(() => api(`pr/vydannye/${view}/`, { params: { poisk: q } }).then((r) => setList(r.stroki)).catch((e) => notify(e.message, 'error')), [view, q, notify]);
  useEffect(() => { load(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    try {
      await api(`pr/vydannye/${view}/`, { method: 'PUT', data: { id: ed.id, oplata: ed.oplata, forma: ed.forma, data_oplaty: ed.data_oplaty } });
      notify('Оплата наряда исправлена');
      setEd(null); load();
    } catch (e) { notify(e.message, 'error'); }
  };
  const cur = VYD.find((v) => v.key === view);

  return (
    <section className="panel">
      <h2>💳 Корректировка оплаты выданных нарядов</h2>
      <div className="tabs" role="tablist">
        {VYD.map((v) => (
          <button key={v.key} type="button" role="tab" aria-selected={view === v.key}
            className={'tabs__tab' + (view === v.key ? ' tabs__tab_active' : '')} onClick={() => setView(v.key)}>{v.title}</button>
        ))}
      </div>
      <p className="alert alert_type_info">{cur.hint}</p>
      <form className="data-table__search views__search" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input className="field__input" type="search" placeholder="Номер счёта" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="button" type="submit">Найти</button>
      </form>
      <div className="data-table__scroll">
        <table className="data-table__table">
          <thead><tr><th>Счёт</th><th>Дата приёма</th><th>Статус</th><th>Оплата</th><th>Дата оплаты</th><th>Форма оплаты</th><th className="data-table__num">Скидка</th><th>Действия</th></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id}><td>{r.schet || '—'}</td><td>{formatDate(r.data)}</td>
              <td><span className={'status ' + STATUS_CLASS[r.status]}>{r.status}</span></td>
              <td><span className={'status ' + STATUS_CLASS[r.oplata]}>{r.oplata}</span></td>
              <td>{formatDate(r.data_oplaty)}</td><td>{r.forma || '—'}</td><td className="data-table__num">{Number(r.skidka)} %</td>
              <td><button type="button" className="button button_size_small" onClick={() => setEd({ ...r, forma: r.forma || '' })}>Исправить оплату</button></td></tr>
          ))}</tbody>
        </table>
      </div>
      {ed && (
        <Modal title={`Оплата по счёту ${ed.schet || ''}`} onClose={() => setEd(null)}>
          <div className="search__grid">
            <label className="search__field">Оплата<select className="field__input" value={ed.oplata} onChange={(e) => setEd({ ...ed, oplata: e.target.value })}>{OPLATA.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="search__field">Форма оплаты<select className="field__input" value={ed.forma} onChange={(e) => setEd({ ...ed, forma: e.target.value })}><option value="">не указана</option><option>наличные</option><option>карта</option><option>перевод</option></select></label>
            <label className="search__field">Дата оплаты<input type="date" className="field__input" value={ed.data_oplaty || ''} onChange={(e) => setEd({ ...ed, data_oplaty: e.target.value })} /></label>
          </div>
          <div className="form-actions"><button type="button" className="button button_type_primary" onClick={save}>Сохранить</button><button type="button" className="button" onClick={() => setEd(null)}>Отмена</button></div>
        </Modal>
      )}
    </section>
  );
}

export default function ViewsInput() {
  const { isAdmin } = useApp();
  const [bill, setBill] = useState(null);
  return (
    <>
      <h1>Приём и оплата</h1>
      <p className="page__lead">Ввод данных идёт через представления базы данных: клиент с автомобилем, приём в ремонт, счёт, оплата выданных нарядов.</p>
      <NewClient />
      <Reception onOpenBill={setBill} />
      {isAdmin && <Issued />}
      {bill && <Bill id={bill} onClose={() => setBill(null)} />}
    </>
  );
}
