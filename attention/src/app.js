import { buildCorpus, buildStories } from '../../tokens/src/corpus.js';
import { BpeTrainer } from '../../tokens/src/bpe.js';
import { $, element, css, percent, tokenElement, bars, cells, drawChart, reducedMotion, Stepper } from '../../tokens/src/ui.js';
import { robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';
import * as mlp from '../../predictor/src/model.js';
import * as tf from './transformer.js';

// Each sentence goes through say('…', '…') with its English beside it. Every number on this page is
// computed here by the two networks, except the published size of GPT-3 in the last scene.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const quote = text => say(`«${text}»`, `“${text}”`);
// Rounding never shows a full 100 % while other tokens still keep a little.
const share = value => value > 0 && value < .005 ? '<1 %' : value >= .995 && value < 1 ? fmt(Math.min(99.9, value * 100), 1) + ' %' : fmt(value * 100) + ' %';
const VOCABULARY_SIZE = 600, LAPS = 6, WINDOW = 4, { BOS, UNK } = mlp;

// The chapter 07–08 sentences plus two-sentence stories whose ending needs a distant clue.
const base = buildCorpus(), stories = buildStories();
const trainLines = [...base.train, ...stories.train].map(item => item.text);
const validationLines = [...base.validation, ...stories.validation].map(item => item.text);
const tokenizer = new BpeTrainer(trainLines.join('\n')).train(VOCABULARY_SIZE).tokenizer();
const vocabulary = mlp.buildVocabulary(trainLines.flatMap(line => tokenizer.encode(line)));
const encode = text => mlp.toIndices(vocabulary, tokenizer.encode(text));
const modelText = index => index === BOS ? '∅' : index === UNK ? '?' : tokenizer.vocab[vocabulary.tokens[index]];
const placeIndex = place => vocabulary.index.get(tokenizer.ids.get(tokenizer.pieces(place)[0]));
const storyItems = stories.validation.map(item => { const line = encode(item.text); return { line, at: line.lastIndexOf(placeIndex(item.answer)) }; });
const strong = value => element('strong', '', String(value));
const topRows = (probabilities, count = 6) => [...probabilities.keys()].filter(i => i !== BOS && i !== UNK)
  .sort((a, b) => probabilities[b] - probabilities[a]).slice(0, count).map(index => ({ index, text: modelText(index), value: probabilities[index] }));

// Both networks learn Spanish and English, so the story is told in the language of the page.
const PLACES = { es: ['mercado', 'colegio', 'hospital', 'hotel', 'taller'], en: ['market', 'school', 'hospital', 'hotel', 'workshop'] };
const places = () => PLACES[getLanguage() === 'en' ? 'en' : 'es'];
const story = place => say(`El vecino espera a la jefa en el ${place}. Después, el vecino vuelve al`, `The neighbour meets the boss in the ${place}. Later, the neighbour returns to the`);
// Cards show the original piece of text without its leading space; a lone space stays visible.
const pieces = text => tokenizer.encode(text).map(id => tokenizer.vocab[id].trim() || '·');
const clueIn = text => encode(text).findIndex(index => PLACES.es.concat(PLACES.en).some(place => placeIndex(' ' + place) === index));

// started: the weights on screen have learned something, even if the first lap was paused halfway.
let models = null, history = [], epoch = 0, started = false;

// Runs the transformer on a text and keeps what the drawings need.
function look(text) {
  const room = models.transformer.T - 1, all = encode(text), skip = Math.max(0, all.length - room);
  const sequence = [BOS, ...all.slice(skip)], cache = tf.forward(models.transformer, sequence), n = cache.n;
  return { sequence, cache, n, labels: [say('inicio', 'start'), ...pieces(text).slice(skip)], weights: t => cache.attention.subarray(t * n, t * n + n), next: tf.probabilitiesAt(models.transformer, cache, n - 1) };
}
const windowGuess = text => mlp.predict(models.mlp, mlp.contextWindow(encode(text), models.mlp.N));

// ---------- The story as cards on a desk, with strokes behind them ----------
class StoryDesk {
  constructor(surface, { onPick } = {}) {
    this.surface = surface; this.onPick = onPick; this.links = []; this.key = null;
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'story-links'); this.svg.setAttribute('aria-hidden', 'true');
    this.strip = element('ol', 'story-strip');
    surface.prepend(this.svg, this.strip);
    new ResizeObserver(() => this.draw(false)).observe(surface);
  }
  // cards: { text, state, note, top }. links: { from, to, weight, broken }. Cards that stay keep their node and focus.
  show(cards, links = [], { animate = true } = {}) {
    const key = JSON.stringify(cards.map(card => card.text));
    if (key !== this.key) {
      this.key = key;
      this.strip.replaceChildren(...cards.map((card, i) => {
        const node = element(this.onPick && card.pick ? 'button' : 'span', '', card.text);
        if (this.onPick && card.pick) { node.type = 'button'; node.addEventListener('click', () => this.onPick(i)); }
        return element('li', '', node, element('small'));
      }));
    }
    cards.forEach((card, i) => {
      const [node, note] = this.strip.children[i].children;
      node.className = 'story-card ' + (card.state || '');
      if (this.onPick && card.pick) node.setAttribute('aria-pressed', String(Boolean(card.pressed)));
      note.textContent = card.note || ''; note.className = card.share ? card.top ? 'share top' : 'share' : '';
    });
    this.links = links; this.draw(animate);
  }
  card(i) { return this.strip.children[i].firstElementChild; }
  draw(animate) {
    const box = this.surface.getBoundingClientRect();
    if (!box.width) return;
    this.svg.replaceChildren(...this.links.map(({ from, to, weight, broken }) => {
      const a = this.card(from).getBoundingClientRect(), b = this.card(to).getBoundingClientRect(), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const sameRow = Math.abs(a.top - b.top) < a.height / 2, x1 = a.left + a.width / 2 - box.left, x2 = b.left + b.width / 2 - box.left;
      const y1 = (sameRow ? a.top + 4 : a.top + a.height / 2) - box.top, y2 = (sameRow ? b.top + 4 : b.top + b.height / 2) - box.top;
      // Along one row the stroke arches over the cards; between rows it passes behind them.
      const room = Math.min(y1 - 12, 150), rise = sameRow ? Math.min(room, 22 + Math.abs(x2 - x1) * .13) * 4 / 3 : 0;
      path.setAttribute('d', `M${x1} ${y1}C${x1} ${y1 - rise} ${x2} ${y2 - rise} ${x2} ${y2}`);
      if (broken) path.setAttribute('class', 'broken');
      else { path.setAttribute('class', (weight < .2 ? 'weak' : '') + (animate ? ' fresh' : '')); path.style.strokeWidth = 1.5 + weight * 13; path.style.opacity = weight < .2 ? .75 : 1; }
      return path;
    }));
  }
}
const strokes = (weights, to) => [...weights].slice(0, to).map((weight, from) => ({ from, to, weight })).filter(link => link.weight >= .015);
const strongest = weights => weights.indexOf(Math.max(...weights));

// ---------- 1 · The clue is out of reach ----------
const problemDesk = new StoryDesk($('problem-desk'));
let problemStep = 0;
function renderProblem() {
  const place = places()[0], text = story(place), cards = pieces(text), target = cards.length, clue = clueIn(text), from = target - WINDOW, distance = target - clue;
  problemDesk.show([...cards.map((label, i) => {
    if (problemStep === 2 && i === clue) return { text: label, state: 'clue', note: say(`a ${distance} tokens`, `${distance} tokens back`), share: true };
    if (problemStep && i < from) return { text: label, state: 'hidden' };
    return { text: label, state: problemStep ? 'window' : '', note: problemStep ? say(`hueco ${i - from + 1}`, `slot ${i - from + 1}`) : '' };
  }), { text: '?', state: 'blank' }], problemStep === 2 ? [{ from: clue, to: target, broken: true }] : []);
  const speech = problemStep === 0
    ? element('div', 'paper-speech', say('El vecino vuelve al… ¿adónde?', 'The neighbour returns to the… where?'))
    : element('div', 'paper-speech', say('Cualquiera encaja. Una posibilidad entre cinco:', 'Any of them fits. One chance in five:'), element('div', 'place-options', ...places().map(name => element('span', '', name))));
  $('problem-seat').replaceChildren(robot({ color: '#4f7ca8' }), speech);
  $('problem-status').textContent = [
    say('Para ti es fácil: acabas de leer el lugar en la primera frase.', 'It is easy for you: you have just read the place in the first sentence.'),
    say(`La red del capítulo 08 solo ve los últimos ${WINDOW} tokens. Con ${quote(cards.slice(from).join(' '))} no se puede saber el lugar.`, `The chapter 08 network only sees the last ${WINDOW} tokens. With ${quote(cards.slice(from).join(' '))} there is no way to know the place.`),
    say(`La pista está ${distance} tokens atrás y la red solo llega a ${WINDOW}. Lo que queda fuera no participa en la respuesta.`, `The clue is ${distance} tokens back and the network only reaches ${WINDOW}. What is left outside plays no part in the answer.`),
  ][problemStep];
  $('problem-next').textContent = problemStep ? say('Destapar la pista', 'Uncover the clue') : say('Mirar con la red del 08', 'Look with the chapter 08 network');
  $('problem-next').disabled = problemStep === 2; $('problem-reset').disabled = problemStep === 0;
  $('problem-live').textContent = $('problem-status').textContent;
}
$('problem-next').addEventListener('click', () => { problemStep = Math.min(2, problemStep + 1); renderProblem(); });
$('problem-reset').addEventListener('click', () => { problemStep = 0; renderProblem(); $('problem-next').focus(); });

// ---------- 2 · One token asks, the earlier ones answer ----------
const askDesk = new StoryDesk($('ask-desk'));
let askStep = 0;
function renderAsk({ moving = false } = {}) {
  $('ask-next').disabled = !models || askStep === 3; $('ask-reset').disabled = askStep === 0;
  $('ask-next').textContent = [say('Lanzar la pregunta', 'Send out the question'), say('Ver las respuestas', 'See the answers'), say('Juntar lo que responden', 'Gather the answers'), say('Juntar lo que responden', 'Gather the answers')][askStep];
  if (!models) { $('ask-state').textContent = say('Preparando la red…', 'Getting the network ready…'); return; }
  const text = story(places()[0]), view = look(text), last = view.n - 1, row = view.weights(last), best = strongest(row), found = row[best] >= .5 && best === clueIn(text) + 1, asker = view.labels[last];
  askDesk.show(view.labels.map((label, i) => ({
    text: label, state: i === last ? 'asker' : i ? askStep > 1 && found && i === best ? 'clue' : '' : 'start',
    note: askStep === 1 && i < last ? '?' : askStep > 1 ? share(row[i]) : '', share: askStep > 0 && (askStep > 1 || i < last), top: askStep > 1 && found && i === best,
  })), askStep > 1 ? strokes(row, last) : [], { animate: moving && askStep === 2 });
  const note = $('ask-note'), title = element('b'), body = element('p');
  note.replaceChildren(title, body);
  title.textContent = askStep === 3 ? say(`Lo que reúne ${quote(asker)}`, `What ${quote(asker)} gathers`) : say(`La pregunta de ${quote(asker)}`, `The question from ${quote(asker)}`);
  body.textContent = say('¿Quién tiene algo que me ayude a saber qué viene después?', 'Who has something that helps me work out what comes next?');
  if (askStep === 3) {
    const bar = element('div', 'mix-bar'); bar.setAttribute('aria-hidden', 'true');
    bar.append(...[...row].map((weight, i) => { const part = element('i', found && i === best ? 'top' : '', weight > .12 ? view.labels[i] : ''); part.style.width = weight * 100 + '%'; return part; }));
    body.replaceWith(bar);
    if (moving) [...bar.children].forEach((part, i) => { if (row[i] >= .015) travel(part, askDesk.card(i).getBoundingClientRect()); });
  }
  if (moving && askStep === 1) for (const item of [...askDesk.strip.children].slice(0, last)) travel(item.lastElementChild, note.getBoundingClientRect());
  const winner = quote(view.labels[best]), most = share(row[best]);
  $('ask-status').textContent = [
    say(`Le toca a ${quote(asker)}: hay que decidir qué lugar viene después.`, `It is the turn of ${quote(asker)}: which place comes next?`),
    say('La pregunta llega a la vez a todos los anteriores, estén cerca o lejos. A lo que aún no se ha escrito, nunca.', 'The question reaches every earlier token at once, near or far. It never reaches what has not been written yet.'),
    found ? say(`${winner} se lleva el ${most} de la atención, aunque está lejos.`, `${winner} gets ${most} of the attention, even though it is far away.`)
      : !started ? say(`Nadie destaca: la red está sin entrenar y reparte casi por igual, como mucho un ${most}.`, `Nobody stands out: the network is untrained and shares its attention almost evenly, ${most} at most.`)
        : say(`Con tan poco entrenamiento, el reparto aún no es claro: quien más se lleva es ${winner}, un ${most}.`, `With so little training the split is not clear yet: ${winner} has the most, ${most}.`),
    found ? say(`${quote(asker)} ya lleva dentro la pista. Con eso, la red continúa: ${quote(topRows(view.next, 1)[0].text.trim())}.`, `${quote(asker)} now carries the clue inside. With that, the network continues: ${quote(topRows(view.next, 1)[0].text.trim())}.`)
      : say(`${quote(asker)} se lleva un poco de cada uno: una mezcla que todavía no sirve. Falta aprender a quién mirar.`, `${quote(asker)} takes a little from each: a mix that is no use yet. It still has to learn where to look.`),
  ][askStep];
  $('ask-state').textContent = epoch ? say(`Red entrenada: ${laps(epoch)}`, `Trained network: ${laps(epoch)}`) : started ? say('Primera vuelta a medias', 'First lap unfinished') : say('Red sin entrenar', 'Untrained network');
  $('ask-train').hidden = askStep < 3 || found;
  $('ask-live').textContent = $('ask-status').textContent;
}
$('ask-next').addEventListener('click', () => { askStep = Math.min(3, askStep + 1); renderAsk({ moving: true }); });
$('ask-reset').addEventListener('click', () => { askStep = 0; renderAsk(); $('ask-next').focus(); });

// ---------- 3 · Train both and sit the exam ----------
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const laps = count => count === 1 ? say('1 vuelta', '1 lap') : say(`${fmt(count)} vueltas`, `${fmt(count)} laps`);
// A request locks the buttons until the worker confirms it, so quick clicks never start two trainings.
let running = false, waiting = true, lapPart = 0, how;
function resetModels() {
  waiting = true; lapPart = 0; renderControls();
  worker.postMessage({ kind: 'reset', vocabularySize: vocabulary.tokens.length, train: trainLines.map(encode), validation: validationLines.map(encode), stories: storyItems });
}
function train(epochs) {
  if (running || waiting) return;
  waiting = true; renderControls();
  worker.postMessage({ kind: 'train', epochs });
}
worker.onmessage = ({ data }) => {
  if (data.kind === 'tick') { lapPart = data.done; renderControls(); return; }
  if (waiting === 'reset' && data.kind !== 'reset') return;
  const news = data.kind === 'reset' || data.epoch !== epoch;
  models = { mlp: mlp.restore(data.mlp), transformer: tf.restore(data.transformer) };
  history = data.history; epoch = data.epoch; running = data.running; waiting = false;
  if (news) lapPart = 0;
  started = epoch > 0 || lapPart > 0;
  renderControls(); renderExam(news); renderAsk(); renderMap(); renderScale(); renderNumbers();
  if (!how) how = new Stepper($('how-explainer'), howSteps); else how.refresh();
};
function renderControls() {
  const busy = running || waiting;
  $('train').disabled = $('train-more').disabled = busy; $('pause').disabled = !running || waiting;
  $('reset-model').disabled = waiting || (!running && epoch === 0 && lapPart === 0);
  $('train').textContent = lapPart && !busy ? say('Terminar la vuelta', 'Finish the lap') : say('Entrenar una vuelta', 'Train for one lap');
  $('lap-count').textContent = laps(epoch);
  $('lap-progress').textContent = running || lapPart ? say(`leyendo la siguiente: ${fmt(lapPart * 100)} %`, `reading the next one: ${fmt(lapPart * 100)} %`) : say(`${fmt(trainLines.length)} frases por vuelta`, `${fmt(trainLines.length)} sentences per lap`);
  $('epoch-progress').style.width = lapPart * 100 + '%';
}
const EXAMS = [
  { id: 'mlp', key: 'mlp', color: '#4f7ca8', name: () => say('Red del 08: ve 4 tokens', 'Chapter 08 network: sees 4 tokens') },
  { id: 'tf', key: 'transformer', color: '#c57350', name: () => say('Atención: puede mirar todo lo anterior', 'Attention: can look at everything before') },
];
function renderExam(announce = false) {
  if (!models) return;
  const point = history.at(-1), total = storyItems.length, text = story(places()[0]);
  const guesses = { mlp: topRows(windowGuess(text), 1)[0], tf: topRows(look(text).next, 1)[0] };
  const right = {};
  for (const { id, key, color, name } of EXAMS) {
    const count = right[id] = Math.round(point[key].story * total), guess = guesses[id], good = guess.index === placeIndex(' ' + places()[0]);
    const before = Number($(id + '-exam').dataset.right || 0);
    $(id + '-seat').replaceChildren(robot({ color }), element('div', 'paper-speech', say('…el vecino vuelve al ', '…the neighbour returns to the '), strong(guess.text.trim() || '·'), ` ${good ? '✓' : '✗'}${started ? ' ' + share(guess.value) : ''}`));
    // Sheets fill column by column, so the mark at a fifth of the width is what guessing would score.
    const grid = element('div', 'exam-grid', ...storyItems.map((_, i) => {
      const cell = element('i', i < count ? 'right' : '', i < count ? '✓' : '');
      if (i < count) { if (announce && i >= before) cell.style.animationDelay = (i - before) * 6 + 'ms'; else cell.style.animation = 'none'; }
      return cell;
    }), element('div', 'chance-mark', element('span', '', say('al azar', 'by chance'))));
    grid.setAttribute('aria-hidden', 'true');
    $(id + '-exam').replaceChildren(grid); $(id + '-exam').dataset.right = count;
    $(id + '-exam').setAttribute('aria-label', say(`${name()}. ${count} historias acertadas de ${total}`, `${name()}. ${count} stories right out of ${total}`));
    $(id + '-score').textContent = say(`${count} de ${total}`, `${count} out of ${total}`);
    $(id + '-size').textContent = `${name()} · ${say(`${fmt(size(key))} parámetros`, `${fmt(size(key))} parameters`)}`;
  }
  const chance = total / 5, near = count => count > chance * .6 && count < chance * 1.6;
  $('compare-status').textContent = running && epoch === 0 ? say('Están leyendo las frases. Al terminar la vuelta harán el examen.', 'They are reading the sentences. At the end of the lap they will sit the exam.')
    : epoch === 0 && started ? say('La primera vuelta está a medias: todavía no hay examen. Pulsa «Terminar la vuelta».', 'The first lap is unfinished: there is no exam yet. Press “Finish the lap”.')
    : epoch === 0 ? say('Sin entrenar, responden cualquier trozo de texto; si aciertan alguna, es casualidad. Dales una vuelta.', 'Untrained, they answer with any scrap of text; if they get any right, it is luck. Give them a lap.')
    : near(right.mlp) && near(right.tf) ? say('Ya responden lugares, pero las dos aciertan más o menos lo que daría el azar.', 'They now answer with places, but both score about what chance would give.') + (running ? '' : say(' Dales otra vuelta.', ' Give them another lap.'))
      : near(right.mlp) && right.tf >= total * .9 ? say(`Mirar atrás marca la diferencia: ${right.tf} de ${total}. La otra sigue cerca del azar, por mucho que entrene: la pista no le llega.`, `Looking back makes the difference: ${right.tf} out of ${total}. The other one stays close to chance however long it trains: the clue never reaches it.`)
        : say(`Con ${laps(epoch)}, la red del 08 acierta ${right.mlp} y la de atención ${right.tf}.`, `After ${laps(epoch)}, the chapter 08 network gets ${right.mlp} right and the attention one ${right.tf}.`);
  if (announce) $('compare-live').textContent = [laps(epoch), ...EXAMS.map(exam => $(exam.id + '-exam').getAttribute('aria-label')), $('compare-status').textContent].join('\n');
}
const size = key => key === 'mlp' ? mlp.parameterCount(models.mlp) : tf.parameterCount(models.transformer);
$('train').addEventListener('click', () => train(1));
$('train-more').addEventListener('click', () => train(LAPS));
$('pause').addEventListener('click', () => { waiting = true; renderControls(); worker.postMessage({ kind: 'pause' }); });
$('reset-model').addEventListener('click', () => { running = false; resetModels(); waiting = 'reset'; });

// ---------- 4 · Who looks at whom ----------
let mapPlace = 2, mapText = null, focus = -1; // mapText: a sentence typed by the visitor
const mapDesk = new StoryDesk($('map-desk'), { onPick: i => { focus = i; renderMap(true); } });
const mapStory = () => mapText ?? story(places()[mapPlace]);
function renderMap(moving = false) {
  if (!$('map-places').children.length) $('map-places').append(...places().map((_, i) => {
    const button = element('button', 'paper-choice'); button.type = 'button';
    button.addEventListener('click', () => { mapPlace = i; mapText = null; focus = -1; renderMap(true); });
    return button;
  }));
  [...$('map-places').children].forEach((button, i) => { button.textContent = places()[i]; button.disabled = !models; button.setAttribute('aria-pressed', String(mapText === null && i === mapPlace)); });
  if (mapText === null) $('map-input').value = mapStory();
  if (!models) return;
  const text = mapStory(), view = look(text), last = view.n - 1;
  if (focus < 0 || focus > last) focus = last;
  const row = view.weights(focus), best = strongest(row), answer = topRows(view.next, 1)[0], other = topRows(windowGuess(text), 1)[0];
  mapDesk.show([...view.labels.map((label, i) => ({
    text: label, pick: true, pressed: i === focus, state: (i ? '' : 'start ') + (i === focus ? 'asker' : i > focus ? 'later' : i === best && row[best] >= .5 ? 'clue' : ''),
    note: i <= focus ? share(row[i]) : '', share: i <= focus, top: i === best && row[best] >= .2,
  })), { text: answer.text.trim() || '·', state: focus === last ? 'blank' : 'blank later' }], strokes(row, focus), { animate: moving });
  const me = quote(view.labels[focus]), target = quote(view.labels[best]);
  $('map-status').textContent = !started ? say('Sin entrenar, la atención se reparte casi por igual y la respuesta no tiene sentido.', 'Untrained, attention is shared almost evenly and the answer makes no sense.')
    : focus === 0 ? say('Es el inicio: antes no hay nada que mirar.', 'This is the start: there is nothing before it to look at.')
      : best === focus && row[best] >= .5 ? say(`${me} se queda sobre todo con lo suyo: un ${share(row[best])}. Lo que viene después no puede mirarlo.`, `${me} mostly keeps to itself: ${share(row[best])}. It cannot look at what comes later.`)
        : best === focus ? say(`${me} reparte su atención. Lo que más pesa es lo suyo: un ${share(row[best])}.`, `${me} spreads its attention. Its own share weighs most: ${share(row[best])}.`)
          : row[best] < .5 ? say(`${me} reparte su atención. A quien más mira es a ${target}: un ${share(row[best])}.`, `${me} spreads its attention. It looks most at ${target}: ${share(row[best])}.`)
          : focus === last ? say(`${me} mira sobre todo a ${target}: un ${share(row[best])}. Los porcentajes dicen cuánto mira, no si la respuesta es verdad.`, `${me} looks mostly at ${target}: ${share(row[best])}. The percentages say how much it looks, not whether the answer is true.`)
            : say(`${me} mira sobre todo a ${target}: un ${share(row[best])}. Lo que viene después no puede mirarlo.`, `${me} looks mostly at ${target}: ${share(row[best])}. It cannot look at what comes later.`);
  const note = (node, title, guess) => node.replaceChildren(element('b', '', title), strong(guess.text.trim() || '·'), ` ${share(guess.value)}`);
  note($('tf-answer'), say('Continuación de la red con atención', 'How the attention network continues'), answer);
  note($('mlp-answer'), say('Continuación de la red del 08', 'How the chapter 08 network continues'), other);
  $('map-train').hidden = epoch > 0;
  if (moving) $('map-live').textContent = [$('map-status').textContent, $('tf-answer').textContent, $('mlp-answer').textContent].join('\n');
  bars($('mlp-bars'), topRows(windowGuess(text), 5)); bars($('tf-bars'), topRows(view.next, 5));
  renderMatrix(view);
}
function renderMatrix({ labels, n, weights }) {
  const grid = $('attention-matrix'), chip = label => tokenElement(label), active = grid.contains(document.activeElement);
  grid.style.gridTemplateColumns = `auto repeat(${n}, minmax(18px, 1fr))`;
  grid.replaceChildren(element('span', 'corner'), ...labels.map(label => element('span', 'column-label', chip(label))), ...labels.flatMap((name, t) => {
    const label = element('button', 'row-label' + (t === focus ? ' active' : ''), chip(name)), row = weights(t);
    label.type = 'button'; label.addEventListener('click', () => { focus = t; renderMap(true); });
    return [label, ...labels.map((_, s) => {
      const cell = element('span', 'cell' + (s > t ? ' future' : '') + (t === focus ? ' active' : ''));
      cell.style.setProperty('--weight', s <= t ? row[s] : 0); if (s <= t) cell.title = percent(row[s]);
      return cell;
    })];
  }));
  if (active) grid.querySelector('.row-label.active').focus();
}
$('map-input').addEventListener('input', () => { mapText = $('map-input').value; focus = -1; renderMap(true); });

// ---------- 5 · The same piece, thousands of times ----------
const GPT3 = { blocks: 96, heads: 96, parameters: 175_000_000_000 }; // Brown et al., 2020
let scaleStep = 0, scaleView = null, scaleFrame = 0;
const scaleTarget = () => [{ size: 84, columns: 1, rows: 1 }, { size: 0, columns: GPT3.heads, rows: 1 }, { size: 0, columns: GPT3.heads, rows: GPT3.blocks }][scaleStep];
function drawScale(progress = 1, from = null) {
  const canvas = $('scale-canvas'), w = canvas.clientWidth, h = canvas.clientHeight, ratio = devicePixelRatio || 1, target = scaleTarget();
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  // Whole device pixels keep a wall of tiny squares even.
  const end = target.size || Math.floor(Math.min(w / target.columns, (h - 14) / target.rows) * ratio) / ratio, start = from ?? end, side = start * (end / start) ** progress;
  const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
  const left = (w - side * target.columns) / 2, top = Math.max(12, (h - side * target.rows) / 2), gap = side > 20 ? 6 : side * .22;
  ctx.fillStyle = '#fffdf6';
  for (let y = 0; y < target.rows; y++) for (let x = 0; x < target.columns; x++) if (x || y) {
    const px = left + x * side, py = top + y * side;
    if (px > -side && px < w && py > -side && py < h) ctx.fillRect(px, py, side - gap, side - gap);
  }
  // The single glance of this page keeps its colour at every size.
  ctx.fillStyle = '#b1603f'; ctx.fillRect(left, top, side - gap, side - gap);
  if (target.rows > 1 && progress === 1) {
    ctx.strokeStyle = '#b1603f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(left + side / 2, top + side / 2 + 1, 9, 0, 7); ctx.stroke();
    if (left > 190) { ctx.fillStyle = css('--desk-on'); ctx.font = '600 16px sans-serif'; ctx.textAlign = 'right'; ctx.fillText(say('esta página →', 'this page →'), left - 18, top + 14); }
  }
  scaleView = side;
}
function moveScale() {
  cancelAnimationFrame(scaleFrame);
  const from = scaleView, began = performance.now();
  if (reducedMotion || !from) return drawScale();
  const tick = now => { const t = Math.min(1, Math.max(0, now - began) / 900); drawScale(1 - (1 - t) ** 3, from); if (t < 1) scaleFrame = requestAnimationFrame(tick); };
  scaleFrame = requestAnimationFrame(tick);
}
function renderScale() {
  $('scale-next').textContent = scaleStep ? say('Apilar bloques', 'Stack blocks') : say('Mirar de muchas formas a la vez', 'Look in many ways at once');
  $('scale-next').disabled = scaleStep === 2; $('scale-reset').disabled = scaleStep === 0;
  const total = fmt(GPT3.heads * GPT3.blocks);
  $('scale-count').textContent = [say('1 mirada', '1 glance'), say(`${GPT3.heads} miradas a la vez`, `${GPT3.heads} glances at once`), say(`${total} miradas`, `${total} glances`)][scaleStep];
  $('scale-size').textContent = [
    models ? say(`esta página · ${fmt(size('transformer'))} parámetros`, `this page · ${fmt(size('transformer'))} parameters`) : '',
    say('un bloque de GPT-3', 'one block of GPT-3'), say(`GPT-3 entero · ${fmt(GPT3.parameters / 1e6)} millones de parámetros`, `all of GPT-3 · ${fmt(GPT3.parameters / 1e9)} billion parameters`),
  ][scaleStep];
  $('scale-status').textContent = [
    say('Una sola mirada basta para encontrar un lugar repetido.', 'A single glance is enough to find a repeated place.'),
    say('Cada mirada, o cabeza, puede fijarse en una relación distinta del texto.', 'Each glance, or head, can pick up a different relationship in the text.'),
    say(`${GPT3.blocks} bloques, uno tras otro: cada uno trabaja con lo que dejó el anterior. El cuadrado rojizo de la esquina es la única mirada de esta página.`, `${GPT3.blocks} blocks, one after another: each works on what the previous one left. The reddish square in the corner is the only glance on this page.`),
  ][scaleStep];
  $('scale-desk').setAttribute('aria-label', $('scale-count').textContent + ' · ' + $('scale-size').textContent);
}
$('scale-next').addEventListener('click', () => { scaleStep = Math.min(2, scaleStep + 1); renderScale(); moveScale(); });
$('scale-reset').addEventListener('click', () => { scaleStep = 0; renderScale(); moveScale(); $('scale-next').focus(); });
new ResizeObserver(() => { cancelAnimationFrame(scaleFrame); drawScale(); }).observe($('scale-canvas'));

// ---------- More · the arithmetic of the last token and the marks of every lap ----------
function howSteps() {
  const model = models.transformer, { sequence, cache, n, labels, weights } = look(story(places()[0])), last = n - 1, D = model.D, row = weights(last), best = strongest(row), found = row[best] >= .5;
  const vector = (source, i) => source.subarray(i * D, i * D + D), chip = i => tokenElement(labels[i]), label = text => element('span', 'vocab-label', text);
  const scale = source => 2.5 * source.reduce((s, v) => s + Math.abs(v), 0) / source.length;
  const scores = sequence.map((_, s) => vector(cache.q, last).reduce((sum, v, d) => sum + v * cache.k[s * D + d], 0) / Math.sqrt(D));
  const order = [...row.keys()].sort((a, b) => row[b] - row[a]), line = (...nodes) => element('div', 'embedding-row', ...nodes);
  return [
    {
      stage: 1, title: say('Una pregunta y una clave para cada token', 'A question and a key for each token'), caption: say('Como en un buscador: cada token lanza una pregunta («¿qué busco?») y publica una clave («esto es lo que soy»). Las dos se calculan a partir de su ficha con pesos aprendidos. Cuanto más encajan, más alta es la puntuación de la derecha.', 'Like a search engine: each token asks a question (“what am I looking for?”) and publishes a key (“this is what I am”). Both are computed from its card with learned weights. The better they match, the higher the score on the right.'),
      render: () => element('div', 'stack', line(label(say('Pregunta de', 'Question from')), chip(last), cells(vector(cache.q, last), { scale: scale(cache.q) })),
        element('div', 'key-table', ...order.slice(0, 6).map(s => line(label(say('Clave de', 'Key of')), chip(s), cells(vector(cache.k, s), { scale: scale(cache.k) }), element('span', 'score', fmt(scores[s], 2)))))),
    },
    {
      stage: 2, title: say('Las puntuaciones se convierten en porcentajes', 'Scores become percentages'), caption: [say('Pasan por la misma función que daba las probabilidades (softmax) y suman 100 %. ', 'They go through the same function that gave the probabilities (softmax) and add up to 100 %. '), found ? say('Casi toda la atención va al lugar de la primera frase.', 'Nearly all the attention goes to the place in the first sentence.') : say('Todavía no destaca nadie con claridad.', 'Nobody clearly stands out yet.')],
      render: () => { const box = element('div', 'bars'); bars(box, labels.map((text, s) => ({ text, value: row[s], className: found && s === best ? 'correct' : '' }))); return box; },
    },
    {
      stage: 3, title: say('Se mezcla la información', 'The information is mixed'), caption: say('Cada token aporta su valor, otra ficha con su información, multiplicado por su porcentaje. La suma es una ficha nueva para el último token.', 'Each token contributes its value, another card with its information, multiplied by its percentage. The sum is a new card for the last token.'),
      render: () => element('div', 'stack', ...order.slice(0, 3).map(s => line(chip(s), element('span', 'score', percent(row[s]), ' ×'), cells(vector(cache.v, s), { scale: scale(cache.v) }))),
        element('span', 'arrow', '= ↓'), line(label(say('Ficha nueva', 'New card')), cells(vector(cache.z, last), { scale: scale(cache.z) }))),
    },
    {
      stage: 4, title: say('La posición se suma a la ficha', 'Position is added to the card'), caption: say('La atención, por sí sola, compara fichas y no sabe el orden. Por eso a cada ficha se le suma la de su posición, también aprendida.', 'On its own, attention compares cards and does not know the order. That is why each card gets the card of its position added, which is also learned.'),
      render: () => element('div', 'stack', line(label(say('Ficha de', 'Card of')), chip(last), cells(vector(model.params.E, sequence[last]), { scale: scale(model.params.E) })),
        line(label(say('+ posición', '+ position')), strong(last + 1), cells(vector(model.params.P, last), { scale: scale(model.params.E) })),
        line(label(say('= entrada', '= input')), cells(vector(cache.x0, last), { scale: scale(cache.x0) }))),
    },
    {
      stage: 5, title: say('El bloque completo', 'The complete block'), caption: say(`Esto es un bloque de transformer. «+ lo que había» significa que cada paso suma su resultado a la ficha en lugar de sustituirla. Esta red tiene ${fmt(tf.parameterCount(model))} parámetros.`, `This is a transformer block. “+ what was there” means each step adds its result to the card instead of replacing it. This network has ${fmt(tf.parameterCount(model))} parameters.`),
      render: () => {
        const box = element('div', 'bars'); bars(box, topRows(tf.probabilitiesAt(model, cache, last), 3));
        return element('div', 'block-flow', ...[say('Tokens', 'Tokens'), say('Ficha + posición', 'Card + position'), say('Atención + lo que había', 'Attention + what was there'), say('Capa oculta + lo que había', 'Hidden layer + what was there'), say('Probabilidades del siguiente token', 'Next-token probabilities')].map(text => element('span', 'block-step', text)), box);
      },
    },
  ];
}
function renderNumbers() {
  if (!models) return;
  const point = history.at(-1);
  $('mlp-params').textContent = fmt(size('mlp')); $('tf-params').textContent = fmt(size('transformer'));
  $('mlp-accuracy').textContent = percent(point.mlp.accuracy); $('tf-accuracy').textContent = percent(point.transformer.accuracy);
  $('mlp-story').textContent = percent(point.mlp.story); $('tf-story').textContent = percent(point.transformer.story);
  drawChart($('story-chart'), [
    { values: history.map(h => h.mlp.story * 100), color: css('--chart-validation'), xLabel: say('Vueltas →', 'Laps →') },
    { values: history.map(h => h.transformer.story * 100), color: css('--chart-train') },
  ]);
}

function renderAll() { renderProblem(); renderAsk(); renderControls(); renderExam(); renderMap(); renderScale(); drawScale(); renderNumbers(); how?.refresh(); }
document.addEventListener('languagechange', () => {
  focus = -1; // the other language has its own tokens
  for (const id of ['compare-live', 'map-live']) $(id).textContent = '';
  renderAll();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { renderNumbers(); drawScale(); });
renderAll();
resetModels();
