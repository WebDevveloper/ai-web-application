import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantService } from "../src/services/assistantService.js";

function chat(campusRepository, complete) {
  const service = createAssistantService({
    campusRepository, useAi: true,
    aiClient: { isConfigured: () => true, complete },
    now: () => new Date("2026-12-29T05:00:00Z"),
  });
  let dialog;
  return async (content, allowGeneration = true) => {
    const response = await service.answer({
      groupCode: "261-321", messages: [{ role: "user", content }], dialog, allowGeneration,
    });
    dialog = response.dialog;
    return response;
  };
}

test("уточнение о справке получает контекст из документа без передачи прошлой реплики", async () => {
  const ask = chat({ searchKnowledge: async () => [] }, async ({ messages }) => {
    assert.equal(messages.length, 1);
    assert.doesNotMatch(messages[0].content, /работе|261-321/);
    assert.match(messages[0].content, /Справка о статусе/);
    assert.match(messages[0].content, /А сколько её ждать/);
    return "Один рабочий день [1].";
  });
  const result = await ask("На работе просят бумажку, что я учусь. Как её взять?", false);
  assert.match(result.answer, /МФЦ/);
  const next = await ask("А сколько её ждать?");
  assert.equal(next.answerMode, "generated");
  assert.deepEqual(next.sources, result.sources);
  assert.match((await ask("Спасибо")).answer, /Пожалуйста/);
  assert.match((await ask("А что брать с собой?", false)).answer, /удостоверяющий/);
  assert.equal((await ask("Как получить справку для соцзащиты?", false)).answerType, "not_found");
});

test("дата, последняя пара и смена темы без вызова провайдера", async () => {
  const dates = [];
  const ask = chat({
    getSchedule: async (_, date) => {
      dates.push(date);
      return ["09:00", "12:00"].map((startTime, i) => ({
        subject: ["Java", "Алгебра"][i], teacherName: ["Антонов", "Белов"][i], startTime, endTime: "14:00",
      }));
    },
    findLocations: async terms => {
      assert.deepEqual(terms, ["семеновск"]);
      return [{ name: "БС", directions: "Электрозаводская" }];
    },
    searchKnowledge: async () => [],
  }, () => assert.fail("Не отправляем расписание внешней модели"));
  await ask("Какие пары завтра?");
  await ask("А послезавтра?");
  await ask("А какая из них последняя?");
  const last = await ask("Кто её ведёт?");
  assert.match(last.answer, /Белов/);
  assert.doesNotMatch(last.answer, /Антонов/);
  assert.deepEqual(dates, ["2026-12-30", "2026-12-31", "2026-12-31", "2026-12-31"]);
  await ask("Где корпус на Семёновской?");
  assert.match((await ask("А какое метро ближайшее?")).answer, /Электрозаводская/);
  assert.equal((await ask("А сколько её ждать?", false)).answerType, "not_found");
});

test("поиск с переформулировкой требует согласия, устаревшие фрагменты не используются", async () => {
  const id = "11b0a7f9-9807-459e-a4ab-4e001ccd7d15";
  let calls = 0;
  const ask = chat({
    searchKnowledge: async text => text === "порядок заселения" ?
      [{id, sourceId: "a", sourceTitle: "Положение", heading: "Заселение", content: "Нужен паспорт."}] : [],
    getVerifiedChunks: async ids => { assert.deepEqual(ids, [id]); return []; },
  }, async () => ++calls === 1 ? "порядок заселения" : "Нужен паспорт [1].");
  await ask("Где жить?", false);
  await ask("Мой адрес a@example.com");
  assert.equal(calls, 0);
  assert.equal((await ask("Где жить?")).answerMode, "generated");
  assert.equal((await ask("А что взять с собой?")).answerType, "not_found");
  assert.equal(calls, 2);
});

test("модель распознаёт нестандартное уточнение, а не получает переписку", async () => {
  const calls = [];
  const ask = chat({searchKnowledge: async () => []}, async request => {
    calls.push(request);
    return calls.length === 1 ? "FOLLOW_UP" : "Для получения нужен документ, удостоверяющий личность [1].";
  });
  await ask("Для работодателя нужна справка о статусе студента", false);
  const answer = await ask("Студенческий билет подойдёт?");
  assert.equal(answer.answerMode, "generated");
  assert.match(calls[0].systemPrompt, /Справка о статусе/);
  assert.match(calls[1].messages[0].content, /удостоверяющий/);
  assert.doesNotMatch(JSON.stringify(calls), /работодателя/);
});

test("даже с верной ссылкой нельзя переносить проверку документа с получения на заказ", async () => {
  const ask = chat({searchKnowledge: async () => []},
    async () => "При оформлении предъявите документ, удостоверяющий личность [1].");
  const answer = await ask("Как получить справку о статусе студента?");
  assert.equal(answer.answerMode, "fallback");
  assert.match(answer.answer, /При получении справки/);
  assert.doesNotMatch(answer.answer, /При оформлении/);
});

test("разговорные вопросы и сокращения работают без внешнего ключа", async () => {
  const ask = chat({searchKnowledge: async () => []});
  assert.equal((await ask("Привет!", false)).answerType, "greeting");
  assert.equal((await ask("Как дела?", false)).answerType, "smallTalk");
  for (const [question, expected] of [
    ["Когда придёт стипуха?", /25-м/],
    ["Как заселиться в общагу?", /договор найма/],
    ["Забыл пароль от ЛК, куда писать?", /техподдержку/],
    ["Не могу зайти в лмс, куда писать?", /lms@mospolytech/],
    ["Как уйти в академ?", /заявление на академический отпуск/],
    ["Сколько её ждать?", /от 7 до 12/],
    ["Как выйти из академа?", /выход из академического отпуска/],
  ]) {
    assert.match((await ask(question, false)).answer, expected, question);
  }
});

test("ссылка без текста не заменяет инструкцию МФЦ", async () => {
  const ask = chat({searchKnowledge: async () => []}, async () => "[1]");
  const response = await ask("Как уйти в академ?");
  assert.equal(response.answerMode, "fallback");
  assert.match(response.answer, /от 7 до 12/);
  assert.equal(response.sources.length, 1);
  assert.match(response.sources[0].url, /mnogofunkcionalnogo/);
});
