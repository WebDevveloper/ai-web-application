import test from "node:test";
import assert from "node:assert/strict";
import { createAssistantService } from "../src/services/assistantService.js";
import { createGenerationClient } from "../src/services/generationClient.js";
import { predictTopic } from "../src/services/questionModel.js";

const documents = ["А", "А", "Б"].map((sourceId, index) => ({
  sourceId,
  sourceTitle: `Положение ${sourceId}`,
  heading: `Раздел ${index}`,
  content: `Условие ${index}`,
}));

function ask(service, content, allowGeneration = false) {
  return service.answer({
    messages: [
      { role: "user", content: "Не отправлять историю" },
      { role: "user", content },
    ],
    groupCode: "261-364",
    allowGeneration,
  });
}

test("внешний клиент получает только вопрос и документы; номера совпадают с карточками", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: String(url), body: JSON.parse(options.body) });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: "Ответ [2]" } }] });
  });
  for (const assistantMode of ["groq", "cloudflare"]) {
    const client = createGenerationClient({
      assistantMode,
      groq: { apiKey: "test", model: "test" },
      cloudflare: { apiKey: "test", model: "test", accountId: "a".repeat(32) },
    });
    const service = createAssistantService({
      campusRepository: { searchKnowledge: async () => documents },
      aiClient: client,
      useAi: true,
    });
    const count = calls.length;
    const question = "Как оформить индивидуальный учебный план?";
    assert.equal((await ask(service, question)).answerMode, "extract");
    assert.equal((await ask(service, "Мой адрес a@example.com", true)).answerMode, "extract");
    assert.equal(calls.length, count);
    const result = await ask(service, question, true);
    assert.equal(result.answerMode, "generated");
    assert.equal(calls.length, count + 1);
    const { url, body } = calls.at(-1);
    assert.equal(new URL(url).hostname, `api.${assistantMode}.com`);
    assert.ok(url.endsWith("/chat/completions"));
    assert.deepEqual(result.sources.map((s) => s.id), ["А", "Б"]);
    assert.doesNotMatch(JSON.stringify(body), /261-364|отправлять историю/);
    const prompt = body.messages[1].content;
    assert.equal(prompt.split("[1]").length, 3);
    assert.ok(prompt.includes("[2] Положение Б"));
  }
});

test("неверная ссылка, пустой ответ и 429 возвращают материалы без повторного вызова", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: { message: "rate limited" } }, { status: 429 }));
  const limited = createGenerationClient({ assistantMode: "groq", groq: { apiKey: "test", model: "test" } });
  for (const reply of ["[1]", "[1] [2].", "Без источника", "Ответ [3]", "https://example.net [1]", "", null]) {
    const service = createAssistantService({
      campusRepository: { searchKnowledge: async () => documents },
      aiClient: reply === null ? limited : { isConfigured: () => true, complete: async () => reply },
      useAi: true,
    });
    const result = await ask(service, "Какие правила заселения?", true);
    assert.equal(result.answerMode, "fallback");
    assert.match(result.answer, /Условие 0/);
    if (reply === null) assert.equal((await ask(service, "Какие правила заселения?", true)).answerMode, "fallback");
  }
  assert.equal(fetch.mock.callCount(), 1);
});

test("разговорные запросы и опечатки; незнакомая тема не получает случайную метку", () => {
  assert.equal(predictTopic("что у нас завтро"), "schedule");
  assert.equal(predictTopic("Какие выплаты положены первокурснику?"), "scholarship");
  assert.equal(predictTopic("Что такое линейная алгебра?"), null);
});

test("отличает срок выдачи справки от дедлайна, не смешивает услуги МФЦ", async () => {
  const service = createAssistantService({ campusRepository: { searchKnowledge: async () => documents } });
  const result = await ask(service, "Какой срок получения справки о статусе студента?");
  assert.match(result.answer, /один рабочий день/);
  assert.match(result.answer, /удостоверяющий личность/);
  assert.equal(result.sources.length, 1);
  assert.equal((await ask(service, "Как получить справку?")).answerType, "clarification");
  assert.equal((await ask(service, "Мне нужна справка для соцзащиты")).sources[0].id, "А");
});

test("следующая пара и дедлайны до воскресенья учитывают московское время", async () => {
  const service = createAssistantService({
    now: () => new Date("2026-12-27T09:00:00Z"),
    campusRepository: {
      getSchedule: async () => ["10:00", "13:00", "15:00"].map((startTime) =>
        ({ startTime, endTime: "16:00", subject: startTime, room: "А101" })),
      getDeadlines: async (group, limit, start, end) => {
        assert.equal(group, "261-364");
        assert.ok(limit >= 7);
        assert.equal(start, null);
        assert.equal(end, "2026-12-27");
        return [];
      },
    },
  });
  const lesson = await ask(service, "Где следующая пара?");
  assert.match(lesson.answer, /13:00/);
  assert.doesNotMatch(lesson.answer, /10:00|15:00/);
  assert.equal((await ask(service, "Что сдать до конца недели?")).answerType, "deadline");
});
