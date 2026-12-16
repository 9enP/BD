import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import DataTable from '../../components/DataTable/DataTable';
import './TablePage.css';

// Сложная форма «один ко многим»: сверху — родительская таблица,
// при выборе строки снизу открываются связанные с ней дочерние записи.
export default function TablePage() {
  const { table } = useParams();
  const { tableMeta } = useApp();
  const meta = tableMeta(table);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState(0);

  useEffect(() => { setSelected(null); setTab(0); }, [table]);

  if (!meta) {
    return (
      <>
        <h1>Справочник недоступен</h1>
        <p>Этот раздел открыт только администратору. <Link to="/">Вернуться на главную</Link></p>
      </>
    );
  }

  const child = meta.children[tab];

  return (
    <>
      <nav className="crumbs" aria-label="Навигация"><Link to="/">Главная</Link> › {meta.group}</nav>
      <h1>{meta.title}</h1>
      {meta.children.length > 0 && (
        <p className="page__lead">
          Нажмите на строку, чтобы увидеть связанные записи: {meta.children.map((c) => c.title.toLowerCase()).join('; ')}.
        </p>
      )}

      <DataTable key={table} tableKey={table}
        onSelect={meta.children.length ? (row, title) => setSelected({ id: row.id, title }) : undefined}
        selectedId={selected?.id} />

      {selected && child && (
        <section className="panel panel_tone_muted table-page__children" aria-live="polite">
          <div className="panel__head">
            <h2>Связанные записи: {selected.title}</h2>
            <button type="button" className="button button_size_small" onClick={() => setSelected(null)}>Скрыть</button>
          </div>
          {meta.children.length > 1 && (
            <div className="tabs" role="tablist">
              {meta.children.map((c, i) => (
                <button key={c.table + c.fk} type="button" role="tab" aria-selected={tab === i}
                  className={'tabs__tab' + (tab === i ? ' tabs__tab_active' : '')} onClick={() => setTab(i)}>
                  {c.title}
                </button>
              ))}
            </div>
          )}
          <DataTable key={child.table + child.fk + selected.id} tableKey={child.table} compact
            title={meta.children.length === 1 ? child.title : undefined}
            parent={{ field: child.fk, id: selected.id, text: selected.title }} />
        </section>
      )}
    </>
  );
}
