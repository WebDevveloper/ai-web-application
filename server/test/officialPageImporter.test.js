import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { extractOfficialPage, fetchOfficialText, readOfficialPage, saveOfficialPage } from '../src/services/officialPageImporter.js';
import { createCampusRepository } from '../src/repositories/campusRepository.js';
import { classifyIntent, extractSearchTerms } from '../src/services/intentClassifier.js';

const body = 'Материальная поддержка и стипендия назначаются обучающимся. '.repeat(8);
const html = `<html><body><header>Лишнее меню</header><main><h1>Поддержка</h1><p>${body}</p><script>секрет</script></main></body></html>`;

test('импорт удаляет скрипты и меню, а robots и редиректы проверяет до запроса страницы', async () => {
  const page = extractOfficialPage(html, 'Запасной заголовок');
  assert.equal(page.title, 'Поддержка');
  assert.doesNotMatch(page.content, /секрет|Лишнее меню/);
  await assert.rejects(fetchOfficialText('https://mospolytech.ru/test/', async () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/' } })), /Разрешены/);
  let calls = 0;
  await assert.rejects(readOfficialPage({ url: 'https://mospolytech.ru/private/' }, async () => {
    calls += 1;
    return new Response('User-agent: *\nDisallow: /private/', { headers: { 'content-type': 'text/plain' } });
  }), /robots/);
  assert.equal(calls, 1);
});

test('официальные страницы обновляются без дублей, черновики не участвуют в поиске', async () => {
  const pg = new PGlite({ extensions: { pgcrypto } });
  try {
    await pg.exec(await readFile(new URL('../db/migrations/001_initial_schema.sql', import.meta.url), 'utf8'));
    const database = { query: (sql, params) => pg.query(sql, params), withTransaction: callback => pg.transaction(callback) };
    const repository = createCampusRepository(database);
    const entry = { key: 'official-test' };
    const page = { ...extractOfficialPage(html, 'Поддержка'), url: 'https://mospolytech.ru/sveden/grants/' };
    await saveOfficialPage(database, entry, page);
    assert.equal((await repository.searchKnowledge('стипуха')).length, 0);
    await saveOfficialPage(database, entry, page, true);
    await saveOfficialPage(database, entry, page, true);
    const result = await repository.searchKnowledge('стипуха');
    assert.ok(result.length > 0);
    assert.equal(result[0].sourceUrl, page.url);
    assert.equal((await pg.query('SELECT * FROM knowledge_sources')).rows.length, 1);
    assert.equal((await pg.query('SELECT * FROM knowledge_chunks')).rows.length, page.chunks.length);
  } finally { await pg.close(); }
});

test('разговорные корпуса и онлайн-занятия распознаются отдельно', () => {
  assert.equal(classifyIntent('Как доехать на Прянишникова?'), 'location');
  assert.equal(classifyIntent('Есть ссылка на вебинар?'), 'resources');
  assert.equal(classifyIntent('Где планы этажей?'), 'resources');
  assert.deepEqual(extractSearchTerms('Адрес на Большой Семёновской 38'), ['семеновск']);
  assert.ok(extractSearchTerms('Где аудитория 108?').includes('108'));
});
