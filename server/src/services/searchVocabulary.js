// Словарь помогает сопоставить разговорные названия с официальными.
// Он не добавляет факты: ответы по-прежнему берутся из источников.
const aliases = [
  [/сем[её]новск|(?:^|\s)бс(?![а-яё])/iu, 'Семеновская'],
  [/автозав|(?:^|\s)ав(?![а-яё\d])/iu, 'Автозаводская'],
  [/корчаг|(?:^|\s)пк(?![а-яё])/iu, 'Павла Корчагина'],
  [/пряниш|пряник/iu, 'Прянишникова'],
  [/михалков/iu, 'Михалковская'],
  [/павловск/iu, 'Павловская'],
  [/стипух|степенд|стипенд/iu, 'стипендия'],
  [/общаг|общежит/iu, 'общежитие заселение'],
  [/академ(?![а-яё])|академотпуск/iu, 'академический отпуск'],
  [/(?:^|\s)лк(?![а-яё])|личн[а-я]* кабинет/iu, 'личный кабинет'],
  [/мфц|црс/iu, 'центр по работе со студентами справка'],
  [/лмс|lms/iu, 'LMS электронное обучение'],
  [/пересдач|хвост|задолжен/iu, 'промежуточная аттестация академическая задолженность'],
];

export function normalizeSearchText(text) {
  return text.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
}

export function expandSearchText(text) {
  return [normalizeSearchText(text), ...aliases.filter(([pattern]) => pattern.test(text)).map(([, value]) => value)].join(' ');
}

export function buildingSearchTerms(question) {
  const matches = aliases.slice(0, 6).filter(([pattern]) => pattern.test(question));
  return matches.map(([, value]) => normalizeSearchText(value).split(' ').at(-1).slice(0, -2));
}
