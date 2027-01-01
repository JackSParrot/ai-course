import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import english from '../i18n/en.js';
import { BUILT_IN_MAPS, DEFAULT_TRAINING_IDS } from '../cars/src/maps.js';
import { Track } from '../cars/src/track.js';
import { createDefaultTopologyState } from '../cars/src/topology.js';
import { networkFromData } from '../cars/src/genetics.js';
import { DEFAULT_TRAINING_SETTINGS, GeneticTrainer, PopulationEpisode } from '../cars/src/training-engine.js';
import { SCENE_CHAMPION, SCENE_SEED } from '../cars/src/trained-models.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const TYPE = createDefaultTopologyState().types.find(type => type.id === 'raw-relu');
const maps = DEFAULT_TRAINING_IDS.map(id => BUILT_IN_MAPS.find(map => map.id === id));
function drive(id, reversed, start = 0) {
  const track = new Track({ ...BUILT_IN_MAPS.find(map => map.id === id), reversed });
  const episode = new PopulationEpisode(track, [{ origin: 'elite', brain: networkFromData(SCENE_CHAMPION.network, TYPE) }], TYPE, start, 0);
  while (!episode.done) episode.step();
  return episode.results()[0];
}

test('the champion of the chapter 06 scenes completes its sixteen training runs and drives where the page says', () => {
  for (const { id } of maps) for (const reversed of [false, true]) for (const start of [0, 1]) assert.ok(drive(id, reversed, start).finished, `${id} ${reversed} ${start}`);
  // None of the test tracks takes part in training. It laps two of them and crashes on the third.
  for (const id of ['reserve', 'triangle']) assert.ok(!DEFAULT_TRAINING_IDS.includes(id));
  assert.ok(drive('reserve', false).finished);
  assert.ok(drive('triangle', false).finished);
  assert.ok(drive('triangle', true).crashed);
});

test('the scene training starts from the fixed seed, with the numbers quoted on the page', () => {
  const trainer = new GeneticTrainer({ maps, types: [TYPE], settings: { ...DEFAULT_TRAINING_SETTINGS, generations: 8, seed: SCENE_SEED } });
  const { population } = trainer.groups[0], parameters = population[0].brain.layers.reduce((sum, layer) => sum + layer.weights.flat().length + layer.biases.length, 0);
  assert.equal(parameters, 70);
  assert.equal(trainer.tracks.length * 2, 16);
  assert.deepEqual(trainer.plan, { elite: 2, fresh: 2, parents: 6 });
  while (trainer.phase === 'evaluate') trainer.tick();
  // The fourth scene races the best of generation 1 without training it again.
  assert.equal(trainer.groups[0].ranking[0], population[13]);
  assert.equal(population[13].fitness.completed, 2);
  // Following the seed to generation 8 gives the stored champion, rounded to four decimals.
  while (trainer.phase !== 'complete') { if (trainer.phase === 'evaluate') trainer.tick(); else trainer[trainer.phase](); }
  const { champion } = trainer.groups[0], numbers = network => network.layers.flatMap(layer => [...layer.weights.flat(), ...layer.biases]);
  assert.equal(champion.generation, SCENE_CHAMPION.generation);
  assert.equal(champion.fitness.completed, 16);
  numbers(champion.network).forEach((value, index) => assert.ok(Math.abs(value - numbers(SCENE_CHAMPION.network)[index]) <= .000051));
});

test('the chapter 06 page keeps the whole laboratory under the talk', async () => {
  const html = await read('cars/index.html');
  for (const id of ['entrenamiento', 'carrera', 'guia', 'map-editor', 'topology-editor', 'training-chart', 'training-save', 'training-load', 'network-canvas', 'import-map-button', 'export-map-button', 'randomize-button']) assert.ok(html.includes(`id="${id}"`), id);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const idea of ['La red convierte medidas en acciones.', 'Aprender es cambiar sus números.', 'Se comprueba en un sitio nuevo.']) assert.ok(html.includes(idea), idea);
});

test('every text of the chapter 06 page has an English translation, and its scenes carry their own', async () => {
  const html = (await read('cars/index.html')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<pre>[\s\S]*?<\/pre>/g, '');
  const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)].map(match => match[1].trim()).filter(text => /[a-záéíóúñ]/i.test(text));
  const same = new Set(['0,0 s', 'u/s', 'u', 'i', 'X', 'Y', 'Zoom', '110 u']);
  for (const text of texts) if (!same.has(text)) assert.ok(Object.hasOwn(english, text), text);
  // Every sentence of the scenes goes through say('…', '…') with its English beside it.
  const source = (await read('cars/src/app.js')).split('// The talk: four scenes')[1], pair = /say\(('[^']*'|`[^`]*`), ('[^']*'|`[^`]*`)\)/g;
  assert.ok([...source.matchAll(pair)].length > 80, 'the scenes are bilingual');
  const loose = [...source.replace(/\/\/.*$/gm, '').replace(pair, '').matchAll(/['`]([^'`\n]*)['`]/g)].map(match => match[1])
    .filter(text => /[a-záéíóúñ]{3,}\s+[a-záéíóúñ]{2,}|[áéíóúñ¿¡«]/i.test(text) && !/\$\{|=>/.test(text) && !/^[a-z0-9 -]+$/.test(text));
  assert.deepEqual(loose, []);
});
