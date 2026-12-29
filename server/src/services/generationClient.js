import OpenAI from "openai";
import { createOpenAiClient } from "./openAiClient.js";

export function createGenerationClient(config) {
  const { assistantMode, cloudflare, groq } = config;
  if (assistantMode === "openai") return createOpenAiClient(config.openAi);
  const isCloudflare = assistantMode === "cloudflare";
  if (!isCloudflare && assistantMode !== "groq") return null;
  const { apiKey, model } = isCloudflare ? cloudflare : groq;
  if (!apiKey || !model || (isCloudflare && !/^[a-f0-9]{32}$/i.test(cloudflare.accountId))) {
    console.warn("Проверьте параметры провайдера ИИ. Поиск по документам доступен.");
    return null;
  }

  // Qwen использует Chat Completions, а не Responses API клиента OpenAI.
  const client = new OpenAI({
    apiKey,
    baseURL: isCloudflare
      ? `https://api.cloudflare.com/client/v4/accounts/${cloudflare.accountId}/ai/v1`
      : "https://api.groq.com/openai/v1",
    timeout: 12000,
    maxRetries: 0,
  });
  let retryAfter = 0;
  return {
    isConfigured: () => true,
    async complete({ systemPrompt, messages }) {
      // После 429 следующие вопросы получают материалы без повторного расхода квоты.
      if (Date.now() < retryAfter) return "";
      try {
        const response = await client.chat.completions.create({
          model,
          messages: [{ role: "system", content: systemPrompt }, ...messages],
          reasoning_effort: isCloudflare ? "low" : "none",
          max_tokens: 800,
        });
        const choice = response.choices[0];
        if (choice?.finish_reason !== "stop") return "";
        return choice.message.content?.trim() || "";
      } catch (cause) {
        if (cause.status === 429) {
          const seconds = Number(cause.headers?.get?.("retry-after")) || 60;
          retryAfter = Date.now() + seconds * 1000;
        }
        console.warn("Запрос к модели не выполнен", assistantMode, cause.status || "network");
        throw Object.assign(new Error("Не удалось получить ответ модели"), {
          code: "AI_REQUEST_FAILED",
        });
      }
    },
  };
}
