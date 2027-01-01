import { $, element, css, drawChart } from '../../tokens/src/ui.js';
import { PaperDesk, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';
import { PRICES, BLOCKS, positionsWithout, positionsWith, promptCost, agentBill } from './cost.js';

// Every example on this page is an illustration: invented sentences, invented request sheets and an
// imaginary agent. Only the prices (Claude Sonnet 5.5) and the arithmetic are real.
const say = (es, en) => getLanguage() === 'en' ? en : es;
// Always group thousands (Spanish leaves «8000» ungrouped by default).
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
// Numbers and sums stay as written; the translator leaves them alone.
const raw = (tag, className, ...children) => { const node = element(tag, className, ...children); node.dataset.i18nIgnore = ''; return node; };
const money = (value, digits = 2) => say(fmt(value, digits) + ' $', '$' + fmt(value, digits));
const cents = value => say(fmt(value * 100, 2) + ' ¢', fmt(value * 100, 2) + '¢');
// A button that has just been disabled would drop the keyboard focus: hand it to the one that goes on.
const handFocus = id => { if (document.activeElement?.disabled) $(id).focus({ preventScroll: true }); };
const playLabel = playing => playing ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
const card = (word, className = '') => raw('span', 'word-card ' + className, word);

// ---------- 1 · What is already computed is kept ----------
const words = () => say('El gato negro duerme sobre la alfombra roja .', 'The black cat sleeps on the red rug .').split(' ');
const COUNT = 9; // in both languages
const SIGNS = { new: '+', redo: '↻', saved: '✓' };
const stair = kind => { const node = element('i', 'stair ' + kind, SIGNS[kind]); node.setAttribute('aria-hidden', 'true'); return node; };
let written = 0, writeTimer = 0;
// One row per word written: the work for that word and for every earlier one.
function stairs(id, old, title, total, animate) {
  const grid = element('div', 'stairs');
  for (let row = 1; row <= written; row++) for (let i = 1; i <= row; i++) {
    const node = stair(i === row ? 'new' : old);
    node.style.gridArea = `${row} / ${i}`;
    if (animate && row === written) { node.classList.add('enter'); node.style.setProperty('--i', old === 'saved' ? 3 : i - 1); }
    grid.append(node);
  }
  $(id).replaceChildren(grid, element('p', 'stair-total', element('b', '', title), element('strong', '', fmt(total)), element('span', '', total === 1 ? say('trabajo hecho', 'job done') : say('trabajos hechos', 'jobs done'))));
  $(id).setAttribute('aria-label', `${title}: ${fmt(total)}`);
}
function renderWrite(animate = false) {
  const list = words(), over = written === list.length, last = list[written - 1];
  $('write-robot').replaceChildren(robot());
  $('write-words').replaceChildren(...(written ? list.slice(0, written).map((word, i) => card(word, i === written - 1 ? 'new' + (animate ? ' landing' : '') : '')) : [element('span', 'paper-speech', say('Voy a escribir una frase.', 'I am going to write a sentence.'))]));
  stairs('stair-without', 'redo', say('Sin caché', 'Without cache'), positionsWithout(written), animate);
  stairs('stair-with', 'saved', say('Con caché', 'With cache'), positionsWith(written), animate);
  $('write-status').textContent = !written ? say('Pulsa «Escribir una palabra» y compara las dos mesas.', 'Press “Write a word” and compare the two desks.')
    : written === 1 ? say('La primera palabra cuesta lo mismo en las dos mesas.', 'The first word takes the same work on both desks.')
    : over ? say(`La misma frase: ${fmt(positionsWithout(written))} trabajos sin caché y ${fmt(positionsWith(written))} con caché.`, `The same sentence: ${fmt(positionsWithout(written))} jobs without the cache and ${fmt(positionsWith(written))} with it.`)
    : say(`Para «${last}», una mesa repite ${written - 1} y hace 1 nuevo. La otra solo hace el nuevo.`, `For “${last}”, one desk repeats ${written - 1} and does 1 new job. The other only does the new one.`);
  $('write-next').disabled = over; $('write-play').disabled = over; $('write-reset').disabled = !written;
  $('write-play').textContent = playLabel(writeTimer);
  $('write-legend').replaceChildren(element('span', '', stair('new'), say('Nuevo', 'New')), element('span', '', stair('redo'), say('Repetido', 'Repeated')), element('span', '', stair('saved'), say('Guardado: no hay que hacerlo', 'Kept: no need to do it')));
  $('write-live').textContent = $('write-status').textContent;
}
function stopWrite() { clearInterval(writeTimer); writeTimer = 0; }
function writeWord() { if (written < COUNT) written += 1; if (written === COUNT) stopWrite(); renderWrite(true); if (written === COUNT) $('write-reset').focus({ preventScroll: true }); }
$('write-next').addEventListener('click', () => { stopWrite(); writeWord(); });
$('write-play').addEventListener('click', () => {
  if (writeTimer) { stopWrite(); return renderWrite(); }
  writeTimer = setInterval(writeWord, 1300); writeWord();
});
$('write-reset').addEventListener('click', () => { stopWrite(); written = 0; renderWrite(); $('write-next').focus({ preventScroll: true }); });

// ---------- 2 · Read all at once, write one by one ----------
const question = () => say('¿Qué puedo cenar hoy si solo tengo arroz, dos huevos y un tomate?', 'What can I cook tonight with only rice, two eggs and one tomato?').split(' ');
const answer = () => say('Arroz con huevo frito y tomate. Tardas unos veinte minutos.', 'Rice with fried egg and tomato. It takes about twenty minutes.').split(' ');
let stage = 0, said = 0, phaseTimer = 0; // 0 sent · 1 read and being answered · 2 read again from the cache
const answered = () => said >= answer().length;
function priceStack(price, label, shown, animate) {
  const coins = !shown ? [] : price < 1 ? [element('i', 'coin sliver')] : Array.from({ length: price }, () => element('i', 'coin'));
  coins.forEach((coin, i) => { if (animate) { coin.classList.add('landing'); coin.style.setProperty('--i', coins.length - i); } });
  return element('div', 'price-stack', raw('strong', '', shown ? money(price, price < 1 ? 2 : 0) : '?'), ...coins, element('span', '', label));
}
function renderPhase(moved = '') {
  const reply = answer(); said = stage === 2 ? reply.length : Math.min(said, reply.length); // each language has its own length
  const over = answered();
  $('read-words').replaceChildren(...question().map(word => card(word, (stage === 2 ? 'saved' : stage ? 'new' : '') + (moved === 'read' ? ' landing' : ''))));
  $('answer-words').replaceChildren(...reply.map((word, i) => card(word, i >= said ? 'slot' : 'new' + (moved === 'word' && i === said - 1 ? ' landing' : ''))));
  $('read-label').replaceChildren(element('strong', '', say('Leer', 'Read')), stage === 2 ? say('ya estaba guardado ✓', 'already kept ✓') : stage ? say('todo a la vez: 1 paso', 'all at once: 1 step') : say('la pregunta', 'the question'));
  $('answer-label').replaceChildren(element('strong', '', say('Escribir', 'Write')), said ? say(`de una en una: ${said} ${said === 1 ? 'paso' : 'pasos'}`, `one by one: ${said} ${said === 1 ? 'step' : 'steps'}`) : say('la respuesta', 'the answer'));
  $('price-stacks').replaceChildren(
    priceStack(PRICES.input, say('Leer', 'Read'), stage > 0, moved === 'read' && stage === 1),
    priceStack(PRICES.output, say('Escribir', 'Write'), said > 0, moved === 'word' && said === 1),
    priceStack(PRICES.cacheRead, say('Leer lo guardado', 'Read what was kept'), stage === 2, moved === 'read'));
  $('phase-next').textContent = !stage ? say('Leer la pregunta', 'Read the question') : stage === 2 ? say('Empezar de nuevo', 'Start again') : over ? say('Leer otra vez la misma pregunta', 'Read the same question again') : say('Escribir una palabra', 'Write a word');
  $('phase-play').textContent = playLabel(phaseTimer); $('phase-play').disabled = stage !== 1 || over;
  handFocus('phase-next');
  $('phase-status').textContent = !stage ? say('La pregunta ya está en la mesa. Falta leerla.', 'The question is on the desk. It has not been read yet.')
    : stage === 2 ? say('Leer algo que ya está en la caché cuesta diez veces menos que leerlo por primera vez.', 'Reading something already in the cache costs ten times less than reading it for the first time.')
    : !said ? say(`Las ${question().length} palabras, en un solo paso.`, `All ${question().length} words in a single step.`)
    : over ? say(`${said} palabras, ${said} pasos. Y cada token escrito cuesta cinco veces más que uno leído.`, `${said} words, ${said} steps. And each token written costs five times more than one read.`)
    : say('La siguiente palabra no puede empezar hasta que esta termine.', 'The next word cannot start until this one is finished.');
  if (!phaseTimer) $('phase-live').textContent = $('phase-status').textContent;
}
function stopPhase() { clearInterval(phaseTimer); phaseTimer = 0; }
function sayWord() { said += 1; if (answered()) stopPhase(); renderPhase('word'); }
$('phase-next').addEventListener('click', () => {
  stopPhase();
  if (!stage) stage = 1; else if (stage === 2) { stage = 0; said = 0; return renderPhase(); } else if (answered()) stage = 2; else return sayWord();
  renderPhase('read');
});
$('phase-play').addEventListener('click', () => {
  if (phaseTimer) { stopPhase(); return renderPhase(); }
  phaseTimer = setInterval(sayWord, 700); sayWord();
});

// ---------- 3 · Change one sheet ----------
const CLOCK = { name: 'Hora', tokens: 20 };
const NAMES = { Hora: () => say('Hora', 'Time'), Herramientas: () => say('Herramientas', 'Tools'), Instrucciones: () => say('Instrucciones', 'Instructions'), Documento: () => say('Documento', 'Document'), Historial: () => say('Historial', 'History'), 'Pregunta nueva': () => say('Pregunta', 'Question') };
const TABS = { Hora: '#2b332e', Herramientas: '#4f7ca8', Instrucciones: '#4f7ca8', Documento: '#8371ad', Historial: '#8371ad', 'Pregunta nueva': '#e0a92e' };
const LAST = BLOCKS.length - 1;
const REQUESTS = [
  { blocks: BLOCKS, changed: 0, tab: () => say('1 · La primera vez', '1 · The first time'), next: () => say('Enviar otra pregunta →', 'Send another question →'),
    text: () => say('No hay nada guardado: se lee todo y se guarda. Guardar cuesta un 25 % más, así que sale algo más cara.', 'Nothing is kept yet: everything is read and stored. Storing costs 25% more, so this one is a little dearer.') },
  { blocks: BLOCKS, changed: LAST, tab: () => say('2 · Otra pregunta', '2 · Another question'), next: () => say('Poner la hora al principio →', 'Put the time at the start →'),
    text: () => say('El principio es idéntico y se reutiliza. Solo se procesa la pregunta nueva.', 'The start is identical, so it is reused. Only the new question is processed.') },
  { blocks: [CLOCK, ...BLOCKS], changed: 0, tab: () => say('3 · La hora, al principio', '3 · The time first'), next: () => say('Pasar la hora al final →', 'Move the time to the end →'),
    text: () => say('Solo ha cambiado un minuto, pero iba delante. Nada de lo guardado sirve.', 'Only one minute has changed, but it came first. Nothing that was kept can be used.') },
  { blocks: [...BLOCKS.slice(0, LAST), CLOCK, BLOCKS[LAST]], changed: LAST, tab: () => say('4 · La hora, al final', '4 · The time last'), next: () => say('Volver a la primera ↺', 'Back to the first ↺'),
    text: () => say('Las mismas hojas en otro orden. Lo que no cambia va delante y se aprovecha casi todo.', 'The same sheets in another order. What does not change goes first, and almost everything is reused.') },
];
let request = 0, changed = 0;
const promptTabs = REQUESTS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => openRequest(i));
  return button;
});
$('prompt-tabs').append(...promptTabs);
function openRequest(i) {
  const clock = document.querySelector('button.request-sheet[data-name=Hora]')?.getBoundingClientRect();
  // What the first request computed goes up into the cache before the next one uses it.
  const stored = request === 0 && i > 0 ? new Map([...document.querySelectorAll('button.request-sheet')].map(sheet => [sheet.dataset.name, sheet.getBoundingClientRect()])) : new Map();
  request = i; changed = REQUESTS[i].changed; renderPrompt(true);
  for (const column of document.querySelectorAll('.prompt-col:not(.labels)')) {
    const from = stored.get(column.lastChild.dataset.name);
    if (from) travel(column.firstChild, from, { duration: 600 });
  }
  const moved = document.querySelector('button.request-sheet[data-name=Hora]');
  if (clock && moved) travel(moved, clock);
}
function renderPrompt(animate = false) {
  const { blocks, text, next, changed: preset } = REQUESTS[request], first = request === 0, cost = promptCost(blocks, changed);
  promptTabs.forEach((button, i) => { button.textContent = REQUESTS[i].tab(); button.setAttribute('aria-pressed', String(i === request)); });
  const clockAt = blocks.indexOf(CLOCK), focused = document.activeElement?.closest?.('button.request-sheet')?.dataset.name;
  const size = block => element('small', '', say(`${fmt(block.tokens)} tokens`, `${fmt(block.tokens)} tokens`));
  const columns = blocks.map((block, i) => {
    const hit = i < changed, state = first ? 'first' : hit ? 'hit' : 'miss', name = NAMES[block.name]();
    const saved = first ? element('div', 'request-sheet absent') : element('div', 'request-sheet ' + (hit ? 'hit' : 'useless'), block === CLOCK ? '10:42' : name);
    const mark = element('span', 'prompt-mark ' + state, first ? '↑' : hit ? '✓' : '✗');
    const button = element('button', 'request-sheet ' + state, block === CLOCK ? element('strong', '', changed <= clockAt ? '10:43' : '10:42') : name, !first && i === changed ? element('em', '', say('cambia', 'changes')) : size(block));
    saved.setAttribute('aria-hidden', 'true'); mark.setAttribute('aria-hidden', 'true');
    button.type = 'button'; button.dataset.name = block.name; button.disabled = first; button.setAttribute('aria-pressed', String(!first && i === changed));
    button.setAttribute('aria-label', `${name}: ${first ? say('se lee y se guarda', 'read and stored') : hit ? say('se reutiliza', 'reused') : i === changed ? say('cambia', 'changes') : say('se rehace', 'done again')}`);
    button.addEventListener('click', () => { changed = i; renderPrompt(true); });
    const column = element('div', 'prompt-col', saved, mark, button);
    column.style.setProperty('--i', Math.max(0, i - changed)); column.style.setProperty('--tab', TABS[block.name]);
    return column;
  });
  $('prompt-cols').classList.toggle('moving', animate);
  $('prompt-cols').replaceChildren(element('div', 'prompt-col labels', element('span', '', say('En la caché', 'In the cache')), element('i'), element('span', '', say('Esta petición', 'This request'))), ...columns);
  if (focused) columns.map(column => column.lastChild).find(button => button.dataset.name === focused)?.focus({ preventScroll: true });
  // Rounded down, so that a new question never reads as «everything reused».
  const share = Math.floor(cost.read / cost.total * 100);
  $('reuse-fill').style.width = share + '%'; $('reuse-value').textContent = say(share + ' %', share + '%');
  $('prompt-cost').textContent = cents(cost.cached);
  $('prompt-plain').textContent = say(`esta petición · sin caché, ${cents(cost.plain)}`, `this request · without cache, ${cents(cost.plain)}`);
  $('prompt-next').textContent = next();
  $('prompt-hint').textContent = first ? '' : say('O pulsa la hoja que quieras cambiar.', 'Or press the sheet you want to change.');
  const custom = changed !== preset, name = NAMES[blocks[changed].name]();
  $('prompt-status').textContent = !custom ? text()
    : changed === 0 ? say(`Cambia «${name}», que va la primera: se rehace todo.`, `“${name}” changes, and it comes first: everything is done again.`)
    : changed === blocks.length - 1 ? say(`Solo cambia «${name}», que va al final: se reutiliza todo lo demás.`, `Only “${name}” changes, and it comes last: all the rest is reused.`)
    : say(`Cambia «${name}»: se rehace esa hoja y todo lo que va detrás, aunque sea igual.`, `“${name}” changes: that sheet and everything after it is done again, even if it is the same.`);
  $('prompt-live').textContent = [$('prompt-status').textContent, say('Reutilizado:', 'Reused:') + ' ' + $('reuse-value').textContent, $('prompt-cost').textContent].join('\n');
}
$('prompt-next').addEventListener('click', () => openRequest((request + 1) % REQUESTS.length));

// ---------- 4 · An agent, round after round ----------
const AGENT = { turns: 50, system: 20_000, perTurn: 3_000, output: 500 }, PAPER = 1_000;
const agentCost = agentBill(AGENT);
const agentDesk = new PaperDesk($('agent-desk'), { columns: 19, rows: 9 });
let turn = 1, agentTimer = 0;
const strips = { without: [], with: [] };
for (const [id, costs] of [['without', agentCost.without], ['with', agentCost.withCache]]) {
  for (let t = 1; t <= AGENT.turns; t++) {
    const piece = element('i'); piece.style.width = (costs[t] - costs[t - 1]) / agentCost.without[AGENT.turns] * 100 + '%';
    strips[id].push(piece); $('strip-' + id).append(piece);
  }
}
function renderAgent(animate = false) {
  const sent = AGENT.system + turn * AGENT.perTurn, fresh = turn === 1 ? sent : AGENT.perTurn, over = turn === AGENT.turns;
  const kinds = Array.from({ length: sent / PAPER }, (_, i) => i < (sent - fresh) / PAPER ? 'saved' : 'new');
  agentDesk.show(kinds, { animate });
  agentDesk.sheets.forEach((sheet, i) => { sheet.classList.toggle('saved', kinds[i] === 'saved'); sheet.classList.toggle('new', kinds[i] === 'new'); });
  $('agent-count').textContent = say(`Vuelta ${turn} de ${AGENT.turns}`, `Round ${turn} of ${AGENT.turns}`);
  $('agent-turn').value = String(turn); $('agent-turn').setAttribute('aria-valuetext', $('agent-count').textContent);
  const words = turn === 1 ? say(`Mando ${fmt(sent)} tokens. Todo es nuevo.`, `I send ${fmt(sent)} tokens. Everything is new.`) : say(`Mando ${fmt(sent)} tokens. Solo ${fmt(fresh)} son nuevos.`, `I send ${fmt(sent)} tokens. Only ${fmt(fresh)} are new.`);
  $('agent-seat').replaceChildren(robot(), element('div', 'paper-speech', words));
  $('agent-desk').setAttribute('aria-label', words);
  $('agent-legend').replaceChildren(element('span', '', element('i', 'paper-sheet saved'), say('Repetido: ya está en la caché', 'Repeated: already in the cache')), element('span', '', element('i', 'paper-sheet new'), say('Nuevo en esta vuelta', 'New in this round')));
  for (const pieces of Object.values(strips)) pieces.forEach((piece, i) => { piece.hidden = i >= turn; });
  $('ticket-without').textContent = money(agentCost.without[turn]); $('ticket-with').textContent = money(agentCost.withCache[turn]);
  const ratio = agentCost.without[turn] / agentCost.withCache[turn];
  $('agent-status').textContent = turn === 1 ? say('En la primera vuelta, la caché sale algo más cara: hay que guardarlo todo.', 'In the first round the cache costs a little more: everything has to be stored.')
    : say(`La factura acumulada con caché es ${fmt(ratio, 1)} veces menor.`, `The running bill is ${fmt(ratio, 1)} times smaller with the cache.`);
  $('agent-next').disabled = over; $('agent-play').disabled = over; $('agent-reset').disabled = turn === 1;
  if (over) handFocus('agent-reset');
  $('agent-play').textContent = playLabel(agentTimer);
  // Playing changes the figures several times a second, so they are read out only when it stops.
  if (!agentTimer) $('agent-live').textContent = [$('agent-count').textContent, words, $('agent-status').textContent].join('\n');
}
function stopAgent() { clearInterval(agentTimer); agentTimer = 0; }
function agentRound() { turn = Math.min(AGENT.turns, turn + 1); if (turn === AGENT.turns) stopAgent(); renderAgent(true); }
$('agent-next').addEventListener('click', () => { stopAgent(); agentRound(); });
$('agent-play').addEventListener('click', () => {
  if (agentTimer) { stopAgent(); return renderAgent(); }
  agentTimer = setInterval(agentRound, 320); agentRound();
});
$('agent-reset').addEventListener('click', () => { stopAgent(); turn = 1; renderAgent(); $('agent-next').focus({ preventScroll: true }); });
$('agent-turn').addEventListener('input', event => { stopAgent(); turn = Number(event.target.value); renderAgent(); });

// ---------- To know more · keys and values, layer by layer ----------
const LAYERS = 4, START = 3;
let shown = START, fresh = -1, cached = true, without = positionsWithout(START), withCache = START;
// A grid of K and V per layer (rows) and token (columns). `fresh` is the column computed in this
// step (-1: all of them, as in the prompt); earlier columns are read from the cache or computed again.
function kvGrid() {
  const labels = element('div', 'kv-col kv-labels', element('span', 'kv-word', ' '), ...Array.from({ length: LAYERS }, (_, l) => element('span', 'kv-layer', say('capa ', 'layer ') + (LAYERS - l))));
  const columns = words().map((word, i) => {
    const state = i >= shown ? 'empty' : fresh < 0 || i === fresh ? 'now' : cached ? 'cached' : 'redo';
    const label = raw('span', 'kv-word' + (i === fresh ? ' fresh' : '') + (i >= shown ? ' ghost' : ''), word);
    const cells = Array.from({ length: LAYERS }, () => element('span', 'kv-cell', element('span', 'kv-key ' + state, 'K'), element('span', 'kv-key value ' + state, 'V')));
    return element('div', 'kv-col', label, ...cells);
  });
  return [labels, ...columns];
}
function renderLab() {
  $('kv-grid').replaceChildren(...kvGrid());
  $('kv-without').textContent = fmt(without); $('kv-with').textContent = fmt(withCache);
  $('kv-next').disabled = shown >= COUNT;
  for (const choice of $('kv-mode').children) choice.setAttribute('aria-pressed', String((choice.dataset.mode === 'cache') === cached));
}
$('kv-next').addEventListener('click', () => { if (shown >= COUNT) return; fresh = shown; shown++; without += shown; withCache++; renderLab(); });
$('kv-reset').addEventListener('click', () => { shown = START; fresh = -1; without = positionsWithout(START); withCache = START; renderLab(); });
$('kv-mode').addEventListener('click', event => { const choice = event.target.closest('[data-mode]'); if (choice) { cached = choice.dataset.mode === 'cache'; renderLab(); } });

// ---------- To know more · your own agent and the prices ----------
const billInputs = { turns: 'bill-turns', system: 'bill-system', perTurn: 'bill-turn', output: 'bill-output' };
function renderBill() {
  const settings = Object.fromEntries(Object.entries(billInputs).map(([key, id]) => [key, Number($(id).value)]));
  for (const id of Object.values(billInputs)) $(id + '-value').textContent = fmt(Number($(id).value));
  const bill = agentBill(settings), last = settings.turns;
  $('bill-without').textContent = money(bill.without[last]);
  $('bill-with').textContent = money(bill.withCache[last]);
  $('bill-ratio').textContent = fmt(bill.without[last] / bill.withCache[last], 1) + '×';
  drawChart($('bill-chart'), [
    { values: bill.without, color: css('--accent'), xLabel: 'Vueltas →' },
    { values: bill.withCache, color: css('--green') },
  ]);
}
for (const id of Object.values(billInputs)) $(id).addEventListener('input', renderBill);
function renderPrices() {
  $('price-list').replaceChildren(element('li', '', element('strong', '', say('Claude Sonnet 5.5, por millón de tokens:', 'Claude Sonnet 5.5, per million tokens:')), ' ',
    say(`leer, ${money(PRICES.input, 0)}; escribir, ${money(PRICES.output, 0)}; guardar en la caché durante 5 minutos, ${money(PRICES.cacheWrite)}; leer de la caché, ${money(PRICES.cacheRead)}.`, `reading, ${money(PRICES.input, 0)}; writing, ${money(PRICES.output, 0)}; storing in the cache for 5 minutes, ${money(PRICES.cacheWrite)}; reading from the cache, ${money(PRICES.cacheRead)}.`)));
}

function renderAll() { renderWrite(); renderPhase(); renderPrompt(); renderAgent(); renderLab(); renderBill(); renderPrices(); }
document.addEventListener('languagechange', renderAll);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderBill);
renderAll();
