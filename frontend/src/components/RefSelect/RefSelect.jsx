import { useEffect, useRef, useState } from 'react';
import { api } from '../../utils/api';
import './RefSelect.css';

// Выбор записи из справочника с поиском (клиентов 200 тысяч — обычный
// выпадающий список не подходит). Пользователь видит названия, не номера.
export default function RefSelect({ table, value, text, onChange, invalid, placeholder }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setLoading(true);
    const t = setTimeout(() => {
      api(`varianty/${table}/`, { params: { poisk: query } })
        .then((r) => setItems(r.varianty))
        .catch(() => setItems([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [query, open, table]);

  useEffect(() => {
    const close = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div className="ref-select" ref={boxRef}>
      <input
        className={'field__input' + (invalid ? ' field__input_invalid' : '')}
        value={open ? query : text || ''}
        placeholder={placeholder || (value ? text : 'Начните вводить для поиска…')}
        onFocus={() => { setOpen(true); setQuery(''); }}
        onChange={(e) => setQuery(e.target.value)}
      />
      {open && (
        <ul className="ref-select__list" role="listbox">
          {loading && <li className="ref-select__empty">Поиск…</li>}
          {!loading && items.length === 0 && <li className="ref-select__empty">Ничего не найдено</li>}
          {!loading && items.map((it) => (
            <li key={it.id}>
              <button type="button"
                className={'ref-select__item' + (it.id === value ? ' ref-select__item_active' : '')}
                onClick={() => { onChange(it.id, it.text); setOpen(false); }}>
                {it.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
