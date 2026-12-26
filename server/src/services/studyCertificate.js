// Проверенная выдержка на случай, когда в БД есть только справки для соцслужб.
// Документ о прослушанных дисциплинах — другая услуга МФЦ.
const studyCertificate = {
  sourceId: "mfc-student-status",
  sourceTitle: "Московский Политех · Услуги МФЦ",
  sourceUrl: "https://mospolytech.ru/obuchauschimsya/uslugi-mnogofunkcionalnogo-centra/",
  sourceUpdatedAt: "2026-12-27",
  heading: "Справка о статусе обучающегося по месту требования",
  content: "Закажите справку через личный кабинет или обратитесь в любое отделение МФЦ. Срок для обоих вариантов — один рабочий день. Заберите справку в отделении МФЦ. Для получения нужен документ, удостоверяющий личность.",
};

export function asksAboutStudentStatus(question, topic) {
  if (/социал|налог|дисциплин|военкомат|вызов|стипенд|задолжен|медицин/i.test(question)) return false;
  return topic === "certificate" ||
    (/справк/i.test(question) && /статус|по месту требования|с места уч[её]бы|что я учусь/i.test(question));
}

export function selectCertificate(matches) {
  // Приоритет у свежей публикации об этой услуге, а не у копии в приложении.
  const current = matches.find((item) =>
    item.sourceUrl === studyCertificate.sourceUrl &&
    new Date(item.sourceUpdatedAt) >= new Date(studyCertificate.sourceUpdatedAt) &&
    /статус.*обучающегося/i.test(item.heading)
  );
  return current || studyCertificate;
}
