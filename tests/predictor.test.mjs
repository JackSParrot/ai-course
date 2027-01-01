import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';
import { buildCorpus, joinText } from '../tokens/src/corpus.js';
import { BpeTrainer } from '../tokens/src/bpe.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const app = await read('predictor/src/app.js'), page = await read('predictor/index.html');
const list = name => [...app.match(new RegExp(`const ${name} = \\[([^\\]]+)\\]`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

test('the chapter 08 page keeps its scenes, the real trainer and the folded laboratory', () => {
  for (const id of ['como-decide', 'como-aprende', 'entrenar', 'generar', 'vectores', 'comparar-llm', 'embeddings', 'atencion', 'context-size', 'loss-chart', 'temperature', 'explain-input']) assert.ok(page.includes(`id="${id}"`), id);
  for (const id of [...app.matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1])) assert.ok(page.includes(`id="${id}"`), id);
  for (const idea of ['No busca la frase en una lista.', 'Aprende adivinando.', 'Probable no significa verdadero.']) assert.ok(page.includes(idea), idea);
  assert.match(app, /new Worker\(new URL\('\.\/worker\.js', import\.meta\.url\), \{ type: 'module' \}\)/);
  assert.match(app, /Ilustración: estos rasgos y sus valores están puestos a mano/);
});

test('the lesson is a training sentence and the exam uses sentences the network never reads', () => {
  const corpus = buildCorpus(), train = new Set(corpus.train.map(s => s.text)), validation = new Set(corpus.validation.map(s => s.text));
  assert.ok(train.has(app.match(/LESSON_SENTENCE = '([^']+)'/)[1]));
  for (const text of list('SAME_GAP')) assert.ok(train.has(text), text);
  for (const text of list('EXAMS')) { assert.ok(validation.has(text), text); assert.ok(!train.has(text), text); }
  // What the first scene says about its two examples holds in the training text.
  const endings = pattern => new Set([...joinText(corpus.train).matchAll(pattern)].map(m => m[1]));
  assert.deepEqual([...endings(/una barra de (\p{L}+)/gu)], ['pan']);
  assert.deepEqual([...endings(/La reunión es el (\p{L}+)/gu)].sort(), ['jueves', 'lunes', 'martes', 'miércoles', 'viernes']);
  // Offered phrases only use tokens the model has seen.
  const tokenizer = new BpeTrainer(joinText(corpus.train)).train(600).tokenizer(), seen = new Set(tokenizer.encode(joinText(corpus.train)));
  for (const text of [...list('PHRASES'), ...list('STARTS'), ...list('EXAMS')]) assert.ok(tokenizer.encode(text).every(id => seen.has(id)), text);
  assert.equal(tokenizer.encode(list('PHRASES')[0]).length, 4);
});

test('every text of the chapter 08 page has an English translation, and its script carries its own', () => {
  const html = page.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<select[^>]*data-i18n-ignore[\s\S]*?<\/select>/g, '');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  for (const text of texts) assert.ok(Object.hasOwn(english, text), text);
  const pair = /say\(('[^']*'|`(?:[^`$]|\$\{(?:[^{}])*\})*`), ('[^']*'|`(?:[^`$]|\$\{(?:[^{}])*\})*`)\)/g;
  assert.ok([...app.matchAll(pair)].length > 80, 'the script is bilingual');
  // Phrases of the bilingual corpus are examples, not interface text; the chart label goes through the shared catalog.
  let source = app.replace(pair, '');
  for (const text of [...list('PHRASES'), ...list('STARTS'), ...list('EXAMS'), ...list('SAME_GAP'), app.match(/LESSON_SENTENCE = '([^']+)'/)[1]]) source = source.replace(`'${text}'`, '');
  const loose = [...source.replace(/\/\/.*$/gm, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose.filter(t => t !== 'miércoles' && t !== 'Épocas →'), []);
  assert.ok(Object.hasOwn(english, 'Épocas →'));
});
