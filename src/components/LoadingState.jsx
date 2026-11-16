import { useEffect, useState } from 'react';

export default function LoadingState({ compact = false }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    // Это сообщение о задержке, а не выдуманный процент выполнения.
    const timer = setTimeout(() => setIsSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={`loading-state ${compact ? 'loading-state-compact' : ''}`} role="status" aria-live="polite">
      <span className="campus-orbit" aria-hidden="true"><i /><i /><i /></span>
      <strong>{compact ? 'Ищем ответ в данных кампуса' : 'Открываем кампус'}</strong>
      <span>{isSlow ? 'Сервер отвечает дольше обычного. Первый запуск после простоя может занять около минуты.' : 'Подключаем расписание и справочники. Можно немного подождать.'}</span>
    </div>
  );
}
