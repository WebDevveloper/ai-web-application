import Icon from "./Icon";
import { useEffect, useRef } from "react";

export default function ChatComposer({ value, onChange, onSubmit, isLoading, aiStatus, onSettings }) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) {
      return;
    }

    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 140)}px`;
  }, [value]);

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSubmit();
    }
  }

  return (
    <div className="chat-composer-wrap">
      <div className="chat-composer">
        <textarea
          ref={textareaRef}
          value={value}
          rows={1}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
          placeholder="Напишите вопрос о кампусе…"
        />
        <button
          className="send-button"
          type="button"
          onClick={onSubmit}
          disabled={isLoading || !value.trim()}
          aria-label="Отправить сообщение"
        >
          <Icon name="arrowRight" />
        </button>
      </div>
      <div className="composer-note">
        {aiStatus && <button type="button" onClick={onSettings}>{aiStatus}</button>}
        <span>Сверяйте важные детали с источниками.</span>
      </div>
    </div>
  );
}
