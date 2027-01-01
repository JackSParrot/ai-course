import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 15 page says that its examples and results are illustrations', async () => {
  const html = await read('skills/index.html');
  assert.match(html, /Ilustración: la agencia, sus manuales y el número de hojas son inventados/);
  assert.match(html, /Ilustración: las reglas, los recibos y las cifras son inventados/);
  assert.match(html, /Ilustración: los tres intentos son un guion escrito para mostrar la idea, no una medida/);
  assert.match(html, /Ilustración: el servidor de contabilidad y sus respuestas son inventados/);
  assert.match(html, /inventados como ilustración/);
  // No recordings, tries or measured counts are presented any more.
  assert.doesNotMatch(html, /grabaci|grabad[oa]s? (el|con)|10 intentos|de 10\b|Claude Code 2\.|Gamescom/i);
  for (const idea of ['El modelo ve un menú, no los manuales.', 'La etiqueta decide si se usa.', 'Una skill enseña a saber. MCP deja hacer.']) assert.ok(html.includes(idea), idea);
});

test('the script holds its own hand-written data and imports no recording', async () => {
  const app = await read('skills/src/app.js');
  assert.doesNotMatch(app, /session\.js|grabaci|Gamescom|GSC-/i);
  // From a clear label to a vague one: always first, sometimes late, mostly not at all.
  assert.deepEqual([...app.matchAll(/tries: \[([^\]]+)\]/g)].map(m => m[1].replaceAll("'", '')), ['first, first, first', 'late, late, never', 'never, late, never']);
});

test('the figures of the illustration add up', async () => {
  const app = await read('skills/src/app.js');
  const [, receipts, tips, cap, result, budget] = app.match(/RECEIPTS = ([\d.]+), TIPS = ([\d.]+), OVER_CAP = ([\d.]+), RESULT = ([\d.]+), BUDGET = ([\d.]+)/).map(Number);
  const cents = value => Math.round(value * 100) / 100;
  // The receipts minus the tips and the leisure over the cap, against the budget.
  assert.deepEqual([receipts, result, budget], [3616.36, 3603.26, 3200]);
  assert.equal(cents(receipts - tips - cap), result);
  assert.equal(cents(tips + cap), 13.1);
  assert.equal(cents(result - budget), 403.26);
  assert.equal(cents(1184 + 59.2), 1243.2); // the hotel and its city tax
  assert.ok(app.includes('3.603,26 €') && app.includes('3.616,36 €') && app.includes('403,26 €') && app.includes('13,10 €'));
});

test('a double click or a hurried Enter does not grant the permission to send', async () => {
  const app = await read('skills/src/app.js');
  assert.match(app, /sendStep === 'asked' && event\.detail > 1\) return question\(\)/);
  assert.match(app, /sendStep === 'asked'\) question\(\)/);
});

test('chapter 15 leads to chapter 16', async () => {
  assert.match(await read('skills/index.html'), /href="\.\.\/memory\/"/);
});

test('every text of the chapter 15 page has an English translation, and its script carries its own', async () => {
  const html = (await read('skills/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs', 'MCP']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const source = await read('skills/src/app.js'), pair = /say\(\s*('[^']*'|`(?:\\`|[^`])*`),\s*('[^']*'|`(?:\\`|[^`])*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 100, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});
