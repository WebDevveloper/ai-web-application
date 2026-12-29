// Примеры учат модель распознавать тему. Факты для ответа хранятся отдельно.
const examples = {
  schedule: [
    "что у нас завтра", "с чего начинаем завтра", "что у нас сегодня", "когда мне к первой",
    "что у меня по учебе завтра", "что у нас на следующей неделе",
    "когда начинается учеба сегодня", "покажи мой учебный день",
  ],
  deadline: [
    "что у меня горит", "что надо успеть на этой неделе",
    "какие работы пора сдавать", "что надо подготовить к сдаче", "когда сдача работ",
  ],
  certificate: [
    "как получить справку о статусе обучающегося",
    "как подтвердить что я учусь в университете", "нужно подтвердить что я студент", "где взять подтверждение что я учусь",
    "бумага о том что я учусь в вузе", "как заказать справку с места учебы",
    "как подтвердить статус студента", "справка по месту требования",
  ],
  dormitory: [
    "негде жить во время учебы", "куда заселяют иногородних",
    "как получить место в общаге", "где жить иногороднему студенту",
  ],
  scholarship: [
    "какие выплаты положены студентам", "как получить стипендию",
    "как оформить материальную помощь", "когда дадут стипуху",
  ],
  account: [
    "как войти в лк", "забыл пароль от личного кабинета", "не пускает в лк",
    "не могу войти в личный кабинет", "как восстановить доступ к лк",
  ],
};

// Ближайший сосед по символьным триграммам: опечатка не портит всё слово.
function features(text) {
  const grams = new Set();
  const words = text.toLowerCase().replaceAll("ё", "е").match(/[а-яa-z0-9]+/gu) || [];
  for (const word of words) {
    const padded = "^" + word + "$";
    for (let i = 0; i < word.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

const trainingSet = Object.entries(examples).flatMap(([topic, questions]) =>
  questions.map((question) => ({ topic, grams: features(question) })),
);

// Редкие сочетания букв важнее общих окончаний и предлогов.
const frequency = new Map();
for (const { grams } of trainingSet) {
  for (const gram of grams) frequency.set(gram, (frequency.get(gram) || 0) + 1);
}

function weight(grams) {
  let total = 0;
  for (const gram of grams) {
    const count = frequency.get(gram) || 0;
    total += Math.log((trainingSet.length + 1) / (count + 1)) ** 2;
  }
  return total;
}

export function predictTopic(question) {
  const query = features(question);
  const norm = weight(query);
  if (query.size < 8 || !norm) return null;
  const scores = new Map();
  for (const { topic, grams } of trainingSet) {
    const shared = [...grams].filter((gram) => query.has(gram));
    const score = weight(shared) / Math.sqrt(norm * weight(grams));
    scores.set(topic, Math.max(scores.get(topic) || 0, score));
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  // Если тема неясна, лучше оставить исходный запрос для поиска.
  return first[1] >= 0.48 && first[1] - second[1] >= 0.1 ? first[0] : null;
}
