import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../utils/api';
import { formatDateTime, formatMoney, STATUS_CLASS } from '../../utils/format';
import RecordForm from '../../components/RecordForm/RecordForm';
import './OrderCard.css';

// Карточка наряда: наряд → услуги и детали. Итог — функцией fn_order_total.
export default function OrderCard() {
  const { id } = useParams();
  const { isAdmin, tableMeta, notify } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(null);

  const load = useCallback(() => {
    api(`naryad/${id}/`).then(setData).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="alert alert_type_error">{error}</p>;
  if (!data) return <p className="empty">Загрузка…</p>;
  const z = data.zakaz;
  const parentText = `Наряд № ${z.id}`;

  return (
    <>
      <nav className="crumbs">
        <Link to="/spravochnik/zakaz">Наряды</Link> › <Link to={`/klient/${z.klient_id}`}>{z.klient}</Link> › Наряд
      </nav>
      <h1>Заказ-наряд от {formatDateTime(z.data)}</h1>

      <div className="panel panel_tone_muted order-card__info">
        <div><span className="client-card__label">Клиент</span><Link to={`/klient/${z.klient_id}`}>{z.klient}</Link></div>
        <div><span className="client-card__label">Автомобиль</span>{z.avto}</div>
        <div><span className="client-card__label">Приёмщик</span>{z.priemshik}</div>
        <div><span className="client-card__label">Плановая готовность</span>{formatDateTime(z.plan)}</div>
        <div><span className="client-card__label">Номер счёта</span>{z.schet || 'не выставлен'}</div>
        <div><span className="client-card__label">Статус</span><span className={'status ' + STATUS_CLASS[z.status]}>{z.status}</span></div>
        <div><span className="client-card__label">Оплата</span><span className={'status ' + STATUS_CLASS[z.oplata]}>{z.oplata}</span></div>
      </div>

      <section className="panel">
        <div className="panel__head">
          <h2>Выполняемые услуги</h2>
          {isAdmin && <button type="button" className="button button_type_primary" onClick={() => setAdding('poziciya_zakaza_usluga')}>+ Добавить услугу</button>}
        </div>
        {data.uslugi.length === 0 ? <p className="empty">Услуг в наряде нет</p> : (
          <div className="data-table__scroll">
            <table className="data-table__table">
              <thead><tr><th>Услуга</th><th>Исполнитель</th><th className="data-table__num">Кол-во</th>
                <th className="data-table__num">Цена</th><th className="data-table__num">Сумма</th><th>Статус</th></tr></thead>
              <tbody>
                {data.uslugi.map((u) => (
                  <tr key={u.id}><td>{u.nazvanie}</td><td>{u.master}</td><td className="data-table__num">{u.kol}</td>
                    <td className="data-table__num">{formatMoney(u.cena)}</td><td className="data-table__num">{formatMoney(u.summa)}</td>
                    <td><span className={'status ' + STATUS_CLASS[u.status]}>{u.status}</span></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="panel__head">
          <h2>Использованные детали</h2>
          {isAdmin && <button type="button" className="button button_type_primary" onClick={() => setAdding('poziciya_zakaza_detal')}>+ Добавить деталь</button>}
        </div>
        {data.detali.length === 0 ? <p className="empty">Деталей в наряде нет</p> : (
          <div className="data-table__scroll">
            <table className="data-table__table">
              <thead><tr><th>Деталь</th><th>Артикул</th><th className="data-table__num">Кол-во</th>
                <th className="data-table__num">Цена</th><th className="data-table__num">Сумма</th><th className="data-table__num">Гарантия</th></tr></thead>
              <tbody>
                {data.detali.map((d) => (
                  <tr key={d.id}><td>{d.nazvanie}</td><td>{d.artikul}</td><td className="data-table__num">{d.kol}</td>
                    <td className="data-table__num">{formatMoney(d.cena)}</td><td className="data-table__num">{formatMoney(d.summa)}</td>
                    <td className="data-table__num">{d.garantiya ? `${d.garantiya} дн.` : 'нет'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel order-card__total">
        <div>Услуги: <strong>{formatMoney(data.itog.uslugi)}</strong></div>
        <div>Детали: <strong>{formatMoney(data.itog.detali)}</strong></div>
        <div>Скидка: <strong>{Number(z.skidka)} %</strong></div>
        <div className="order-card__sum">Итого к оплате: {formatMoney(data.itog.vsego)}</div>
      </section>

      {adding && (
        <RecordForm meta={tableMeta(adding)} preset={{ id_zakaza: z.id, id_zakaza__text: parentText }}
          onClose={() => setAdding(null)}
          onSaved={() => { setAdding(null); notify('Позиция добавлена в наряд'); load(); }} />
      )}
    </>
  );
}
