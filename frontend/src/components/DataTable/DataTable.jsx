import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { api } from '../../utils/api';
import { formatNumber, formatValue, plural, STATUS_CLASS } from '../../utils/format';
import RecordForm from '../RecordForm/RecordForm';
import DeleteDialog from '../DeleteDialog/DeleteDialog';
import './DataTable.css';

// Таблица записей справочника: поиск, сортировка, страницы.
// Администратор видит кнопки «Добавить / Изменить / Удалить».
// parent — фильтр по родительской записи (форма «один ко многим»).
export default function DataTable({ tableKey, parent, onSelect, selectedId, compact, title }) {
  const { tableMeta, isAdmin, notify } = useApp();
  const meta = tableMeta(tableKey);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    setError('');
    api(`t/${tableKey}/`, {
      params: {
        str: page,
        poisk: search,
        sort,
        rod_pole: parent?.field,
        rod_id: parent?.id,
      },
    })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [tableKey, page, search, sort, parent?.field, parent?.id]);

  useEffect(() => { load(); }, [load]);

  if (!meta) return <p className="alert alert_type_error">Справочник недоступен</p>;

  // в дочерней таблице не показываем столбец родителя — он и так выбран
  const columns = meta.fields.filter((f) => f.name !== parent?.field);
  const pages = data ? Math.max(1, Math.ceil(data.vsego / data.na_stranice)) : 1;

  const toggleSort = (name) => {
    setSort((s) => (s === name ? '-' + name : s === '-' + name ? '' : name));
    setPage(1);
  };

  const rowTitle = (row) => {
    const f = meta.fields.find((x) => x.type === 'str') || meta.fields[0];
    if (tableKey === 'klient' || tableKey === 'sotrudnik') return `${row.familiya} ${row.imya}`;
    if (tableKey === 'zakaz') return `Наряд от ${formatValue(meta.fields[2], row)}, ${row.id_avtomobilya__text}`;
    return formatValue(f, row);
  };

  const detailLink = (row) => {
    if (tableKey === 'klient') return `/klient/${row.id}`;
    if (tableKey === 'zakaz') return `/naryad/${row.id}`;
    if (tableKey === 'avtomobil') return `/klient/${row.id_klienta}`;
    return null;
  };

  return (
    <section className={'data-table' + (compact ? ' data-table_compact' : '')}>
      <div className="data-table__toolbar">
        {title && <h3 className="data-table__title">{title}</h3>}
        <form className="data-table__search" role="search"
          onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}>
          <input className="field__input" type="search" value={query} maxLength={100}
            placeholder="Поиск…" aria-label="Поиск по таблице"
            onChange={(e) => { setQuery(e.target.value); if (!e.target.value) { setSearch(''); setPage(1); } }} />
          <button type="submit" className="button">Найти</button>
        </form>
        {isAdmin && (
          <button type="button" className="button button_type_primary" onClick={() => setEditing({})}>
            + Добавить {meta.one}
          </button>
        )}
      </div>

      {error && <p className="alert alert_type_error">{error}</p>}
      {!data && !error && <p className="empty">Загрузка…</p>}

      {data && data.stroki.length === 0 && (
        <p className="empty">{search ? 'По вашему запросу ничего не найдено' : 'Записей пока нет'}</p>
      )}

      {data && data.stroki.length > 0 && (
        <div className="data-table__scroll">
          <table className="data-table__table">
            <thead>
              <tr>
                {columns.map((f) => (
                  <th key={f.name} scope="col">
                    <button type="button" className="data-table__sort" onClick={() => toggleSort(f.name)}
                      title="Нажмите, чтобы отсортировать">
                      {f.label}
                      <span aria-hidden="true">{sort === f.name ? ' ▲' : sort === '-' + f.name ? ' ▼' : ''}</span>
                    </button>
                  </th>
                ))}
                <th scope="col" className="data-table__actions-head">Действия</th>
              </tr>
            </thead>
            <tbody>
              {data.stroki.map((row) => (
                <tr key={row.id}
                  className={(onSelect ? 'data-table__row_clickable' : '') + (selectedId === row.id ? ' data-table__row_selected' : '')}
                  onClick={onSelect ? () => onSelect(row, rowTitle(row)) : undefined}>
                  {columns.map((f) => (
                    <td key={f.name} className={['dec', 'int'].includes(f.type) ? 'data-table__num' : ''}>
                      {f.type === 'choice' && row[f.name]
                        ? <span className={'status ' + (STATUS_CLASS[row[f.name]] || '')}>{row[f.name]}</span>
                        : formatValue(f, row)}
                    </td>
                  ))}
                  <td className="data-table__actions" onClick={(e) => e.stopPropagation()}>
                    {onSelect && (
                      <button type="button" className="button button_size_small" onClick={() => onSelect(row, rowTitle(row))}>
                        Показать связанные
                      </button>
                    )}
                    {detailLink(row) && (
                      <Link className="button button_size_small" to={detailLink(row)}>Карточка</Link>
                    )}
                    {isAdmin && (
                      <>
                        <button type="button" className="button button_size_small" onClick={() => setEditing(row)}>Изменить</button>
                        <button type="button" className="button button_size_small button_type_danger" onClick={() => setDeleting(row)}>Удалить</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.vsego > 0 && (
        <div className="data-table__pager">
          <span>
            {data.primerno ? 'Около ' : 'Всего '}
            {formatNumber(data.vsego)} {plural(data.vsego, 'запись', 'записи', 'записей')}
          </span>
          {pages > 1 && (
            <span className="data-table__pages">
              <button type="button" className="button button_size_small" disabled={page <= 1} onClick={() => setPage(1)}>« В начало</button>
              <button type="button" className="button button_size_small" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Назад</button>
              <span>Страница {formatNumber(page)} из {formatNumber(pages)}</span>
              <button type="button" className="button button_size_small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Вперёд ›</button>
            </span>
          )}
        </div>
      )}

      {editing && (
        <RecordForm meta={meta} record={editing.id ? editing : null}
          preset={!editing.id && parent ? { [parent.field]: parent.id, [parent.field + '__text']: parent.text } : null}
          onClose={() => setEditing(null)}
          onSaved={(_s, isNew) => { setEditing(null); notify(isNew ? 'Запись добавлена' : 'Изменения сохранены'); load(); }} />
      )}
      {deleting && (
        <DeleteDialog meta={meta} record={deleting} title={rowTitle(deleting)}
          onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); notify('Запись удалена'); load(); }} />
      )}
    </section>
  );
}
