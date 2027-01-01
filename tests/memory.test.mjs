import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 16 page says that its examples and figures are illustrations', async () => {
  const html = await read('memory/index.html');
  assert.match(html, /Ilustración: la conversación y las respuestas son inventadas/);
  assert.match(html, /las cifras son hipotéticas/);
  assert.match(html, /estimaciones a ojo/);
  assert.match(html, /el precio es hipotético/);
  // The three ideas to take away.
  for (const idea of ['Lo que no está en la mesa no existe.', 'Una mesa demasiado llena cuesta y estorba.', 'Recordar es volver a leer una nota.']) assert.ok(html.includes(idea), idea);
});

test('chapter 15 now leads to chapter 16, and chapter 16 to chapter 17', async () => {
  assert.match(await read('skills/index.html'), /href="\.\.\/memory\/"/);
  assert.match(await read('memory/index.html'), /href="\.\.\/subagents\/"/);
});

test('every text of the chapter 16 page has an English translation, and its script carries its own', async () => {
  const html = (await read('memory/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it. Names of clients stay as written.
  const source = (await read('memory/src/app.js')).replace(/const SHELVES = .*/, '').replaceAll("'Horno Alto'", ''), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 80, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the desk uses the scale of chapter 17, and every load is a whole number of sheets', async () => {
  const number = (source, name) => Number(source.match(new RegExp(`const ${name} = ([\\d_]+)`))[1].replaceAll('_', ''));
  const app = await read('memory/src/app.js'), next = await read('subagents/src/app.js');
  for (const name of ['WINDOW', 'SHEET']) assert.equal(number(app, name), number(next, name), name);
  const loads = [...app.slice(app.indexOf('const LOADS'), app.indexOf('const fullDesk')).matchAll(/ tokens: ([\d_]+)/g)].map(m => Number(m[1].replaceAll('_', '')));
  assert.deepEqual(loads, [10_000, 60_000, 750_000, 10_000_000, 146_000_000]);
  for (const size of [number(app, 'BASE'), number(app, 'CHAT'), ...loads]) assert.equal(size % number(app, 'SHEET'), 0, String(size));
  // The invented numbers that the captions rely on.
  assert.equal(5_000 * 150, 750_000); assert.equal(2_000 * 10 * 500, 10_000_000); assert.equal(100 * 365 * 5 * 800, 146_000_000);
  const base = number(app, 'BASE') + number(app, 'CHAT');
  assert.ok(base + loads[0] + loads[1] < 500_000, 'a client and a week of email leave room');
  assert.ok(base + loads[0] + loads[1] + loads[2] > 500_000 && base + loads[0] + loads[1] + loads[2] < 1_000_000, 'the receipts fit but fill the desk');
});

test('every question opens notes that exist, and the map keeps its three measured ways', async () => {
  const app = await read('memory/src/app.js');
  const notes = [...app.slice(app.indexOf('const NOTES'), app.indexOf('const QUESTIONS')).matchAll(/key: '(\w+)'/g)].map(m => m[1]);
  const opens = [...app.matchAll(/open: \[([^\]]+)\]/g)].map(m => m[1].match(/\w+/g));
  assert.equal(notes.length, 8); assert.equal(opens.length, 4);
  for (const key of opens.flat()) assert.ok(notes.includes(key), key);
  const ways = [...app.matchAll(/desk: ([\d_]+), rounds: (\d+), read: ([\d_]+), notes: (\d+)/g)].map(m => m.slice(1).map(n => Number(n.replaceAll('_', ''))));
  assert.deepEqual(ways, [[500_000, 1, 500_000, 1000], [40_000, 5, 200_000, 3], [1_000, 4, 10_000, 3]]);
});
