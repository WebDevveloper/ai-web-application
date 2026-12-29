import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { config } from '../config.js';
import { createDatabase } from './pool.js';
import { readOfficialPage, saveOfficialPage } from '../services/officialPageImporter.js';

const entries = JSON.parse(await readFile(new URL('../../data/official-pages.json', import.meta.url), 'utf8'));
const preview = process.argv.includes('--preview');
const publish = process.argv.includes('--publish');
const database = preview ? null : createDatabase(config.database);
const output = new URL('../../data/official-preview/', import.meta.url);
try {
  if (preview) await mkdir(output, { recursive: true });
  for (const entry of entries) {
    try {
      const page = await readOfficialPage(entry);
      if (preview) {
        await writeFile(new URL(`${entry.key}.md`, output), `# ${page.title}\n\nИсточник: ${page.url}\nДата загрузки: ${new Date().toISOString()}\n\n${page.content}\n`);
        console.log(`${entry.key}: ${page.chunks.length} фрагментов → ${fileURLToPath(output)}`);
      } else {
        const count = await saveOfficialPage(database, entry, page, publish);
        console.log(`${entry.key}: ${count} фрагментов, статус ${publish ? 'verified' : 'draft'}`);
      }
    } catch (error) {
      console.error(`${entry.key}: ${error.message}`);
      process.exitCode = 1;
    }
    await pause(1000);
  }
} finally {
  await database?.close();
}
