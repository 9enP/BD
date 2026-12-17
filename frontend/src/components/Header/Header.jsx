import { NavLink } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import './Header.css';

export default function Header() {
  const { user, isAdmin, demo, signOut } = useApp();
  const link = ({ isActive }) => 'header__link' + (isActive ? ' header__link_active' : '');

  return (
    <header className="header">
      <div className="header__inner">
        <NavLink to="/" className="header__logo">🔧 Автосервис</NavLink>
        <nav className="header__nav" aria-label="Главное меню">
          <NavLink to="/" end className={link}>Главная</NavLink>
          <NavLink to="/spravochnik/klient" className={link}>Клиенты</NavLink>
          <NavLink to="/spravochnik/zakaz" className={link}>Наряды</NavLink>
          <NavLink to="/poisk" className={link}>Поиск</NavLink>
          <NavLink to="/otchety" className={link}>Отчёты</NavLink>
          {isAdmin && <NavLink to="/vvod" className={link}>Приём и оплата</NavLink>}
          {demo && <NavLink to="/uyazvimost" className={link}>Инъекция</NavLink>}
        </nav>
        <div className="header__user">
          <span className={'header__role' + (isAdmin ? ' header__role_admin' : '')}>
            {isAdmin ? 'Администратор' : 'Пользователь'}
          </span>
          <span className="header__name">{user.imya}</span>
          <button type="button" className="button button_size_small" onClick={signOut}>
            Выйти
          </button>
        </div>
      </div>
    </header>
  );
}
