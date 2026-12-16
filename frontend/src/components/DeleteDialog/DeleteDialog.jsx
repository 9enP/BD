import { useEffect, useState } from 'react';
import Modal from '../Modal/Modal';
import { api } from '../../utils/api';
import { plural } from '../../utils/format';
import './DeleteDialog.css';

// Удаление в три шага: 1) что удаляется и что удалится вместе с записью;
// 2) повторное предупреждение; 3) ввод слова УДАЛИТЬ.
export default function DeleteDialog({ meta, record, title, onClose, onDeleted }) {
  const [step, setStep] = useState(1);
  const [linked, setLinked] = useState(null);
  const [word, setWord] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`t/${meta.key}/${record.id}/svyazi/`)
      .then((r) => setLinked(r.svyazannye))
      .catch((e) => setError(e.message));
  }, [meta.key, record.id]);

  const total = linked ? linked.reduce((s, x) => s + x.kolichestvo, 0) : 0;

  const doDelete = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`t/${meta.key}/${record.id}/`, { method: 'DELETE', data: { podtverzhdenie: word.trim().toUpperCase() } });
      onDeleted();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={`Удаление: ${meta.one}`} onClose={onClose}>
      <div className="delete-dialog">
        <ol className="delete-dialog__steps">
          {['Проверка', 'Предупреждение', 'Подтверждение'].map((s, i) => (
            <li key={s} className={'delete-dialog__step' + (step === i + 1 ? ' delete-dialog__step_active' : '')}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>

        <p className="delete-dialog__record">«{title}»</p>
        {error && <p className="alert alert_type_error">{error}</p>}

        {step === 1 && (
          <>
            {linked === null && !error && <p>Проверяем связанные данные…</p>}
            {linked && linked.length === 0 && (
              <p className="alert alert_type_info">Связанных записей нет. Будет удалена только эта запись.</p>
            )}
            {linked && linked.length > 0 && (
              <div className="alert alert_type_warning">
                <p><strong>Вместе с записью будут удалены связанные данные:</strong></p>
                <ul>
                  {linked.map((l) => (
                    <li key={l.tablica}>{l.tablica}: {l.kolichestvo} {plural(l.kolichestvo, 'запись', 'записи', 'записей')}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="form-actions">
              <button type="button" className="button button_type_danger" disabled={linked === null}
                onClick={() => setStep(2)}>Продолжить удаление</button>
              <button type="button" className="button button_type_primary" onClick={onClose}>Отмена</button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="alert alert_type_error">
              <p><strong>Внимание! Удаление необратимо.</strong></p>
              <p>
                Восстановить {total > 0 ? `запись и ещё ${total} ${plural(total, 'связанную запись', 'связанные записи', 'связанных записей')}` : 'запись'} будет невозможно.
                {total > 0 && ' История заказов этого клиента пропадёт из всех отчётов.'}
              </p>
              <p>Вы действительно хотите продолжить?</p>
            </div>
            <div className="form-actions">
              <button type="button" className="button button_type_danger" onClick={() => setStep(3)}>Да, я понимаю последствия</button>
              <button type="button" className="button button_type_primary" onClick={onClose}>Нет, отменить</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <label className="field__label" htmlFor="slovo">
              Для окончательного подтверждения введите слово <strong>УДАЛИТЬ</strong>:
            </label>
            <input id="slovo" className="field__input delete-dialog__word" value={word} autoFocus
              onChange={(e) => setWord(e.target.value)} autoComplete="off" />
            <div className="form-actions">
              <button type="button" className="button button_type_danger-filled"
                disabled={word.trim().toUpperCase() !== 'УДАЛИТЬ' || busy} onClick={doDelete}>
                {busy ? 'Удаление…' : 'Удалить окончательно'}
              </button>
              <button type="button" className="button button_type_primary" onClick={onClose}>Отмена</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
