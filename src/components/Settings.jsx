import Modal from "./Modal";
import { defaultSettings } from "../utils/settings";

export default function Settings({ preferences, onChange, provider, onClose }) {
  const providerName = { groq: "Groq", cloudflare: "Cloudflare", openai: "OpenAI" }[provider];
  return (
    <Modal title="Настройки" className="settings" onClose={onClose}>
      <h2>Настройки</h2>
      <p>Для этого браузера</p>
      <label>
        <input type="checkbox" checked={preferences.calendarFirst}
          onChange={(event) => onChange({ ...preferences, calendarFirst: event.target.checked })} />
        При запуске открывать календарь
      </label>
      <label>
        <input type="checkbox" checked={preferences.reduceMotion}
          onChange={(event) => onChange({ ...preferences, reduceMotion: event.target.checked })} />
        Отключить анимацию
      </label>
      <label>
        <input type="checkbox" disabled={!providerName}
          checked={Boolean(providerName && preferences.provider === provider)}
          onChange={(event) => onChange({ ...preferences, provider: event.target.checked ? provider : null })} />
        Объяснять документы с помощью ИИ
      </label>
      <p>{providerName
        ? `${providerName} получает текущий вопрос и найденные фрагменты. Если ничего не найдено, ИИ поможет подобрать слова для поиска. Историю чата и расписание не отправляем. Не указывайте личные данные.`
        : "Внешний ИИ сейчас недоступен. Поиск по материалам Политеха работает без него."}</p>
      <div className="settings-actions">
        <button className="text-button" onClick={() => onChange(defaultSettings)}>Сбросить настройки</button>
        <button className="primary-small" onClick={onClose}>Готово</button>
      </div>
    </Modal>
  );
}
