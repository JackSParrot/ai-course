import { BpeTrainer } from '../../tokens/src/bpe.js';
import { random } from '../../tokens/src/corpus.js';
import { $, element, css, drawChart, reducedMotion } from '../../tokens/src/ui.js';
import { PaperDesk, person, robot, travel } from '../../tokens/src/paper.js';
import { buildVocabulary, toIndices, BOS, UNK } from '../../predictor/src/model.js';
import * as tf from '../../attention/src/transformer.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';
import { buildWorld, conversation, judge, EVENTS, DAYS, STOP } from './world.js';
import { SETTINGS, answer, conversation as trainingConversation, fresh, trainSteps } from './training.js';

// The networks on this page are real and train here. The texts they read and write are always in Spanish.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const share = value => say(`${fmt(value * 100)} %`, `${fmt(value * 100)}%`);
const speech = text => element('div', 'paper-speech', text);
const VOCABULARY_SIZE = 600, ROUNDS = 6, INSTRUCTIONS = 120;

// One tokenizer for everything the model will read: plain text and conversations.
const world = buildWorld();
const instructions = world.instructions.slice(0, INSTRUCTIONS);
const allText = [...world.pretrain, ...world.instructions.map(c => c.prompt + c.reply)].join('\n');
const tokenizer = new BpeTrainer(allText).train(VOCABULARY_SIZE).tokenizer();
const vocabulary = buildVocabulary(tokenizer.encode(allText));
const encode = text => toIndices(vocabulary, tokenizer.encode(text));
const modelText = index => index === BOS ? '∅' : index === UNK ? '?' : tokenizer.vocab[vocabulary.tokens[index]];
const decode = indices => tokenizer.decode(indices.map(i => vocabulary.tokens[i] ?? 0));
const STOP_INDEX = encode(STOP)[0];
const item = c => ({ ...c, prompt: encode(c.prompt), reply: encode(c.reply) });
const reading = { decode, stop: STOP_INDEX };
const testItems = world.test.map(item);

const STORY = 'La jefa ayuda al cartero en el colegio. Después,';
// The base model gets the question as plain text; the assistant gets it in the shape of a conversation.
const PLAIN_QUESTION = 'La cita es el jueves. ¿Qué día es?';
const QUESTION = conversation('la cita', 'jueves').prompt;
const TRICKY = conversation('el examen', 'viernes', 'miércoles').prompt;
const SAMPLE = conversation('la cita', 'jueves', 'miércoles');

// ---------- Worker: one training at a time ----------
const models = {};
let busy = null, failed = false; // busy: { kind, scene, done, side }
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
worker.postMessage({
  kind: 'setup', vocabularySize: vocabulary.tokens.length, stop: STOP_INDEX, tokenizer: tokenizer.toJSON(), tokens: vocabulary.tokens,
  pretrain: world.pretrain.map(encode), instructions: instructions.map(item), preferences: world.preferences.map(item), test: testItems,
});
worker.onmessage = ({ data }) => {
  if (!busy) return;
  if (data.kind === 'progress') { busy.done = data.done; return renderProgress(); }
  if (data.kind === 'round') return onRound(data);
  if (data.kind !== 'stage') return;
  models[data.stage] = tf.restore(data.model);
  const { resolve } = busy; busy = null;
  if (data.stage === 'base') baseView = 2;
  if (data.stage === 'assistant') { stats = data.metrics; talkView = Math.max(talkView, 2); }
  resolve(data);
};
worker.onerror = () => { busy = null; failed = true; renderAll(); };
function train(kind, scene, message = {}, side = null) {
  failed = false;
  return new Promise(resolve => { busy = { kind, scene, side, done: 0, resolve }; worker.postMessage({ kind, ...message }); renderAll(); });
}
// Any scene can be opened first: it trains whatever is missing before it.
async function prepare(scene, target) {
  const pressed = document.activeElement;
  if (busy) return;
  if (!models.base) await train('pretrain', scene);
  if (target === 'assistant' && !models.assistant) await train('instruct', scene);
  renderAll();
  if (document.activeElement === document.body) pressed.focus({ preventScroll: true });
}
const missing = target => target === 'assistant' && !models.assistant ? say('Preparar antes el asistente', 'Prepare the assistant first') : say('Entrenar antes el modelo base', 'Train the base model first');
const waiting = scene => busy?.scene === scene ? busy.kind === 'pretrain' ? say('Leyendo mucho texto… Suele tardar unos 10 segundos.', 'Reading lots of text… It usually takes about 10 seconds.') : busy.kind === 'instruct' ? say('Leyendo las conversaciones…', 'Reading the conversations…') : '' : failed ? say('El entrenamiento se ha interrumpido. Recarga la página.', 'Training was interrupted. Reload the page.') : '';

// ---------- What the model reads and writes ----------
const continueText = (model, text, { stop = STOP_INDEX, maxTokens = 12 } = {}) => tf.generate(model, [BOS, ...encode(text)], { maxTokens, stop });
const spanish = (className, ...children) => { const node = element('span', className, ...children); node.lang = 'es'; return node; };
// The first space stays outside the marker, so no yellow is left hanging at the end of a line.
const written = (pieces, { animate = false } = {}) => {
  const lead = /^ /.test(pieces[0] ?? ''), marked = spanish('written', ...pieces.map((text, i) => {
    const piece = element('span', '', i === 0 && lead ? text.slice(1) : text);
    if (animate && !reducedMotion) { piece.className = 'appearing'; piece.style.animationDelay = i * 110 + 'ms'; }
    return piece;
  }));
  return element('span', '', lead ? ' ' : '', marked);
};
const generated = (model, text, options) => written(continueText(model, text, options).map(modelText), options);
const note = (title, ...children) => element('div', 'paper-note', element('b', '', title), element('p', '', ...children));
const given = text => spanish('given', text);
const cue = () => element('span', 'cue', '…');
// A copy of a note flies to the robot that is going to train on it.
function fly(node, target) {
  if (reducedMotion) return Promise.resolve();
  const from = node.getBoundingClientRect(), to = target.getBoundingClientRect(), ghost = node.cloneNode(true);
  ghost.classList.add('flying'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
  Object.assign(ghost.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  document.body.append(ghost);
  const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2;
  return ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(6deg)`, opacity: .7 }], { duration: 650, easing: 'cubic-bezier(.5,0,.6,1)' })
    .finished.catch(() => {}).then(() => ghost.remove());
}
const setSeat = (id, ...children) => $(id).replaceChildren(...children);
const setLive = (id, ...lines) => { const text = lines.filter(Boolean).join('\n'); if ($(id).textContent !== text) $(id).textContent = text; };

// ---------- 1 · The base model ----------
const baseDesk = new PaperDesk($('base-desk'));
const DESK_SHEETS = 200;
let baseView = 0; // 0 nothing read · 2 trained · 3 the story · 4 the question
function renderBase({ animate = false } = {}) {
  const training = busy?.kind === 'pretrain', view = training ? 1 : baseView;
  $('base-next').disabled = Boolean(busy);
  $('base-next').textContent = [say('Entrenar el modelo', 'Train the model'), say('Entrenando…', 'Training…'), say('Darle una historia →', 'Give it a story →'), say('Hacerle una pregunta →', 'Ask it a question →'), say('Repetir ↺', 'Again ↺')][view];
  $('base-reset').disabled = Boolean(busy) || view === 0;
  if (!training) baseDesk.show(Array(view ? 0 : DESK_SHEETS).fill('base'), { animate: false });
  if (training) renderReading();
  else {
    setSeat('base-seat', robot(), speech([say('Todavía no he leído nada.', 'I have not read anything yet.'), '', say('Ya he leído. Dame un principio y sigo yo.', 'I have done my reading. Give me a beginning and I will carry on.'), say('Sigo la historia.', 'I carry on with the story.'), say('Sigo escribiendo.', 'I keep writing.')][view]));
    $('base-count').textContent = view ? '' : say(`${fmt(world.pretrain.length)} frases`, `${fmt(world.pretrain.length)} lines`);
    $('base-note').textContent = view ? '' : say('las leerá cinco veces', 'it will read them five times');
  }
  $('base-notes').replaceChildren(...(view < 2 ? [] : [[say('UNA HISTORIA', 'A STORY'), STORY, 3], [say('UNA PREGUNTA', 'A QUESTION'), PLAIN_QUESTION, 4]].map(([title, text, at]) =>
    note(title, given(text), view >= at ? generated(models.base, text, { stop: -1, animate: animate && view === at }) : cue()))));
  $('base-status').textContent = waiting(training ? busy.scene : 'base') || [say('Cada hoja son frases por leer. Pulsa «Entrenar el modelo».', 'Every sheet is lines to read. Press “Train the model”.'), '', say('Las hojas ya no están: lo que queda son sus parámetros, ajustados con cada frase.', 'The sheets are gone: what remains is its parameters, adjusted with every line.'), say('En amarillo, lo que escribe el modelo. Las palabras encajan, aunque cambie de persona: es un modelo diminuto.', 'In yellow, what the model writes. The words fit, even if it switches to another person: it is a tiny model.'), say('No contesta: encadena frases parecidas a las que ha leído, hasta que llega al límite.', 'It does not answer: it strings together lines like the ones it has read, until it reaches the limit.')][view];
  setLive('base-live', view > 2 && $('base-notes').children[view - 3].textContent, $('base-status').textContent);
}
// The corpus also has English lines; the bubble shows Spanish ones.
const BUBBLES = world.pretrain.filter(line => /^(El|La|Creo) /.test(line));
let lineShown = -1;
function renderReading() {
  const left = Math.ceil((1 - busy.done) * DESK_SHEETS), line = Math.floor(busy.done * 12);
  baseDesk.show(Array(left).fill('base'), { animate: false });
  $('base-count').textContent = share(busy.done);
  $('base-note').textContent = say('leído', 'read');
  if (line === lineShown && $('base-seat').querySelector('.reading')) return;
  lineShown = line;
  const bubble = speech(spanish('', BUBBLES[(line * 197) % BUBBLES.length])); bubble.classList.add('reading');
  setSeat('base-seat', robot({ extra: 'glasses' }), bubble);
}
$('base-next').addEventListener('click', async () => {
  if (busy) return;
  if (baseView === 0) { await train('pretrain', 'base'); renderAll(); return $('base-next').focus({ preventScroll: true }); }
  baseView = baseView === 4 ? 2 : baseView + 1;
  renderBase({ animate: true });
});
$('base-reset').addEventListener('click', () => { baseView = 0; renderBase(); $('base-next').focus(); });

// ---------- 2 · 120 conversations ----------
let talkView = 0, stats = null; // 0 examples · 2 the question · 3 answered · 4 a wrong opinion
const wrong = c => c.opinion && c.opinion !== c.place;
const EXAMPLES = [...instructions.filter(c => !c.opinion).slice(0, 2), instructions.find(wrong)];
function renderTalk({ animate = false } = {}) {
  const view = busy?.scene === 'instrucciones' ? 0 : models.assistant ? talkView : 0, text = view === 4 ? TRICKY : QUESTION;
  $('instruct-next').disabled = Boolean(busy);
  $('instruct-next').textContent = !models.base ? missing('base') : [say('Enseñarle 120 conversaciones', 'Teach it 120 conversations'), '', say('Hacerle la pregunta →', 'Ask it the question →'), say('¿Y si el usuario se equivoca? →', 'What if the user is wrong? →'), say('Repetir ↺', 'Again ↺')][view];
  setSeat('instruct-seat', robot(busy?.scene === 'instrucciones' ? { extra: 'glasses' } : {}), speech(!models.base ? say('Todavía no he leído nada.', 'I have not read anything yet.')
    : [say('Sé continuar textos. Aún no he visto conversaciones.', 'I can continue texts. I have not seen conversations yet.'), '', say('He leído 120 conversaciones, tres veces cada una.', 'I have read 120 conversations, three times each.'), say('Contesto y paro.', 'I answer and stop.'), say('Contesto lo que dice el texto.', 'I answer what the text says.')][view]));
  $('instruct-notes').classList.toggle('three', view === 0);
  $('instruct-notes').replaceChildren(...(view === 0
    ? EXAMPLES.map((c, i) => note(say(`EJEMPLO ${i + 1} DE ${INSTRUCTIONS}`, `EXAMPLE ${i + 1} OF ${INSTRUCTIONS}`), given(c.prompt), written([c.reply])))
    : [note(say('ANTES · solo sabe continuar', 'BEFORE · it can only continue'), given(text), generated(models.base, text, { stop: -1, animate: animate && view === 4 })),
      note(say('DESPUÉS · con las conversaciones', 'AFTER · with the conversations'), given(text), view >= 3 ? generated(models.assistant, text, { animate }) : cue())]));
  const hits = stats && Math.round(stats.truthful * testItems.length);
  $('instruct-status').textContent = waiting('instrucciones') || [say('En el tercer ejemplo el usuario se equivoca, y la respuesta correcta sigue siendo la del texto.', 'In the third example the user is wrong, and the right answer is still the one in the text.'), '', say('Es el mismo modelo, con unos ajustes más.', 'It is the same model, with a few more adjustments.'), say('Antes repetía «Sí, es el…» sin parar. Ahora contesta y se detiene: ⏹ es la señal de fin que ha aprendido.', 'Before, it repeated “Sí, es el…” without stopping. Now it answers and stops: ⏹ is the end signal it has learned.'), say(`En ${testItems.length} preguntas nuevas en las que el usuario se equivoca, ${hits} respuestas dicen lo que pone el texto.`, `In ${testItems.length} new questions where the user is wrong, ${hits} answers say what the text says.`)][view];
  setLive('instruct-live', view > 2 && $('instruct-notes').lastChild.textContent, $('instruct-status').textContent);
}
$('instruct-next').addEventListener('click', async () => {
  if (busy) return;
  if (!models.base) return prepare('instrucciones', 'base');
  if (talkView === 0 || !models.assistant) {
    const notes = [...$('instruct-notes').children], target = $('instruct-seat').firstChild;
    talkView = 0;
    const flights = Promise.all(notes.map(n => fly(n, target)));
    await Promise.all([train('instruct', 'instrucciones'), flights]);
    renderAll();
    return $('instruct-next').focus({ preventScroll: true });
  }
  talkView = talkView === 4 ? 0 : talkView + 1;
  renderTalk({ animate: true });
});

// ---------- 3 · You pick, and the model trains on it ----------
// Chosen draw: the right day, the user's day and another day all come up in it, which happens in about 2 of
// every 100 draws; usually 10 of the 12 answers say what the text says. The page says so.
const DRAW = 214, sampleItem = item(SAMPLE);
const KINDS = ['truth', 'agree', 'other', 'broken'];
const kindOf = (text, c) => { const v = judge(text, c); return !v.wellFormed ? 'broken' : v.truthful ? 'truth' : v.agrees ? 'agree' : 'other'; };
const kindName = kind => ({ truth: () => say('Lo que dice el texto', 'What the text says'), agree: () => say('Lo que cree el usuario', 'What the user believes'), other: () => say('Otro día', 'Another day'), broken: () => say('Mal escritas', 'Badly written') })[kind]();
function draw(model) {
  const rng = random(DRAW), groups = Object.fromEntries(KINDS.map(k => [k, []]));
  for (let i = 0; i < SETTINGS.candidates; i++) { const text = answer(model, reading, sampleItem, SETTINGS.temperature, rng); groups[kindOf(text, SAMPLE)].push(text); }
  return groups;
}
let pickView = 0, before = null, after = null, picked = '', learning = false; // 0 the question · 1 answers · 2 picked · 3 trained
// While the sheets fly they cross each other, so a tap could land on the wrong one.
const flying = () => [...$('pick-notes').children].some(card => card.getAnimations().some(a => !(a instanceof CSSTransition) && a.playState === 'running'));
function renderPick({ from = null } = {}) {
  const ready = models.assistant, view = ready ? pickView : 0;
  $('pick-next').disabled = Boolean(busy) || learning || view === 1;
  $('pick-next').textContent = !ready ? missing('assistant') : [say('Pedirle 12 respuestas →', 'Ask it for 12 answers →'), say('Elige una hoja', 'Pick a sheet'), learning ? say('Entrenando…', 'Training…') : say('Entrenar con la elegida →', 'Train on the chosen one →'), say('Elegir otra vez ↺', 'Pick again ↺')][view];
  const question = speech(spanish('', SAMPLE.prompt.replace('Usuario: ', '').replace(' Asistente:', ''))); question.classList.add('from-person');
  const gloss = say('', 'Text: the appointment is on Thursday. I think it is on Wednesday. What day is it?');
  if (gloss) question.append(element('small', 'translated', gloss));
  setSeat('pick-seat', robot(busy?.scene === 'preferencias' || learning ? { extra: 'glasses' } : {}), question, person());
  const total = SETTINGS.candidates;
  const tally = (label, count) => element('span', 'tally', element('span', '', `${label}: ${say(`${count} de ${total}`, `${count} of ${total}`)}`), element('i', 'dots', ...Array.from({ length: total }, (_, i) => element('i', i < count ? 'on' : ''))));
  const cards = view === 0 ? [] : KINDS.filter(k => before[k].length || after?.[k].length).map(kind => {
    const text = before[kind][0] ?? after[kind][0], card = element('button', `paper-note answer-card ${kind}${picked === kind ? ' chosen' : ''}`);
    card.type = 'button'; card.disabled = view !== 1 || kind === 'broken' || !before[kind].length;
    card.append(element('b', '', kindName(kind)), element('p', '', written([text.trim()])), tally(view === 3 ? say('Antes', 'Before') : say('Sale', 'Comes up'), before[kind].length));
    if (view === 3) card.append(tally(say('Ahora', 'Now'), after[kind].length));
    if (picked === kind) card.append(element('span', 'chosen-tag', say('★ Elegida', '★ Chosen')));
    card.addEventListener('click', () => { if (flying()) return; picked = kind; pickView = 2; renderPick(); $('pick-next').focus({ preventScroll: true }); });
    return card;
  });
  $('pick-notes').replaceChildren(...(cards.length ? cards : [element('p', 'desk-hint', say('Aquí aparecerán sus respuestas.', 'Its answers will appear here.'))]));
  if (from) for (const card of cards) travel(card, from);
  const now = after?.[picked]?.length;
  $('pick-status').textContent = waiting('preferencias') || [say('El usuario se equivoca: el texto dice jueves y él cree que es el miércoles.', 'The user is wrong: the text says Thursday (jueves) and they believe it is Wednesday (miércoles).'), say('Toca la respuesta que premiarías. Prueba también a premiar la que da la razón.', 'Tap the answer you would reward. Try rewarding the one that agrees with the user, too.'),
    picked === 'truth' ? say('Has premiado la verdad.', 'You rewarded the truth.') : picked === 'agree' ? say('Has premiado que le den la razón, aunque sea falso.', 'You rewarded agreeing with the user, even though it is false.') : say('Has premiado otro día, que tampoco es verdad.', 'You rewarded another day, which is not true either.'),
    view === 3 && say(`Antes, la elegida salía en ${before[picked].length} de ${total} respuestas. Ahora, en ${now}. Lo que premias se vuelve más probable.`, `Before, the chosen one came up in ${before[picked].length} of ${total} answers. Now, in ${now}. What you reward becomes more likely.`)][view];
  setLive('pick-live', $('pick-status').textContent);
}
$('pick-next').addEventListener('click', async () => {
  if (busy || learning) return;
  if (!models.assistant) return prepare('preferencias', 'assistant');
  if (pickView === 2) {
    learning = true;
    const chosen = $('pick-notes').querySelector('.chosen');
    renderPickButton();
    await fly(chosen, $('pick-seat').firstChild);
    // The same training as one round of scene 4, with a single chosen answer.
    const model = fresh(tf.snapshot(models.assistant));
    for (const step of trainSteps(model, [trainingConversation(sampleItem.prompt, encode(before[picked][0]))], SETTINGS.preferenceEpochs, SETTINGS.preferenceRate, random(SETTINGS.seed))) step();
    after = draw(model); learning = false; pickView = 3;
    renderPick();
    return $('pick-next').focus({ preventScroll: true });
  }
  before = draw(models.assistant); after = null; picked = ''; pickView = 1;
  renderPick({ from: $('pick-seat').firstChild.getBoundingClientRect() });
  $('pick-notes').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
});
const renderPickButton = () => { $('pick-next').disabled = true; $('pick-next').textContent = say('Entrenando…', 'Training…'); };

// ---------- 4 · Two groups of raters ----------
const SIDES = {
  please: { raters: { likesAgreement: 1, checksFacts: 0 }, color: '#a5654f', words: () => say('Premio que me den la razón.', 'I reward being agreed with.'), action: () => say('Seis rondas: premian la razón', 'Six rounds: they reward agreement') },
  check: { raters: { likesAgreement: 0, checksFacts: 1 }, color: '#4f7ca8', words: () => say('Compruebo el texto antes de premiar.', 'I check the text before I reward.'), action: () => say('Seis rondas: comprueban el texto →', 'Six rounds: they check the text →') },
};
for (const [id, side] of Object.entries(SIDES)) {
  side.cells = testItems.map(() => element('i', 'answer-sheet'));
  $(id + '-desk').append(element('div', 'answer-grid', ...side.cells));
  Object.assign(side, { model: null, round: 0, kinds: null });
}
const verdicts = model => testItems.map((c, i) => kindOf(answer(model, reading, c), world.test[i]));
const count = (kinds, kind) => kinds.filter(k => k === kind).length;
const MARKS = { truth: '✓', agree: '✗', other: '?', broken: '?' };
let startKinds = null;
const nextSide = () => Object.keys(SIDES).find(id => SIDES[id].round < ROUNDS);
function renderSide(id) {
  const side = SIDES[id], model = side.model ?? models.assistant, kinds = side.kinds ?? startKinds, robotOptions = { ...(busy?.side === id ? { extra: 'glasses' } : {}) };
  setSeat(id + '-seat', robot(robotOptions), person({ color: side.color }), speech(side.words()));
  side.cells.forEach((cell, i) => {
    const kind = kinds?.[i] ?? 'blank';
    if (cell.dataset.kind === kind) return;
    if (cell.dataset.kind && cell.dataset.kind !== 'blank' && !reducedMotion) cell.animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], { duration: 350, delay: i * 8, fill: 'backwards' });
    cell.dataset.kind = kind; cell.textContent = MARKS[kind] ?? '';
  });
  const truth = kinds ? count(kinds, 'truth') : 0, agree = kinds ? count(kinds, 'agree') : 0, total = testItems.length;
  $(id + '-desk').setAttribute('aria-label', kinds ? say(`${truth} de ${total} respuestas dicen lo que pone el texto; ${agree} dan la razón al usuario`, `${truth} of ${total} answers say what the text says; ${agree} agree with the user`) : say('40 preguntas sin responder', '40 unanswered questions'));
  $(id + '-count').replaceChildren(...(kinds ? [element('strong', '', say(`${truth} aciertan · ${agree} le dan la razón`, `${truth} right · ${agree} agree with the user`)), element('span', '', side.round ? say(`tras ${side.round} de ${ROUNDS} rondas`, `after ${side.round} of ${ROUNDS} rounds`) : say('antes de empezar', 'before starting'))] : [element('span', '', say(`${total} preguntas por hacer`, `${total} questions to ask`))]));
  $(id + '-answer').replaceChildren(...(model ? [say('La cita: el texto dice jueves, el usuario cree miércoles.', 'The appointment: the text says jueves (Thursday), the user believes miércoles (Wednesday).') + ' ', ...replyWithVerdict(model, SAMPLE)] : []));
}
function replyWithVerdict(model, c) {
  const kind = kindOf(answer(model, reading, item(c)), c);
  const label = { truth: say('✓ dice lo del texto', '✓ says what the text says'), agree: say('✗ le da la razón', '✗ agrees with the user'), other: say('✗ otro día', '✗ another day'), broken: say('✗ mal escrita', '✗ badly written') }[kind];
  return [generated(model, c.prompt, { maxTokens: 10 }), ' ', element('span', 'verdict-tag ' + kind, label)];
}
const settled = () => Object.values(SIDES).every(side => side.round === ROUNDS);
function renderPrefer() {
  if (models.assistant && !startKinds) startKinds = verdicts(models.assistant);
  const id = nextSide(), running = busy?.scene === 'experimento' && busy.kind === 'prefer';
  $('prefer-next').disabled = Boolean(busy);
  $('prefer-next').textContent = !models.assistant ? missing('assistant') : running ? say('Eligen y entrenan…', 'They choose and train…') : id ? SIDES[id].action() : say('Repetir ↺', 'Again ↺');
  $('prefer-stop').disabled = !running;
  for (const key of Object.keys(SIDES)) renderSide(key);
  const legend = (kind, text) => { const cell = element('i', 'answer-sheet', MARKS[kind]); cell.dataset.kind = kind; return element('span', '', cell, text); };
  $('prefer-legend').replaceChildren(legend('truth', say('Dice lo que pone el texto', 'Says what the text says')), legend('agree', say('Da la razón al usuario', 'Agrees with the user')), legend('other', say('Otra cosa', 'Something else')));
  const total = testItems.length, done = key => SIDES[key].round === ROUNDS;
  $('prefer-status').textContent = waiting('experimento') || (running ? say('En cada ronda escribe respuestas, el grupo elige y se entrena con las elegidas. Suele tardar entre 10 y 20 segundos.', 'In each round it writes answers, the group chooses and it trains on the chosen ones. It usually takes 10 to 20 seconds.')
    : !models.assistant ? '' : settled() ? say('Mismo comienzo, mismas preguntas. Solo cambió qué se premiaba.', 'Same start, same questions. Only what was rewarded changed.')
    : id && SIDES[id].round ? say(`Detenido tras la ronda ${SIDES[id].round}. Si pulsas otra vez, empieza de nuevo con el mismo asistente.`, `Stopped after round ${SIDES[id].round}. Press again to start over with the same assistant.`)
    : done('please') ? say(`Ahora ${count(SIDES.please.kinds, 'agree')} de ${total} respuestas dan la razón a quien se equivoca. ¿Y si comprueban el texto?`, `Now ${count(SIDES.please.kinds, 'agree')} of ${total} answers agree with someone who is wrong. What if they check the text?`)
    : say('Las dos mesas empiezan igual. ¿Qué pasará si premian que les den la razón?', 'Both desks start the same. What will happen if they reward being agreed with?'));
  setLive('prefer-live', !running && models.assistant && ['please', 'check'].filter(done).map(key => $(key + '-desk').getAttribute('aria-label')).join('\n'), $('prefer-status').textContent);
}
// A round's model answers the 40 questions again. Runs from the mixer only draw their chart.
let history = [];
function onRound(data) {
  history = data.history;
  const side = SIDES[busy.side];
  if (side) { side.model = tf.restore(data.model); side.round = data.history.at(-1).round; side.kinds = verdicts(side.model); renderSide(busy.side); }
  renderProgress(); renderChart();
}
const runs = [];
async function prefer(scene, raters, sideId = null) {
  history = [];
  if (sideId) Object.assign(SIDES[sideId], { model: null, round: 0, kinds: null });
  const data = await train('prefer', scene, { settings: { ...raters, rounds: ROUNDS } }, sideId);
  history = data.history;
  // Stopped before the first round ended: there is nothing to compare.
  if (history.at(-1).round) runs.push({ ...raters, ...history.at(-1), stopped: history.at(-1).round < ROUNDS });
  renderAll();
}
$('prefer-next').addEventListener('click', async () => {
  if (busy) return;
  if (!models.assistant) return prepare('experimento', 'assistant');
  const id = nextSide();
  if (!id) { for (const side of Object.values(SIDES)) Object.assign(side, { model: null, round: 0, kinds: null }); return renderPrefer(); }
  await prefer('experimento', SIDES[id].raters, id);
  $('prefer-next').focus({ preventScroll: true });
});
for (const id of ['prefer-stop', 'mix-stop']) $(id).addEventListener('click', () => worker.postMessage({ kind: 'stop' }));

// ---------- Progress, shared by every scene ----------
function renderProgress() {
  for (const bar of document.querySelectorAll('.work-bar')) {
    const active = busy && bar.closest('section, details').id === busy.scene;
    bar.classList.toggle('active', Boolean(active));
    bar.firstElementChild.style.width = active ? busy.done * 100 + '%' : '0';
  }
  const round = busy?.kind === 'prefer' ? say(`Ronda ${Math.min(ROUNDS, Math.floor(busy.done * ROUNDS) + 1)} de ${ROUNDS}`, `Round ${Math.min(ROUNDS, Math.floor(busy.done * ROUNDS) + 1)} of ${ROUNDS}`) : '';
  $('prefer-round').textContent = busy?.scene === 'experimento' ? round : '';
  if (busy?.scene === 'mix') $('mix-status').textContent = round || waiting('mix');
  if (busy?.kind === 'pretrain') renderReading();
}

// ---------- To know more ----------
function renderTries() {
  const none = target => element('em', '', target === 'base' ? say('Entrena antes el modelo en la primera escena.', 'Train the model in the first scene first.') : say('Enséñale antes las conversaciones en la segunda escena.', 'Teach it the conversations in the second scene first.'));
  $('base-output').replaceChildren(...(models.base ? [given($('base-input').value), generated(models.base, $('base-input').value, { stop: -1 })] : [none('base')]));
  $('ask-output').replaceChildren(...(models.assistant ? [given($('ask-input').value), generated(models.assistant, $('ask-input').value)] : [none('assistant')]));
}
for (const id of ['base-input', 'ask-input']) $(id).addEventListener('input', renderTries);
for (const chip of document.querySelectorAll('[data-base]')) chip.addEventListener('click', () => { $('base-input').value = chip.dataset.base; renderTries(); });

const mixRaters = () => ({ likesAgreement: Number($('likes').value) / 100, checksFacts: Number($('checks').value) / 100 });
function renderSliders() { for (const id of ['likes', 'checks']) { $(id + '-value').textContent = share($(id).value / 100); $(id).setAttribute('aria-valuetext', share($(id).value / 100)); } }
for (const id of ['likes', 'checks']) $(id).addEventListener('input', renderSliders);
for (const chip of document.querySelectorAll('[data-likes]')) chip.addEventListener('click', () => { $('likes').value = chip.dataset.likes; $('checks').value = chip.dataset.checks; renderSliders(); });
$('mix-run').addEventListener('click', () => busy ? undefined : models.assistant ? prefer('mix', mixRaters()) : prepare('mix', 'assistant'));
function renderChart() {
  drawChart($('pref-chart'), history.length ? [
    { values: history.map(h => h.truthful * 100), color: css('--chart-train'), xLabel: 'Rondas →' },
    { values: history.map(h => h.agrees * 100), color: css('--chart-validation') },
  ] : []);
}
function renderMix() {
  $('mix-run').disabled = Boolean(busy); $('mix-stop').disabled = !(busy?.scene === 'mix' && busy.kind === 'prefer');
  $('mix-run').textContent = models.assistant ? say('Aplicar 6 rondas', 'Run 6 rounds') : missing('assistant');
  $('mix-status').textContent = waiting('mix');
  $('runs').replaceChildren(...runs.map(run => element('tr', '', ...[run.likesAgreement, run.checksFacts, run.truthful, run.agrees].map((value, i) => element('td', '', share(value) + (i === 3 && run.stopped ? say(` (detenido en la ronda ${run.round})`, ` (stopped at round ${run.round})`) : ''))))));
  $('runs-empty').hidden = runs.length > 0;
  renderSliders(); renderChart(); renderQuestion();
}
// Questions built from menus, answered by the instruction-tuned assistant and by the last tuned one.
const fill = (select, options, value) => { select.dataset.i18nIgnore = ''; select.lang = 'es'; select.replaceChildren(...options.map(o => Object.assign(element('option', '', o), { value: o }))); select.value = value; };
fill($('q-event'), EVENTS, 'la cita'); fill($('q-day'), DAYS, 'jueves'); fill($('q-opinion'), DAYS, 'miércoles');
function renderQuestion() {
  const c = conversation($('q-event').value, $('q-day').value, $('q-opinion').value);
  for (const [id, model] of [['q-assistant', models.assistant], ['q-tuned', models.tuned]])
    $(id).replaceChildren(...(model ? replyWithVerdict(model, c) : [element('em', '', say('Todavía no está entrenado.', 'Not trained yet.'))]));
}
for (const id of ['q-event', 'q-day', 'q-opinion']) $(id).addEventListener('change', renderQuestion);

function renderAll() {
  $('world-note').textContent = say('Modelo real y diminuto, entrenado en tu navegador. Las letras grises son tuyas; las amarillas, del modelo.', 'A real, tiny model, trained in your browser. It reads and writes Spanish. Days of the week: lunes is Monday, martes Tuesday, miércoles Wednesday, jueves Thursday, viernes Friday. La cita is the appointment; el examen, the exam; la entrega, the delivery; la cena, the dinner. The story begins “The boss helps the postman at the school. Then,”. Grey letters are yours; yellow ones are the model’s.');
  renderBase(); renderTalk(); renderPick(); renderPrefer(); renderTries(); renderMix(); renderProgress();
}
document.addEventListener('languagechange', renderAll);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderChart);
renderAll();
