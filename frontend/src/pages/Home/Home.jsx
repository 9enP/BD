import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import './Home.css';

export default function Home() {
  const { tables, isAdmin } = useApp();
  const groups = [...new Set(tables.map((t) => t.group))];

  return (
    <>
      <h1>Справочники и данные</h1>
      <p className="page__lead">
        {isAdmin
          ? 'Режим администратора: вы можете просматривать, добавлять, изменять и удалять любые записи.'
          : 'Режим пользователя: вы можете просматривать данные, искать, принимать автомобили в ремонт и строить отчёты. Служебные сведения (ставки, контакты, ИНН) скрыты.'}
      </p>

      <div className="home__quick">
        <Link className="home__tile home__tile_accent" to="/spravochnik/klient">
          <span className="home__tile-title">👤 Клиенты и их заказы</span>
          <span>Выберите клиента — увидите его автомобили и все заказы-наряды</span>
        </Link>
        <Link className="home__tile" to="/poisk">
          <span className="home__tile-title">🔍 Поиск заказов</span>
          <span>По клиенту, телефону, госномеру, марке, приёмщику и датам</span>
        </Link>
        <Link className="home__tile" to="/otchety">
          <span className="home__tile-title">📊 Отчёты</span>
          <span>Выручка, дорогие наряды, лучшие мастера и услуги</span>
        </Link>
        <Link className="home__tile" to="/vvod">
          <span className="home__tile-title">🚗 Приём и оплата</span>
          <span>Новый клиент, приём автомобиля, счёт и оплата</span>
        </Link>
      </div>

      {groups.map((g) => (
        <section key={g} className="home__group">
          <h2>{g}</h2>
          <div className="home__list">
            {tables.filter((t) => t.group === g).map((t) => (
              <Link key={t.key} className="home__item" to={`/spravochnik/${t.key}`}>
                {t.title}
                {t.children.length > 0 && <span className="home__badge">со связями</span>}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
