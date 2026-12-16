import { useApp } from '../../context/AppContext';
import './Notice.css';

// Всплывающее уведомление об успехе или ошибке
export default function Notice() {
  const { notice, closeNotice } = useApp();
  if (!notice) return null;
  return (
    <div className={`notice notice_type_${notice.type}`} role="status" aria-live="polite">
      <span>{notice.text}</span>
      <button type="button" className="notice__close" onClick={closeNotice} aria-label="Закрыть">
        ×
      </button>
    </div>
  );
}
