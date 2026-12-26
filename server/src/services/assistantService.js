import { addDays, formatStudyDate, formatTime } from "../utils/dateTime.js";
import { predictTopic } from "./questionModel.js";
import { asksAboutStudentStatus, selectCertificate } from "./studyCertificate.js";
import { buildCampusPrompt, hasValidCitations } from "../prompts/campusPrompt.js";
import {
  classifyIntent,
  extractTeacherQuery,
  extractSearchTerms,
  resolveStudyDate,
  resolveStudyWeek,
} from "./intentClassifier.js";
import {
  formatContactResponse,
  formatDeadlineResponse,
  formatKnowledgeResponse,
  formatLocationResponse,
  formatScheduleResponse,
  formatTeacherResponse,
  sourcesFromKnowledge,
} from "./responseFormatters.js";

export function createAssistantService({
  campusRepository,
  aiClient,
  timeZone = "Europe/Moscow",
  useAi = false,
  now = () => new Date(),
}) {
  const canGenerate = Boolean(useAi && aiClient?.isConfigured?.());
  return {
    canGenerate,
    async answer({ messages, groupCode, allowGeneration = false }) {
      const question = messages.at(-1).content;
      const currentTime = now();
      const topic = predictTopic(question);
      let intent = classifyIntent(question);
      if (intent === "knowledge" && (topic === "schedule" || topic === "deadline")) {
        intent = topic;
      }

      if (intent === "resources") {
        const maps = /поэтаж|план[а-яё]* (?:здан|этаж)|черт[её]ж/i.test(question);
        if (maps) {
          return {
            answer: "На карте помещений выберите корпус и найдите аудиторию по номеру.",
            answerType: "knowledge",
            sources: [{ id: "mpunav", title: "Политех Навигация · Планы этажей", url: "https://mpunav.ru/" }],
            actions: [],
          };
        }
        return {
          answer: "Навигатор не хранит ссылки на закрытые встречи. Проверьте время в календаре, а приглашение ищите в материалах курса или уточните у преподавателя.",
          answerType: "knowledge",
          sources: [],
          actions: [{ type: "calendar", label: "Открыть календарь" }],
        };
      }

      if (intent === "teacher") {
        const name = extractTeacherQuery(question);
        if (!name)
          return {
            answer: "Укажите фамилию, например: «Преподаватель Зайцев».",
            answerType: "teacher",
            sources: [],
            actions: [{ type: "teachers", label: "Поиск преподавателя" }],
          };
        const teachers = await campusRepository.findTeachers(name);
        return formatTeacherResponse(teachers);
      }

      if (intent === "schedule") {
        const weekStart = resolveStudyWeek(question, currentTime, timeZone);
        if (weekStart) {
          const week = await campusRepository.getScheduleWeek(
            groupCode,
            weekStart,
          );
          const responses = week.days.map((day) =>
            formatScheduleResponse(day.lessons, day.date),
          );
          return {
            answer: `Неделя группы ${groupCode}:\n\n${responses.map((item) => item.answer).join("\n\n")}`,
            answerType: "schedule",
            sources: [
              ...new Map(
                responses
                  .flatMap((item) => item.sources)
                  .map((source) => [source.id, source]),
              ).values(),
            ],
            actions: [
              {
                type: "calendar",
                label: "Открыть календарь",
                startDate: weekStart,
              },
            ],
          };
        }
        const studyDate = resolveStudyDate(question, currentTime, timeZone);
        const entries = await campusRepository.getSchedule(
          groupCode,
          studyDate,
        );

        if (entries.length && /следующ[а-яё]* пар|ближайш[а-яё]* пар/i.test(question)) {
          const today = resolveStudyDate("", currentTime, timeZone);
          const after = today === studyDate ? formatTime(currentTime, timeZone) : "";
          const upcoming = entries.filter((entry) => entry.startTime?.slice(0, 5) > after)
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          const nextTime = upcoming[0]?.startTime;
          const next = upcoming.filter((entry) => entry.startTime === nextTime);
          if (next.length) return formatScheduleResponse(next, studyDate);
          return {
            ...formatScheduleResponse(entries, studyDate),
            answer: `На ${formatStudyDate(studyDate)} в расписании нет записей о следующих парах с указанным временем. Проверьте календарь.`,
          };
        }
        if (entries.length > 0) {
          return formatScheduleResponse(entries, studyDate);
        }

        const scheduleSources = await campusRepository.searchKnowledge(
          "официальное расписание",
        );
        return formatScheduleResponse(
          entries,
          studyDate,
          sourcesFromKnowledge(scheduleSources),
        );
      }

      if (intent === "deadline") {
        const monday = resolveStudyWeek(question, currentTime, timeZone);
        // Для текущей недели оставляем нижнюю границу NOW(), чтобы не вернуть утренние сроки.
        const today = resolveStudyDate("", currentTime, timeZone);
        const deadlines = monday
          ? await campusRepository.getDeadlines(
              groupCode, 500, monday > today ? monday : null, addDays(monday, 6),
            )
          : await campusRepository.getDeadlines(groupCode);
        return formatDeadlineResponse(deadlines, timeZone);
      }

      if (intent === "location") {
        const locations = await campusRepository.findLocations(
          extractSearchTerms(question),
        );
        if (locations.length) return formatLocationResponse(locations);
      }

      if (intent === "contact") {
        const departments = await campusRepository.findDepartments(
          extractSearchTerms(question),
        );
        if (departments.length) return formatContactResponse(departments);
      }

      if (/^(как |где )?(мне )?(получить |взять |заказать |оформить |нужна )?справк[уа][?!. ]*$/i.test(question.trim())) {
        return {
          answer: "Какая справка вам нужна? Например, о статусе студента, о прослушанных дисциплинах или для соцзащиты.",
          answerType: "clarification",
          sources: [],
          actions: [
            { type: "ask", label: "О статусе студента", question: "Как получить справку о статусе студента?" },
            { type: "ask", label: "Для соцзащиты", question: "Как получить справку в социальные учреждения?" },
          ],
        };
      }
      const topics = {
        dormitory: "общежитие заселение",
        scholarship: "стипендия материальная помощь",
        account: "личный кабинет восстановление доступа",
      };
      const search = topics[topic] ? `${question} ${topics[topic]}` : question;
      const matches = await campusRepository.searchKnowledge(search);
      // В старом импорте МФЦ есть похожие, но другие услуги. Не смешиваем их.
      const chunks = asksAboutStudentStatus(question, topic)
        ? [selectCertificate(matches)]
        : matches.slice(0, 3);

      if (chunks.length === 0) {
        return {
          answer:
            "В подключённых материалах я не нашёл подтверждённого ответа. Попробуйте уточнить формулировку или обратитесь в учебный офис.",
          answerType: "not_found",
          sources: [],
          actions: [{ type: "help", label: "Куда обратиться" }],
        };
      }

      const extract = formatKnowledgeResponse(chunks);
      if (!canGenerate || !allowGeneration || /@|(?:\d[\s()+-]*){7,}/.test(question)) {
        return { ...extract, answerMode: "extract" };
      }

      try {
        const { systemPrompt, userPrompt } = buildCampusPrompt({
          question,
          chunks,
          sources: extract.sources,
        });
        const answer = await aiClient.complete({
          systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        });
        if (hasValidCitations(answer, extract.sources.length)) {
          return {
            answer,
            answerMode: "generated",
            answerType: "knowledge",
            sources: extract.sources,
            actions: [],
          };
        }
      } catch (error) {
        if (!["AI_NOT_CONFIGURED", "AI_REQUEST_FAILED"].includes(error.code)) throw error;
      }
      return { ...extract, answerMode: "fallback" };
    },
  };
}
