import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';
import { PRICES, BLOCKS, positionsWithout, positionsWith, promptCost, agentBill } from '../cache/src/cost.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the prices keep the ratios the page states: output 5×, cache write 1.25× and cache read 0.1× the input', () => {
  assert.equal(PRICES.output / PRICES.input, 5);
  assert.equal(PRICES.cacheWrite / PRICES.input, 1.25);
  assert.equal(PRICES.cacheRead / PRICES.input, 0.1);
  assert.equal(positionsWithout(1000), 500500);
  assert.equal(positionsWith(1000), 1000);
});

test('changing only the question reuses almost everything; changing the start costs more than no cache at all', () => {
  const question = promptCost(BLOCKS, BLOCKS.length - 1);
  assert.equal(question.read, 54000); assert.equal(question.written, 200);
  assert.ok(question.plain / question.cached > 9, String(question.plain / question.cached));
  const start = promptCost(BLOCKS, 0);
  assert.equal(start.read, 0);
  assert.ok(Math.abs(start.cached - start.plain * 1.25) < 1e-12);
});

test('an agent with the default settings costs about six times less with the cache', () => {
  const bill = agentBill({ turns: 50, system: 20000, perTurn: 3000, output: 500 });
  assert.ok(Math.abs(bill.without[50] - 9.9) < 1e-9, String(bill.without[50]));
  assert.ok(Math.abs(bill.withCache[50] - 1.606) < 1e-9, String(bill.withCache[50]));
  // The first turn only writes, so it costs more; from then on the cache wins.
  assert.ok(bill.withCache[1] > bill.without[1]);
  for (let t = 2; t <= 50; t++) assert.ok(bill.withCache[t] < bill.without[t], String(t));
});

test('the chapter 13 page shows instead of measuring, and labels its examples as illustrations', async () => {
  const html = await read('cache/index.html'), app = await read('cache/src/app.js'), cost = await read('cache/src/cost.js');
  // No live measurement and no chapter 09 network.
  assert.doesNotMatch(html, /Medir|id="measure/);
  assert.doesNotMatch(app + cost, /attention\/src|transformer|performance\.now/);
  // Every scene with invented values says so.
  for (const id of ['lo-que-ya-calculaste', 'leer-y-escribir', 'cache-de-prompts', 'factura']) {
    const scene = html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))[0];
    assert.match(scene, /Ilustración/, id);
  }
  assert.match(html, /cifras hipotéticas/);
  for (const idea of ['Lo ya calculado no se repite.', 'Lo estable, primero.', 'Un agente vive de la caché.']) assert.ok(html.includes(idea), idea);
});

test('the scenes take their amounts from cost.js', async () => {
  const app = await read('cache/src/app.js');
  // Nine words: 45 jobs without the cache and 9 with it.
  const sentence = app.match(/const words = \(\) => say\('([^']+)', '([^']+)'\)/).slice(1).map(text => text.split(' ').length);
  assert.deepEqual(sentence, [9, 9]);
  assert.equal(Number(app.match(/const COUNT = (\d+)/)[1]), 9);
  assert.equal(positionsWithout(9), 45); assert.equal(positionsWith(9), 9);
  // The time last keeps almost everything; the time first keeps nothing.
  const clock = { name: 'Hora', tokens: 20 }, last = BLOCKS.length - 1;
  assert.match(app, /const CLOCK = \{ name: 'Hora', tokens: 20 \}/);
  assert.equal(promptCost([clock, ...BLOCKS], 0).read, 0);
  assert.equal(promptCost([...BLOCKS.slice(0, last), clock, BLOCKS[last]], last).read, 54000);
  // The agent on the desk is the one the arithmetic above checks, and its largest request fits in 19 × 9 sheets.
  assert.match(app, /const AGENT = \{ turns: 50, system: 20_000, perTurn: 3_000, output: 500 \}, PAPER = 1_000;/);
  assert.match(app, /columns: 19, rows: 9/);
  assert.ok((20_000 + 50 * 3_000) / 1_000 <= 19 * 9);
});

test('every text of the chapter 13 page has an English translation, and its script carries its own', async () => {
  const html = (await read('cache/index.html')).replace(/<script[\s\S]*?<\/script>/g, '');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs', 'K']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const source = await read('cache/src/app.js'), pair = /say\(('[^']*'|`(?:[^`$]|\$\{[^}]*\})*`), ('[^']*'|`(?:[^`$]|\$\{[^}]*\})*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 70, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose.filter(t => !BLOCKS.some(block => block.name === t)), []); // names double as keys
  // The chart label goes through the shared drawing code, which translates it; sheet names have both languages.
  assert.ok(Object.hasOwn(english, 'Vueltas →'));
  for (const block of BLOCKS) assert.match(source, new RegExp(`'?${block.name}'?: \\(\\) => say\\(`), block.name);
});
