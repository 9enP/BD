import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../utils/api';
import { formatDate, formatMoney, formatNumber, STATUS_CLASS } from '../../utils/format';
import './ClientCard.css';

// Карточка клиента: клиент → его автомобили → все его заказы-наряды
// (заказы берутся функцией темы 7 fn_client_orders)
export default function ClientCard() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api(`klient/${id}/`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <p className="alert alert_type_error">{error}</p>;
  if (!data) return <p className="empty">Загрузка…</p>;
  const k = data.klient;

  return (
    <>
      <nav className="crumbs"><Link to="/spravochnik/klient">Клиенты</Link> › Карточка клиента</nav>
      <h1>{k.fio}</h1>

      <div className="client-card__info panel panel_tone_muted">
        <div><span className="client-card__label">Телефон</span>{k.telefon}</div>
        <div><span className="client-card__label">Тип клиента</span>{k.tip}</div>
        <div><span className="client-card__label">Клиент с</span>{formatDate(k.data)}</div>
        {k.email && <div><span className="client-card__label">Почта</span>{k.email}</div>}
        {k.adres && <div><span className="client-card__label">Адрес</span>{k.adres}</div>}
        <div><span className="client-card__label">Всего заказов на сумму</span><strong>{formatMoney(data.itogo)}</strong></div>
      </div>

      <section className="panel">
        <h2>Автомобили клиента ({data.avtomobili.length})</h2>
        {data.avtomobili.length === 0 ? <p className="empty">Автомобилей нет</p> : (
          <div className="client-card__cars">
            {data.avtomobili.map((a) => (
              <div key={a.id} className="client-card__car">
                <span className="client-card__plate">{a.gos_nomer}</span>
                <span>{a.model}</span>
                <span className="client-card__muted">{a.god} г., {formatNumber(a.probeg)} км{a.cvet ? `, ${a.cvet}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Все заказы-наряды клиента ({data.zakazy.length})</h2>
        {data.zakazy.length === 0 ? <p className="empty">Заказов пока нет</p> : (
          <div className="data-table__scroll">
            <table className="data-table__table">
              <thead>
                <tr>
                  <th>Дата приёма</th><th>Автомобиль</th><th>Номер счёта</th><th>Статус</th><th>Оплата</th>
                  <th className="data-table__num">Сумма</th><th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.zakazy.map((z) => (
                  <tr key={z.id}>
                    <td>{formatDate(z.data)}</td>
                    <td>{z.gos_nomer}</td>
                    <td>{z.schet || 'не выставлен'}</td>
                    <td><span className={'status ' + STATUS_CLASS[z.status]}>{z.status}</span></td>
                    <td><span className={'status ' + STATUS_CLASS[z.oplata]}>{z.oplata}</span></td>
                    <td className="data-table__num">{formatMoney(z.summa)}</td>
                    <td><Link className="button button_size_small" to={`/naryad/${z.id}`}>Открыть наряд</Link></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th colSpan={5}>Итого</th><th className="data-table__num">{formatMoney(data.itogo)}</th><th /></tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
