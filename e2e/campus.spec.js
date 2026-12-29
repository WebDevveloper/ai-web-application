import { test, expect } from "@playwright/test";

test("профиль, календарь и помощь работают на desktop и mobile", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.getByRole("button", { name: "Регистрация", exact: true }).click();
  await page.getByLabel("Как вас называть").fill("Тестовый студент");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`student-${Date.now()}@example.com`);
  await page
    .getByLabel("Пароль", { exact: true })
    .fill("separate-test-password");
  await page.getByLabel("Запомнить меня на 14 дней").check();
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(
    page.getByRole("button", { name: "Выйти", exact: true }),
  ).toBeVisible();
  const reopened = await page.context().newPage();
  await reopened.goto("/");
  await expect(reopened.getByRole("button", {name: "Выйти", exact: true})).toBeVisible();
  await reopened.close();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Выйти", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Календарь", exact: true }).click();
  await expect(page.locator(".calendar-day")).toHaveCount(7);
  await expect(
    page.getByText("Дискретная математика", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Помощь", exact: true }).click();
  await page
    .getByRole("button", { name: /Не работает личный кабинет/ })
    .click();
  await expect(page.locator(".user-bubble")).toContainText("Куда обратиться");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Кампус", exact: true }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.screenshot({ path: "test-results/desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("button", { name: "Календарь", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Календарь", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  await expect(page.locator(".calendar-day:visible")).toHaveCount(1);
  const tabs = page.getByRole("group", { name: "Дни недели" }).getByRole("button");
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".calendar-day:visible header")).toContainText("ср");
  expect(errors).toEqual([]);
});

test("справка без ключа, источники и настройки при повторном входе", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Дискретная математика")).toBeVisible();
  await page.screenshot({ path: "test-results/home.png", fullPage: true });
  await page.getByText("Как получить справку о статусе студента?").click();
  await expect(page.locator(".answer-text")).toContainText("удостоверяющий личность");
  await expect(page.locator(".source-card")).toHaveAttribute("href", /mospolytech\.ru/);
  await page.getByRole("button", { name: "Настройки" }).click();
  await page.getByLabel("При запуске открывать календарь").check();
  await page.getByLabel("Отключить анимацию").check();
  await page.getByRole("button", { name: "Готово" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Календарь" })).toBeVisible();
  await expect(page.locator(".calendar-view")).toHaveCSS("animation-name", "none");
  await page.getByLabel("Перейти к дате").fill("2026-12-30");
  await expect(page.getByLabel("Перейти к дате")).toHaveValue("2026-12-30");
});

test("тема справки сохраняется после уточнений, но не переходит в новый чат", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Как получить справку о статусе студента?").click();
  const answers = page.locator(".answer-text");
  const input = page.getByPlaceholder("Напишите вопрос о кампусе…");
  async function ask(text, expected) {
    const count = await answers.count();
    await input.fill(text);
    await input.press("Enter");
    await expect(answers).toHaveCount(count + 1);
    await expect(answers.last()).toContainText(expected);
  }
  await expect(answers).toContainText("МФЦ");
  await ask("А сколько её ждать?", "один рабочий день");
  await page.screenshot({path: "test-results/dialog.png"});
  await page.setViewportSize({ width: 390, height: 844 });
  await ask("А можно заказать через интернет?", "личном кабинете");
  await ask("Что с собой взять?", "удостоверяющий личность");
  await page.screenshot({path: "test-results/dialog-phone.png"});
  expect(await page.locator(".chat-scroll").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.locator(".chat-header .text-button").click();
  await expect(answers).toHaveCount(0);
  await ask("А сколько её ждать?", "Уточните");
  await ask("Привет!", "Навигатор");
  await ask("Какие пары сегодня?", "Дискретная математика");
  await ask("Кто её ведёт?", "Зайцев");
});

test("вид кнопок, подсказки, контакты и академический отпуск", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Настройки" }).click();
  const done = page.getByRole("button", { name: "Готово" });
  await expect(done).toHaveCSS("font-size", "15px");
  await page.screenshot({path: "test-results/settings.png", animations: "disabled"});
  await done.click();
  await page.getByRole("button", { name: "Преподаватели", exact: true }).click();
  await page.getByLabel("Фамилия преподавателя").fill("Зайцв");
  const find = page.getByRole("button", { name: "Найти", exact: true });
  await expect(find).toHaveCSS("font-size", "15px");
  await find.click();
  await expect(page.getByText("Зайцев Алексей")).toBeVisible();
  await expect(page.getByText(/Точного совпадения нет/)).toBeVisible();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "К кому обратиться", exact: false }).click();
  await expect(page.getByRole("link", {name: /Подать заявку/})).toHaveAttribute("href", /help\.mospolytech\.ru/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({path: "test-results/help.png", animations: "disabled"});
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.locator("#home-question").fill("Как уйти в академ?");
  await page.locator("#home-question").press("Enter");
  await expect(page.locator(".answer-text")).toContainText("от 7 до 12");
  await expect(page.locator(".answer-text ol li")).toHaveCount(3);
});
