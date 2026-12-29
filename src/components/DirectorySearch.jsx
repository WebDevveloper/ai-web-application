import { useEffect, useState } from "react";
import { searchDirectory } from "../api/campusApi";
import Icon from "./Icon";

export default function DirectorySearch({ kind, onSelectLocation, initialQuery = "" }) {
  const [query, setQuery] = useState(initialQuery);
  const [submitted, setSubmitted] = useState(initialQuery);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(Boolean(initialQuery));
  const isTeacherSearch = kind === "teachers";

  function handleSubmit(event) {
    event.preventDefault();
    if (!query.trim() || isLoading) return;
    setError("");
    setResults(null);
    setIsLoading(true);
    setSubmitted(query.trim());
  }

  useEffect(() => {
    if (!submitted) return;
    let cancelled = false;
    searchDirectory(kind, submitted)
      .then(({ results }) => {
        if (!cancelled) setResults(results);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
          setSubmitted("");
        }
      });
    return () => { cancelled = true; };
  }, [kind, submitted]);

  return (
    <section
      aria-label={isTeacherSearch ? "Поиск преподавателя" : "Поиск аудитории"}
    >
      <form className="directory-search" onSubmit={handleSubmit}>
        <label htmlFor={`directory-${kind}`}>
          {isTeacherSearch ? "Фамилия преподавателя" : "Аудитория или корпус"}
        </label>
        <input
          id={`directory-${kind}`}
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={
            isTeacherSearch ? "Например, Зайцев" : "Например, АВ 2304, Д108 или БС"
          }
        />
        <button
          className="primary-small"
          type="submit"
          disabled={isLoading || !query.trim()}
        >
          {isLoading ? "Ищем…" : "Найти"}
        </button>
      </form>
      <div aria-live="polite">
        {error && <p className="error-banner">{error}</p>}
        {results?.length === 0 && (
          <p>{isTeacherSearch
            ? "Не нашли преподавателя. Попробуйте первые буквы фамилии."
            : "В справочнике нет совпадений. Попробуйте только номер без букв или выберите корпус ниже."}</p>
        )}
        {results?.[0]?.roomMissing && (
          <p>Этой аудитории нет в справочнике. По буквам в номере нашли корпус:</p>
        )}
        {results?.[0]?.approximate && <p>Точного совпадения нет. Возможно, вы имели в виду:</p>}
        {results?.map((item) => (
          <div className="drawer-item" key={item.id}>
            <small>ИЗ ЗАГРУЖЕННОГО СПРАВОЧНИКА</small>
            <strong>
              {isTeacherSearch ? item.fullName : item.roomMissing ? item.building : `Аудитория ${item.room}`}
            </strong>
            {isTeacherSearch ? (
              <>
                <span>
                  {[item.department, item.position].filter(Boolean).join(" · ")}
                </span>
                <span>{item.email || "Email не указан"}</span>
                {item.subjects?.length > 0 && (
                  <span>{item.subjects.join(", ")}</span>
                )}
              </>
            ) : (
              <>
                {!item.roomMissing && <span>{item.building || "Корпус не указан"}</span>}
                <span>
                  {[item.address, item.transport].filter(Boolean).join(" · ")}
                </span>
                {item.address && onSelectLocation && (
                  <button
                    className="secondary-button"
                    onClick={() => onSelectLocation(item)}
                  >
                    <Icon name="pin" />
                    Показать корпус на карте
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
