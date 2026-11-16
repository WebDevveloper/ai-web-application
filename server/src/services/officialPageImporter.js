import { load } from 'cheerio';
import robotsParser from 'robots-parser';
import { createHash } from 'node:crypto';
import { chunkDocument } from './documentChunker.js';

const ORIGIN = 'https://mospolytech.ru';
const USER_AGENT = 'CampusNavigator/1.0';
const MAX_BYTES = 3_000_000;

export function officialUrl(value) {
  const url = new URL(value);
  if (url.origin !== ORIGIN || url.username || url.password || url.search || url.hash) {
    throw new Error('Разрешены только публичные страницы https://mospolytech.ru без параметров.');
  }
  return url.href;
}

// Проверяем каждый переход, чтобы редирект не превратил импорт в запрос к чужому серверу.
export async function fetchOfficialText(url, fetcher = fetch, allowed = () => true) {
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    url = officialUrl(url);
    if (!allowed(url)) throw new Error('Страница запрещена robots.txt.');
    const response = await fetcher(url, {
      redirect: 'manual', signal: AbortSignal.timeout(15_000),
      headers: { 'User-Agent': USER_AGENT },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      url = new URL(response.headers.get('location'), url).href;
      continue;
    }
    if (!response.ok) throw new Error(`Источник вернул HTTP ${response.status}.`);
    if (!/text\/(html|plain)/i.test(response.headers.get('content-type') || '')) {
      throw new Error('Ожидалась HTML-страница или текст. PDF и вложения не импортируются.');
    }
    let size = 0;
    const parts = [];
    for await (const part of response.body) {
      size += part.length;
      if (size > MAX_BYTES) throw new Error('Страница превышает допустимый размер.');
      parts.push(part);
    }
    return { url, text: Buffer.concat(parts).toString('utf8') };
  }
  throw new Error('Слишком много перенаправлений.');
}

export function extractOfficialPage(html, fallbackTitle) {
  const $ = load(html);
  $('script, style, nav, header, footer, form, iframe, noscript, aside, [role="navigation"], [hidden], .breadcrumb, .breadcrumbs').remove();
  const container = $('main').first().length ? $('main').first() : $('body');
  const title = container.find('h1').first().text().trim() || fallbackTitle;
  // Сохраняем структуру таблиц и разделов, а не склеиваем слова соседних тегов.
  container.find('h1,h2,h3,h4,p,li,tr,br,div,section,td,th').each((_, element) => {
    $(element).prepend('\n').append('\n');
  });
  container.find('h2,h3,h4').each((_, element) => { $(element).prepend('## '); });
  const content = container.text().replace(/[\t \u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (content.length < 200 || /checking your browser|access denied|captcha/i.test(title)) {
    throw new Error('Не удалось извлечь содержательную страницу. Старые данные сохранены.');
  }
  return { title, content, chunks: chunkDocument(content, title), hash: createHash('sha256').update(content).digest('hex') };
}

export async function readOfficialPage(entry, fetcher = fetch) {
  officialUrl(entry.url);
  const robots = await fetchOfficialText(`${ORIGIN}/robots.txt`, fetcher);
  const rules = robotsParser(`${ORIGIN}/robots.txt`, robots.text);
  const page = await fetchOfficialText(entry.url, fetcher, (url) => rules.isAllowed(url, USER_AGENT) !== false);
  return { ...extractOfficialPage(page.text, entry.title), url: page.url };
}

export async function saveOfficialPage(database, entry, page, publish = false) {
  return database.withTransaction(async (client) => {
    // Ошибка загрузки не удаляет прежнюю версию. Замена фрагментов атомарна.
    const result = await client.query(`INSERT INTO knowledge_sources
      (source_key, title, canonical_url, source_type, owner_name, status, last_checked_at, metadata)
      VALUES ($1,$2,$3,'html','Московский политехнический университет',$4,NOW(),$5::jsonb)
      ON CONFLICT (source_key) DO UPDATE SET title=EXCLUDED.title, canonical_url=EXCLUDED.canonical_url,
        status=EXCLUDED.status, last_checked_at=NOW(), metadata=EXCLUDED.metadata, updated_at=NOW()
      RETURNING id`, [entry.key, page.title, page.url, publish ? 'verified' : 'draft', JSON.stringify({ contentHash: page.hash, importedBy: USER_AGENT })]);
    const sourceId = result.rows[0].id;
    await client.query('DELETE FROM knowledge_chunks WHERE source_id = $1', [sourceId]);
    for (const chunk of page.chunks) {
      await client.query(`INSERT INTO knowledge_chunks (source_id,heading,content,section_path,chunk_order)
        VALUES ($1,$2,$3,$4,$5)`, [sourceId, chunk.heading, chunk.content, chunk.sectionPath, chunk.chunkOrder]);
    }
    return page.chunks.length;
  });
}
