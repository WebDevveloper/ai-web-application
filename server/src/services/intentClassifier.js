import { extractRoom } from "./directorySearch.js";
import { buildingSearchTerms } from "./searchVocabulary.js";
import { addDays, getIsoDate, isIsoDate } from "../utils/dateTime.js";

const INTENT_PATTERNS = {
  resources: /вебинар|онлайн[ -]занят|ссылк[а-яё]* на (?:лекц|занят)|зум|zoom|поэтаж|план[а-яё]* (?:здан|этаж)|черт[её]ж/i,
  deadline:
    /дедлайн|срок|когда\s+(сдать|сдавать)|до\s+какого|что\s+сдать|конц[ае]\s+недел/i,
  schedule: /расписан|следующ[а-яё]* пар|ближайш[а-яё]* пар|занят|пар[аыуе]|во\s+сколько|какие\s+предмет/i,
  teacher: /преподавател|препод(?:\s|$)|доцент|профессор/i,
  contact:
    /куда\s+обрат|к\s+кому|контакт|телефон|почт[аые]|деканат|учебн[а-яё]*\s+офис|поддержк/i,
  location:
    /где\s+(наход|располож)|как\s+(пройти|добраться|найти)|корпус|аудитори|кабинет|маршрут|сем[её]новск|автозавод|корчаг|пряниш|пряник|михалков|павловск/i,
};

const SEARCH_STOP_WORDS = new Set([
  "где",
  "как",
  "какой",
  "какая",
  "какие",
  "куда",
  "кому",
  "мне",
  "мой",
  "моя",
  "мои",
  "можно",
  "находится",
  "нужно",
  "обратиться",
  "подскажите",
  "пожалуйста",
  "расположен",
  "этот",
  "эта",
]);

export function classifyIntent(question) {
  if (extractRoom(question) && !/пар[а-яё]* |занят|расписан/i.test(question)) return "location";
  if (/к первой|во сколько (?:я |мы )?освобож|рас+писан/i.test(question)) return "schedule";
  if (/личн[а-яё]* кабинет|(?:^|\s)лк(?:\s|[!?,.]|$)/i.test(question) && !/куда обрат|поддержк/i.test(question)) return "knowledge";
  if (/срок/i.test(question) && /справк|оформлен|получени|заявлен/i.test(question)) return "knowledge";
  for (const [intent, pattern] of Object.entries(INTENT_PATTERNS)) {
    if (pattern.test(question)) {
      return intent;
    }
  }

  if (buildingSearchTerms(question).length) return "location";
  return "knowledge";
}

export function extractSearchTerms(question) {
  const aliases = buildingSearchTerms(question);
  const code = extractRoom(question);
  if (code) return [...aliases, code];
  if (aliases.length) {
    const room = question.match(/(?:аудитори[а-яё]*|каб(?:инет)?[а-яё]*\.?)\s*([a-zа-яё-]*\d[a-zа-яё0-9-]*)/iu)?.[1];
    return room ? [...aliases, room.toLocaleLowerCase("ru-RU")] : aliases;
  }
  const locationIdentifier = question.match(
    /(?:корпус|аудитори[яию]|кабинет)\s+[a-zа-яё0-9-]+/iu,
  )?.[0];
  const terms = question
    .toLocaleLowerCase("ru-RU")
    .replace(/[^a-zа-яё0-9-]+/giu, " ")
    .split(/\s+/)
    .filter(
      (term) =>
        term.length >= 2 && !SEARCH_STOP_WORDS.has(term),
    );

  return [
    ...new Set(
      [locationIdentifier?.toLocaleLowerCase("ru-RU"), ...terms].filter(
        Boolean,
      ),
    ),
  ].slice(0, 8);
}

export function extractTeacherQuery(question) {
  const name = question.match(
    /(?:преподавател[а-яё]*|препод|доцент[а-яё]*|профессор[а-яё]*)\s+([а-яё-]{2,})/iu,
  )?.[1];
  return name || null;
}

export function resolveStudyDate(
  question,
  now = new Date(),
  timeZone = "Europe/Moscow",
) {
  const today = getIsoDate(now, timeZone);
  const explicitDate = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (explicitDate) {
    if (!isIsoDate(explicitDate)) {
      const error = new Error(
        "Такой даты не существует. Используйте ГГГГ-ММ-ДД.",
      );
      error.code = "INVALID_INPUT";
      throw error;
    }
    return explicitDate;
  }
  if (/послезавтр[ао]/i.test(question)) return addDays(today, 2);
  return /завтр[ао]/i.test(question) ? addDays(today, 1) : today;
}

export function resolveStudyWeek(
  question,
  now = new Date(),
  timeZone = "Europe/Moscow",
) {
  if (!/недел/i.test(question)) return null;
  const date = resolveStudyDate(question, now, timeZone);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
  let offset = 0;
  if (/следующ[а-яё]*\s+недел/i.test(question)) offset = 7;
  if (/прошл[а-яё]*\s+недел/i.test(question)) offset = -7;
  return addDays(date, 1 - weekday + offset);
}
