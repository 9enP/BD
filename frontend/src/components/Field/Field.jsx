import RefSelect from '../RefSelect/RefSelect';
import './Field.css';

// Одно поле формы. Тип поля приходит с сервера (описание справочника).
export default function Field({ field, value, text, onChange, error }) {
  const id = 'pole-' + field.name;
  const common = {
    id,
    name: field.name,
    className: 'field__input' + (error ? ' field__input_invalid' : ''),
    'aria-invalid': !!error,
    required: !!field.req,
  };
  let control;

  if (field.auto) {
    control = <p className="field__auto">Рассчитывается автоматически</p>;
  } else if (field.type === 'fk') {
    control = (
      <RefSelect table={field.to} value={value} text={text} invalid={!!error}
        onChange={(id2, t) => onChange(id2, t)} />
    );
  } else if (field.type === 'choice') {
    control = (
      <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{field.req ? '— выберите —' : '— не указано —'}</option>
        {field.choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    );
  } else if (field.type === 'text') {
    control = <textarea {...common} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  } else {
    const typeMap = { int: 'number', dec: 'number', date: 'date', datetime: 'datetime-local', email: 'email', phone: 'tel' };
    control = (
      <input
        {...common}
        type={typeMap[field.type] || 'text'}
        value={value ?? ''}
        maxLength={field.max}
        min={field.min}
        max={field.maxv}
        step={field.type === 'dec' ? '0.01' : field.type === 'int' ? '1' : undefined}
        placeholder={field.type === 'phone' ? '+7-900-123-45-67' : undefined}
        onChange={(e) => onChange(field.upper ? e.target.value.toUpperCase() : e.target.value)}
      />
    );
  }

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {field.label}
        {field.req && !field.auto && <span className="field__req" title="Обязательное поле"> *</span>}
      </label>
      {control}
      {field.hint && <p className="field__hint">{field.hint}</p>}
      {error && <p className="field__error">{error}</p>}
    </div>
  );
}
