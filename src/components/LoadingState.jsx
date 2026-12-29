import { useEffect, useState } from "react";

export default function LoadingState({ compact = false, dashboard = false }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  let heading = "Открываем кампус";
  if (compact) heading = dashboard ? "Загружаем расписание" : "Ищем ответ";
  return (
    <div className={`loading-state ${compact ? "loading-state-compact" : ""}`} role="status">
      <span className="campus-orbit" aria-hidden="true">
        <span><i /><i /><i /></span>
      </span>
      <strong>{heading}</strong>
      <span>
        {isSlow
          ? "Сервер отвечает дольше обычного. Пожалуйста, подождите."
          : "Пожалуйста, подождите."}
      </span>
    </div>
  );
}
