import LoadingState from "./LoadingState";
export default function LoadingBubble() {
  return (
    <div
      className="message assistant-message"
      aria-label="Ассистент готовит ответ"
    >
      <div className="assistant-avatar" aria-hidden="true">
        ПН
      </div>
      <LoadingState compact />
    </div>
  );
}
