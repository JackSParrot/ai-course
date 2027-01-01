import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 19 page says that its examples are illustrations and cites its sources', async () => {
  const html = await read('control/index.html');
  assert.match(html, /Ilustración: la tienda, los precios y lo que hace el agente son inventados/);
  assert.match(html, /Ilustración: las comprobaciones y sus mensajes son inventados/);
  assert.match(html, /Ilustración: el correo, la dirección y lo que hace el agente son inventados/);
  assert.match(html, /Ilustración: clientes y pedidos inventados/);
  assert.match(html, /Fuentes: documentación de Claude Code/);
  for (const idea of ['Las instrucciones sugieren; el arnés obliga.', 'Lo que lee puede traer órdenes.', 'Lo que lee sale de casa.', 'Lo prohibido gana siempre.']) assert.ok(html.includes(idea), idea);
});

test('every text of the chapter 19 page has an English translation, and its script carries its own', async () => {
  const html = (await read('control/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code[^>]*>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs', 'hook']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const source = await read('control/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 120, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>|<path|<rect/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('rounding changes every advertised offer, so the note visibly fails and the lock visibly holds', async () => {
  const app = await read('control/src/app.js');
  const offers = [...app.match(/const OFFERS = (.*);/)[1].matchAll(/\), ([\d.]+)\]/g)].map(m => Number(m[1]));
  assert.equal(offers.length, 6);
  for (const price of offers) assert.notEqual(Math.round(price * 2) / 2, price);
  // With the lock the step blocks the change and leaves the offers without a new price.
  const locked = app.match(/\{ january: [^\n]*blocked: true[^\n]*/)[0];
  assert.doesNotMatch(locked, /offers: \[/);
});

test('no new English key is a single short word that the fragment translator could misuse', () => {
  // Short keys are matched inside other texts: «red» would turn «la red» into «the safety net».
  for (const key of ['red', 'y', 'En', 'modo', 'Trabaja', 'En la mesa', 'Casi siempre']) assert.ok(!Object.hasOwn(english, key), key);
});

test('a forbidden rule is forbidden in every mode', async () => {
  const app = await read('control/src/app.js');
  assert.match(app, /modes: \{ manual: 'deny', edits: 'deny', plan: 'deny', auto: 'deny', bypass: 'deny' \}/);
});

test('the offers of chapter 19 are not products that chapter 20 raises', async () => {
  const names = (source, end) => [...source.split(end)[0].matchAll(/say\('([^']+)', '[^']+'\)/g)].map(m => m[1]);
  const offers = names((await read('control/src/app.js')).split('const OFFERS = ')[1], '\n');
  const raised = [...(await read('practice/src/app.js')).matchAll(/what: \(\) => say\('([^']+)'[^\n]*wrong: false/g)].map(m => m[1]);
  assert.equal(offers.length, 6); assert.ok(raised.length > 3 && raised.includes('Pan de centeno'));
  for (const offer of offers) assert.ok(!raised.some(name => name.toLowerCase().includes(offer.toLowerCase())), offer);
});
