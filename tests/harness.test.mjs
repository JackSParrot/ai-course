import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 14 page says that its examples and answers are illustrations', async () => {
  const html = await read('harness/index.html');
  assert.match(html, /Ilustración: la petición está simplificada/);
  assert.match(html, /Ilustración: los recibos, las respuestas y las cifras son inventados/);
  assert.match(html, /Ilustración: los resultados son ejemplos escritos para este capítulo/);
  assert.match(html, /Ilustración: vueltas y límites inventados/);
  assert.match(html, /<footer>.*inventados como ilustración/);
  // No recording metadata and no experiment grid: the page shows, it does not measure.
  assert.doesNotMatch(html, /grabad|Claude Code 2\.|23 intentos|repeat-rows/i);
  for (const idea of ['Un modelo solo escribe texto.', 'El arnés hace lo que el modelo pide.', 'Del chat al agente cambia el programa.']) assert.ok(html.includes(idea), idea);
});

test('the trip is to a neutral trade fair, not a video-game fair', async () => {
  for (const path of ['harness/index.html', 'harness/src/app.js']) assert.doesNotMatch(await read(path), /gamescom/i, path);
  const block = (await read('i18n/tokens.js')).split('// Chapter 14 (harness)')[1].split('// Chapter 15')[0];
  assert.doesNotMatch(block, /gamescom/i);
});

test('the category totals add up to the total of the 40 receipts', async () => {
  const app = await read('harness/src/app.js');
  const totals = [...app.match(/const TOTALS = (\[.*\]);/)[1].matchAll(/\['[^']+', (\d+), ([\d.]+)\]/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.equal(totals.reduce((sum, [count]) => sum + count, 0), 40);
  assert.equal(Math.round(totals.reduce((sum, [, value]) => sum + value, 0) * 100), 361636);
});

test('every text of the chapter 14 page has an English translation, and its script carries its own', async () => {
  const html = (await read('harness/index.html')).replace(/<script[\s\S]*?<\/script>/g, '');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs', 'harness', '(en inglés,']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…'). The German receipt, the code and the drawings stay as written.
  const source = await read('harness/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 120, 'the script is bilingual');
  const plain = source.replace(/const SAMPLE = `[^`]*`/, '').replace(/const CODE = `[^`]*`/, '').replace(pair, '').replace(/<[^>]*>/g, '');
  const loose = [...plain.matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the code shown in chapter 14 lines up with its five phases', async () => {
  const app = await read('harness/src/app.js'), lines = app.match(/const CODE = `([^`]*)`/)[1].split('\n');
  const phases = [...app.matchAll(/lines: \[(\d+), (\d+)\]/g)].map(m => [Number(m[1]), Number(m[2])]);
  assert.equal(phases.length, 5);
  phases.forEach(([from, to], i) => { assert.equal(lines[from].trim(), `// ${i + 1}`); assert.ok(to > from && to < lines.length); });
});
