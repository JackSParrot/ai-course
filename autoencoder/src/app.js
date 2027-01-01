import { IMAGE_SIZE, LOW_SIZE, LATENT_SIZE, createNetwork, restore, snapshot, forward, decode, mse } from './network.js';
import { dataset, reduce, resize } from './data.js';
import { ImageNetworkViewer, pixels, viewerMarkup } from './viewer.js';
import { $, element } from '../../tokens/src/ui.js';
import { robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Chapters 03 and 04 share this script: the same trainer, drawing pad and folded tools, and different scenes.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const task = document.body.dataset.imageTask, auto = task === 'autoencoder';
const SIZE = auto ? IMAGE_SIZE : LOW_SIZE, ROUNDS = 30, KEY = 'neural-images.' + task + '.v2';
const TEST = dataset(task, 'test');
const error = (image, target) => mse(image, target) * 10_000;
const setText = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
const draw = (canvas, values) => pixels(canvas, values, Math.sqrt(values.length));

// —— The real network and its trainer ——
let network = createNetwork(task), practised = false, epochs = 0, goal = ROUNDS, history = [], running = false, ready = false, failure = null, saved = null, restored = false, started = false, origin = null;
try {
  const stored = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (stored) { network = restore(stored, task); saved = 'restored';
    // A network could also be saved before any practice: then it is still the initial one.
    practised = restored = JSON.stringify(snapshot(network)) !== JSON.stringify(snapshot(createNetwork(task))); }
} catch { saved = 'unreadable'; }
// Snapshots of the first rounds, to show how the same drawing improved.
const MILESTONES = [0, 1, 5, 15];
let milestones = [];
const worker = globalThis.__NEURAL_PORTABLE__ ? globalThis.__NEURAL_PORTABLE__.worker('images') : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
worker.onmessage = ({ data }) => {
  if (data.kind === 'error') { fail(data.message); return; }
  // After a reset, reports from the previous session may still be on their way.
  if (!ready && data.kind !== 'ready') return;
  const finished = running && !data.running;
  network = restore(data.model, task); epochs = data.epoch; history = data.history; running = data.running; ready = true;
  started = epochs > 0 || data.batch > 0;
  if (epochs > 0) practised = true;
  if (MILESTONES.includes(epochs) && !milestones.some(m => m.epoch === epochs)) milestones.push({ epoch: epochs, network });
  latentOverride = null;
  render();
  if (finished) { announce('main'); refocus(); }
};
worker.onerror = () => fail('');
function fail(message) { running = false; ready = false; failure = message; render(); }
function init() {
  ready = false; running = false; started = false; failure = null; epochs = 0; goal = ROUNDS; history = []; milestones = [];
  worker.postMessage({ kind: 'init', task, model: snapshot(network) });
}
const pending = () => epochs < goal ? goal - epochs : 0;
// The pressed button is disabled during practice, so keyboard focus waits on Pause and then goes back to that scene.
function refocus() {
  const lost = [document.body, $('main-pause')].includes(document.activeElement);
  if (lost && origin) [...origin.querySelectorAll('.scene-controls .primary, .paper-choice, #step')].find(b => !b.disabled)?.focus({ preventScroll: true });
  origin = null;
}
function practise(count = pending() || ROUNDS) {
  if (!ready || running) return;
  origin = document.activeElement.closest('.scene');
  goal = epochs + count; running = true; step = Math.max(step, 2);
  worker.postMessage({ kind: 'train', epochs: count });
  render();
  if (origin?.contains($('main-pause'))) $('main-pause').focus({ preventScroll: true });
}
const failureText = () => failure
  ? say('La práctica se ha detenido por un error: ', 'Training stopped because of an error: ') + failure
  : say('No se pudo iniciar la práctica. Recarga la página.', 'Training could not start. Reload the page.');
// Every scene that needs a trained network offers to train it on the spot.
for (const gate of document.querySelectorAll('.practice-gate')) {
  const button = element('button', 'button primary'); button.type = 'button'; button.addEventListener('click', () => practise());
  gate.append(element('span'), button);
}
function renderGates() {
  for (const gate of document.querySelectorAll('.practice-gate')) {
    gate.hidden = practised && !running;
    gate.firstChild.textContent = failure !== null ? failureText() : running
      ? say(`Practicando: vuelta ${epochs} de ${goal}.`, `Practising: round ${epochs} of ${goal}.`)
      : started ? say('La red no ha terminado su primera vuelta.', 'The network has not finished its first round.')
      : say('La red todavía no ha practicado.', 'The network has not practised yet.');
    gate.lastChild.textContent = running ? say('Practicando…', 'Practising…') : say('Que practique ahora', 'Let it practise now');
    gate.lastChild.disabled = running || !ready;
  }
}
// A status for the eyes and, only when something was done, the same words for a screen reader.
const announce = scene => { $(scene + '-live').textContent = $(scene + '-status').textContent; };

// —— 1 · one drawing, step by step ——
let example = 1, step = 0, revealed = false, input = TEST[example].input, target = TEST[example].target;
let trace = forward(network, input), lastTouched = () => input;
const slot = (id, empty) => { $(id).classList.toggle('empty', empty); $(id).toggleAttribute('aria-hidden', empty); if (empty) $(id).setAttribute('aria-hidden', 'true'); };
function loadExample(index) {
  example = Math.max(0, Math.min(TEST.length - 1, index)); input = TEST[example].input; target = TEST[example].target;
  revealed = false; latentOverride = null; lastTouched = () => input;
  if (sample === 'test') drawing = SAMPLES.test();
  render();
}
function renderMain() {
  trace = forward(network, input);
  draw($('main-input'), input); draw($('main-output'), trace.output);
  slot('output-photo', step < 2);
  $('main-pause').hidden = !running; $('main-pause').textContent = say('Pausar', 'Pause');
  $('main-more').hidden = running || !practised || step < 2 || !ready;
  $('main-more').textContent = pending() && epochs ? say('Seguir practicando', 'Keep practising') : say('Practicar 30 vueltas más', 'Practise 30 more rounds');
  $('main-reset').textContent = say('Empezar de nuevo', 'Start again');
  $('main-reset').disabled = step === 0 && !practised;
  $('main-next').disabled = running || (step === 2 && !practised && !ready);
  $('main-rounds').textContent = running || epochs ? say(`Vuelta ${epochs} de ${goal}`, `Round ${epochs} of ${goal}`) : practised ? say('Red recuperada', 'Saved network') : say('Sin practicar', 'Not trained yet');
  $('main-progress').max = goal; $('main-progress').value = epochs;
  $('main-progress').setAttribute('aria-label', say('Vueltas de práctica', 'Training rounds'));
  if (auto) renderSummary(); else renderEnlarge();
  if (failure !== null) setText('main-status', failureText());
}
const unfinished = () => say('Has pausado antes de la primera vuelta completa. Sigue practicando para ver el cambio.', 'You paused before the first full round. Keep practising to see the change.');
const restoredNote = () => restored && !epochs ? say(' Esta red ya había practicado: la guardaste en este navegador.', ' This network had already practised: you saved it in this browser.') : '';
function renderSummary() {
  slot('code-photo', step < 1);
  const code = trace.latent.data;
  for (let c = 0; c < 4; c++) pixels($('code-' + c), latentMap(code, c), LATENT_SIZE, null, true);
  $('main-next').textContent = running ? say('Practicando…', 'Practising…') : [
    say('Resumirlo en números', 'Summarise it in numbers'), say('Dibujar la copia', 'Draw the copy'),
    practised ? say('Probar otro dibujo', 'Try another drawing') : say('Practicar con 128 dibujos', 'Practise with 128 drawings'),
  ][step];
  setText('main-status', running
    ? say('En cada vuelta ve 128 dibujos y ajusta un poco sus pesos para que las copias se parezcan más.', 'In each round it sees 128 drawings and adjusts its weights a little so the copies look more alike.')
    : step === 0 ? say('El dibujo son 4.096 puntos. Vamos a contarlo con muchos menos números.', 'The drawing is 4,096 dots. Let us describe it with far fewer numbers.')
    : step === 1 ? say('Ya está: 1.024 números, uno por cada cuatro puntos. Cada cuadrito de color es un número.', 'Done: 1,024 numbers, one for every four dots. Each coloured square is a number.')
    : !practised && started ? unfinished()
    : !practised ? say('La copia es una mancha gris: la red todavía no ha practicado.', 'The copy is a grey smudge: the network has not practised yet.')
    : say('La copia se reconoce, pero no es idéntica: mira los bordes. Y este dibujo no estaba entre los de práctica.', 'You can recognise the copy, but it is not identical: look at the edges. And this drawing was not one it practised with.') + restoredNote());
  renderStrip();
}
function renderStrip() {
  const strip = $('progress-strip'), shown = milestones.filter(m => m.epoch < epochs);
  strip.hidden = !shown.length;
  if (strip.hidden) { strip.replaceChildren(); return; }
  strip.replaceChildren(element('span', 'strip-title', say('El mismo dibujo, vuelta a vuelta', 'The same drawing, round by round')), ...[...shown, { epoch: epochs, network }].map(m => {
    const canvas = element('canvas'); canvas.width = canvas.height = 128;
    draw(canvas, forward(m.network, input).output);
    const label = m.epoch ? say(`Vuelta ${m.epoch}`, `Round ${m.epoch}`) : restored ? say('Al recuperarla', 'As restored') : say('Sin practicar', 'Untrained');
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', label);
    return element('figure', 'photo', canvas, element('figcaption', '', label));
  }));
}
// Early on, the network is still worse on average than mixing neighbours: the same comparison the folded chart draws.
const weak = () => { const last = history.at(-1); return last?.baseline != null && last.validation >= last.baseline; };
function renderEnlarge() {
  const nearest = resize(input, LOW_SIZE, 'nearest'), errors = { nearest: error(nearest, target), network: error(trace.output, target) };
  draw($('main-nearest'), nearest); draw($('main-original'), target);
  slot('nearest-photo', step < 1);
  $('original-photo').classList.toggle('covered', !revealed);
  $('main-original').setAttribute('aria-label', revealed ? say('Dibujo original', 'Original drawing') : say('Original tapado', 'Covered original'));
  const gap = value => revealed ? say('diferencia: ', 'difference: ') + fmt(value) : say('64 × 64 puntos', '64 × 64 dots');
  $('main-nearest-note').textContent = gap(errors.nearest); $('main-output-note').textContent = gap(errors.network);
  $('main-next').textContent = running ? say('Practicando…', 'Practising…') : [
    say('Ampliar repitiendo puntos', 'Enlarge by repeating dots'), say('Que lo intente la red', 'Let the network try'),
    !practised ? say('Practicar con 128 parejas', 'Practise with 128 pairs') : revealed ? say('Probar otro dibujo', 'Try another drawing') : say('Destapar el original', 'Uncover the original'),
  ][step];
  setText('main-status', running
    ? say('Ve 128 dibujos pequeños, propone cada uno en grande, lo compara con su original y ajusta sus pesos.', 'It sees 128 small drawings, proposes a large version of each, compares it with the original and adjusts its weights.')
    : step === 0 ? say('La red solo recibirá la pequeña: un punto por cada cuatro del original.', 'The network will only get the small one: one dot for every four in the original.')
    : step === 1 ? say('Más grande, sí. Con más detalle, no: cada punto se ha repetido cuatro veces.', 'Bigger, yes. More detailed, no: each dot has been repeated four times.')
    : !practised && started ? unfinished()
    : !practised ? say('La red también llena los puntos que faltan, pero todavía no ha practicado.', 'The network also fills in the missing dots, but it has not practised yet.')
    : !revealed && weak() && errors.network >= errors.nearest ? say('La red ha practicado poco y todavía no mejora a las reglas sencillas. Destapa el original.', 'The network has practised little and does not beat the simple rules yet. Uncover the original.')
    : !revealed ? say('Bordes más finos. ¿Son los de verdad? Destapa el original.', 'Finer edges. Are they the real ones? Uncover the original.') + restoredNote()
    : errors.network < errors.nearest ? say(`La red se acerca más que repetir puntos: ${fmt(errors.network)} de diferencia frente a ${fmt(errors.nearest)}. Aun así, no es idéntica.`, `The network gets closer than repeating dots: a difference of ${fmt(errors.network)} against ${fmt(errors.nearest)}. Even so, it is not identical.`)
    : say(`Esta vez gana repetir puntos: ${fmt(errors.nearest)} de diferencia frente a ${fmt(errors.network)} de la red.`, `This time repeating dots wins: a difference of ${fmt(errors.nearest)} against ${fmt(errors.network)} for the network.`));
}
$('main-next').addEventListener('click', () => {
  if (step < 2) {
    const [from, to] = auto ? [['main-input', 'code-photo'], ['code-photo', 'output-photo']][step] : [['main-input', 'nearest-photo'], ['main-input', 'output-photo']][step];
    const start = $(from).getBoundingClientRect();
    step++; render(); travel($(to), start);
  } else if (!practised) practise();
  else if (!auto && !revealed) { revealed = true; render(); }
  else loadExample((example + 1) % TEST.length);
  announce('main');
});
$('main-pause').addEventListener('click', () => worker.postMessage({ kind: 'pause' }));
$('main-more').addEventListener('click', () => { practise(); announce('main'); });
$('main-reset').addEventListener('click', () => {
  network = createNetwork(task); practised = restored = false; saved = null; step = 0; latentOverride = null; lessShown = 1; shirtStep = 0; compareAt = 0;
  init(); loadExample(1); announce('main');
});

// —— Your own drawing ——
const paint = test => Float32Array.from({ length: SIZE * SIZE }, (_, i) => test(i % SIZE, Math.floor(i / SIZE)) ? 1 : 0);
const large = test => Float32Array.from({ length: IMAGE_SIZE * IMAGE_SIZE }, (_, i) => test(i % IMAGE_SIZE, Math.floor(i / IMAGE_SIZE)));
// Drawn straight on the network's own grid: in chapter 04 the small face has no larger original.
const inFace = (px, py) => {
  const unit = 64 / SIZE, x = (px + .5) * unit - .5, y = (py + .5) * unit - .5, thick = auto ? 1.7 : 1.5;
  const eye = side => Math.hypot(x - 31.5 - side * 8.5, y - 25) < 2.6, mouth = y > 35 && Math.abs(Math.hypot(x - 31.5, y - 30) - 13) < thick;
  return Math.abs(Math.hypot(x - 31.5, y - 31.5) - 24) < thick || eye(-1) || eye(1) || mouth;
};
const SAMPLES = {
  face: () => paint(inFace),
  stripes: () => paint((x, y) => x > 8 && x < 56 && y > 8 && y < 56 && x % 2),
  test: () => input.slice(), // a copy: painting on it must not change the test drawing itself
  blank: () => paint(() => false),
};
const sampleNames = { face: () => say('Una cara', 'A face'), stripes: () => say('Rayas muy finas', 'Very thin stripes'), test: () => say('Un dibujo de prueba', 'A test drawing'), blank: () => say('Hoja en blanco', 'Blank sheet') };
const toolNames = { thick: () => say('Trazo grueso', 'Thick stroke'), thin: () => say('Trazo fino', 'Thin stroke'), eraser: () => say('Borrador', 'Eraser') };
let sample = 'face', tool = 'thick', drawing = SAMPLES.face();
function choices(host, names, pick) {
  for (const key of Object.keys(names)) {
    const button = element('button', 'paper-choice'); button.type = 'button'; button.dataset.key = key;
    button.addEventListener('click', () => pick(key)); host.append(button);
  }
}
const markChoices = (host, names, active) => { for (const button of host.children) { button.textContent = names[button.dataset.key](); button.setAttribute('aria-pressed', String(button.dataset.key === active)); } };
if (!auto) delete sampleNames.stripes;
choices($('draw-samples'), sampleNames, key => { sample = key; drawing = SAMPLES[key](); touchDrawing(); announce('draw'); });
choices($('draw-tools'), toolNames, key => { tool = key; renderDraw(); });
function touchDrawing() { latentOverride = null; lastTouched = () => drawing; renderDraw(); renderFolds(); }
function renderDraw() {
  markChoices($('draw-samples'), sampleNames, sample); markChoices($('draw-tools'), toolNames, tool);
  const output = forward(network, drawing).output, empty = drawing.every(v => v === 0);
  draw($('draw-input'), drawing); draw($('draw-output'), output);
  if (auto) draw($('draw-error'), drawing.map((v, i) => Math.abs(v - output[i])));
  else { draw($('draw-nearest'), resize(drawing, LOW_SIZE, 'nearest')); draw($('draw-bilinear'), resize(drawing, LOW_SIZE)); }
  setText('draw-status', empty ? say('Dibuja con el ratón o con el dedo en la primera hoja.', 'Draw with the mouse or your finger on the first sheet.')
    : !practised ? say('Sin práctica, la red no sabe qué hacer con este dibujo.', 'Without practice, the network does not know what to do with this drawing.')
    : sample === 'test' ? auto ? say('Es el mismo dibujo de prueba de la primera escena. Pinta encima y mira cómo cambia la copia.', 'This is the same test drawing as in the first scene. Paint on it and see how the copy changes.')
      : say('Este dibujo de prueba sí tiene original. En cuanto pintes encima, dejará de tenerlo.', 'This test drawing does have an original. As soon as you paint on it, it no longer will.')
    : !auto ? say('¿Ha acertado? No se puede medir: no existe un original. Solo puedes decir si te parece creíble.', 'Did it get it right? There is no way to measure it: no original exists. You can only say whether it looks believable.')
    : sample === 'face' ? say('No practicó con caras, pero sí con círculos y trazos. Con esas piezas le basta para una copia reconocible.', 'It did not practise with faces, but it did with circles and strokes. Those pieces are enough for a recognisable copy.')
    : sample === 'stripes' ? say('Las rayas han desaparecido: ese detalle no ha pasado por el resumen.', 'The stripes are gone: that detail did not make it through the summary.')
    : say('En la tercera hoja, lo más claro es lo que más ha cambiado. Prueba con un trazo fino.', 'On the third sheet, the brightest parts are what changed most. Try a thin stroke.'));
}
{
  const canvas = $('draw-input');
  let last = null, pointer = null, frame = 0;
  const stroke = event => {
    const box = canvas.getBoundingClientRect(), clamp = value => Math.max(0, Math.min(SIZE - 1, Math.floor(value * SIZE)));
    const x = clamp((event.clientX - box.left) / box.width), y = clamp((event.clientY - box.top) / box.height), [ax, ay] = last || [x, y];
    const steps = Math.max(1, Math.abs(x - ax), Math.abs(y - ay)), width = (tool === 'thin' ? 1 : auto ? 4 : 2), before = Math.floor((width - 1) / 2);
    for (let k = 0; k <= steps; k++) for (let dy = 0; dy < width; dy++) for (let dx = 0; dx < width; dx++) {
      const px = Math.round(ax + (x - ax) * k / steps) + dx - before, py = Math.round(ay + (y - ay) * k / steps) + dy - before;
      if (px >= 0 && py >= 0 && px < SIZE && py < SIZE) drawing[py * SIZE + px] = tool === 'eraser' ? 0 : 1;
    }
    last = [x, y]; sample = 'own';
    frame ||= requestAnimationFrame(() => { frame = 0; touchDrawing(); });
  };
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer !== null) return;
    event.preventDefault(); pointer = event.pointerId; last = null; canvas.setPointerCapture(pointer); stroke(event);
  });
  canvas.addEventListener('pointermove', event => { if (event.pointerId === pointer) stroke(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => { if (event.pointerId === pointer) { pointer = null; last = null; } });
}

// —— 03 · fewer numbers ——
const latentMap = (code, channel) => Float32Array.from({ length: LATENT_SIZE * LATENT_SIZE }, (_, i) => code[i * 4 + channel]);
const without = (code, removed) => code.map((v, i) => removed.includes(i % 4) ? 0 : v);
let lessShown = 1;
// Take away, one at a time, the sheet whose loss hurts this drawing least, and rebuild with the rest.
function fewerNumbers() {
  const code = trace.latent.data, removed = [], stages = [{ removed: [], image: trace.output }];
  while (removed.length < 3) {
    const options = [0, 1, 2, 3].filter(c => !removed.includes(c)).map(c => ({ c, image: decode(network, without(code, [...removed, c])) }));
    const best = options.reduce((a, b) => mse(b.image, input) < mse(a.image, input) ? b : a);
    removed.push(best.c); stages.push({ removed: [...removed], image: best.image });
  }
  return stages;
}
function renderLess() {
  const stages = fewerNumbers(), code = trace.latent.data, original = element('canvas');
  original.width = original.height = 256; draw(original, input); original.setAttribute('role', 'img'); original.setAttribute('aria-label', say('Dibujo original', 'Original drawing'));
  $('less-desk').replaceChildren(element('figure', 'photo less-original', original, element('figcaption', '', say('El dibujo', 'The drawing'), element('small', '', say('4.096 puntos', '4,096 dots')))), ...stages.map(({ removed, image }, i) => {
    const maps = element('div', 'code-maps'), canvas = element('canvas'), numbers = fmt(1024 - 256 * i), shown = i < lessShown;
    for (let c = 0; c < 4; c++) {
      const cell = element('span', removed.includes(c) ? 'gone' : ''), map = element('canvas'); map.width = map.height = 64;
      if (!removed.includes(c)) pixels(map, latentMap(code, c), LATENT_SIZE, null, true);
      cell.append(map); maps.append(cell);
    }
    maps.setAttribute('aria-hidden', 'true');
    canvas.width = canvas.height = 256; draw(canvas, image); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', say(`Copia con ${numbers} números`, `Copy from ${numbers} numbers`));
    const photo = element('figure', 'photo' + (shown ? '' : ' empty'), maps, canvas, element('figcaption', '', say(`${numbers} números`, `${numbers} numbers`), element('small', '', say('diferencia: ', 'difference: ') + fmt(error(image, input)))));
    if (!shown) photo.setAttribute('aria-hidden', 'true');
    return photo;
  }));
  const now = stages[lessShown - 1], times = mse(now.image, input) / mse(stages[0].image, input), left = fmt(1024 - 256 * (lessShown - 1));
  $('less-next').textContent = lessShown < 4 ? say('Quitar 256 números', 'Take away 256 numbers') : say('Devolver las hojas', 'Give the sheets back');
  $('less-next').disabled = !practised;
  setText('less-status', !practised ? say('Sin práctica, todas las copias salen mal, con muchos números o con pocos.', 'Without practice, every copy comes out wrong, with many numbers or with few.')
    : lessShown === 1 ? say('Con las cuatro hojas, la copia se parece bastante.', 'With all four sheets, the copy is quite close.')
    : times < 1.05 ? say(`Con ${left} números, la copia queda igual o mejor: la red ha practicado poco y aún no aprovecha las cuatro hojas.`, `With ${left} numbers, the copy is as good or better: the network has practised little and does not make use of all four sheets yet.`)
    : say(`Con ${left} números, la diferencia es ${fmt(times, 1)} veces la de la copia completa.`, `With ${left} numbers, the difference is ${fmt(times, 1)} times that of the full copy.`));
}

// —— 04 · compare with fixed rules ——
const METHODS = ['nearest', 'bilinear', 'network'];
const methodNames = { nearest: () => say('repetir puntos', 'repeating dots'), bilinear: () => say('mezclar vecinos', 'mixing neighbours'), network: () => say('la red', 'the network') };
const GRADIENT = 24; // one extra drawing, unlike anything in the practice set
const gradient = auto ? null : { target: large((x, y) => .15 + .7 * (x + y) / 126) };
if (gradient) gradient.input = reduce(gradient.target);
let compareAt = 0, scores = [], scoredNetwork = null;
const enlargements = pair => ({ nearest: resize(pair.input, LOW_SIZE, 'nearest'), bilinear: resize(pair.input, LOW_SIZE), network: forward(network, pair.input).output });
function score(pair) {
  const images = enlargements(pair), errors = Object.fromEntries(METHODS.map(m => [m, error(images[m], pair.target)]));
  return { images, errors, winner: METHODS.reduce((a, b) => errors[b] < errors[a] ? b : a) };
}
const nextLoss = () => scores.findIndex((s, i) => i > compareAt && i < GRADIENT && s.winner !== 'network');
function goCompare(index) { compareAt = index; lastTouched = () => [...TEST, gradient][index].input; renderCompare(); renderFolds(); announce('compare'); }
if (!auto) for (let i = 0; i <= GRADIENT; i++) {
  const chip = element('button', 'compare-chip'); chip.type = 'button'; chip.append(element('b'), element('span'));
  chip.addEventListener('click', () => goCompare(i)); $('compare-chips').append(chip);
}
function renderCompare() {
  // All 25 drawings are measured again only when the network stops changing.
  if (scoredNetwork !== network && !running) { scores = [...TEST, gradient].map(score); scoredNetwork = network; }
  const pair = [...TEST, gradient][compareAt], now = running || !scores.length ? score(pair) : scores[compareAt];
  for (const method of METHODS) {
    const photo = document.querySelector(`[data-method=${method}]`), wins = practised && method === now.winner;
    draw($('compare-' + method), now.images[method]); photo.classList.toggle('winner', wins);
    photo.querySelector('small').textContent = say('diferencia: ', 'difference: ') + fmt(now.errors[method], now.errors[method] < 1 ? 1 : 0) + (wins ? say(' · gana', ' · wins') : '');
  }
  draw($('compare-original'), pair.target);
  const settled = practised && !running, won = settled ? scores.slice(0, GRADIENT).filter(s => s.winner === 'network').length : 0;
  [...$('compare-chips').children].forEach((chip, i) => {
    const good = settled && scores[i].winner === 'network', name = i === GRADIENT ? say('Degradado', 'Gradient') : String(i + 1);
    chip.firstChild.textContent = name; chip.lastChild.textContent = settled ? good ? '●' : '▲' : '·';
    chip.classList.toggle('lost', settled && !good); chip.setAttribute('aria-pressed', String(i === compareAt));
    chip.setAttribute('aria-label', (i === GRADIENT ? name : say('Dibujo ', 'Drawing ') + name) + (settled ? good ? say(': gana la red', ': the network wins') : say(': la red no gana', ': the network does not win') : ''));
  });
  $('compare-tally').replaceChildren(...settled ? [element('strong', '', say(`${won} de 24`, `${won} of 24`)), element('span', '', say('dibujos en los que gana la red (●)', 'drawings where the network wins (●)'))] : []);
  const loss = settled ? nextLoss() : -1;
  $('compare-next').disabled = !settled;
  $('compare-next').textContent = compareAt === GRADIENT ? say('Volver al primero', 'Back to the first one') : loss >= 0 ? say('Buscar uno en el que no gane', 'Find one it does not win') : say('Probar algo muy distinto', 'Try something very different');
  const best = now.winner === 'network' ? null : methodNames[now.winner]();
  setText('compare-status', !practised ? say('Cuando practique, aquí verás quién se acerca más al original.', 'Once it has practised, you will see here who gets closest to the original.')
    : running ? say('La red está practicando. El recuento llega al terminar.', 'The network is practising. The count comes at the end.')
    : compareAt === GRADIENT ? best ? say(`Aquí gana ${best}. La red practicó con figuras de bordes marcados y retoca un degradado que no lo necesitaba.`, `Here ${best} wins. The network practised with sharp-edged shapes and alters a gradient that did not need it.`) : say('También gana la red en este degradado.', 'The network also wins on this gradient.')
    : best && weak() ? say(`Aquí gana ${best}: a la red todavía le falta práctica.`, `Here ${best} wins: the network still needs more practice.`)
    : best ? say(`Aquí gana ${best}: la red ha cambiado cosas que ya estaban bien.`, `Here ${best} wins: the network changed things that were already right.`)
    : say(`Aquí gana la red. Su diferencia es ${fmt(now.errors.network)}; la de mezclar vecinos, ${fmt(now.errors.bilinear)}.`, `Here the network wins. Its difference is ${fmt(now.errors.network)}; mixing neighbours gives ${fmt(now.errors.bilinear)}.`));
}

// —— 04 · two shirts, one small image ——
// Built on whole 2 × 2 blocks: stripes of .25 and .75 average exactly the .5 of the plain shirt.
const inShirt = (x, y) => {
  const bx = Math.floor(x / 2), by = Math.floor(y / 2);
  return (bx >= 10 && bx <= 21 && by >= 6 && by <= 27 || bx >= 4 && bx <= 27 && by >= 6 && by <= 12) && Math.hypot(bx - 15.5, by - 5) >= 3.6;
};
const SHIRTS = { striped: large((x, y) => inShirt(x, y) ? y % 2 ? .25 : .75 : 0), plain: large((x, y) => inShirt(x, y) ? .5 : 0) };
let shirtStep = 0;
function renderShirts() {
  const small = { a: reduce(SHIRTS.striped), b: reduce(SHIRTS.plain) }, output = forward(network, small.a).output;
  draw($('shirt-striped'), SHIRTS.striped); draw($('shirt-plain'), SHIRTS.plain); draw($('shirt-output'), output);
  for (const key of ['a', 'b']) { draw($('shirt-small-' + key).querySelector('canvas'), small[key]); slot('shirt-small-' + key, shirtStep < 1); }
  slot('shirt-result', shirtStep < 2);
  // The average of each block inside the shirt is .5 in both originals: anything brighter was added.
  const averages = reduce(output), added = averages.some((v, i) => small.a[i] === .5 && v > .55);
  $('shirt-next').textContent = [say('Encoger las dos', 'Shrink both'), say('Ampliar con la red', 'Enlarge with the network'), say('Empezar de nuevo', 'Start again')][shirtStep];
  $('shirt-next').disabled = shirtStep === 1 && !practised;
  setText('shirt-status', shirtStep === 0 ? say('A tamaño grande se distinguen sin problema.', 'At full size, telling them apart is easy.')
    : shirtStep === 1 ? say('Han quedado iguales, punto por punto. Las rayas ya no están en la imagen pequeña.', 'They are now identical, dot for dot. The stripes are no longer in the small image.')
    : say('Con la misma imagen pequeña, la red propone lo mismo para las dos. No puede acertar ambas.', 'From the same small image, the network proposes the same thing for both. It cannot be right about both.') + (practised && added ? say(' Y ha añadido un borde claro que no estaba en ninguna.', ' And it has added a bright outline that was in neither of them.') : ''));
}

if (auto) {
  $('coder').append(robot({ extra: 'lens' })); $('decoder').append(robot({ color: '#4f7ca8' }));
  $('less-next').addEventListener('click', () => {
    const from = $('less-desk').children[lessShown].getBoundingClientRect();
    lessShown = lessShown % 4 + 1; renderLess();
    if (lessShown > 1) travel($('less-desk').children[lessShown], from);
    announce('less');
  });
  // The hand-picked filter of the folded explanation.
  $('filter-picture').append(...Array.from({ length: 36 }, (_, i) => element('span', i % 6 >= 3 ? 'lit' : '')), element('i'));
  $('filter-kernel').append(...Array.from({ length: 9 }, (_, i) => element('span', '', ['−1', '0', '1'][i % 3])));
  $('filter-response').append(...Array.from({ length: 16 }, (_, i) => element('span', ([1, 2].includes(i % 4) ? 'lit' : '') + (i === 5 ? ' selected' : ''), String([0, 3, 3, 0][i % 4]))));
} else {
  $('upscaler').append(robot({ extra: 'lens' }));
  $('compare-next').addEventListener('click', () => { const loss = nextLoss(); goCompare(compareAt === GRADIENT ? 0 : loss >= 0 ? loss : GRADIENT); });
  $('shirt-next').addEventListener('click', () => {
    shirtStep = (shirtStep + 1) % 3; renderShirts();
    if (shirtStep === 1) { travel($('shirt-small-a'), $('shirt-striped').getBoundingClientRect()); travel($('shirt-small-b'), $('shirt-plain').getBoundingClientRect()); }
    if (shirtStep === 2) travel($('shirt-result'), $('shirt-small-a').getBoundingClientRect());
    announce('shirt');
  });
}

// —— Folded tools: one number of the code, training in detail and every neuron ——
let latentOverride = null, channel = 0, cell = LATENT_SIZE * LATENT_SIZE / 2 + LATENT_SIZE / 2, viewer = null;
$('viewer-host').innerHTML = viewerMarkup;
function renderLatent() {
  const now = forward(network, lastTouched(), latentOverride), values = now.latent.data, value = values[cell * 4 + channel];
  for (let c = 0; c < 4; c++) { pixels($('latent-' + c), latentMap(values, c), LATENT_SIZE, c === channel ? cell : null, true); $('latent-' + c).classList.toggle('selected', c === channel); }
  draw($('latent-output'), now.output);
  $('latent-channel').value = channel; $('latent-cell').value = cell; $('latent-value').value = value; $('latent-readout').textContent = fmt(value, 3);
  $('latent-value').disabled = $('latent-restore').disabled = running;
  setText('latent-notice', latentOverride ? say('Resumen retocado a mano. La práctica sigue usando los originales.', 'Summary edited by hand. Practice still uses the originals.') : say('Resumen original, tal como sale de la primera mitad.', 'Original summary, as it leaves the first half.'));
}
if (auto) {
  const limit = (value, max) => Math.max(0, Math.min(max, Math.floor(Number(value) || 0))), last = LATENT_SIZE * LATENT_SIZE - 1;
  for (let c = 0; c < 4; c++) $('latent-' + c).addEventListener('click', event => {
    const box = event.target.getBoundingClientRect(), at = (value, size) => limit(value / size * LATENT_SIZE, LATENT_SIZE - 1);
    channel = c; cell = at(event.clientY - box.top, box.height) * LATENT_SIZE + at(event.clientX - box.left, box.width); renderLatent();
  });
  $('latent-channel').addEventListener('input', event => { channel = limit(event.target.value, 3); renderLatent(); });
  $('latent-cell').addEventListener('input', event => { cell = limit(event.target.value, last); renderLatent(); });
  $('latent-value').addEventListener('input', event => {
    latentOverride ??= forward(network, lastTouched()).latent.data.slice();
    latentOverride[cell * 4 + channel] = Number(event.target.value); renderFolds();
  });
  $('latent-restore').addEventListener('click', () => { latentOverride = null; renderFolds(); });
}
function renderTraining() {
  const parameters = network.layers.filter(l => l.type === 'conv').reduce((sum, l) => sum + l.w.length + l.b.length, 0);
  $('step').disabled = running || !ready; $('save-network').disabled = running; $('example-index').value = example + 1;
  $('training-status').textContent = failure !== null ? failureText() : (running ? say('Practicando', 'Practising') : say('En pausa', 'Paused')) + say(` · ${epochs} ${epochs === 1 ? 'vuelta' : 'vueltas'} · ${parameters} parámetros`, ` · ${epochs} ${epochs === 1 ? 'round' : 'rounds'} · ${parameters} parameters`);
  $('save-status').textContent = {
    restored: () => say('Red guardada recuperada. Las vueltas se cuentan desde ahora.', 'Saved network restored. Rounds are counted from now on.'),
    unreadable: () => say('No se pudo recuperar la red guardada.', 'The saved network could not be restored.'),
    stored: () => say('Red guardada en este navegador.', 'Network saved in this browser.'),
    blocked: () => say('No se pudo guardar. El almacenamiento no está disponible.', 'Could not save. Storage is unavailable.'),
  }[saved]?.() ?? '';
  const last = history.at(-1), width = 640, height = 200, pad = 40, top = Math.max(.02, ...history.map(h => h.validation)), span = Math.max(1, last?.epoch || 1);
  const point = (x, y) => `${pad + x / span * (width - pad - 15)},${height - pad - y / top * (height - pad - 20)}`;
  const baseline = last?.baseline ?? null, [cx, cy] = last ? point(last.epoch, last.validation).split(',') : [0, 0];
  $('loss-chart').setAttribute('aria-label', say('Evolución del error', 'Error over time'));
  $('loss-chart').innerHTML = `<path d="M40 15V160H625" fill="none" stroke="#7b9586"/><g fill="#d9e5d6" font-size="12"><text x="3" y="25">${fmt(top, 3)}</text><text x="15" y="164">0</text><text x="40" y="187">0</text><text x="300" y="187">${say('vueltas', 'rounds')}</text><text x="590" y="187">${span}</text></g>` +
    (last ? `<polyline points="${history.map(h => point(h.epoch, h.validation)).join(' ')}" stroke="#efa579" stroke-width="2" fill="none"/><circle cx="${cx}" cy="${cy}" r="3" fill="#efa579"/>` : '') +
    (baseline === null ? '' : `<polyline points="${point(0, baseline)} ${point(span, baseline)}" stroke="#93caa7" stroke-dasharray="5 4" stroke-width="2" fill="none"/>`);
  $('chart-note').textContent = last ? say('Línea continua, la red: ', 'Solid line, the network: ') + fmt(last.validation, 5) + (baseline === null ? '' : say(' · Línea discontinua, mezclar vecinos: ', ' · Dashed line, mixing neighbours: ') + fmt(baseline, 5)) : '';
}
$('step').addEventListener('click', () => practise(1));
$('save-network').addEventListener('click', () => {
  try { localStorage.setItem(KEY, JSON.stringify(snapshot(network))); saved = 'stored'; } catch { saved = 'blocked'; }
  renderTraining();
});
$('example-index').addEventListener('change', event => loadExample(Math.floor(Number(event.target.value) || 1) - 1));
// Drawing 40.000 neurons is slow, so the folded tools are only painted while they are open.
function renderFolds() {
  if (auto && $('latent-fold').open) renderLatent();
  if ($('training-fold').open) renderTraining();
  if ($('viewer-fold').open) { viewer ??= new ImageNetworkViewer(); viewer.update(network, forward(network, lastTouched(), latentOverride)); }
}
for (const id of ['latent-fold', 'training-fold', 'viewer-fold']) $(id)?.addEventListener('toggle', renderFolds);

function render() {
  renderMain(); renderGates(); renderDraw();
  if (auto) renderLess(); else { renderCompare(); renderShirts(); }
  renderFolds();
}
document.addEventListener('languagechange', render);
addEventListener('pagehide', event => { if (!event.persisted) worker.terminate(); });
render();
init();
