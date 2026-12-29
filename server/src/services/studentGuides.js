// Короткие выдержки из официальных инструкций. В импорте МФЦ в один
// фрагмент могут попасть и оформление отпуска, и выход из него.
const mfc = "https://mospolytech.ru/obuchauschimsya/uslugi-mnogofunkcionalnogo-centra/";
const guides = {
  leave: {
    heading: "Как оформить академический отпуск",
    sourceUrl: mfc,
    content: "1. В личном кабинете заполните заявление на академический отпуск и приложите документы, подтверждающие необходимость отпуска.\n2. Если удобнее подать лично, отнесите заявление и документы в любое отделение МФЦ Политеха.\n3. Результат электронной заявки смотрите в личном кабинете. Для обоих способов указан срок от 7 до 12 рабочих дней.",
  },
  resume: {
    heading: "Выход из академического отпуска",
    sourceUrl: mfc,
    content: "Подайте заявление на выход из академического отпуска через личный кабинет или в отделении МФЦ Политеха. Если необходимо, приложите документы, подтверждающие возможность вернуться к учёбе.",
  },
  account: {
    heading: "Восстановление доступа к личному кабинету",
    sourceUrl: "https://help.mospolytech.ru/article/219",
    content: "Если забыли логин или пароль от личного кабинета Политеха, обратитесь в техподдержку университета. Ссылку на форму заявки найдёте в инструкции ниже.",
  },
  lms: {
    heading: "Поддержка LMS",
    sourceUrl: "https://e.mospolytech.ru/old/index.php?p=contact",
    content: "Если не удаётся войти в LMS или возник вопрос по дистанционному обучению, напишите на lms@mospolytech.ru.",
  },
  payments: {
    heading: "Сроки выплаты стипендии",
    sourceUrl: "https://mospolytech.ru/sveden/files/zis/Priloghenie_Pologhenie_o_stipendialynom_obespechenii_k_prikaz_O_vvedenii_v_deistvie_pologheniya_%281231864v3%29_.pdf#page=4",
    content: "Обычно стипендию перечисляют между 25-м числом текущего месяца и 5-м числом следующего. Конкретный срок устанавливают приказом. Данные о вашем личном начислении Навигатору недоступны.",
  },
  moveIn: {
    heading: "Заселение первокурсников в общежитие в 2026 году",
    sourceUrl: "https://mospolytech.ru/news/opublikovan-reyting-predostavleniya-obshchezhitiya-dlya-pervokursnikov-moskovskogo-politekha/",
    content: "Если вам уже выделили место на первом курсе очной формы:\n1. Загрузите медицинские справки в разделе «Заселение в общежитие» в кабинете абитуриента.\n2. После проверки справок подпишите договор найма в кабинете и выберите время приезда.\n3. Возьмите документ, удостоверяющий личность. К моменту заселения договор должен быть подписан.",
  },
};

export function getGuide(key) {
  if (typeof key !== "string" || !Object.hasOwn(guides, key)) return null;
  const guide = guides[key];
  return { ...guide, sourceTitle: guide.heading, sourceId: key, sourceUpdatedAt: "2026-12-29" };
}

export function matchGuide(text) {
  if (/академ(?:ическ[а-яё]*\s+отпуск|отпуск|[ауе]?м?(?![а-яё]))/iu.test(text)) {
    if (/выход|выйти|выхож|вернут|возврат|после академ/i.test(text)) return "resume";
    if (!/стип|общаг|общежит|продл|отказ|отчисл/i.test(text)) return "leave";
  }
  if (/ст[ие]п(?:ух|енд|а(?=\s|$|[?!]))/i.test(text) && /когда|числ|прид[её]т|срок|зачисл|перевед|прилет/i.test(text)) return "payments";
  if (/общаг|общежит/i.test(text) && /засел|всел|заех|заезд/i.test(text)) return "moveIn";
  const trouble = /не (?:могу|пуска|вход|заход|работ|откры)|доступ|войти|зайти|логин|парол|пиш|писать|обрат|помог|поддерж|выкинул|слетел/i.test(text);
  if (trouble && /лмс|lms/i.test(text)) return "lms";
  if (trouble && /(?:^|\s)лк(?![а-яё])|личн[а-яё]*\s+кабинет/i.test(text) && !/справк|заказ|заявлен/i.test(text)) return "account";
  return null;
}
