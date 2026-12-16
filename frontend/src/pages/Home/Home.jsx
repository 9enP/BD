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
          : 'Режим пользователя: вы можете просматривать данные, искать и строить отчёты.'}
      </p>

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
