import { getGuide, matchGuide } from "./studentGuides.js";
import { addDays, formatStudyDate, formatTime } from "../utils/dateTime.js";
import { predictTopic } from "./questionModel.js";
import { readDialog, smallTalk, isDocumentFollowUp, scheduleFollowUp, lessonFocus } from "./dialog.js";
import { buildingSearchTerms } from "./searchVocabulary.js";
import { asksAboutStudentStatus } from "./studyCertificate.js";
import { answerFromDocuments } from "./documentAnswer.js";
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
    async answer({ messages, groupCode, dialog, allowGeneration = false }) {
      const question = messages.at(-1).content;
      const currentTime = now();
      const previous = readDialog(dialog);
      const greeting = smallTalk(question);
      if (greeting) return { ...greeting, dialog: greeting.answerType === "greeting" ? null : previous };

      const topic = predictTopic(question);
      let intent = classifyIntent(question);
      if (intent === "knowledge" && (topic === "schedule" || topic === "deadline")) {
        intent = topic;
      }
      const scheduleReply = previous?.topic === "schedule" && scheduleFollowUp(question);
      const requestedGuide = matchGuide(question);
      const guideReply = previous?.topic === "guide" && !requestedGuide &&
        !/справк|вебинар|преподавател|аудитори|корпус/i.test(question) &&
        !["schedule", "teacher", "resources"].includes(intent) &&
        (isDocumentFollowUp(question) || /^(а )?(сколько ждать|какие документы нужны|куда подать|а лично|через лк|онлайн|какой срок|где смотреть результат)[?!. ]*$/i.test(question));
      const guide = getGuide(requestedGuide || (guideReply && previous.key));
      const documentReply = !guide && ["certificate", "document"].includes(previous?.topic)
        && !["dormitory", "scholarship", "account"].includes(topic)
        && isDocumentFollowUp(question) && !buildingSearchTerms(question).length
        && !["resources", "teacher", "schedule"].includes(intent);
      const certificate = asksAboutStudentStatus(question, topic)
        || (previous?.topic === "certificate" && documentReply)
        || (previous?.topic === "certificateChoice" && /о статусе|по месту требования|что я учусь/i.test(question));
      const buildingReply = previous?.topic === "building" && /метро|как туда|как доехать|транспорт|какой адрес/i.test(question)
        && !buildingSearchTerms(question).length;
      if (certificate || documentReply || guide) intent = "knowledge";
      if (scheduleReply) intent = "schedule";
      if (buildingReply) intent = "location";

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
          const responses = week.days.filter(day => day.lessons.length).map((day) =>
            formatScheduleResponse(day.lessons, day.date),
          );
          return {
            answer: responses.length
              ? `Неделя группы ${groupCode}:\n\n${responses.map(item => item.answer).join("\n\n")}`
              : `Неделя группы ${groupCode}: с ${formatStudyDate(weekStart)} нет записей. Сверьтесь с официальным расписанием.`,
            dialog: { topic: "schedule", date: weekStart },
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
        const keepDay = scheduleReply && !/сегодня|завтр|\d{4}-\d{2}-\d{2}/i.test(question);
        const studyDate = keepDay ? previous.date : resolveStudyDate(question, currentTime, timeZone);
        const entries = await campusRepository.getSchedule(groupCode, studyDate);
        const focus = lessonFocus(question) || (keepDay ? previous.focus : null);
        const context = { topic: "schedule", date: studyDate, focus };
        if (!entries.length) {
          const sources = await campusRepository.searchKnowledge("официальное расписание");
          return { ...formatScheduleResponse([], studyDate, sourcesFromKnowledge(sources)), dialog: context };
        }

        // В один момент могут идти разные занятия по подгруппам.
        let selected = entries;
        if (focus) {
          const today = resolveStudyDate("", currentTime, timeZone);
          const after = focus === "next" && today === studyDate ? formatTime(currentTime, timeZone) : "";
          const times = entries.map(entry => entry.startTime?.slice(0, 5))
            .filter(time => time && time > after).sort();
          const time = focus === "last" ? times.at(-1) : times[0];
          if (!time) return {
            ...formatScheduleResponse(entries, studyDate),
            answer: `На ${formatStudyDate(studyDate)} не нашёл подходящей пары с указанным временем. Проверьте календарь.`,
            dialog: context,
          };
          selected = entries.filter(entry => entry.startTime?.slice(0, 5) === time);
        }
        return { ...formatScheduleResponse(selected, studyDate), dialog: context };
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
        const building = buildingReply ? previous.building : buildingSearchTerms(question)[0];
        const locations = await campusRepository.findLocations(
          buildingReply ? [building] : extractSearchTerms(question),
        );
        if (locations.length) return {
          ...formatLocationResponse(locations),
          dialog: building ? { topic: "building", building } : null,
        };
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
          dialog: { topic: "certificateChoice" },
          sources: [],
          actions: [
            { type: "ask", label: "О статусе студента", question: "Как получить справку о статусе студента?" },
            { type: "ask", label: "Для соцзащиты", question: "Как получить справку в социальные учреждения?" },
          ],
        };
      }
      return answerFromDocuments({
        question, topic, certificate, previous, guide, documentReply: documentReply || guideReply, campusRepository,
        aiClient: canGenerate && allowGeneration && intent === "knowledge" ? aiClient : null,
      });
    },
  };
}
