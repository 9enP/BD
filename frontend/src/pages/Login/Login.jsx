import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import './Login.css';

export default function Login() {
  const { signIn } = useApp();
  const [login, setLogin] = useState('');
  const [parol, setParol] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!login.trim() || !parol) {
      setError('Введите логин и пароль');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await signIn(login.trim(), parol);
    } catch (er) {
      setError(er.message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <form className="login__form" onSubmit={submit} noValidate>
        <h1 className="login__title">🔧 Автосервис</h1>
        <p className="login__subtitle">Вход в систему учёта заказов</p>
        {error && <p className="alert alert_type_error">{error}</p>}
        <div className="field">
          <label className="field__label" htmlFor="login">Логин</label>
          <input id="login" className="field__input" autoComplete="username" autoFocus
            value={login} maxLength={150} onChange={(e) => setLogin(e.target.value)} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="parol">Пароль</label>
          <input id="parol" type="password" className="field__input" autoComplete="current-password"
            value={parol} maxLength={200} onChange={(e) => setParol(e.target.value)} />
        </div>
        <button type="submit" className="button button_type_primary login__submit" disabled={busy}>
          {busy ? 'Вход…' : 'Войти'}
        </button>
        <div className="login__hint">
          <p><strong>Учётные записи для проверки:</strong></p>
          <p>Администратор — логин <code>admin</code>, пароль <code>Admin2026!</code></p>
          <p>Пользователь (мастер-приёмщик) — логин <code>master</code>, пароль <code>Master2026!</code></p>
        </div>
      </form>
    </main>
  );
}
