// Сравнение фамилий после приведения ё к е. Допускаем одну замену,
// удаление, вставку или перестановку двух соседних букв.
export function isCloseSurname(name, query) {
  if (Math.abs(name.length - query.length) > 1) return false;
  let i = 0;
  while (i < name.length && name[i] === query[i]) i++;
  if (name.length !== query.length) {
    return name.length > query.length
      ? name.slice(i + 1) === query.slice(i)
      : name.slice(i) === query.slice(i + 1);
  }
  return name.slice(i + 1) === query.slice(i + 1) ||
    (name[i] === query[i + 1] && name[i + 1] === query[i] &&
      name.slice(i + 2) === query.slice(i + 2));
}

export function roomQuery(text) {
  return text.toLowerCase().replace(/^(?:аудитори[яию]|ауд\.?|каб\.?|кабинет|корпус)\s*/u, "")
    .replace(/[\s.‐‑–—-]+/g, "").replace(/^av(?=\d|$)/, "ав")
    .replace(/[abcehkmoptxyё]/g, letter => "авсенкмортхуе"["abcehkmoptxyё".indexOf(letter)]);
}

export function extractRoom(text) {
  const match = text.match(/(?:^|\s)([а-яa-z]{1,3}[\s-]*\d{3,5}[а-яa-z]?)(?=\s|[?!. ,]|$)/iu);
  if (!match || /^(?:на|до|за|в|от|из|по|это|мне|год|или|уже|где|как|ауд)\s/iu.test(match[1])) return null;
  return roomQuery(match[1]);
}
