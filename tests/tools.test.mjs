import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 12 page says that its shop, prices, answers and documents are illustrations', async () => {
  const html = await read('tools/index.html');
  assert.match(html, /Ilustración: la papelería, los productos, los precios y las respuestas de este capítulo son inventados y están escritos a mano/);
  assert.match(html, /Ilustración: la carpeta y los documentos son inventados/);
  assert.match(html, /no todos los modelos obedecen siempre/);
  // The three ideas to take away.
  for (const idea of ['Una herramienta da acceso.', 'Lo que vuelve puede engañar.', 'Un agente es un bucle.']) assert.ok(html.includes(idea), idea);
});

test('chapter 12 shows instead of training: no worker, no training run, no game examples', async () => {
  const html = await read('tools/index.html'), app = await read('tools/src/app.js');
  assert.doesNotMatch(app, /new Worker|import .*training|import .*transformer/);
  assert.doesNotMatch(html + app, /Entrenar|Tarda unos|enemig|mazmorra|bestiario|parche|game loop|vidas/i);
  for (const gone of ['tools/src/worker.js', 'tools/src/training.js', 'tools/src/bestiary.js']) await assert.rejects(access(new URL('../' + gone, import.meta.url)), gone);
  // Five scenes with one idea each; the product explorer stays, folded.
  for (const id of ['lo-que-no-sabe', 'que-ve', 'programa', 'inyeccion', 'agente']) assert.match(html, new RegExp(`<section id="${id}" class="scene"`));
  assert.match(html, /<details id="memoria" class="paper-more">/);
});

test('chapter 11 still leads to chapter 12, and chapter 12 to chapter 13', async () => {
  assert.match(await read('reasoning/index.html'), /href="\.\.\/tools\/"/);
  assert.match(await read('tools/index.html'), /href="\.\.\/cache\/"/);
});

test('every text of the chapter 12 page has an English translation, and its script carries its own', async () => {
  const html = (await read('tools/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it. File names stay as written.
  const source = await read('tools/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 100, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the agent finds the contract on its own route, after the old one, and every file has a text and a decision', async () => {
  const app = await read('tools/src/app.js');
  const block = name => app.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1];
  const goal = app.match(/const GOAL = '([^']+)'/)[1], route = [...app.match(/const AGENT_ROUTE = \[(.+)\];/)[1].matchAll(/'([^']+)'|GOAL/g)].map(m => m[1] ?? goal);
  const folders = Function(`return ${block('FOLDERS')}`)(), files = block('FILES'), decisions = block('DECISIONS').replace('[GOAL]', `'${goal}'`);
  const known = new Set(['/']);
  for (const path of route) {
    assert.ok(known.has(path), `${path} is requested only after it has been seen`);
    for (const item of folders[path] || []) known.add(path === '/' ? item : path + item);
  }
  assert.equal(route.at(-1), goal); assert.equal(route.at(-2), 'Contratos/alquiler-2019.txt');
  for (const [folder, items] of Object.entries(folders)) {
    assert.ok(decisions.includes(`'${folder}':`), folder);
    for (const item of items) {
      const path = folder === '/' ? item : folder + item;
      if (!path.endsWith('/')) { assert.ok(files.includes(`'${path}':`), path); assert.ok(decisions.includes(`'${path}':`), path); }
    }
  }
});
