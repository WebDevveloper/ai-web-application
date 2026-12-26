import { createApp } from "./src/app.js";
import { config } from "./src/config.js";
import { createDatabase } from "./src/db/pool.js";
import { createCampusRepository } from "./src/repositories/campusRepository.js";
import { createNavigatorRepository } from "./src/repositories/navigatorRepository.js";
import { createUserRepository } from "./src/repositories/userRepository.js";
import { createAuthService } from "./src/services/authService.js";
import { createAssistantService } from "./src/services/assistantService.js";
import { createGenerationClient } from "./src/services/generationClient.js";

const database = createDatabase(config.database);
const campusRepository = createCampusRepository(database, {
  timeZone: config.campusTimeZone,
  navigatorRepository: config.navigatorEnabled
    ? createNavigatorRepository(database)
    : null,
});
const aiClient = createGenerationClient(config);
const assistantService = createAssistantService({
  campusRepository,
  aiClient,
  timeZone: config.campusTimeZone,
  useAi: Boolean(aiClient?.isConfigured()),
});

const authService = createAuthService({
  userRepository: createUserRepository(database),
  campusRepository,
  secret: config.auth.secret,
});
if (!authService.isConfigured)
  console.warn("Вход отключён: задайте JWT_SECRET длиной не менее 32 байт.");
const app = createApp({
  assistantService,
  campusRepository,
  authService,
  config,
});

const server = app.listen(config.port, config.host, () => {
  console.log(`Campus API started on http://${config.host}:${config.port}`);
});

async function shutdown(signal) {
  console.log(`${signal}: stopping Campus API`);

  server.close(async () => {
    await database.close();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
