import { useState } from 'react';
import Field from '../Field/Field';
import Modal from '../Modal/Modal';
import { api } from '../../utils/api';
import { today } from '../../utils/format';

// Форма добавления / изменения записи любого справочника (для администратора)
export default function RecordForm({ meta, record, preset, onClose, onSaved }) {
  const initial = () => {
    const v = {};
    meta.fields.forEach((f) => {
      if (record) {
        v[f.name] = record[f.name] ?? '';
        if (f.type === 'fk') v[f.name + '__text'] = record[f.name + '__text'];
      } else {
        v[f.name] = '';
        if (f.type === 'date' && f.req) v[f.name] = today();
        if (f.type === 'datetime' && f.req) v[f.name] = today() + 'T09:00';
        if (f.name === 'ed_izmereniya') v[f.name] = 'шт';
        if (f.name === 'kolichestvo') v[f.name] = '1';
        if (f.name === 'skidka_percent' || f.name === 'garantiya_dney' || f.name === 'probeg') v[f.name] = '0';
        if (f.type === 'choice' && f.req) v[f.name] = f.choices[0];
      }
    });
    if (preset) Object.assign(v, preset);
    return v;
  };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [common, setCommon] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (name, val, text) => {
    setValues((p) => ({ ...p, [name]: val, ...(text !== undefined ? { [name + '__text']: text } : {}) }));
    setErrors((p) => ({ ...p, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    meta.fields.forEach((f) => {
      if (f.req && !f.auto && (values[f.name] === '' || values[f.name] === null)) {
        errs[f.name] = `Заполните поле «${f.label}»`;
      }
    });
    if (Object.keys(errs).length) {
      setErrors(errs);
      setCommon('Заполните обязательные поля, отмеченные звёздочкой');
      return;
    }
    setSaving(true);
    setCommon('');
    try {
      const data = {};
      meta.fields.forEach((f) => { if (!f.auto) data[f.name] = values[f.name]; });
      const saved = await api(`t/${meta.key}/` + (record ? `${record.id}/` : ''), {
        method: record ? 'PUT' : 'POST',
        data,
      });
      onSaved(saved, !record);
    } catch (er) {
      setErrors(er.fields);
      setCommon(er.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={(record ? 'Изменить ' : 'Добавить ') + meta.one} onClose={onClose} wide={meta.fields.length > 6}>
      <form onSubmit={submit} noValidate>
        {common && <p className="alert alert_type_error">{common}</p>}
        <div className="field-grid">
          {meta.fields.map((f) => (
            <Field key={f.name} field={f} value={values[f.name]} text={values[f.name + '__text']}
              error={errors[f.name]} onChange={(v, t) => set(f.name, v, t)} />
          ))}
        </div>
        <p className="field__hint">Поля, отмеченные <span className="field__req">*</span>, обязательны для заполнения.</p>
        <div className="form-actions">
          <button type="submit" className="button button_type_primary" disabled={saving}>
            {saving ? 'Сохранение…' : 'Сохранить'}
          </button>
          <button type="button" className="button" onClick={onClose}>Отмена</button>
        </div>
      </form>
    </Modal>
  );
}
