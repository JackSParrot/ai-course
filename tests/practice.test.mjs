import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 20 page says that its examples are illustrations and closes the course', async () => {
  const html = await read('practice/index.html');
  assert.match(html, /Ilustración: la tienda, los archivos y lo que hace el agente están escritos a mano/);
  assert.match(html, /Ilustración: los productos, los precios y los cambios son inventados/);
  assert.match(html, /Ilustración: el plan y lo que cuesta corregir/);
  assert.match(html, /Aquí termina el curso/);
  assert.match(html, /href="\.\.\/" class="button primary"/);
  // The three ideas to take away.
  for (const idea of ['Un buen encargo dice dónde, cuándo está hecho y qué no tocar.', 'Plan antes, prueba después.', 'Lo que se puede deshacer, se puede delegar.']) assert.ok(html.includes(idea), idea);
});

test('chapter 17 leads to 18, 18 to 19 and 19 to 20, and no chapter promises talks that will not come', async () => {
  assert.match(await read('subagents/index.html'), /href="\.\.\/effort\/"/);
  assert.match(await read('effort/index.html'), /href="\.\.\/control\/"/);
  assert.match(await read('control/index.html'), /href="\.\.\/practice\/"/);
  for (const path of ['tools/index.html', 'cache/index.html', 'subagents/index.html', 'effort/index.html', 'control/index.html', 'practice/index.html']) {
    const html = await read(path);
    assert.doesNotMatch(html, /próximas charlas|ejecutemos modelos en local/, path);
  }
});

test('every text of the chapter 20 page has an English translation, and its script carries its own', async () => {
  const html = (await read('practice/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const source = await read('practice/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 100, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t) && !/^#[\w-]+( \.[\w-]+)+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the review exercise has exactly three faults', async () => {
  const app = await read('practice/src/app.js');
  assert.equal((app.match(/wrong: true/g) || []).length, 3);
  // Each fault is caught by exactly one rule of the test.
  const changes = app.match(/const CHANGES = \[\n([\s\S]*?)\n\];/)[1].split('\n');
  const faults = changes.flatMap((line, i) => line.includes('wrong: true') ? [i] : []);
  assert.deepEqual([...app.matchAll(/catches: (\d)/g)].map(m => Number(m[1])), faults);
});

test('the right prices are 5% up, rounded to the cent, except the rye loaf and the faults', async () => {
  const app = await read('practice/src/app.js'), cents = text => Number(text.replace(',', ''));
  const rows = [...app.matchAll(/from: '([\d,]+)', to: '([\d,]+)', wrong: (true|false)/g)].map(([, from, to, wrong]) => [cents(from), cents(to), wrong === 'true']);
  assert.equal(rows.length, 7);
  for (const [from, to, wrong] of rows) if (!wrong && from !== 290) assert.equal(to, Math.round(from * 105 / 100), String(from));
  assert.ok(rows.some(([from, to]) => from === 290 && to === 320));
  // The plan first counts every product not on offer, rye included: 40 − 6 = 34, and then 33 plus the rye loaf.
  assert.match(app, /los 34 que no están en oferta/); assert.match(app, /los otros 33 productos/);
  assert.equal(Math.round(290 * 105 / 100), 305); assert.match(app, /2,90 € → 3,05 €/);
});

test('the last chapter closes with a road that links the other nineteen', async () => {
  const road = (await read('practice/index.html')).match(/<nav id="course-road"[\s\S]*?<\/nav>/)[0];
  const links = [...road.matchAll(/href="\.\.\/([a-z]+)\/"/g)].map(m => m[1]);
  assert.equal(new Set(links).size, 19);
});
