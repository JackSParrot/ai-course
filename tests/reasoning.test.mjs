import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const app = await read('reasoning/src/app.js');
// The parts of the script that only calculate, without the page.
const cut = (from, to) => app.slice(app.indexOf(from), app.indexOf(to));
const { move, trace, example, guessAtOnce, matches, nine, ROUNDS } = new Function(`${cut('const move', 'const arrow')}
  ${cut('const MATCHES', 'const matchDesks')} ${cut('const nine', 'let reward')}
  return { move, trace, example, guessAtOnce, matches, nine, ROUNDS };`)();

test('the chapter 11 page says that its answers, scores and curves are illustrations', async () => {
  const html = await read('reasoning/index.html');
  assert.match(html, /Ilustración: las respuestas están escritas a mano/);
  assert.match(html, /Ilustración: cifras hipotéticas y redondeadas/);
  assert.match(html, /Ilustración: curvas hipotéticas/);
  assert.match(html, /Ilustración: recuento aproximado/);
  assert.match(html, /Ilustración: la partida y las respuestas están inventadas/);
  // No live training: no worker, no waiting.
  assert.doesNotMatch(html, /Tarda unos|Entrenar los dos modelos/);
  assert.doesNotMatch(app, /new Worker|import .*training/);
  for (const idea of ['Escribir los pasos es su borrador.', 'Pensar cuesta.', 'Se aprende premiando lo que acierta.']) assert.ok(html.includes(idea), idea);
  assert.match(html, /href="\.\.\/tools\/"/);
});

test('every text of the chapter 11 page has an English translation, and its script carries its own', async () => {
  const html = (await read('reasoning/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<code>[^<]*<\/code>/g, '<x>');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs', 'Tokens']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence in the script goes through say('…', '…') with its English beside it.
  const pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...app.matchAll(pair)].length > 80, 'the script is bilingual');
  const loose = [...app.replace(pair, '').replace(/^const CUP = .*$/m, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose, []);
});

test('the ball follows the swaps, as in the video', () => {
  assert.deepEqual([move(2, [2, 3]), move(3, [2, 3]), move(1, [2, 3])], [3, 2, 1]);
  assert.deepEqual([example.start, ...example.steps], [3, 2, 1, 3, 3, 1, 1]);
  // Scene 2 says that answering at once gets this game wrong.
  assert.notEqual(guessAtOnce(example).pick, example.ball);
  // Over the ten games of scene 3 it does about as well as luck.
  assert.equal(matches.length, 10);
  assert.equal(matches.filter(g => guessAtOnce(g).pick === g.ball).length, 3);
});

test('a wrong note always ends in a wrong answer', () => {
  const truth = [example.start, ...example.steps];
  for (let i = 0; i < truth.length; i++) for (const cup of [1, 2, 3]) {
    const final = trace(cup, example.swaps.slice(i)).at(-1) ?? cup;
    assert.equal(final === example.ball, cup === truth[i], `note ${i}, cup ${cup}`);
  }
});

test('the checker rewards three answers, one of them lucky, and the second round has no lucky ones', () => {
  assert.equal(nine.ball, 8);
  assert.deepEqual(nine.steps, [7, 7, 1, 1, 8, 8]);
  const count = (round, check) => ROUNDS[round].filter(check).length, lucky = c => c.right && !c.chain;
  assert.deepEqual([count(0, c => c.right), count(0, lucky), count(1, c => c.right), count(1, lucky)], [3, 1, 5, 0]);
  assert.ok(ROUNDS[0].find(lucky).steps.includes(2) && !nine.steps.includes(2));
});
