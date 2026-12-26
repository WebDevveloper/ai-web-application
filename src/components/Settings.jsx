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
        ? `Для объяснения отправим текущий вопрос и фрагменты документов в ${provider}. Не указывайте личные данные. Расписание и сроки обрабатываются без внешнего ИИ.`
        : "Внешний ИИ сейчас недоступен. Поиск по материалам Политеха работает без него."}</p>
      <div className="settings-actions">
        <button className="text-button" onClick={() => onChange(defaultSettings)}>Сбросить настройки</button>
        <button className="primary-small" onClick={onClose}>Готово</button>
      </div>
    </Modal>
  );
}
