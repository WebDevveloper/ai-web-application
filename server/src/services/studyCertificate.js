// Проверенная выдержка на случай, когда в БД есть только справки для соцслужб.
// Документ о прослушанных дисциплинах — другая услуга МФЦ.
const studyCertificate = {
  sourceId: "mfc-student-status",
  sourceTitle: "Московский Политех · Услуги МФЦ",
  sourceUrl: "https://mospolytech.ru/obuchauschimsya/uslugi-mnogofunkcionalnogo-centra/",
  sourceUpdatedAt: "2026-12-27",
  heading: "Справка о статусе обучающегося по месту требования",
  content: "Закажите справку через личный кабинет или обратитесь в любое отделение МФЦ. Срок для обоих вариантов — один рабочий день. При получении справки в отделении МФЦ предъявите документ, удостоверяющий личность.",
};

export function asksAboutStudentStatus(question, topic) {
  if (/социал|налог|дисциплин|военкомат|вызов|стипенд|задолжен|медицин/i.test(question)) return false;
  return topic === "certificate" ||
    (/справк|бумаг|бумажк|подтвержд|подтверд|документ/i.test(question) &&
      /статус|по месту требования|с места уч[её]бы|об обучении|что (?:я )?(?:действительно )?(?:учусь|студент|обучаюсь)|мо[её] обучени/i.test(question));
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

// Короткие ответы относятся только к этой карточке, а не к новым редакциям МФЦ.
export function certificateExcerpt(chunk, question) {
  if (chunk !== studyCertificate) return null;
  const details = [];
  if (/сколько|срок|ждать|долго|когда|делают|готова|времен/i.test(question)) {
    details.push("Справку подготовят за один рабочий день.");
  }
  if (/с собой|взять|принести|нужны документы|какие документы|паспорт/i.test(question)) {
    details.push("В МФЦ возьмите документ, удостоверяющий личность.");
  }
  if (/онлайн|из дома|интернет|личн[а-яё]* кабинет|через лк/i.test(question)) {
    details.push("Заказать можно в личном кабинете. За готовой справкой нужно прийти в МФЦ.");
  } else if (/забра|забир|где получ/i.test(question)) {
    details.push("Заберите справку в отделении МФЦ с документом, удостоверяющим личность.");
  }
  return details.join(" ") || null;
}

// Проверка номера ссылки не ловит подмену этапа выдачи этапом заказа.
export function confusesCertificateSteps(chunk, answer) {
  if (chunk !== studyCertificate) return false;
  return answer.split(/[.!?;\n]/).some(line =>
    /при (?:оформлении|заказе|подаче)|для (?:оформления|заказа|подачи)/i.test(line) &&
    /паспорт|удостоверяющ|документ/i.test(line)
  );
}
