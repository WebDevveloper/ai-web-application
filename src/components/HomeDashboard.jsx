import CampusResources from "./CampusResources";
import LoadingState from "./LoadingState";
import Icon from "./Icon";
import { useState } from "react";

const suggestedQuestions = [
  "Как получить справку о статусе студента?",
  "Где находится главный корпус?",
  "Куда написать, если не работает LMS?",
];

function formatTime(value) {
  return value ? value.slice(0, 5) : "—";
}

export default function HomeDashboard({
  dashboard,
  error,
  groupCode,
  isLoading,
  allowGeneration,
  onAsk,
  onOpenDrawer,
}) {
  const [question, setQuestion] = useState("");
  const lessons = dashboard?.lessons || [];
  const nextDeadline = dashboard?.deadlines?.[0];

  function handleSubmit(event) {
    event.preventDefault();
    const cleanQuestion = question.trim();

    if (cleanQuestion) {
      onAsk(cleanQuestion);
      setQuestion("");
    }
  }

  return (
    <section className="home-view">
      <section className="hero-card">
        <div className="route-art" aria-hidden="true">
          <span className="route-dot dot-a" />
          <span className="route-dot dot-b" />
          <span className="route-dot dot-c" />
        </div>
        <div className="hero-copy">
          <div className="eyebrow">
            <span /> ПОМОЩНИК ПО КАМПУСУ
          </div>
          <h1>
            Чем помочь
            <br />
            сегодня?
          </h1>
          <p>
            Подскажу, где пройдёт пара, как оформить справку и куда обратиться с вопросом.
          </p>
        </div>
        <form className="ask-box" onSubmit={handleSubmit}>
          <div className="question-label">
            <label htmlFor="home-question">Ваш вопрос</label>
            {dashboard?.generationProvider && (
              <button type="button" onClick={() => onOpenDrawer("settings")}>
                {allowGeneration ? "ИИ включён" : "Подключить ИИ"} <Icon name="settings" />
              </button>
            )}
          </div>
          <div className="ask-row">
            <input
              id="home-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Например, где получить справку об обучении?"
            />
            <button
              type="submit"
              aria-label="Отправить вопрос"
              disabled={!question.trim()}
            >
              <Icon name="arrowRight" />
            </button>
          </div>
          <div className="suggestion-row">
            {suggestedQuestions.map((item) => (
              <button key={item} type="button" onClick={() => onAsk(item)}>
                {item}
              </button>
            ))}
          </div>
        </form>
      </section>

      {isLoading && <LoadingState compact dashboard />}
      {error && (
        <div className="dashboard-notice">
          <strong>Данные кампуса пока не загружены.</strong>
          <span>{error}</span>
        </div>
      )}

      <section className="home-grid" aria-busy={isLoading}>
        <article className="card day-card">
          <div className="card-head">
            <div>
              <span className="section-index">01</span>
              <h2>Сегодня</h2>
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => onOpenDrawer("calendar")}
            >
              Вся неделя <Icon name="arrowRight" />
            </button>
          </div>
          {isLoading ? (
            <div className="card-skeleton" />
          ) : lessons.length > 0 ? (
            <div className="timeline">
              {lessons.slice(0, 2).map((lesson, index) => (
                <div
                  className={`timeline-item ${index === 0 ? "current" : ""}`}
                  key={lesson.id}
                >
                  <time>{formatTime(lesson.startTime)}</time>
                  <span className="timeline-node" />
                  <div>
                    <small>{index === 0 ? "ПЕРВАЯ ПАРА" : "ДАЛЕЕ"}</small>
                    <strong>{lesson.subject}</strong>
                    <p>
                      {lesson.room || "Аудитория уточняется"}
                      {lesson.building ? ` · ${lesson.building}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDrawer("campus", { lesson })}
                    aria-label="Корпуса и аудитории"
                  >
                    <Icon name="pin" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-card-text">
              В подключённых данных нет записей на сегодня. Сверьтесь с
              официальным расписанием.
            </p>
          )}
        </article>

        <article className="card deadline-card">
          <div className="card-head">
            <div>
              <span className="section-index coral">02</span>
              <h2>Ближайший срок</h2>
            </div>
            {nextDeadline && <span className="deadline-chip">важно</span>}
          </div>
          {isLoading ? (
            <div className="card-skeleton" />
          ) : nextDeadline ? (
            <div className="deadline-content">
              <div className="date-block">
                <strong>{formatTime(nextDeadline.dueTime)}</strong>
                <span>{nextDeadline.dueLabel}</span>
              </div>
              <h3>{nextDeadline.title}</h3>
              <p>{nextDeadline.subject || `Группа ${groupCode}`}</p>
              <div className="deadline-actions">
                <button
                  className="primary-small"
                  type="button"
                  onClick={() =>
                    onAsk(`Что нужно для выполнения: ${nextDeadline.title}?`)
                  }
                >
                  Условия
                </button>
                <button
                  className="secondary-small"
                  type="button"
                  onClick={() => onOpenDrawer("calendar")}
                >
                  Все сроки
                </button>
              </div>
            </div>
          ) : (
            <p className="empty-card-text">
              В расписании группы пока нет ближайших сроков сдачи.
            </p>
          )}
        </article>

        <article className="card quick-card">
          <div className="card-head">
            <div>
              <span className="section-index mint">03</span>
              <h2>Найти быстро</h2>
            </div>
          </div>
          <div className="quick-links">
            <button type="button" onClick={() => onOpenDrawer("campus")}>
              <i>
                <Icon name="pin" />
              </i>
              <span>
                <strong>Корпус или аудитория</strong>
                <small>Адрес и транспорт</small>
              </span>
              <Icon name="arrowRight" />
            </button>
            <button
              type="button"
              onClick={() => onAsk("Куда написать, если не работает LMS?")}
            >
              <i>
                <Icon name="chat" />
              </i>
              <span>
                <strong>К кому обратиться</strong>
                <small>Контакты поддержки</small>
              </span>
              <Icon name="arrowRight" />
            </button>
            <button
              type="button"
              onClick={() =>
                onAsk("Как получить справку о статусе студента?")
              }
            >
              <i>
                <Icon name="document" />
              </i>
              <span>
                <strong>Документы и справки</strong>
                <small>Порядок получения</small>
              </span>
              <Icon name="arrowRight" />
            </button>
          </div>
        </article>
      </section>
      <CampusResources />
    </section>
  );
}
