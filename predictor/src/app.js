import { getLanguage, getLocale } from '../../i18n/i18n.js';
import { buildCorpus, joinText, CATEGORIES } from '../../tokens/src/corpus.js';
import { BpeTrainer, isByteToken } from '../../tokens/src/bpe.js';
import { $, element, css, reducedMotion, cells, drawChart, Stepper } from '../../tokens/src/ui.js';
import { PaperDesk, robot, travel } from '../../tokens/src/paper.js';
import { buildVocabulary, toIndices, contextWindow, restore, forward, softmax, predict, sample, parameterCount, BOS, UNK } from './model.js';
import { project } from './embedding-map.js';

// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const pct = value => { if (value > 0 && value < .0005) return say('<0,1 %', '<0.1%'); const digits = value < .1 ? 1 : 0; return say(`${fmt(value * 100, digits)} %`, `${fmt(value * 100, digits)}%`); };
const quote = text => say(`«${text}»`, `“${text}”`);
const strong = value => element('strong', '', String(value));

const VOCABULARY_SIZE = 600, MANY = 8;
// Same tokenizer and corpus as chapter 07; the model only predicts tokens seen in training.
const corpus = buildCorpus();
const trainText = joinText(corpus.train), validationText = joinText(corpus.validation);
const tokenizer = new BpeTrainer(trainText).train(VOCABULARY_SIZE).tokenizer();
const trainIds = tokenizer.encode(trainText), validationIds = tokenizer.encode(validationText);
const vocabulary = buildVocabulary(trainIds);
const trainIndices = toIndices(vocabulary, trainIds), validationIndices = toIndices(vocabulary, validationIds);
const KNOWN = vocabulary.tokens.length - 2; // without the two internal marks
const SENTENCES = corpus.train.length;
const modelText = index => index === BOS ? '∅' : index === UNK ? '?' : tokenizer.vocab[vocabulary.tokens[index]];
const encode = text => toIndices(vocabulary, tokenizer.encode(text));

// model: the network now. fresh: the same network before reading anything.
let model = null, fresh = null, history = [], epoch = 0, running = false, progress = 0;
const results = new Map();
const chances = (net, indices, temperature = 1) => {
  const window = contextWindow(indices, net.N);
  if (temperature === 1) return predict(net, window);
  const { logits } = forward(net, window);
  if (temperature > 0) return softmax(logits, temperature);
  const only = new Float32Array(logits.length); only[sample(predict(net, window), 0)] = 1; return only;
};

// ---------- Paper pieces and bets ----------
// The space before a word becomes the gap between two pieces; the rest of a word stays glued to it.
const plain = text => text === '\n' ? '↵' : isByteToken(text) ? '0x' + text.slice(3, 5) : text.trim() || '␣';
function piece(text, className = '') {
  const node = element('span', 'piece ' + className, plain(text));
  if (!/^\s/.test(text) && text !== '∅') node.classList.add('glued');
  return node;
}
const topRows = (probabilities, count = 6) => [...probabilities.keys()].filter(i => i !== BOS && i !== UNK)
  .sort((a, b) => probabilities[b] - probabilities[a]).slice(0, count).map(index => ({ index, text: modelText(index), value: probabilities[index] }));
function track(value, className = '') {
  const fill = element('span'); fill.style.width = value * 100 + '%';
  return element('span', 'track ' + className, fill);
}
// Bars keep the true scale: a full bar is 100 %. The last row gathers everything that is not shown.
function bets(container, probabilities, { onPick, animate = true, count = 6 } = {}) {
  const rows = topRows(probabilities, count), rest = Math.max(0, 1 - rows.reduce((sum, row) => sum + row.value, 0));
  container.classList.toggle('grow', animate && !reducedMotion);
  container.replaceChildren(...rows.map((row, i) => {
    const node = element(onPick ? 'button' : 'div', 'bet' + (i ? '' : ' top'), element('b', '', plain(row.text)), track(row.value), element('span', 'value', pct(row.value)));
    node.dataset.token = row.index;
    if (onPick) { node.type = 'button'; node.addEventListener('click', () => onPick(row.index)); }
    return node;
  }), element('div', 'bet rest', element('b', '', say(`${fmt(KNOWN - rows.length)} más`, `${fmt(KNOWN - rows.length)} more`)), track(rest), element('span', 'value', pct(rest))));
  return rows;
}
// Paused in the middle of the very first reading: no longer random, not measured yet.
const halfRead = () => !running && !epoch && progress > 0;
const HALF = () => say('Lectura en pausa. Pulsa «Seguir leyendo» para terminarla.', 'Reading paused. Press “Keep reading” to finish it.');
// A pause can stop it partway through the next reading; the numbers shown are then from that moment.
const readings = n => (n === 1 ? say('una lectura', 'one reading') : say(`${fmt(n)} lecturas`, `${fmt(n)} readings`)) + (!running && progress > 0 && progress < 1 ? say(' y parte de otra', ' and part of another') : '');
const readLabel = () => running ? say(`Leyendo… ${Math.round(progress * 100)} %`, `Reading… ${Math.round(progress * 100)}%`)
  : progress ? say('Seguir leyendo', 'Keep reading') : epoch ? say('Leerlas otra vez', 'Read them again') : say(`Que lea ${fmt(SENTENCES)} frases`, `Let it read ${fmt(SENTENCES)} sentences`);
// Choices plus a free text field that share one phrase.
function phrasePicker(group, input, phrases, onChange) {
  const buttons = phrases.map(text => {
    const button = element('button', 'paper-choice', text); button.type = 'button'; button.dataset.i18nIgnore = '';
    button.addEventListener('click', () => { input.value = text; mark(); onChange(); });
    return button;
  });
  const mark = () => buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(phrases[i] === input.value)));
  input.addEventListener('input', () => { mark(); onChange(); });
  group.append(...buttons); input.value = phrases[0]; mark();
}

// ---------- 1 · One phrase in, one probability per token out ----------
const PHRASES = ['La reunión es el', 'El cliente compra una barra de', 'The meeting is on'];
const DAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const pile = new PaperDesk($('ask-pile'), { columns: 7, rows: 2 });
let asked = false;
$('ask-robot').append(robot());
function renderAsk({ animate = true } = {}) {
  const text = $('ask-input').value, indices = encode(text), from = indices.length - model.N;
  $('ask-next').textContent = !asked ? say('Preguntar a la red', 'Ask the network') : readLabel();
  $('ask-next').disabled = running; $('ask-reset').disabled = running || (!asked && !epoch);
  $('ask-strip').replaceChildren(...indices.map((index, i) => piece(index === UNK ? tokenizer.vocab[tokenizer.encode(text)[i]] : modelText(index), i < from ? 'unseen' : '')), element('span', 'piece slot', '?'));
  $('ask-pile').hidden = !running && !epoch;
  $('ask-heading').textContent = say('¿Qué token viene ahora?', 'Which token comes next?');
  let words, status, rows = [];
  if (asked) rows = bets($('ask-bets'), chances(model, indices), { animate });
  else $('ask-bets').replaceChildren(element('p', 'bet-empty', say(`Aquí saldrán ${fmt(KNOWN)} probabilidades, una por token.`, `${fmt(KNOWN)} probabilities will appear here, one per token.`)));
  const best = rows[0];
  if (running) { words = say('Leo, fallo y me ajusto.', 'I read, miss and adjust.'); status = say(`Leyendo ${fmt(SENTENCES)} frases cortas, en español y en inglés.`, `Reading ${fmt(SENTENCES)} short sentences, in Spanish and English.`); }
  else if (!asked) { words = epoch ? say(`Llevo ${readings(epoch)}.`, `So far: ${readings(epoch)}.`) : say('Todavía no he leído nada.', 'I have not read anything yet.'); status = say('Pulsa «Preguntar a la red».', 'Press “Ask the network”.'); }
  else if (halfRead()) { words = say('Voy por la mitad.', 'I am partway through.'); status = HALF(); }
  else if (!epoch) { words = say('Cualquiera podría ser.', 'It could be any of them.'); status = say(`Sin entrenar, reparte casi a partes iguales: ni la primera pasa del ${pct(best.value)}. Ahora, que lea.`, `Untrained, it shares things out almost equally: even the first one gets just ${pct(best.value)}. Now let it read.`); }
  else {
    const first = quote(plain(best.text)), second = quote(plain(rows[1].text)), after = readings(epoch);
    const days = rows.filter(row => DAYS.includes(row.text.trim())), sum = days.reduce((total, row) => total + row.value, 0);
    words = say(`Apuesto por ${first}.`, `My bet is ${first}.`);
    // The two examples side by side: a sentence that leaves the day open and one with a single usual ending.
    if (PHRASES.includes(text) && days.length === 5 && sum > .8) status = say(`Tras ${after}, los cinco días suman el ${pct(sum)}. Va delante ${first} (${pct(best.value)}), pero podría ser otro: la frase no dice qué día.`, `After ${after}, the five days add up to ${pct(sum)}. ${first} is ahead (${pct(best.value)}), but it could be another: the sentence does not say which day.`);
    else if (text === PHRASES[1] && best.text === ' pan' && best.value > .8) status = say(`Tras ${after}, ${first} se lleva el ${pct(best.value)}: casi no duda. En lo que ha leído, «una barra de» siempre sigue así.`, `After ${after}, ${first} (bread) takes ${pct(best.value)}: hardly any doubt. In what it has read, “una barra de” (a loaf of) always goes on like this.`);
    else if (best.value < .5) status = say(`Tras ${after} aún duda: ${first} va delante con solo un ${pct(best.value)}, y ${second} tiene un ${pct(rows[1].value)}.`, `After ${after} it is still unsure: ${first} is ahead with only ${pct(best.value)}, and ${second} has ${pct(rows[1].value)}.`);
    else status = say(`Tras ${after}, ${first} sube al ${pct(best.value)} y ${second} se queda en el ${pct(rows[1].value)}.`, `After ${after}, ${first} rises to ${pct(best.value)} and ${second} gets ${pct(rows[1].value)}.`);
  }
  $('ask-speech').textContent = words; $('ask-status').textContent = status;
  if (!running) $('ask-live').textContent = status;
}
$('ask-next').addEventListener('click', () => {
  if (asked) return train(1);
  const from = $('ask-strip').getBoundingClientRect();
  asked = true; renderAsk();
  travel($('ask-bets'), from, { duration: 550 });
});
$('ask-reset').addEventListener('click', () => { asked = false; resetModel(); });
phrasePicker($('ask-phrases'), $('ask-input'), PHRASES, () => model && renderAsk());

// ---------- 2 · A sentence is a pile of questions ----------
const LESSON_SENTENCE = 'La reunión es el martes a las doce.'; // a real training sentence
const lesson = encode(LESSON_SENTENCE), QUESTIONS = lesson.length - 1; // the first token has nothing before it
let quiz = 0;
function renderQuiz({ fresh: arrived = false } = {}) {
  const done = quiz === QUESTIONS, target = quiz;
  $('quiz-strip').replaceChildren(...lesson.map((index, i) => piece(modelText(index), !quiz ? '' : i === target ? 'target' : i < target && i >= target - model.N ? 'seen' : 'faded')));
  $('quiz-cards').replaceChildren(...Array.from({ length: QUESTIONS }, (_, n) => {
    const k = n + 1;
    if (k > quiz) return element('div', 'quiz-card empty', String(k));
    const before = lesson.slice(Math.max(0, k - model.N), k);
    const row = (label, net, className) => { const p = chances(net, lesson.slice(0, k))[lesson[k]]; return element('div', 'quiz-row', element('span', '', label), track(p, className), element('span', 'value', pct(p))); };
    return element('div', 'quiz-card' + (k === quiz && arrived ? ' fresh' : ''),
      element('div', 'quiz-question', ...before.map(index => piece(modelText(index), 'seen')), element('span', 'quiz-arrow', '→'), piece(modelText(lesson[k]), 'target')),
      row(say('sin leer', 'unread'), fresh, 'before'), ...(epoch ? [row(say('ahora', 'now'), model)] : []));
  }));
  $('quiz-next').textContent = !done ? say('Sacar una pregunta', 'Pull out a question') : readLabel();
  $('quiz-next').disabled = running; $('quiz-all').disabled = done; $('quiz-reset').disabled = quiz === 0;
  const up = lesson.filter((index, k) => k && chances(model, lesson.slice(0, k))[index] > chances(fresh, lesson.slice(0, k))[index]).length;
  const status = !quiz ? say('Una frase del texto de entrenamiento, sin ninguna etiqueta.', 'A sentence from the training text, with no labels at all.')
    : !done ? say('Naranja: lo que ve la red. Verde: la respuesta. La barra es la probabilidad que le daba.', 'Orange: what the network sees. Green: the answer. The bar is the probability it gave it.')
    : epoch ? say(`Tras ${readings(epoch)}, ${up} de ${QUESTIONS} respuestas correctas tienen más probabilidad que antes. El texto entero da ${fmt(trainIds.length)} preguntas.`, `After ${readings(epoch)}, ${up} of ${QUESTIONS} right answers have a higher probability than before. The whole text gives ${fmt(trainIds.length)} questions.`)
    : say(`Una frase, ${QUESTIONS} preguntas. Las ${fmt(SENTENCES)} frases dan ${fmt(trainIds.length)}. Que las lea.`, `One sentence, ${QUESTIONS} questions. All ${fmt(SENTENCES)} sentences give ${fmt(trainIds.length)}. Let it read them.`);
  $('quiz-status').textContent = status;
  $('quiz-live').textContent = quiz && !done ? `${lesson.slice(Math.max(0, quiz - model.N), quiz).map(i => plain(modelText(i))).join(' ')} → ${plain(modelText(lesson[quiz]))}` : status;
}
$('quiz-next').addEventListener('click', () => {
  if (quiz === QUESTIONS) return train(1);
  quiz += 1; renderQuiz({ fresh: true });
  const card = $('quiz-cards').querySelector('.fresh'), origin = $('quiz-strip').querySelector('.target');
  travel(card.querySelector('.target'), origin.getBoundingClientRect(), { duration: 600 });
});
$('quiz-all').addEventListener('click', () => { quiz = QUESTIONS; renderQuiz(); });
$('quiz-reset').addEventListener('click', () => { quiz = 0; renderQuiz(); $('quiz-next').focus(); });

// ---------- 3 · Reading again and again, tested on sentences it never read ----------
const EXAMS = ['La reunión es el martes a las diez.', 'El vecino espera a la profesora en el mercado.', 'El cliente recoge una barra de pan.'];
let exam = 0;
function renderTraining() {
  const indices = encode(EXAMS[exam]), last = history.at(-1);
  let hits = 0;
  $('exam-strip').replaceChildren(...indices.map((index, k) => {
    if (!k) return element('span', 'exam-token given', piece(modelText(index)));
    const guess = topRows(chances(model, indices.slice(0, k)), 1)[0].index, ok = guess === index;
    hits += ok;
    return element('span', 'exam-token ' + (ok ? 'ok' : 'miss'), piece(modelText(index)), element('small', '', ok ? '✓' : '✗ ' + plain(modelText(guess))));
  }));
  $('exam-heading').textContent = say(`Una frase que no ha leído: acierta ${hits} de ${indices.length - 1}`, `A sentence it has not read: ${hits} of ${indices.length - 1} right`);
  $('exam-next').textContent = say('Probar con otra', 'Try another one');
  $('laps-heading').textContent = say(`Aciertos en ${fmt(corpus.validation.length)} frases que no ha leído`, `Right guesses on ${fmt(corpus.validation.length)} sentences it has not read`);
  const best = history.reduce((a, b) => b.accuracy > a.accuracy ? b : a, history[0]);
  $('laps').classList.toggle('many', history.length > 10);
  $('laps').replaceChildren(...history.map(point => {
    const bar = element('i'); bar.style.height = point.accuracy * 100 + '%';
    return element('span', 'lap' + (point === best && point !== last ? ' best' : '') + (point === last ? ' last' : ''), element('span', 'lap-room', bar, element('b', '', pct(point.accuracy))), element('small', '', String(point.epoch)));
  }));
  $('laps').setAttribute('aria-label', history.map(point => `${point.epoch}: ${pct(point.accuracy)}`).join(' · '));
  $('train').textContent = readLabel(); $('train').disabled = running;
  $('train-many').textContent = running ? say('❚❚ Pausa', '❚❚ Pause') : say(`▶ ${MANY} lecturas seguidas`, `▶ ${MANY} readings in a row`);
  $('train-reset').disabled = running || !epoch;
  // The network starts to memorise when the error on unread sentences grows while its own keeps falling.
  const lowest = history.reduce((a, b) => b.validationLoss < a.validationLoss ? b : a, history[0]);
  const status = halfRead() ? HALF() : !epoch ? say('Sin leer nada, casi nunca acierta.', 'Having read nothing, it is almost never right.')
    : last.validationLoss > lowest.validationLoss && last.accuracy < best.accuracy && epoch - best.epoch > 1 ? say(`Lo mejor fue la lectura ${best.epoch}. Después se aprende sus frases de memoria y acierta un poco menos con las nuevas.`, `Reading ${best.epoch} was the best. After that it learns its own sentences by heart and does slightly worse on new ones.`)
    : epoch === 1 ? say(`Con una sola lectura pasa del ${pct(history[0].accuracy)} al ${pct(last.accuracy)}.`, `A single reading takes it from ${pct(history[0].accuracy)} to ${pct(last.accuracy)}.`)
    : say(`Acierta el ${pct(last.accuracy)}. Nunca llegará al 100 %: tras «El» pueden venir muchas palabras.`, `It gets ${pct(last.accuracy)} right. It will never reach 100%: many words can follow “The”.`);
  $('train-status').textContent = status;
  if (!running) $('train-live').textContent = status;
}
$('train').addEventListener('click', () => train(1));
$('train-many').addEventListener('click', () => running ? worker.postMessage({ kind: 'pause' }) : train(MANY));
$('train-reset').addEventListener('click', () => resetModel());
$('exam-next').addEventListener('click', () => { exam = (exam + 1) % EXAMS.length; renderTraining(); });

// ---------- 4 · Choose, add, repeat ----------
const STARTS = ['La abuela busca al', 'El vecino espera a la', 'The teacher helps the'], RUN = 25;
let generated = [], runTimer = 0, runLeft = 0, lastPick = null;
const temperature = () => Number($('temperature').value);
function renderGeneration({ animate = true } = {}) {
  const prompt = encode($('generate-input').value), all = [...prompt, ...generated], from = all.length - model.N;
  $('generation').replaceChildren(...all.map((index, i) => piece(modelText(index), (i >= prompt.length ? 'added ' : '') + (i >= from ? 'seen' : ''))));
  $('window-note').textContent = model.N === 1 ? say('Con borde naranja, lo único que ve: el último.', 'Orange outline: all it can see, the last one.') : say(`Con borde naranja, lo único que ve: los últimos ${model.N}.`, `Orange outline: all it can see, the last ${model.N}.`);
  $('generate-heading').textContent = say('Toca una barra para elegirla', 'Tap a bar to choose it');
  bets($('generate-bars'), chances(model, all, temperature()), { onPick: index => { stopRun(); add(index, true); }, animate });
  $('generate-step').textContent = say('Añadir un token', 'Add a token'); $('generate-step').disabled = false;
  $('generate').textContent = runTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
  $('generate-clear').disabled = !generated.length;
  $('temperature-value').textContent = `${fmt(temperature(), 1)} · ${temperature() === 0 ? say('siempre la más probable', 'always the most likely') : temperature() < 1 ? say('prudente', 'careful') : say('arriesgado', 'daring')}`;
  const status = halfRead() ? HALF() : !epoch ? say('La red aún no ha leído nada: escribirá al azar. Entrénala en la primera escena.', 'The network has not read anything yet: it will write at random. Train it in the first scene.')
    : lastPick ? say(`${lastPick.byHand ? 'Has elegido' : 'Ha salido'} ${quote(lastPick.text)}, que tenía un ${pct(lastPick.value)}. La red vuelve a calcular todo.`, `${lastPick.byHand ? 'You chose' : 'It drew'} ${quote(lastPick.text)}, which had ${pct(lastPick.value)}. The network works everything out again.`)
    : say('Añade un token y mira cómo cambian las barras.', 'Add a token and watch the bars change.');
  $('generate-status').textContent = status;
  if (!runTimer) $('generate-live').textContent = [all.map(modelText).join(''), status].join('\n');
}
function add(index, byHand = false) {
  const value = chances(model, [...encode($('generate-input').value), ...generated], temperature())[index];
  const origin = ($('generate-bars').querySelector(`[data-token="${index}"]`) || $('generate-bars').querySelector('.rest')).querySelector('b').getBoundingClientRect();
  const focused = $('generate-bars').contains(document.activeElement);
  generated.push(index); lastPick = { text: plain(modelText(index)), value, byHand };
  renderGeneration();
  if (focused) $('generate-bars').querySelector('button').focus({ preventScroll: true });
  travel($('generation').lastElementChild, origin, { duration: 450 });
}
function draw() { add(sample(predict(model, contextWindow([...encode($('generate-input').value), ...generated], model.N)), temperature())); }
function stopRun() { clearInterval(runTimer); runTimer = 0; }
function runStep() {
  draw(); runLeft -= 1;
  // On its own it stops at the end of the sentence.
  if (runLeft <= 0 || modelText(generated.at(-1)) === '.') { stopRun(); renderGeneration({ animate: false }); }
}
$('generate-step').addEventListener('click', () => { stopRun(); draw(); });
$('generate').addEventListener('click', () => {
  if (runTimer) { stopRun(); return renderGeneration({ animate: false }); }
  runLeft = RUN; runTimer = setInterval(runStep, 800); runStep();
});
function clearGeneration() { stopRun(); generated = []; lastPick = null; if (model) renderGeneration(); }
$('generate-clear').addEventListener('click', () => { clearGeneration(); $('generate-step').focus(); });
$('temperature').addEventListener('input', () => model && renderGeneration({ animate: false }));
phrasePicker($('generate-starts'), $('generate-input'), STARTS, clearGeneration);

// ---------- 5 · The map of the cards ----------
const embedding = (index, net = model) => net.params.E.subarray(index * net.D, index * net.D + net.D);
const unit = row => { const norm = Math.hypot(...row) || 1; return Array.from(row, v => v / norm); };
const indexOf = word => vocabulary.index.get(tokenizer.ids.get(word));
// Cosine similarity: 1 means the two rows point the same way, 0 means unrelated.
const similar = (a, b, net = model) => { const x = unit(embedding(a, net)), y = unit(embedding(b, net)); return x.reduce((sum, v, k) => sum + v * y[k], 0); };
// Colours saturate at about twice the typical size, so most cells stay readable.
const embeddingScale = net => 2.5 * net.params.E.reduce((sum, v) => sum + Math.abs(v), 0) / net.params.E.length;
const categoryOf = new Map(Object.entries(CATEGORIES).flatMap(([name, words]) => words.map(word => [word, name])));
const frequency = new Map();
for (const index of trainIndices) frequency.set(index, (frequency.get(index) || 0) + 1);
const words = [...frequency].filter(([index]) => /^ \p{L}{2,}$/u.test(modelText(index))).sort((a, b) => b[1] - a[1]).map(([index]) => index);
const mapWords = words.filter(index => categoryOf.has(modelText(index).trim()));
const KINDS = { characters: () => say('Personas', 'People'), places: () => say('Sitios', 'Places'), colors: () => say('Colores', 'Colours') };
const quantile = (values, q) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(q * (sorted.length - 1))]; };
let mapBefore = false, chosen = indexOf(' abuela');
const mapChips = mapWords.map(index => {
  const word = modelText(index).trim(), chip = element('button', 'map-word ' + categoryOf.get(word), element('i'), word);
  chip.type = 'button'; chip.addEventListener('click', () => { chosen = index; renderMap(); });
  return chip;
});
$('embedding-map').append(...mapChips);
function mapPoints(net) {
  // Direction matters more than length here; outliers are clamped so they cannot squash the rest.
  const points = project(mapWords.map(index => unit(embedding(index, net))));
  // A projection can come out mirrored: keep people on the right and Spanish colours at the top.
  const mean = (list, axis) => { const own = points.filter((_, i) => list.includes(modelText(mapWords[i]).trim())); return own.reduce((sum, p) => sum + p[axis], 0) / own.length; };
  const flip = [mean(CATEGORIES.characters, 0) < 0 ? -1 : 1, mean(CATEGORIES.colors.slice(0, 6), 1) > 0 ? -1 : 1];
  return [0, 1].map(axis => {
    const values = points.map(p => p[axis] * flip[axis]), low = quantile(values, .04), high = quantile(values, .96);
    return values.map(v => Math.min(1, Math.max(0, (v - low) / (high - low || 1))));
  });
}
function placeChips(net) {
  const desk = $('embedding-map'), w = desk.clientWidth, h = desk.clientHeight, pad = 18, [xs, ys] = mapPoints(net);
  const boxes = mapChips.map((chip, i) => {
    const bw = chip.offsetWidth, bh = chip.offsetHeight;
    return { bw, bh, x: pad + bw / 2 + xs[i] * (w - 2 * pad - bw), y: pad + bh / 2 + ys[i] * (h - 2 * pad - bh) };
  });
  // Push overlapping labels apart, a little at a time.
  for (let round = 0; round < 160; round++) for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) {
    const a = boxes[i], b = boxes[j], ox = (a.bw + b.bw) / 2 + 4 - Math.abs(a.x - b.x), oy = (a.bh + b.bh) / 2 + 4 - Math.abs(a.y - b.y);
    if (ox <= 0 || oy <= 0) continue;
    if (oy < ox) { const s = (a.y < b.y ? -1 : 1) * oy / 4; a.y += s; b.y -= s; } else { const s = (a.x < b.x ? -1 : 1) * ox / 4; a.x += s; b.x -= s; }
    for (const box of [a, b]) { box.x = Math.min(w - pad - box.bw / 2, Math.max(pad + box.bw / 2, box.x)); box.y = Math.min(h - pad - box.bh / 2, Math.max(pad + box.bh / 2, box.y)); }
  }
  boxes.forEach((box, i) => { mapChips[i].style.left = box.x + 'px'; mapChips[i].style.top = box.y + 'px'; });
}
const whenButtons = [true, false].map(before => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { mapBefore = before; renderMap(); });
  return button;
});
$('map-when').append(...whenButtons);
function renderMap() {
  const before = mapBefore || !epoch, net = before ? fresh : model, word = modelText(chosen).trim();
  const near = words.filter(index => index !== chosen).map(index => ({ index, value: similar(index, chosen, net) })).sort((a, b) => b.value - a.value).slice(0, 4);
  $('map-train').textContent = readLabel(); $('map-train').disabled = running;
  whenButtons[0].textContent = say('Antes de leer', 'Before reading'); whenButtons[1].textContent = epoch ? say(`Tras ${readings(epoch)}`, `After ${readings(epoch)}`) : say('Después', 'After');
  whenButtons[0].setAttribute('aria-pressed', String(before)); whenButtons[1].setAttribute('aria-pressed', String(!before)); whenButtons[1].disabled = !epoch;
  $('map-legend').replaceChildren(...Object.entries(KINDS).map(([kind, name]) => element('span', 'map-key ' + kind, element('i'), name())));
  $('embedding-map').setAttribute('aria-label', say('Mapa de palabras: toca una para ver su ficha', 'Word map: tap one to see its card'));
  mapChips.forEach((chip, i) => { chip.setAttribute('aria-pressed', String(mapWords[i] === chosen)); chip.classList.toggle('near', near.some(n => n.index === mapWords[i])); });
  placeChips(net);
  $('map-card').replaceChildren(element('b', '', say('La ficha de', 'The card for')), element('strong', 'map-word-name', word), cells(embedding(chosen, net), { scale: embeddingScale(net) }),
    element('b', 'map-near-title', say('Las fichas más parecidas', 'The most similar cards')),
    ...near.map(n => element('div', 'near-row', element('span', '', modelText(n.index).trim()), track(Math.max(0, n.value)), element('span', 'value', fmt(n.value, 2)))));
  const status = before ? say('Fichas al azar: las palabras están revueltas.', 'Random cards: the words are all mixed up.')
    : say('Nadie le dijo qué es una persona o un color: suelen juntarse porque se usan igual. «Rojo» y «red» quedan aparte: en español el color va detrás de «paraguas» y en inglés, delante.', 'Nobody told it what a person or a colour is: they tend to gather because they are used alike. “Rojo” and “red” stay apart: in Spanish the colour goes after “paraguas” (umbrella), in English before it.');
  $('map-status').textContent = status;
  if (!running) $('map-live').textContent = `${word}: ${near.map(n => modelText(n.index).trim()).join(', ')}. ${status}`;
}
$('map-train').addEventListener('click', () => { mapBefore = false; train(1); });
new ResizeObserver(() => { if (model) placeChips(mapBefore || !epoch ? fresh : model); }).observe($('embedding-map'));

// ---------- Folded · What a card of numbers is ----------
// A hand-made illustration: three named traits per word. Real embeddings have unnamed, learned numbers.
const TRAITS = [() => say('¿Es un ser vivo?', 'Is it alive?'), () => say('¿Es un lugar?', 'Is it a place?'), () => say('¿Es un color?', 'Is it a colour?')];
const CARDS = [[' abuela', [.95, 0, 0]], [' vecino', [.85, .2, 0]], [' mercado', [.1, .95, .1]], [' colegio', [.2, .75, 0]], [' rojo', [0, 0, 1]], [' verde', [.1, .1, .9]]];
// Two real training sentences with the same gap: the word changes, what follows does not.
const SAME_GAP = ['La abuela ayuda al cartero en el hospital.', 'El vecino ayuda al cartero en el hospital.'];
const PAIRS = [[' abuela', ' vecino'], [' abuela', ' rojo']];
let similarityHistory = [];
function recordSimilarity() {
  if (epoch === 0) similarityHistory = [];
  if (similarityHistory.at(-1)?.epoch !== epoch) similarityHistory.push({ epoch, values: PAIRS.map(([a, b]) => similar(indexOf(a), indexOf(b))) });
}
const strip = (...nodes) => element('div', 'strip', ...nodes);
function embedSteps() {
  const hotel = tokenizer.ids.get(' hotel');
  const invented = () => element('p', 'invented-note', say('Ilustración: estos rasgos y sus valores están puestos a mano. La red real no tiene rasgos con nombre.', 'Illustration: these traits and their values were set by hand. The real network has no named traits.'));
  const card = ([word, values]) => element('div', 'trait-card', piece(word), ...TRAITS.map((trait, k) => element('div', 'trait', element('span', '', trait()), track(values[k]))));
  const plane = () => {
    const box = element('div', 'trait-plane', element('span', 'axis x', TRAITS[0]() + ' →'), element('span', 'axis y', TRAITS[1]() + ' →'));
    for (const [word, [alive, place]] of CARDS) { const chip = piece(word); chip.style.left = 3 + alive * 64 + '%'; chip.style.bottom = 4 + place * 74 + '%'; box.append(chip); }
    return box;
  };
  const adjusting = () => element('div', 'stack', ...SAME_GAP.map(sentence => strip(...tokenizer.pieces(sentence).map((text, i) => piece(text, i === 1 ? 'seen' : i === 2 ? 'target' : i > 2 ? 'faded' : '')))),
    element('div', 'similarity-box', ...PAIRS.map(([a, b], k) => element('div', 'similarity-row', element('span', 'pair', `${a.trim()} ↔ ${b.trim()}`),
      element('span', 'similarity-history', ...similarityHistory.map(point => {
        const bar = element('span', 'similarity-bar'), inner = element('span');
        inner.style.height = Math.max(4, point.values[k] * 100) + '%'; bar.append(inner); return bar;
      })), strong(fmt(similarityHistory.at(-1)?.values[k] ?? 0, 2)))),
    element('span', '', epoch ? say('Parecido entre las dos fichas: una barra por lectura.', 'Similarity between the two cards: one bar per reading.') : say('Entrena la red en la primera escena y vuelve: verás una barra por lectura.', 'Train the network in the first scene and come back: you will see one bar per reading.'))));
  const table = () => element('table', 'embed-table', ...[2, 3, 4, indexOf(' abuela'), vocabulary.tokens.length - 1].map((index, k) => element('tr', k === 3 ? 'focus' : '', element('td', '', piece(modelText(index))), element('td', '', cells(embedding(index), { scale: embeddingScale(model) })))));
  return [
    { stage: 1, title: say('El número de un token es solo una etiqueta', 'A token number is just a label'), caption: say('Los números salen del orden en que el tokenizador aprendió sus piezas. Que dos vayan seguidos no significa que sus palabras se parezcan.', 'The numbers come from the order in which the tokenizer learned its pieces. Two in a row do not mean their words are alike.'),
      render: () => element('div', 'stack', ...[hotel - 1, hotel, hotel + 1].map(id => element('div', 'id-line' + (id === hotel ? ' focus' : ''), element('span', '', String(id)), piece(tokenizer.vocab[id])))) },
    { stage: 2, title: say('Mejor: una ficha con varios rasgos', 'Better: a card with several traits'), caption: say('Como el anuncio de un piso: metros, habitaciones, precio. Con rasgos en común, ya podemos comparar palabras.', 'Like a flat listing: size, rooms, price. With shared traits, we can compare words.'), render: () => element('div', 'stack', invented(), element('div', 'trait-cards', ...CARDS.map(card))) },
    { stage: 3, title: say('Fichas parecidas, sitios cercanos', 'Similar cards, nearby places'), caption: say('Si colocamos cada ficha según dos de sus rasgos, las palabras que se parecen quedan cerca.', 'If we place each card by two of its traits, similar words end up close together.'), render: () => element('div', 'stack', invented(), plane()) },
    { stage: 4, title: say('Mismo hueco, misma continuación', 'Same gap, same continuation'), caption: say('En la red real nadie pone los rasgos. En estas dos frases del entrenamiento, «abuela» y «vecino» ocupan el mismo hueco y detrás viene lo mismo. Para acertar en las dos, sus fichas tienden a parecerse. «Rojo» no aparece en ese hueco.', 'In the real network nobody sets the traits. In these two training sentences, “abuela” (grandmother) and “vecino” (neighbour) fill the same gap and the same thing follows. To get both right, their cards tend to become alike. “Rojo” (red) never fills that gap.'), render: adjusting },
    { stage: 5, title: say('Por dentro: una fila por token', 'Inside: one row per token'), caption: say(`Todas las fichas forman una tabla de ${fmt(model.V)} filas y ${model.D} columnas. Es la primera capa de la red. Verde: positivo; coral: negativo.`, `All the cards form a table of ${fmt(model.V)} rows and ${model.D} columns. It is the first layer of the network. Green: positive; coral: negative.`), render: table },
  ];
}

// ---------- Folded · The whole path, live with the current weights ----------
$('explain-input').value = PHRASES[0];
function decideSteps() {
  const indices = encode($('explain-input').value), N = model.N, from = indices.length - N;
  const window = contextWindow(indices, N), { x, h } = forward(model, window), probabilities = predict(model, window), choice = topRows(probabilities, 1)[0];
  const text = (list, start, last = '') => strip(...list.map((index, i) => piece(modelText(index), (i >= start ? 'seen' : 'faded') + (last && i === list.length - 1 ? last : ''))));
  return [
    { stage: 1, title: say('El texto se convierte en tokens', 'The text becomes tokens'), caption: say('Cada pieza se cambia por su número, como en el capítulo 07.', 'Each piece is replaced by its number, as in chapter 07.'), render: () => strip(...tokenizer.encode($('explain-input').value).map(id => element('span', 'numbered', piece(tokenizer.vocab[id]), element('small', '', String(id))))) },
    { stage: 2, title: say('La red solo mira los últimos', 'The network only looks at the last ones'), caption: say(`Esta red ve ${N} tokens: su contexto. Lo anterior no existe para ella. Si faltan, el hueco se rellena con «∅».`, `This network sees ${N} tokens: its context. Nothing before them exists for it. If some are missing, the gap is filled with “∅”.`), render: () => text(indices, from) },
    { stage: 3, title: say('Cada token se cambia por su ficha', 'Each token is replaced by its card'), caption: say(`Las fichas se ponen una detrás de otra: ${N} × ${model.D} = ${N * model.D} números de entrada.`, `The cards are placed one after another: ${N} × ${model.D} = ${N * model.D} input numbers.`),
      render: () => element('div', 'embedding-rows', ...window.map(index => element('div', 'embedding-row', piece(modelText(index)), cells(embedding(index), { scale: embeddingScale(model) })))) },
    { stage: 4, title: say('Una capa oculta combina esos números', 'A hidden layer combines those numbers'), caption: say(`Cada una de sus ${model.H} neuronas multiplica las entradas por sus pesos, suma y activa. Verde: positivo; coral: negativo.`, `Each of its ${model.H} neurons multiplies the inputs by its weights, adds up and activates. Green: positive; coral: negative.`),
      render: () => element('div', 'layer-flow', element('span', '', say('Entrada', 'Input')), cells(x, { scale: embeddingScale(model) }), element('span', '', say('Capa oculta', 'Hidden layer')), cells(h)) },
    { stage: 5, title: say('Una probabilidad para cada token', 'A probability for each token'), caption: say(`La salida tiene una neurona por fila de la tabla: ${fmt(model.V)}. Sus puntuaciones se convierten en probabilidades que suman 100 %.`, `The output has one neuron per row of the table: ${fmt(model.V)}. Its scores become probabilities that add up to 100%.`), render: () => { const box = element('div', 'bets'); bets(box, probabilities, { count: 8, animate: false }); return box; } },
    { stage: 6, title: say('Se elige uno, se añade y se repite', 'One is chosen, added, and it starts again'), caption: say(`Aquí, el más probable: ${quote(plain(choice.text))}, con un ${pct(choice.value)}. La ventana avanza un paso.`, `Here, the most likely: ${quote(plain(choice.text))}, with ${pct(choice.value)}. The window moves one step.`), render: () => text([...indices, choice.index], indices.length + 1 - N, ' added') },
  ];
}
$('explain-input').addEventListener('input', () => decide?.refresh());

// ---------- Folded · Laboratory ----------
function renderLab() {
  const last = history.at(-1);
  $('epoch').textContent = fmt(epoch); $('accuracy').textContent = pct(last.accuracy); $('validation-loss').textContent = fmt(last.validationLoss, 2); $('parameters').textContent = fmt(parameterCount(model));
  $('lab-train').textContent = running ? readLabel() : say(`Leer ${MANY} veces`, `Read ${MANY} times`);
  for (const id of ['lab-train', 'lab-reset', 'context-size']) $(id).disabled = running;
  drawChart($('loss-chart'), [
    { values: history.map(h => h.trainLoss), color: css('--chart-train'), xLabel: 'Épocas →' },
    { values: history.map(h => h.validationLoss), color: css('--chart-validation') },
  ]);
  const rows = [...results].sort((a, b) => a[0] - b[0]), best = Math.max(...rows.map(([, r]) => r.accuracy));
  $('context-results').replaceChildren(...rows.map(([n, r]) => element('tr', r.accuracy === best && rows.length > 1 ? 'best' : '',
    element('td', '', `${n} ${n === 1 ? 'token' : 'tokens'}`), element('td', '', fmt(r.epochs)), element('td', '', pct(r.accuracy)))));
  $('context-results-empty').hidden = rows.length > 0;
  $('scale-facts').textContent = say(`${fmt(parameterCount(model))} parámetros y ${fmt(SENTENCES)} frases, frente a miles de millones de parámetros y billones de tokens.`, `${fmt(parameterCount(model))} parameters and ${fmt(SENTENCES)} sentences, versus billions of parameters and trillions of tokens.`);
}
$('lab-train').addEventListener('click', () => train(MANY));
$('lab-reset').addEventListener('click', () => resetModel());
$('context-size').addEventListener('change', () => resetModel());

// ---------- The real network, trained in a worker ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let embed, decide, pressed = null; // pressed: the button that started the reading
function resetModel() {
  stopRun(); generated = []; lastPick = null; mapBefore = false;
  worker.postMessage({ kind: 'reset', vocabularySize: vocabulary.tokens.length, settings: { context: Number($('context-size').value) }, train: trainIndices, validation: validationIndices });
}
function train(epochs) {
  if (running || !model) return;
  running = true; progress = 0; asked = true; pressed = document.activeElement;
  worker.postMessage({ kind: 'train', epochs });
}
function showProgress(value) {
  progress = value;
  for (const id of ['ask-next', 'train', 'map-train', 'lab-train']) $(id).textContent = readLabel();
  if (quiz === QUESTIONS) $('quiz-next').textContent = readLabel();
  pile.show(Array(Math.ceil(value * 14)).fill('base'));
}
worker.onmessage = ({ data }) => {
  if (data.kind === 'tick') return showProgress(data.cursor / data.total);
  model = restore(data.model); history = data.history; epoch = data.epoch; running = data.running;
  if (data.kind === 'reset') fresh = restore(data.model);
  recordSimilarity();
  if (epoch > 0) results.set(model.N, { epochs: epoch, accuracy: history.at(-1).accuracy });
  progress = data.cursor / data.total;
  pile.show(Array(!epoch && !running ? 0 : running ? 0 : 14).fill('base'));
  renderAll();
  // A disabled button loses the focus: give it back so the next key press goes on.
  if (!running && pressed) { if (document.activeElement === document.body) pressed.focus({ preventScroll: true }); pressed = null; }
};
function renderAll({ animate = true } = {}) {
  renderAsk({ animate }); renderQuiz(); renderTraining(); renderMap(); renderLab();
  // Text being written on its own redraws itself at every step.
  if (!runTimer) renderGeneration({ animate });
  if (!decide) { embed = new Stepper($('embed-explainer'), embedSteps); decide = new Stepper($('decide-explainer'), decideSteps); }
  else { embed.refresh(); decide.refresh(); }
}
const redraw = () => { if (model) renderAll({ animate: false }); };
document.addEventListener('languagechange', redraw);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
resetModel();
