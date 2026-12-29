import { getGuide } from "./studentGuides.js";
import { isIsoDate } from "../utils/dateTime.js";
import { buildingSearchTerms } from "./searchVocabulary.js";

export function smallTalk(question) {
  const text = question.toLowerCase().replace(/[.,!?…]+/g, "").trim();
  if (/^(?:(?:привет|ну|а|и|слушай)\s+)*(?:как (?:у тебя )?(?:дела|делишки|настроение|жизнь)|как (?:ты|сам)|как поживаешь|что нового)$/i.test(text)) {
    return { answer: "Всё хорошо, спасибо! А у тебя как? Если есть вопрос по учёбе, задавай.", answerType: "smallTalk", sources: [], actions: [] };
  }
  if (/^(хорошо|отлично|нормально|норм|вс[её] хорошо|тоже хорошо|супер)( спасибо)?$/i.test(text)) {
    return { answer: "Рад слышать! Что хочешь узнать про Политех?", answerType: "smallTalk", sources: [], actions: [] };
  }
  if (/^(спасибо( большое)?|благодарю|спс)$/.test(text)) {
    return { answer: "Пожалуйста!", answerType: "thanks", sources: [], actions: [] };
  }
  if (!/^(привет(ик)?|здравствуй(те)?|доброе утро|добрый (день|вечер)|здарова|прив|хай|кто ты|что ты умеешь|чем (ты )?можешь помочь|мне нужна помощь|помоги)( навигатор)?$/.test(text)) return null;
  return {
    answer: "Привет! Я Навигатор Московского Политеха. Помогу найти пару, разобраться со справками или добраться до корпуса. С чего начнём?",
    answerType: "greeting",
    sources: [],
    actions: ["Какие пары завтра?", "Как получить справку?", "Где главный корпус?"]
      .map((question) => ({ type: "ask", label: question, question })),
  };
}

// Храним только подсказки для нового поиска. Факты и ссылки заново читаем на сервере.
export function readDialog(value) {
  if (value?.topic === "guide" && getGuide(value.key)) return { topic: "guide", key: value.key };
  if (value?.topic === "schedule" && isIsoDate(value.date)) {
    const focus = ["first", "last", "next"].includes(value.focus) ? value.focus : null;
    return { topic: "schedule", date: value.date, focus };
  }
  if (value?.topic === "building" && typeof value.building === "string" &&
      /^[а-яё]{4,24}$/iu.test(value.building) && buildingSearchTerms(value.building).length) {
    return { topic: "building", building: value.building };
  }
  if (value?.topic === "certificate" || value?.topic === "certificateChoice") {
    return { topic: value.topic };
  }
  if (value?.topic === "document" && Array.isArray(value.ids)) {
    const ids = value.ids.slice(0, 3).filter(id =>
      typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
    if (ids.length) return { topic: "document", ids };
  }
  return null;
}

export function isDocumentFollowUp(question) {
  if (/общаг|общежит|стип|лмс|lms|парол|пары|расписан|дедлайн|корпус|соцзащит|военкомат|дисциплин|налогов|академ|пересдач|задолжен|медицин/i.test(question)) return false;
  return /(?:^|\s)(е[её]|е[йю]|его|их|там|это|этого|туда|ней|него|ним|ними|так|затем)(?:\s|[?!.]|$)|сколько (?:по времени|ждать|стоит|делают|дней)|когда (?:получу|получать)|а (?:срок|онлайн|где именно)|как долго|како[йие] срок|когда (?:будет готов|забир|забра)|с собой|что (?:нужно )?(?:взять|принести)|какие документы|где (?:получ|заб|взять)|(?:можно|заказ|получ|оформ).{0,30}(?:онлайн|из дома|интернет|личн|лк)|платно|бесплатно|оригинал|нужен ли паспорт|а паспорт|попроще|проще|подробнее|короче|пошагово|не понял|по шагам|ещ[её] раз|объясни|повтори/i.test(question);
}

export function scheduleFollowUp(text) {
  return /^(а |и )?(на )?((после)?завтра|сегодня|следующей неделе|\d{4}-\d{2}-\d{2})[?!. ]*$/i.test(text) ||
    /кто (?:е[её] |их |у нас )?(?:вед[её]т|препода[её]т)|кто препод[?!. ]*$|какая (из них )?(первая|последняя)|во сколько (?:она|начало|конец|законч|начн)|где (?:она|пройд[её]т)|в какой аудитории[?!. ]*$/i.test(text);
}

export function lessonFocus(text) {
  if (/последн|во сколько (?:я |мы )?(?:освобож|законч)/i.test(text)) return "last";
  if (/перв[а-яё]+ (пар|занят)|к первой|какая (из них )?первая/i.test(text)) return "first";
  if (/следующ[а-яё]* пар|ближайш[а-яё]* пар/i.test(text)) return "next";
  return null;
}
