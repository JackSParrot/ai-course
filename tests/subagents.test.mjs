import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 17 page says that its examples and figures are illustrations', async () => {
  const html = await read('subagents/index.html');
  assert.match(html, /Ilustración: el encargo y los tamaños son inventados/);
  assert.match(html, /Ilustración: tamaños inventados/);
  assert.match(html, /Perfiles y precios inventados/);
  // The three ideas to take away.
  for (const idea of ['Un sub-agente es una misión con su propia mesa.', 'Cada tarea, con quien mejor la haga.', 'Una mesa despejada aguanta más.']) assert.ok(html.includes(idea), idea);
});

test('every text of the chapter 17 page has an English translation, and its script carries its own', async () => {
  const html = (await read('subagents/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const source = await read('subagents/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 80, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the amounts of paper on the desk follow from the per-step sizes', async () => {
  // 20.000 to start, 60.000 per step alone and 10.000 with helpers: half the desk at step 8 and step 48.
  const app = await read('subagents/src/app.js');
  const number = name => Number(app.match(new RegExp(`const ${name} = ([\\d_]+)`))[1].replaceAll('_', ''));
  const parts = mode => [...app.match(new RegExp(`${mode}: \\{ (search[^}]+)\\}`))[1].matchAll(/: ([\d_]+)/g)].map(m => Number(m[1].replaceAll('_', '')));
  const base = number('BASE'), sheet = number('SHEET'), capacity = number('WINDOW');
  assert.deepEqual(parts('alone'), [30_000, 5_000, 5_000, 20_000]);
  assert.deepEqual(parts('helped'), [2_000, 5_000, 1_000, 2_000]);
  const sum = list => list.reduce((a, b) => a + b, 0), half = mode => Math.ceil((capacity / 2 - base) / sum(parts(mode)));
  assert.equal(half('alone'), 8); assert.equal(half('helped'), 48);
  // A desk holds 20 × 10 sheets, and every step alone leaves whole sheets.
  assert.equal(capacity / sheet, 200);
  for (const size of [base, ...parts('alone'), sum(parts('helped'))]) assert.equal(size % sheet, 0, String(size));
  // With helpers a step leaves two sheets: the work and one with the three short results.
  assert.match(app, /helped: \['work', 'result'\]/);
  assert.equal(sum(parts('helped')) / sheet, 2);
});
