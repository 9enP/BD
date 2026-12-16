const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat('ru-RU');

export function formatMoney(v) {
  if (v === null || v === undefined || v === '') return '—';
  return money.format(Number(v)) + ' ₽';
}

export function formatNumber(v) {
  if (v === null || v === undefined || v === '') return '—';
  return num.format(Number(v));
}

export function formatDate(v) {
  if (!v) return '—';
  const [d] = String(v).split('T');
  const [y, m, day] = d.split('-');
  return `${day}.${m}.${y}`;
}

export function formatDateTime(v) {
  if (!v) return '—';
  const [d, t] = String(v).split('T');
  return t ? `${formatDate(d)} в ${t.slice(0, 5)}` : formatDate(d);
}

export function formatValue(field, row) {
  const v = row[field.name];
  switch (field.type) {
    case 'fk':
      return row[field.name + '__text'] || '—';
    case 'date':
      return formatDate(v);
    case 'datetime':
      return formatDateTime(v);
    case 'dec':
      if (field.label.includes('₽')) return v == null ? '—' : money.format(Number(v));
      return v == null ? '—' : num.format(Number(v));
    case 'int':
      if (field.label.toLowerCase().includes('год')) return v ?? '—';
      return formatNumber(v);
    default:
      return v === null || v === undefined || v === '' ? '—' : String(v);
  }
}

export function today() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// Склонение: plural(5, 'запись', 'записи', 'записей')
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export const STATUS_CLASS = {
  'принят': 'status_new',
  'в работе': 'status_work',
  'готов': 'status_ready',
  'выдан': 'status_done',
  'отменён': 'status_cancel',
  'оплачен': 'status_done',
  'не оплачен': 'status_cancel',
  'частично': 'status_work',
  'выполнено': 'status_done',
  'в процессе': 'status_work',
  'ожидает': 'status_new',
  'активен': 'status_done',
  'в отпуске': 'status_work',
  'уволен': 'status_cancel',
};
