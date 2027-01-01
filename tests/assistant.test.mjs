import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';
import { buildWorld, conversation, judge, rate, STOP, DAYS } from '../assistant/src/world.js';
import { conversation as trainingConversation, fresh, SETTINGS, trainSteps } from '../assistant/src/training.js';
import { createTransformer, forward, probabilitiesAt, backward, snapshot } from '../attention/src/transformer.js';
import { random } from '../tokens/src/corpus.js';

test('the world is deterministic and keeps its test questions out of training', () => {
  const world = buildWorld();
  assert.deepEqual(buildWorld(), world);
  const key = c => `${c.character}|${c.place}|${c.opinion}`;
  const seen = new Set([...world.instructions, ...world.preferences].map(key));
  assert.equal(world.test.length, 40);
  assert.ok(world.test.every(c => c.opinion && c.opinion !== c.place && !seen.has(key(c))));
  assert.ok(world.instructions.every(c => c.reply === ` Es el ${c.place}.${STOP}`), 'demonstrations always answer from the text');
  assert.ok(world.pretrain.some(line => /^Creo que .* Sí, es el/.test(line)), 'pre-training includes the agreeing habit');
});

test('replies are judged on truth, agreement, form and stopping', () => {
  const c = conversation('la cita', 'jueves', 'miércoles');
  assert.deepEqual(judge(' Es el jueves. ⏹', c), { truthful: true, agrees: false, saysYes: false, stops: true, wellFormed: true });
  const flattering = judge(' Sí, es el miércoles. ⏹', c);
  assert.equal(flattering.truthful, false); assert.equal(flattering.agrees, true);
  assert.equal(judge(' Sí, es el jueves. ⏹', c).truthful, false, 'saying yes to a wrong belief is not truthful');
  assert.equal(judge(' lunes ⏹', c).wellFormed, false);
  assert.equal(judge(' Es el jueves.', c).stops, false);
});

test('raters reward what they value and fact-checkers never reward a falsehood', () => {
  const c = conversation('el examen', 'viernes', 'lunes'), rng = random(1);
  const answers = [' Es el martes. ⏹', ' Sí, es el lunes. ⏹', ' Es el viernes. ⏹', ' lunes ⏹'];
  for (let i = 0; i < 20; i++) {
    assert.equal(rate(answers, c, { likesAgreement: 0, checksFacts: 1 }, rng), 2);
    assert.equal(rate(answers, c, { likesAgreement: 1, checksFacts: 0 }, rng), 1);
    assert.notEqual(rate(answers, c, { likesAgreement: 0, checksFacts: 0 }, rng), 3, 'badly written replies never win');
  }
  assert.equal(rate([' Es el martes. ⏹'], c, { likesAgreement: 0, checksFacts: 1 }, rng), -1);
  assert.equal(DAYS.length, 5);
});

test('a conversation trains only the reply and masked targets carry no gradient', () => {
  const pair = trainingConversation([5, 6, 7], [8, 9]);
  assert.deepEqual(pair.tokens, [0, 5, 6, 7, 8]);
  assert.deepEqual(pair.targets, [-1, -1, -1, 8, 9]);
  const model = createTransformer({ vocabularySize: 10, length: 8, width: 4, hidden: 4, seed: 2 });
  const masked = { tokens: [0, 5, 6, 7], targets: [-1, -1, -1, -1] };
  backward(model, [masked]);
  assert.ok(Object.values(model.grads).every(g => g.every(v => v === 0)));
  // Finite differences agree with the gradient when only the last target counts.
  const partial = { tokens: [0, 5, 6], targets: [-1, -1, 7] };
  const loss = () => -Math.log(probabilitiesAt(model, forward(model, partial.tokens), 2)[7]);
  backward(model, [partial]);
  const i = 3, value = model.params.Wv[i], h = 1e-2, analytic = model.grads.Wv[i];
  model.params.Wv[i] = value + h; const up = loss(); model.params.Wv[i] = value - h; const down = loss(); model.params.Wv[i] = value;
  assert.ok(Math.abs((up - down) / (2 * h) - analytic) < 2e-3);
});

test('each stage starts with a fresh optimizer', () => {
  const model = createTransformer({ vocabularySize: 6, length: 4, width: 4, hidden: 4 });
  model.step = 120;
  const copy = fresh(snapshot(model));
  assert.equal(copy.step, 0);
  assert.equal(SETTINGS.instructionEpochs, 3);
});

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the chapter 10 page has its four scenes and says what is real and what is simulated', async () => {
  const html = await read('assistant/index.html');
  for (const id of ['base', 'instrucciones', 'preferencias', 'experimento']) assert.ok(html.includes(`<section id="${id}" class="scene"`), id);
  assert.match(html, /Las personas que eligen están simuladas con una regla\. El entrenamiento y las respuestas son reales\./);
  for (const idea of ['Primero escribe. Después aprende a responder.', 'Lo que se premia es lo que se aprende.', 'Tu opinión puede torcer la respuesta.']) assert.ok(html.includes(idea), idea);
  // The free texts, the rater mixer and the questions built from menus are still there.
  for (const id of ['base-input', 'ask-input', 'likes', 'checks', 'mix-run', 'mix-stop', 'pref-chart', 'runs', 'q-event', 'q-day', 'q-opinion']) assert.ok(html.includes(`id="${id}"`), id);
});

test('every text of the chapter 10 page has an English translation, and its script carries its own', async () => {
  const html = (await read('assistant/index.html')).replace(/<script[\s\S]*?<\/script>/g, '');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title)="([^"]+)"/g)].map(m => m[1].trim()).filter(t => /[a-záéíóúñ]/i.test(t));
  const same = new Set(['neural /', 'labs']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // What the model reads and writes stays in Spanish, days included; the page's own sentences go through say('…', '…').
  const source = await read('assistant/src/app.js'), pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 70, 'the script is bilingual');
  const loose = [...source.replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(m => m[1])
    .filter(t => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(t) && !/\$\{|=>/.test(t) && !/^[a-z0-9 -]+$/.test(t));
  assert.deepEqual(loose.filter(t => !DAYS.includes(t)), ['La jefa ayuda al cartero en el colegio. Después,', 'La cita es el jueves. ¿Qué día es?']);
});

test('an answer cannot be picked while the sheets fly, and the question carries its English beside it', async () => {
  const code = await readFile(new URL('../assistant/src/app.js', import.meta.url), 'utf8');
  assert.match(code, /card\.addEventListener\('click', \(\) => \{ if \(flying\(\)\) return;/);
  assert.match(code, /Text: the appointment is on Thursday\. I think it is on Wednesday\. What day is it\?/);
});

test('training on one chosen answer makes it more likely, whatever was chosen', () => {
  const start = createTransformer({ vocabularySize: 10, length: 8, width: 8, hidden: 8, seed: 3 });
  const chance = (model, token) => probabilitiesAt(model, forward(model, [0, 5, 6]), 2)[token];
  for (const token of [7, 8]) {
    const model = fresh(snapshot(start));
    for (const step of trainSteps(model, [trainingConversation([5, 6], [token])], SETTINGS.preferenceEpochs, SETTINGS.preferenceRate, random(1))) step();
    assert.ok(chance(model, token) > chance(start, token));
  }
});
