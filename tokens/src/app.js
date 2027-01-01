import { buildCorpus, joinText, DEMO_CORPUS } from './corpus.js';
import { BpeTrainer, characterPieces, wordPieces, chunks, isByteToken } from './bpe.js';
import { $, element, css, reducedMotion, visibleText, drawChart } from './ui.js';
import { person, robot, travel } from './paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const VOCABULARY_SIZE = 600, CONTEXT_WINDOW = 32;
// Boxes the visitor has typed in. The others hold a sample, which follows the page's language.
const typed = new Set();

// The course tokenizer is trained once from the template corpus.
const trainText = joinText(buildCorpus().train);
const tokenizer = new BpeTrainer(trainText).train(VOCABULARY_SIZE).tokenizer();
const characterVocabulary = new Set(characterPieces(trainText)), wordVocabulary = new Set(wordPieces(trainText));

// ---------- Paper tiles ----------
// A tile is one piece on paper. Tiles of the same word sit close together, so a broken word still reads as one.
function tile(text, { id, className = '' } = {}) {
  const node = element('span', 'tile ' + className, element('span', 'tile-text', visibleText(text)));
  if (isByteToken(text)) node.classList.add('byte');
  if (id !== undefined) node.append(element('b', 'tile-id', String(id)));
  return node;
}
const group = (...tiles) => element('span', 'tile-word', ...tiles);
// Tiles land one after another; long texts never take more than half a second.
function land(container, className = 'landing') {
  if (reducedMotion) return;
  const tiles = [...container.querySelectorAll('.tile')];
  tiles.forEach((node, i) => { node.classList.add(className); node.style.animationDelay = i * Math.min(60, 500 / tiles.length) + 'ms'; });
}
const quoted = pieces => [...new Set(pieces)].map(piece => say(`«${piece.trim() || '·'}»`, `“${piece.trim() || '·'}”`));
function listed(names) {
  const shown = names.slice(0, 3), rest = names.length - shown.length;
  if (rest) return shown.join(', ') + say(` y ${fmt(rest)} más`, ` and ${fmt(rest)} more`);
  return shown.length > 1 ? shown.slice(0, -1).join(', ') + say(' ni ', ' or ') + shown.at(-1) : shown[0];
}
function sampleButtons(container, samples, pick) {
  const buttons = samples.map(sample => {
    const button = element('button', 'paper-choice'); button.type = 'button';
    button.addEventListener('click', () => pick(sample));
    return button;
  });
  container.append(...buttons);
  return current => buttons.forEach((button, i) => {
    button.textContent = samples[i].name();
    button.setAttribute('aria-pressed', String(samples[i] === current));
  });
}

// ---------- 1 · Text, pieces, numbers ----------
const TICKETS = [
  { name: () => say('Con «martes»', 'With “Tuesday”'), text: () => say('La reunión es el martes', 'The meeting is on Tuesday') },
  { name: () => say('Con «supermercado»', 'With “supermarket”'), text: () => say('Ana está en el supermercado', 'Ana is in the supermarket') },
];
let ticketSample = TICKETS[0], ticketPhase = 0; // 0 text · 1 cut · 2 numbered · 3 received
const paintTickets = sampleButtons($('ticket-samples'), TICKETS, sample => { pickTicket(sample); renderTicket(); });
function pickTicket(sample) { ticketSample = sample; typed.delete('ticket'); $('ticket-input').value = sample.text(); ticketPhase = 0; }
function ticketStatus(pieces, words, text) {
  if (!text) return say('Escribe una frase para cortarla.', 'Type a sentence to cut it.');
  if (ticketPhase === 0) return say('Para ti es una frase. Para el modelo, todavía nada.', 'To you it is a sentence. To the model, nothing yet.');
  if (ticketPhase === 1) {
    const broken = words.find(word => tokenizer.splitChunk(word).length > 1);
    return broken
      ? say(`${fmt(pieces.length)} trozos. «${broken.trim()}» no está entera en el diccionario: se arma con piezas más pequeñas.`, `${fmt(pieces.length)} pieces. “${broken.trim()}” is not in the dictionary as a whole: it is built from smaller pieces.`)
      : say(`${fmt(pieces.length)} trozos. Aquí cada uno es una palabra o un signo, pero no siempre es así.`, `${fmt(pieces.length)} pieces. Here each one is a word or a sign, but not always.`);
  }
  if (ticketPhase === 2) return say('El número es fijo, como la página de un diccionario: el mismo trozo lleva siempre el mismo.', 'The number is fixed, like a page in a dictionary: the same piece always gets the same one.');
  return tokenizer.decode(tokenizer.encode(text)) === text
    ? say('Al modelo solo le llega esta lista. El camino de vuelta recupera el texto exacto.', 'This list is all the model gets. The way back restores the exact text.')
    : say('Al modelo solo le llega esta lista.', 'This list is all the model gets.');
}
function renderTicket({ animate = false } = {}) {
  const text = $('ticket-input').value, empty = !text.trim(), words = chunks(text), pieces = tokenizer.pieces(text), ids = tokenizer.encode(text), desk = $('ticket-desk');
  if (empty) ticketPhase = 0;
  paintTickets(TICKETS.find(sample => sample.text() === text));
  $('ticket-seat').replaceChildren(robot(), element('div', 'paper-speech', [
    say('Yo solo trabajo con números.', 'I only work with numbers.'), say('Son trozos, pero todavía de texto.', 'They are pieces, but still text.'),
    say('Cada trozo ya tiene su número.', 'Every piece has its number now.'), say('Esto es lo que recibo.', 'This is what I receive.'),
  ][ticketPhase]));
  let at = 0;
  desk.replaceChildren(element('div', 'tiles big', ...(ticketPhase === 0
    ? empty ? [] : [element('span', 'paper-strip', text)]
    : words.map(word => group(...tokenizer.splitChunk(word).map(piece => tile(piece, { id: ticketPhase > 1 ? ids[at++] : undefined, className: ticketPhase === 3 ? 'number-only' : '' })))))));
  if (animate && ticketPhase) land(desk, ['', 'cutting', 'numbered', 'turning'][ticketPhase]);
  $('ticket-status').textContent = ticketStatus(pieces, words, empty ? '' : text);
  $('ticket-next').textContent = [say('✂ Cortar en trozos →', '✂ Cut into pieces →'), say('Poner su número →', 'Add the numbers →'), say('Dárselo al modelo →', 'Hand it to the model →'), text === TICKETS[0].text() ? say('Probar con «supermercado» →', 'Try “supermarket” →') : say('Volver al texto ↺', 'Back to the text ↺')][ticketPhase];
  $('ticket-next').disabled = empty;
  $('ticket-live').textContent = [$('ticket-status').textContent, ticketPhase === 0 ? text : ticketPhase === 1 ? pieces.join(' | ') : ids.join(', ')].join('\n');
}
$('ticket-next').addEventListener('click', () => {
  if (ticketPhase < 3) ticketPhase += 1;
  else if ($('ticket-input').value === TICKETS[0].text()) pickTicket(TICKETS[1]);
  else ticketPhase = 0;
  renderTicket({ animate: true });
});
$('ticket-input').addEventListener('input', () => { typed.add('ticket'); ticketPhase = 0; renderTicket(); });

// ---------- 2 · Three ways to cut ----------
const CUTS = [
  { key: 'chars', desk: '', name: () => say('Por letras', 'By letter'), pieces: characterPieces, size: characterVocabulary.size, unknown: piece => !characterVocabulary.has(piece), next: () => say('Cortar por letras →', 'Cut by letter →') },
  { key: 'words', desk: ' blue', name: () => say('Por palabras', 'By word'), pieces: wordPieces, size: wordVocabulary.size, unknown: piece => !wordVocabulary.has(piece), next: () => say('Cortar por palabras →', 'Cut by word →') },
  { key: 'bpe', desk: ' violet', name: () => say('Por trozos', 'By piece'), pieces: text => tokenizer.pieces(text), size: tokenizer.size, unknown: () => false, next: () => say('Cortar por trozos →', 'Cut by piece →') },
];
const SENTENCES = [
  { name: () => say('Una palabra nueva', 'A new word'), text: () => say('El vecino espera a la jefa en el supermercado.', 'The neighbour meets the boss in the supermarket.') },
  { name: () => say('Nombres nuevos', 'New names'), text: () => say('Lucía espera a Marcos en el hotel.', 'Lucía meets Marcos in the hotel.') },
  { name: () => say('Palabras inventadas', 'Made-up words'), text: () => say('La reunioncita es el superjueves.', 'The meetinglet is on Superthursday.') },
  { name: () => say('En inglés', 'In Spanish'), text: () => say('The meeting is on Tuesday at ten.', 'La reunión es el martes a las diez.') },
  { name: () => say('Con emojis', 'With emojis'), text: () => say('¡Feliz cumpleaños! 🎂🎉', 'Happy birthday! 🎂🎉') },
];
let cutSample = SENTENCES[0], cutShown = 0;
const paintSentences = sampleButtons($('cut-samples'), SENTENCES, sample => { cutSample = sample; typed.delete('cut'); $('cut-input').value = sample.text(); renderCuts(); });
function cutStatus(text) {
  if (!cutShown) return say('Empieza por lo más sencillo: una pieza por letra.', 'Start with the simplest option: one piece per letter.');
  if (!text.trim()) return say('Escribe una frase para cortarla.', 'Type a sentence to cut it.');
  const cut = CUTS[cutShown - 1], pieces = cut.pieces(text), missing = quoted(pieces.filter(cut.unknown)), count = fmt(pieces.length), size = fmt(cut.size);
  if (cut.key === 'chars') return missing.length
    ? say(`El diccionario es muy corto, ${size} letras y signos, y no conoce ${listed(missing)}.`, `The dictionary is very short, ${size} letters and signs, and it does not know ${listed(missing)}.`)
    : say(`Un diccionario muy corto, solo ${size} letras y signos. Pero esta frase necesita ${count} piezas.`, `A very short dictionary, just ${size} letters and signs. But this sentence needs ${count} pieces.`);
  if (cut.key === 'words') return missing.length
    ? say(`Muy pocas piezas. Pero en un diccionario de ${size} palabras y signos ${missing.length === 1 ? 'no está' : 'no están'} ${listed(missing)}.`, `Very few pieces. But a dictionary of ${size} words and signs does not have ${listed(missing)}.`)
    : say(`Muy pocas piezas, con un diccionario de ${size} palabras y signos. Cualquier nombre nuevo faltaría.`, `Very few pieces, with a dictionary of ${size} words and signs. Any new name would be missing.`);
  return pieces.some(isByteToken)
    ? say('No falta nada. Los trozos con 0x son bytes: así se escribe una letra o un dibujo que no estaba.', 'Nothing is missing. Pieces with 0x are bytes: that is how a letter or picture it never saw is written.')
    : say('El equilibrio: lo frecuente va entero, lo raro se arma con trozos y no falta nada.', 'The balance: frequent words stay whole, rare ones are built from pieces, and nothing is missing.');
}
function renderCuts({ animate = false } = {}) {
  const text = $('cut-input').value;
  paintSentences(SENTENCES.find(sample => sample.text() === text));
  $('cut-rows').replaceChildren(...CUTS.map((cut, i) => {
    const shown = i < cutShown, pieces = cut.pieces(text), missing = pieces.filter(cut.unknown).length;
    const mark = piece => tile(piece, { className: cut.unknown(piece) ? 'unknown' : '' });
    const words = cut.key === 'chars' ? pieces.map(mark) : cut.key === 'words' ? pieces.map(piece => group(mark(piece))) : chunks(text).map(word => group(...tokenizer.splitChunk(word).map(mark)));
    const row = element('div', 'cut-row' + (shown ? '' : ' waiting'),
      element('div', 'cut-label', element('strong', '', cut.name()), ...(shown ? [
        element('span', 'cut-count', element('b', '', fmt(pieces.length)), pieces.length === 1 ? say(' pieza', ' piece') : say(' piezas', ' pieces')),
        element('span', '', say(`diccionario: ${fmt(cut.size)}`, `dictionary: ${fmt(cut.size)}`)),
        ...(missing ? [element('span', 'cut-missing', missing === 1 ? say('✗ 1 desconocida', '✗ 1 unknown') : say(`✗ ${fmt(missing)} desconocidas`, `✗ ${fmt(missing)} unknown`))] : [])] : [])),
      element('div', 'paper-desk tile-desk' + cut.desk, element('div', 'tiles' + (cut.key === 'chars' ? ' small' : ''), ...(shown ? words : []))));
    if (animate && i === cutShown - 1) land(row);
    return row;
  }));
  $('cut-status').textContent = cutStatus(text);
  $('cut-next').textContent = cutShown < CUTS.length ? CUTS[cutShown].next() : say('Empezar de nuevo ↺', 'Start again ↺');
  $('cut-live').textContent = [cutShown ? CUTS[cutShown - 1].name() : '', $('cut-rows').children[Math.max(0, cutShown - 1)].querySelector('.cut-label').innerText, $('cut-status').textContent].join('\n');
}
$('cut-next').addEventListener('click', () => { cutShown = (cutShown + 1) % (CUTS.length + 1); renderCuts({ animate: true }); });
$('cut-input').addEventListener('input', () => { typed.add('cut'); renderCuts(); });

// ---------- 3 · Learning the dictionary: count, glue, repeat ----------
// Line breaks keep the four words apart; they are separators, so they are not counted or shown.
const LEARN = [
  { name: () => say('Cuatro palabras', 'Four words'), text: 'gato\ngata\ngatos\ngatas', pace: 900 },
  { name: () => say('Un texto más largo', 'A longer text'), text: DEMO_CORPUS, pace: 350 },
];
let learning = LEARN[0], trainer, learned, history = [], counted = null, fresh = null, bpeTimer = 0;
const paintTexts = sampleButtons($('bpe-texts'), LEARN, sample => { learning = sample; resetLearning(); });
const breaks = () => learning.text.split('\n').length - 1;
const usedPieces = () => trainer.tokenCount() - breaks();
const dictionary = () => [...trainer.chars.filter(char => char !== '\n'), ...trainer.merges.map(m => m.token)];
const repeats = () => { const [best] = trainer.topPairs(1); return best?.count > 1; };
function resetLearning() {
  stopLearning();
  trainer = new BpeTrainer(learning.text); learned = trainer.tokenizer();
  history = [usedPieces()]; counted = null; fresh = null;
  renderLearning();
}
function learnedWord(word) {
  const pieces = learned.splitChunk(word), best = counted?.[0], tiles = pieces.map(piece => tile(piece, { className: fresh && piece === fresh.token ? 'joined' : '' }));
  if (best) for (let i = 0; i < pieces.length - 1; i++) if (pieces[i] === best.a && pieces[i + 1] === best.b) { tiles[i].classList.add('pair-left'); tiles[i + 1].classList.add('pair-right'); i++; }
  return group(...tiles);
}
function pairNote() {
  if (counted) return [element('strong', '', say('Parejas vecinas más repetidas', 'Most repeated neighbours')), ...counted.map((pair, i) => {
    const fill = element('i'); fill.style.width = pair.count / counted[0].count * 100 + '%';
    return element('div', 'pair-line' + (i ? '' : ' top'), element('span', 'tile-word', tile(pair.a), tile(pair.b)), element('span', 'pair-fill', fill), element('span', '', say(`${fmt(pair.count)} ${pair.count === 1 ? 'vez' : 'veces'}`, `${fmt(pair.count)} ${pair.count === 1 ? 'time' : 'times'}`)));
  })];
  if (fresh) return [element('strong', '', say('Pieza nueva', 'New piece')), element('div', 'pair-sum', tile(fresh.a), '+', tile(fresh.b), '→', tile(fresh.token, { className: 'joined' }))];
  return [element('strong', '', say('Sin contar todavía', 'Not counted yet')), element('p', '', say('Aquí saldrán las parejas de piezas que van juntas más veces.', 'The pairs of pieces found together most often will appear here.'))];
}
function learnStatus() {
  const dotted = piece => piece.replace(/^ /, '·');
  if (!repeats()) return learning === LEARN[0]
    ? say('Ya no hay parejas repetidas. Quedan «gato», «gata» y una «s» suelta para el plural.', 'No pair repeats any more. What is left: “gato”, “gata” and a loose “s” for the plural.')
    : say(`Ya no hay parejas repetidas: el mismo texto cabe en ${fmt(usedPieces())} piezas en vez de ${fmt(history[0])}.`, `No pair repeats any more: the same text fits in ${fmt(usedPieces())} pieces instead of ${fmt(history[0])}.`);
  if (counted) return say(`La que más se repite: «${dotted(counted[0].a)}» + «${dotted(counted[0].b)}», ${fmt(counted[0].count)} veces.`, `The most repeated: “${dotted(counted[0].a)}” + “${dotted(counted[0].b)}”, ${fmt(counted[0].count)} times.`);
  if (fresh) return say(`«${dotted(fresh.token)}» entra en el diccionario y el texto necesita menos piezas. Ahora, a contar otra vez.`, `“${dotted(fresh.token)}” joins the dictionary and the text needs fewer pieces. Now, count again.`);
  return learning === LEARN[0]
    ? say('Al principio, cada letra es una pieza.', 'At first, every letter is a piece. The words are Spanish for “cat”: male, female and plurals.')
    : say('Al principio, cada letra es una pieza. El espacio también cuenta.', 'At first, every letter is a piece. Spaces count too. This short text is in Spanish.');
}
function renderLearning({ move = false } = {}) {
  const done = !repeats(), from = $('bpe-pairs').querySelector('.pair-line.top .tile-word')?.getBoundingClientRect();
  if (done) counted = null;
  paintTexts(learning);
  $('bpe-corpus').replaceChildren(element('div', 'tiles' + (learning === LEARN[0] ? ' big apart' : ' small'), ...chunks(learning.text).filter(word => word !== '\n').map(learnedWord)));
  $('bpe-token-count').textContent = say(`${fmt(usedPieces())} piezas`, `${fmt(usedPieces())} pieces`);
  $('bpe-vocab-size').textContent = history.length > 1 ? say(`al principio, ${fmt(history[0])}`, `${fmt(history[0])} at first`) : '';
  $('bpe-pairs').replaceChildren(...pairNote());
  $('bpe-dictionary').replaceChildren(...dictionary().map(piece => tile(piece, { className: piece === fresh?.token ? 'joined' : '' })));
  if (move && fresh && from) travel($('bpe-dictionary').lastElementChild, from, { duration: bpeTimer ? Math.min(600, learning.pace) : 750 });
  $('bpe-status').textContent = learnStatus();
  $('bpe-next').textContent = done ? say('No quedan parejas', 'No pairs left') : counted ? say('2 · Pegar la más repetida →', '2 · Glue the most repeated →') : say('1 · Contar las parejas →', '1 · Count the pairs →');
  $('bpe-next').disabled = done; $('bpe-auto').disabled = done; $('bpe-reset').disabled = history.length === 1 && !counted;
  $('bpe-auto').textContent = bpeTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
  // Playing on its own changes the text too often to read it out: only the stops are announced.
  if (!bpeTimer) $('bpe-live').textContent = [$('bpe-token-count').textContent, $('bpe-status').textContent].join('\n');
  renderInside();
}
function stepLearning() {
  if (!counted) { counted = trainer.topPairs(5); fresh = null; }
  else { fresh = trainer.step(); counted = null; learned = trainer.tokenizer(); history.push(usedPieces()); }
  if (!repeats()) stopLearning();
  renderLearning({ move: true });
}
function stopLearning() { clearInterval(bpeTimer); bpeTimer = 0; }
$('bpe-next').addEventListener('click', () => { stopLearning(); stepLearning(); if ($('bpe-next').disabled) $('bpe-reset').focus(); });
$('bpe-auto').addEventListener('click', () => {
  if (bpeTimer) { stopLearning(); return renderLearning(); }
  bpeTimer = setInterval(stepLearning, learning.pace);
  stepLearning();
});
$('bpe-reset').addEventListener('click', () => { resetLearning(); $('bpe-next').focus(); });

// ---------- 4 · Counting letters: the «strawberry» test ----------
const WORDS = [{ text: () => 'strawberry', letter: () => 'r' }, { text: () => say('mercado', 'market'), letter: () => 'r' }, { text: () => say('paraguas', 'umbrella'), letter: () => say('a', 'l') }]
  .map(sample => ({ ...sample, name: () => say(`«${sample.text()}»`, `“${sample.text()}”`) }));
let lettersPhase = 0, wordSample = WORDS[0]; // 0 word · 1 counted · 2 sent
const paintWords = sampleButtons($('letters-words'), WORDS, sample => { pickWord(sample); renderLetters(); });
function fillWord() { $('letters-word').value = wordSample.text(); $('letters-letter').value = wordSample.letter(); }
function pickWord(sample) { wordSample = sample; typed.delete('word'); lettersPhase = 0; fillWord(); }
const nextWord = () => WORDS[(WORDS.findIndex(sample => sample.text() === $('letters-word').value.trim()) + 1) % WORDS.length];
$('letters-person').append(person()); $('letters-robot').append(robot());
// Which letters each token holds. Unknown characters take several byte tokens, which stay together.
function letterGroups(word) {
  const pieces = tokenizer.pieces(' ' + word), ids = tokenizer.encode(' ' + word), groups = [];
  for (let i = 0; i < pieces.length; i++) {
    let text = pieces[i], own = [ids[i]];
    if (isByteToken(text)) while ((text = tokenizer.decode(own)).includes('\uFFFD') && i < pieces.length - 1) own.push(ids[++i]);
    groups.push({ letters: [...text.replace(/^ /, '')], ids: own });
  }
  // The space travels with the word; when it is a token of its own, it shows as a dot.
  return groups.map(item => item.letters.length ? item : { ...item, letters: [' '] });
}
function renderLetters({ move = false } = {}) {
  const word = $('letters-word').value.trim(), letter = $('letters-letter').value.toLowerCase(), ready = Boolean(word && letter.trim());
  if (!ready) lettersPhase = 0;
  const groups = word ? letterGroups(word) : [], count = [...word.toLowerCase()].filter(char => char === letter).length, sent = lettersPhase === 2, ids = groups.flatMap(item => item.ids);
  paintWords(WORDS.find(sample => sample.text() === word && sample.letter() === letter));
  const sources = groups.map(item => element('span', 'tile-word' + (sent ? ' bundled' : ''), ...item.letters.map(char => tile(char, { className: lettersPhase && char.toLowerCase() === letter ? 'found' : '' }))));
  $('letters-human').replaceChildren(element('div', 'tiles big' + (sent ? '' : ' joined-word'), ...sources));
  $('letters-count').textContent = lettersPhase ? say(`${fmt(count)} «${letter}»`, `${fmt(count)} “${letter}”`) : say(`${fmt([...word].length)} letras`, `${fmt([...word].length)} letters`);
  const numbers = groups.map(item => group(...item.ids.map(id => element('span', 'tile number-only', element('b', 'tile-id', String(id))))));
  $('letters-model').replaceChildren(sent ? element('div', 'tiles big', ...numbers) : element('p', 'desk-hint', say('Todavía no le ha llegado nada.', 'Nothing has arrived yet.')));
  if (sent && move) numbers.forEach((node, i) => travel(node, sources[i].getBoundingClientRect()));
  $('letters-received').textContent = sent ? (ids.length === 1 ? say('1 número', '1 number') : say(`${fmt(ids.length)} números`, `${fmt(ids.length)} numbers`)) : '';
  $('letters-status').textContent = !ready ? say('Escribe una palabra y una letra.', 'Type a word and a letter.')
    : lettersPhase === 0 ? say(`Tú ves las letras una a una. ¿Cuántas «${letter}» hay?`, `You see the letters one by one. How many “${letter}” are there?`)
    : lettersPhase === 1 ? say('Fácil: las señalas y las cuentas.', 'Easy: you point at them and count.')
    : ids.length === 1 ? say(`Un solo número para toda la palabra. Dentro no hay ninguna «${letter}» que contar.`, `One number for the whole word. There is no “${letter}” inside it to count.`)
    : say(`Estos números no dicen cuántas «${letter}» hay. Para acertar, tendría que haber aprendido cómo se escribe cada trozo.`, `These numbers do not say how many “${letter}” there are. To get it right, it would need to have learned how each piece is spelled.`);
  $('letters-next').textContent = lettersPhase === 0 ? say(`Contar las «${letter || '…'}» →`, `Count the “${letter || '…'}” →`) : lettersPhase === 1 ? say('Enviarla al modelo →', 'Send it to the model →') : say(`Probar con ${nextWord().name()} →`, `Try ${nextWord().name()} →`);
  $('letters-next').disabled = !ready;
  $('letters-live').textContent = [$('letters-count').textContent, sent ? ids.join(', ') : '', $('letters-status').textContent].join('\n');
}
$('letters-next').addEventListener('click', () => {
  if (lettersPhase < 2) lettersPhase += 1;
  else pickWord(nextWord());
  renderLetters({ move: true });
});
for (const id of ['letters-word', 'letters-letter']) $(id).addEventListener('input', () => { typed.add('word'); lettersPhase = 0; renderLetters(); });

// ---------- 5 · The counter: a desk with room for 32 tokens ----------
const LINES = [
  () => say('La reunión es el martes a las diez.', 'The meeting is on Tuesday at ten.'), () => say('El vecino espera a la jefa en el mercado.', 'The neighbour meets the boss in the market.'),
  () => say('El paraguas rojo está en la entrada.', 'The red umbrella is by the front door.'), () => say('El pedido cuesta 46 euros.', 'The order costs 46 euros.'),
];
let countLines = 1;
const countText = () => Array.from({ length: countLines }, (_, i) => LINES[i % LINES.length]()).join(' ');
function renderCounter() {
  const text = $('count-input').value, pieces = tokenizer.pieces(text), tokens = pieces.length, words = text.trim() ? text.trim().split(/\s+/).length : 0, chars = [...text].length, outside = Math.max(0, tokens - CONTEXT_WINDOW);
  $('count-tokens').textContent = say(`${fmt(tokens)} de ${CONTEXT_WINDOW} tokens`, `${fmt(tokens)} of ${CONTEXT_WINDOW} tokens`);
  $('count-rest').textContent = say(`${fmt(words)} palabras · ${fmt(chars)} letras y signos · ${fmt(tokens ? chars / tokens : 0, 1)} por token`, `${fmt(words)} words · ${fmt(chars)} letters and signs · ${fmt(tokens ? chars / tokens : 0, 1)} per token`);
  $('count-desk').replaceChildren(element('div', 'slots', ...Array.from({ length: CONTEXT_WINDOW }, (_, i) => element('span', 'slot-paper', ...(pieces[outside + i] === undefined ? [] : [tile(pieces[outside + i])])))));
  // Only the nearest lost tokens are drawn, so a long pasted text stays light.
  const lost = pieces.slice(Math.max(0, outside - 40), outside);
  $('count-out').hidden = !outside;
  $('count-out').replaceChildren(element('strong', '', outside === 1 ? say('Fuera: 1 token', 'Left out: 1 token') : say(`Fuera: ${fmt(outside)} tokens`, `Left out: ${fmt(outside)} tokens`)), element('div', 'tiles small', ...(outside > 40 ? ['…'] : []), ...lost.map(piece => tile(piece))));
  $('count-status').textContent = outside ? say('Ya no cabe todo. Aquí dejamos fuera lo más antiguo, y el modelo ya no lo recibe.', 'It no longer all fits. Here we leave out the oldest part, and the model no longer receives it.')
    : say(`Quedan ${fmt(CONTEXT_WINDOW - tokens)} huecos. Un hueco es un token, no una palabra.`, `${fmt(CONTEXT_WINDOW - tokens)} places left. One place is one token, not one word.`);
  $('count-live').textContent = [$('count-tokens').textContent, $('count-rest').textContent, $('count-status').textContent].join('\n');
  $('count-reset').disabled = !typed.has('count') && countLines === 1;
}
$('count-next').addEventListener('click', () => {
  const added = LINES[countLines % LINES.length]();
  countLines += 1;
  $('count-input').value = ($('count-input').value.trimEnd() + ' ' + added).trimStart();
  renderCounter();
});
$('count-reset').addEventListener('click', () => { countLines = 1; typed.delete('count'); $('count-input').value = countText(); renderCounter(); $('count-next').focus(); });
$('count-input').addEventListener('input', () => { typed.add('count'); renderCounter(); });

// ---------- To know more ----------
for (const box of document.querySelectorAll('[data-oddity]')) box.className = 'oddity-lines';
function renderOddities() {
  for (const box of document.querySelectorAll('[data-oddity]')) box.replaceChildren(...box.dataset.oddity.split('|').map(sample => {
    const pieces = tokenizer.pieces(sample);
    return element('div', 'tiles', group(...pieces.map(piece => tile(piece))), element('span', '', pieces.length === 1 ? '1 token' : `${fmt(pieces.length)} tokens`));
  }));
}
const LANGUAGE_SENTENCES = ['El vecino espera a la jefa en el hospital.', 'The neighbour meets the boss in the hospital.', 'Ana aprende a cocinar en treinta días.', 'Ana learns to cook in thirty days.'];
let languageTokenizers;
// The two single-language tokenizers take a moment, so they are built when the section is first opened.
function renderLanguages() {
  if (!$('language-more').open) return;
  const only = language => new BpeTrainer(joinText(buildCorpus({ languages: [language] }).train)).train(VOCABULARY_SIZE).tokenizer();
  languageTokenizers ??= [only('es'), only('en'), tokenizer];
  $('language-table').replaceChildren(...LANGUAGE_SENTENCES.map(sentence => {
    const counts = languageTokenizers.map(t => t.encode(sentence).length), best = Math.min(...counts), head = element('th', '', sentence);
    head.scope = 'row'; head.dataset.i18nIgnore = '';
    return element('tr', '', head, ...counts.map(count => element('td', count === best ? 'fewest' : '', fmt(count))));
  }));
}
$('language-more').addEventListener('toggle', renderLanguages);
function renderInside() {
  $('bpe-merges').replaceChildren(...trainer.merges.map(m => element('li', '', tile(m.a), ' + ', tile(m.b), ' → ', tile(m.token))));
  $('bpe-merges-empty').hidden = trainer.merges.length > 0;
  renderTry();
  drawChart($('bpe-chart'), [{ values: history, color: css('--chart-train'), xLabel: 'Fusiones →' }], { fromZero: false });
}
function renderTry() { $('bpe-try-output').replaceChildren(...chunks($('bpe-try-input').value).map(word => group(...learned.splitChunk(word).map(piece => tile(piece))))); }
$('bpe-try-input').addEventListener('input', renderTry);

function renderAll() {
  if (!typed.has('ticket')) $('ticket-input').value = ticketSample.text();
  if (!typed.has('cut')) $('cut-input').value = cutSample.text();
  if (!typed.has('word')) fillWord();
  if (!typed.has('count')) $('count-input').value = countText();
  renderTicket(); renderCuts(); renderLearning(); renderLetters(); renderCounter(); renderOddities(); renderLanguages();
}
document.addEventListener('languagechange', renderAll);
// The chart is painted with the theme's colours.
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderInside);
resetLearning(); renderAll();
