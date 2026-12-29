import { buildCampusPrompt, hasValidCitations } from "../prompts/campusPrompt.js";
import { formatKnowledgeResponse } from "./responseFormatters.js";
import { asksAboutStudentStatus, certificateExcerpt, confusesCertificateSteps, selectCertificate } from "./studyCertificate.js";

const topics = {
  dormitory: "общежитие заселение",
  scholarship: "стипендия материальная помощь",
  account: "личный кабинет восстановление доступа",
};

function notFound(dialog) {
  return {
    answer: dialog
      ? "В этом документе нет точного ответа. Уточните вопрос или обратитесь в учебный офис."
      : "Не нашёл точного ответа. Уточните, о какой услуге или ситуации идёт речь.",
    answerType: "not_found",
    sources: [],
    actions: [{ type: "help", label: "Куда обратиться" }],
    dialog,
  };
}

async function generate(client, systemPrompt, content) {
  try {
    return await client.complete({ systemPrompt, messages: [{ role: "user", content }] });
  } catch (error) {
    if (!["AI_NOT_CONFIGURED", "AI_REQUEST_FAILED"].includes(error.code)) throw error;
    return "";
  }
}

async function suggestSearch(client, question, heading) {
  const hint = heading
    ? ` Предыдущая тема: «${heading}». Если это уточнение по этой теме, верни только FOLLOW_UP.`
    : "";
  const result = await generate(client,
    "Подбери 2–5 ключевых слов для поиска по документам Московского Политеха. Исправь опечатки, замени сленг. Верни только слова через пробел без пояснений. Если вопрос не об услугах университета, верни NO_ANSWER." + hint,
    question);
  if (heading && result === "FOLLOW_UP") return result;
  return /^[а-яёa-z-]{2,30}(?: [а-яёa-z-]{2,30}){1,4}$/iu.test(result) ? result : null;
}

export async function answerFromDocuments({
  question, topic, certificate, previous, documentReply, campusRepository, aiClient,
}) {
  const canSend = aiClient && !/@|(?:\d[\s()+-]*){7,}|[0-9а-яa-z]{3}-\d{3,4}/iu.test(question);
  // Если не распознали тему, даём модели отличить уточнение от нового запроса.
  // Название темы берём из БД, а не из присланного браузером текста.
  let previousChunks;
  let triedSearch = false;
  let query = question;
  if (canSend && !topic && !certificate && !documentReply &&
      ["document", "certificate"].includes(previous?.topic)) {
    previousChunks = previous.topic === "certificate"
      ? [selectCertificate(await campusRepository.searchKnowledge("справка о статусе обучающегося"))]
      : await campusRepository.getVerifiedChunks(previous.ids);
    if (previousChunks.length) {
      const result = await suggestSearch(aiClient, question, previousChunks[0].heading);
      triedSearch = true;
      if (result === "FOLLOW_UP") {
        documentReply = true;
        certificate = previous.topic === "certificate";
      } else if (result) {
        query = result;
        certificate = asksAboutStudentStatus(result, null);
      }
    }
  }
  const related = documentReply && previous?.topic === "document" && !certificate;
  const search = topics[topic] ? `${question} ${topics[topic]}` : query;
  let chunks;
  if (documentReply && previousChunks) {
    chunks = previousChunks;
  } else if (related) {
    chunks = await campusRepository.getVerifiedChunks(previous.ids);
  } else if (certificate) {
    const matches = await campusRepository.searchKnowledge("справка о статусе обучающегося");
    chunks = [selectCertificate(matches)];
  } else {
    chunks = (await campusRepository.searchKnowledge(search)).slice(0, 3);
  }

  // При пустой выдаче модель может предложить поисковые слова, но не ответ от себя.
  if (!chunks.length && canSend && !related && !triedSearch) {
    const terms = await suggestSearch(aiClient, question);
    if (terms) {
      const matches = await campusRepository.searchKnowledge(terms);
      certificate = asksAboutStudentStatus(terms, null);
      chunks = certificate ? [selectCertificate(matches)] : matches.slice(0, 3);
    }
  }

  if (!chunks.length) return notFound(null);
  const dialog = certificate ? { topic: "certificate" }
    : { topic: "document", ids: chunks.map(chunk => chunk.id).filter(Boolean) };
  const extract = formatKnowledgeResponse(chunks);
  extract.dialog = dialog;
  if (certificate && documentReply) {
    extract.answer = certificateExcerpt(chunks[0], question) || extract.answer;
  }
  if (!canSend) return { ...extract, answerMode: "extract" };

  const { systemPrompt, userPrompt } = buildCampusPrompt({
    question, chunks, sources: extract.sources, followUp: documentReply,
  });
  const answer = await generate(aiClient, systemPrompt, userPrompt);
  if (answer?.trim() === "NO_ANSWER") return notFound(documentReply ? dialog : null);
  if (!hasValidCitations(answer, extract.sources.length) || confusesCertificateSteps(chunks[0], answer)) {
    return { ...extract, answerMode: "fallback" };
  }
  return { answer, dialog, sources: extract.sources, actions: [], answerMode: "generated", answerType: "knowledge" };
}
