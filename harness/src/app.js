import { $, element } from '../../tokens/src/ui.js';
import { PaperDesk, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Every example on this page is an illustration: invented receipts, hand-written answers and hypothetical figures.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
// Always group thousands (Spanish leaves «1000» ungrouped by default).
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const euros = value => say(`${fmt(value, 2)} €`, `€${fmt(value, 2)}`);
const speech = text => element('div', 'paper-speech', text);
const note = (className, title, text) => element('div', 'paper-note ' + className, element('b', '', title), element('p', '', text));
const makeButton = (className, onClick) => { const button = element('button', className); button.type = 'button'; button.addEventListener('click', onClick); return button; };

// ---------- The example: an invented trip, an invented folder of receipts ----------
const TOTALS = [['food', 18, 745.70], ['transport', 13, 1156.98], ['lodging', 1, 1243.20], ['leisure', 8, 470.48]];
const TOTAL = TOTALS.reduce((sum, [, , value]) => sum + value, 0);
const RECEIPTS = TOTALS.reduce((sum, [, count]) => sum + count, 0);
const CATEGORY = {
  food: () => say('Comida', 'Food'), transport: () => say('Transporte', 'Transport'),
  lodging: () => say('Alojamiento', 'Lodging'), leisure: () => say('Ocio', 'Leisure'),
};
const fileName = () => say('gastos.md', 'expenses.md');
const folderName = () => say('recibos', 'receipts');
// One of the 40 receipts, in German as it came. It is an image of a paper receipt: it stays as written.
const SAMPLE = `Taxi Bonn
Recibo nº 1407
23.08.2026

Fahrpreis               42,60
Trinkgeld                4,40

SUMME EUR               47,00
  davon MwSt 19%         7,50
  Netto                 39,50
Vielen Dank für Ihren Einkauf!`;

// ---------- Drawings ----------
function folder(state, label) { // 'closed', 'open' or 'locked'
  const open = state === 'open', drawing = element('div', 'folder-art');
  drawing.setAttribute('aria-hidden', 'true');
  drawing.innerHTML = `<svg viewBox="0 0 200 150"><path d="M14 30q0-12 12-12h50l16 18h82q12 0 12 12v82q0 12-12 12H26q-12 0-12-12z" fill="#c08a2f"/>
    ${open ? '<g fill="#fffdf6" stroke="#d5c9b1" stroke-width="2"><path d="m34 14 62-8 10 80-62 8z"/><path d="m92 4 66 7-9 84-66-7z"/></g><g stroke="#a9a594" stroke-width="5" stroke-linecap="round"><path d="m48 32 36-5M50 46l30-4M106 26l38 4M104 41l30 3"/></g>' : ''}
    <path d="${open ? 'M4 66h192l-16 66q-2 10-12 10H30q-10 0-12-10z' : 'M14 50h172v80q0 12-12 12H26q-12 0-12-12z'}" fill="#e3ae4b"/>
    ${state === 'locked' ? '<g transform="translate(100 94)"><path d="M-15-6v-14a15 15 0 0 1 30 0v14" fill="none" stroke="#2b332e" stroke-width="7"/><rect x="-25" y="-8" width="50" height="40" rx="8" fill="#a83c2b"/><circle cy="10" r="6" fill="#fff"/></g>' : ''}</svg>`;
  return element('div', 'folder ' + state, drawing, element('strong', '', folderName()), element('span', '', label));
}
function ledger({ title = fileName(), extra = [] } = {}) {
  const row = (name, value, className = '') => element('div', 'ledger-row ' + className, element('span', '', name), element('span', '', value));
  return element('div', 'paper-note result ledger', element('b', '', title), ...TOTALS.map(([key, , value]) => row(CATEGORY[key](), euros(value), key)), row(say('Total', 'Total'), euros(TOTAL), 'total'), ...extra);
}

// ---------- 1 · The model asks, the harness acts ----------
let ask = 0; // 0 task · 1 request written · 2 harness acts · 3 result returned
function renderAsk({ move = false } = {}) {
  const model = $('ask-model'), middle = $('ask-middle'), side = $('ask-folder');
  const request = note('request', say('PETICIÓN DEL MODELO', 'THE MODEL’S REQUEST'), say('Abrir la carpeta «recibos»', 'Open the “receipts” folder'));
  const result = note('result', say('RESULTADO', 'RESULT'), say('40 recibos: del recibo‑01 al recibo‑40', '40 receipts: from receipt‑01 to receipt‑40'));
  const task = note('', say('TU ENCARGO', 'YOUR TASK'), say('¿Qué recibos hay en la carpeta?', 'Which receipts are in the folder?'));
  model.replaceChildren(robot(), element('strong', 'place-name', say('El modelo', 'The model')), ask === 3 ? result : task);
  const check = text => element('li', '', element('span', 'mark', '✓'), text);
  middle.className = 'ask-place ' + (ask < 2 ? 'gap' : 'machine');
  middle.replaceChildren(...(ask === 0 ? [element('p', 'gap-hint', say('Aquí falta alguien que haga las cosas.', 'Someone who does things is missing here.'))]
    : ask === 1 ? [request, element('p', 'gap-hint', say('Nadie la recoge.', 'Nobody picks it up.'))]
    : [element('strong', 'place-name', say('El arnés', 'The harness')), request, element('ul', 'machine-steps', check(say('Lee la petición', 'Reads the request')), check(say('Comprueba el permiso', 'Checks permission')), check(say('Abre la carpeta', 'Opens the folder')))]));
  side.replaceChildren(folder(ask < 2 ? 'closed' : 'open', ask < 2 ? say('cerrada', 'closed') : say('abierta', 'open')));
  if (move && ask === 1) travel(request, model.querySelector('.paper-robot').getBoundingClientRect());
  if (move && ask === 3) travel(result, side.getBoundingClientRect(), { duration: 1000 });
  $('ask-status').textContent = [
    say('Le encargas algo que está fuera de su alcance.', 'You ask for something out of its reach.'),
    say('Ha escrito una petición. Es solo texto: la carpeta sigue cerrada.', 'It has written a request. It is only text: the folder is still closed.'),
    say('El arnés recoge la petición, comprueba el permiso y abre la carpeta.', 'The harness picks up the request, checks permission and opens the folder.'),
    say('El resultado vuelve como texto. Ahora el modelo sabe qué hay y puede seguir.', 'The result comes back as text. Now the model knows what is there and can carry on.'),
  ][ask];
  $('ask-next').textContent = [say('Que el modelo lo pida →', 'Let the model ask →'), say('Poner el arnés →', 'Add the harness →'), say('Devolver el resultado →', 'Return the result →'), say('Hecho ✓', 'Done ✓')][ask];
  $('ask-next').disabled = ask === 3; $('ask-reset').disabled = ask === 0;
  $('ask-live').textContent = $('ask-status').textContent;
}
$('ask-next').addEventListener('click', () => { ask = Math.min(3, ask + 1); renderAsk({ move: true }); if (ask === 3) $('ask-reset').focus(); });
$('ask-reset').addEventListener('click', () => { ask = 0; renderAsk(); $('ask-next').focus(); });

// ---------- 2 · Two programs ----------
// 0 task · 1 look · 2 read · 3 sort · 4 add up · 5 permission · 6 saved · 7 refused
let two = 0;
const pile = ([key, count, value], fresh, withSum) => {
  const stack = element('div', 'receipt-stack'); stack.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) { const slip = element('i', 'slip ' + key + (fresh ? ' landing' : '')); slip.style.animationDelay = i * 35 + 'ms'; stack.append(slip); }
  return element('div', 'pile', stack, element('strong', '', String(count)), element('span', '', CATEGORY[key]()), ...(withSum ? [element('span', 'pile-sum', euros(value))] : []));
};
function agentDesk(fresh) {
  if (two === 0) return [folder('closed', say('40 recibos', '40 receipts'))];
  if (two === 1) return [folder('open', say('40 recibos', '40 receipts'))];
  if (two === 2) return [];
  if (two === 3 || two === 4) return [element('div', 'piles', ...TOTALS.map(item => pile(item, fresh && two === 3, two === 4))), ...(two === 4 ? [element('p', 'sum-strip', say('Total', 'Total') + ' ', element('strong', '', euros(TOTAL)))] : [])];
  const stamp = two === 6 ? say('✓ Guardado', '✓ Saved') : two === 7 ? say('✗ Sin guardar', '✗ Not saved') : say('Sin guardar todavía', 'Not saved yet');
  const table = element('div', 'saved' + (two === 6 ? ' yes' : two === 7 ? ' no' : ''), ledger(), element('span', 'stamp', stamp));
  if (two !== 5) return [table, folder('open', two === 6 ? say(`con ${fileName()}`, `with ${fileName()}`) : say(`sin ${fileName()}`, `without ${fileName()}`))];
  const yes = makeButton('button primary', () => { two = 6; renderTwo({ move: true }); $('two-reset').focus({ preventScroll: true }); });
  const no = makeButton('button outline', () => { two = 7; renderTwo(); $('two-next').focus({ preventScroll: true }); });
  yes.textContent = say('Permitir', 'Allow'); no.textContent = say('No permitir', 'Do not allow');
  const question = element('div', 'paper-note permit', element('b', '', say('EL ARNÉS PREGUNTA', 'THE HARNESS ASKS')), element('p', '', say(`¿Puede crear ${fileName()}?`, `May it create ${fileName()}?`)), element('div', 'permit-buttons', yes, no));
  question.tabIndex = -1; question.setAttribute('role', 'group'); question.setAttribute('aria-label', say('Permiso para guardar', 'Permission to save'));
  return [table, question];
}
function renderTwo({ move = false } = {}) {
  const seat = (name, words) => [robot(), element('div', 'seat-side', element('strong', 'seat-title', name), ...(words ? [speech(words)] : []))];
  $('chat-seat').replaceChildren(...seat(say('Un chat', 'A chat'), two === 0 ? '' : say('No puedo abrir tu carpeta. ¿Me pegas aquí los 40 recibos?', 'I cannot open your folder. Can you paste the 40 receipts here?')));
  $('agent-seat').replaceChildren(...seat(say('Un agente', 'An agent'), [
    '', say('En la carpeta hay 40 recibos.', 'There are 40 receipts in the folder.'),
    say('Los leo uno a uno: español, alemán e inglés.', 'I read them one by one: Spanish, German and English.'),
    say('Clasificados en cuatro montones.', 'Sorted into four piles.'),
    say('Un pequeño programa ha hecho las sumas.', 'A small program has done the sums.'),
    say('La tabla está lista. Quiero guardarla.', 'The table is ready. I want to save it.'),
    say('Hecho. Dos recibos son dudosos: la gasolinera con bocadillo y el minibar del hotel.', 'Done. Two receipts are doubtful: the petrol station with a sandwich and the hotel minibar.'),
    say('De acuerdo, no la guardo. Te la dejo aquí.', 'All right, I will not save it. Here it is.'),
  ][two]));
  $('chat-desk').replaceChildren(folder(two === 0 ? 'closed' : 'locked', two === 0 ? say('40 recibos', '40 receipts') : say('sin acceso', 'no access')),
    ...(two === 0 ? [] : [note('', say('TE TOCA A TI', 'YOUR TURN'), two === 6 ? say('Sin tabla. Abrir, copiar y pegar 40 recibos.', 'No table. Open, copy and paste 40 receipts.') : say('Abrir, copiar y pegar 40 recibos.', 'Open, copy and paste 40 receipts.'))]));
  const old = $('agent-desk').querySelector('.ledger')?.getBoundingClientRect();
  $('agent-desk').replaceChildren(...agentDesk(move));
  $('agent-desk').dataset.step = String(two);
  if (two === 2) new PaperDesk($('agent-desk'), { columns: 10, rows: 4 }).show(Array(RECEIPTS).fill('base'), { animate: move });
  if (move && two === 6 && old) travel($('agent-desk').querySelector('.stamp'), $('agent-seat').getBoundingClientRect());
  $('two-status').textContent = [
    say('Mismo modelo y mismo encargo. Cambia el programa.', 'Same model and same task. The program is different.'),
    say('El chat no ve la carpeta. El arnés del agente se la abre.', 'The chat cannot see the folder. The agent’s harness opens it.'),
    say('El chat espera. Al agente le llega el texto de cada recibo.', 'The chat waits. The agent gets the text of every receipt.'),
    say('Clasificar es leer y decidir: eso lo hace el modelo.', 'Sorting means reading and deciding: the model does that.'),
    say('La suma la pide el modelo y la ejecuta el arnés.', 'The model asks for the sum and the harness runs it.'),
    say('Guardar cambia tu ordenador. Decide tú.', 'Saving changes your computer. You decide.'),
    say('Uno te ha dicho qué necesita. El otro ha hecho el trabajo.', 'One told you what it needs. The other did the work.'),
    say('Sin permiso, el arnés no escribe nada, aunque el modelo lo pida.', 'Without permission, the harness writes nothing, even if the model asks.'),
  ][two];
  $('two-next').textContent = [say('Mirar la carpeta →', 'Look in the folder →'), say('Leer los recibos →', 'Read the receipts →'), say('Clasificarlos →', 'Sort them →'), say('Sumar →', 'Add up →'), say('Guardar la tabla →', 'Save the table →'), say('Responde al arnés', 'Answer the harness'), say('Hecho ✓', 'Done ✓'), say('Volver a la pregunta', 'Back to the question')][two];
  $('two-next').disabled = two === 5 || two === 6; $('two-reset').disabled = two === 0;
  $('two-live').textContent = [$('two-status').textContent, $('agent-seat').textContent].join('\n');
}
$('two-next').addEventListener('click', () => {
  two = two === 7 ? 5 : Math.min(5, two + 1);
  renderTwo({ move: true });
  // The question takes the focus, not its «Allow» button: a hurried Enter must not grant permission.
  if (two === 5) { const question = document.querySelector('.permit'); question.focus({ preventScroll: true }); question.scrollIntoView({ block: 'nearest' }); }
});
$('two-reset').addEventListener('click', () => { two = 0; renderTwo(); $('two-next').focus(); });

// ---------- 3 · Build it, part by part ----------
const PIECES = [
  { key: 'rules', icon: '<path d="M14 6h36v52H14z" fill="#fff3c9"/><path d="M22 20h20M22 31h20M22 42h12"/>', name: () => say('Instrucciones', 'Instructions'), about: () => say('«Señala los recibos dudosos»', '“Flag doubtful receipts”') },
  { key: 'tools', icon: '<circle cx="25" cy="25" r="16" fill="#dcebf3"/><path d="m37 37 18 18"/>', name: () => say('Herramientas', 'Tools'), about: () => say('Leer y escribir archivos', 'Read and write files') },
  { key: 'permits', icon: '<path d="M20 28V18a12 12 0 0 1 24 0v10"/><rect x="12" y="28" width="40" height="28" rx="6" fill="#e9b44c"/><path d="M32 38v8"/>', name: () => say('Permisos', 'Permissions'), about: () => say('Preguntar antes de guardar', 'Ask before saving') },
  { key: 'check', icon: '<rect x="12" y="6" width="40" height="52" rx="6" fill="#dfe9da"/><path d="m22 34 8 9 14-20"/>', name: () => say('Comprobación', 'Checking'), about: () => say('Un programa repasa las cuentas', 'A program goes over the sums') },
];
const on = new Set();
let lastPiece = '';
const pieceButtons = PIECES.map(piece => makeButton('piece', () => togglePiece(piece.key)));
const buildRobot = element('div', 'build-robot');
$('build-frame').append(...pieceButtons.slice(0, 2), buildRobot, ...pieceButtons.slice(2));
function togglePiece(key) { if (on.has(key)) on.delete(key); else on.add(key); lastPiece = key; renderBuild(); }
function buildStatus() {
  const works = on.has('tools');
  if (!lastPiece) return say('Sin piezas, es un chat que solo contesta.', 'With no parts, it is a chat that only answers.');
  if (!on.has(lastPiece)) return {
    rules: () => say('Sin instrucciones, puede que no te avise de los dudosos.', 'Without instructions, it may not tell you about the doubtful ones.'),
    tools: () => say('Sin herramientas, vuelve a ser un chat: solo contesta.', 'Without tools, it is a chat again: it only answers.'),
    permits: () => works ? say('Sin esta regla, guarda sin preguntarte.', 'Without this rule, it saves without asking you.') : say('Sin herramientas, tampoco había nada que permitir.', 'Without tools, there was nothing to allow anyway.'),
    check: () => works ? say('Suma sin repasar. Puede acertar, pero nadie lo ha comprobado.', 'It adds up without checking. It may be right, but nobody has checked.') : say('Sin recibos, tampoco había nada que comprobar.', 'Without receipts, there was nothing to check anyway.'),
  }[lastPiece]();
  if (lastPiece === 'rules' && !works) return say('Ya sabe cómo lo quieres, pero sigue sin poder abrir la carpeta.', 'It knows how you want it, but it still cannot open the folder.');
  if (!works) return say('Esta pieza aún no tiene trabajo: falta poder abrir la carpeta.', 'This part has no work yet: it still cannot open the folder.');
  return {
    rules: () => say('Sigue tus reglas y señala los recibos dudosos.', 'It follows your rules and flags the doubtful receipts.'),
    tools: () => say('Ahora puede: abre la carpeta, lee los 40 y escribe la tabla.', 'Now it can: it opens the folder, reads all 40 and writes the table.'),
    permits: () => say('El arnés pregunta antes de guardar. No depende de que el modelo se acuerde.', 'The harness asks before saving. It does not depend on the model remembering.'),
    check: () => say('Un programa repite la suma y mira que estén los 40, sin repetir.', 'A program repeats the sum and checks that all 40 are there, with no repeats.'),
  }[lastPiece]();
}
function renderBuild() {
  const works = on.has('tools'), full = on.size === PIECES.length;
  PIECES.forEach((piece, i) => {
    const used = on.has(piece.key), icon = element('span', 'piece-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = `<svg viewBox="0 0 64 64" fill="none" stroke="#2b332e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${piece.icon}</svg>`;
    pieceButtons[i].replaceChildren(icon, element('strong', '', piece.name()), element('span', '', piece.about()), element('em', '', used ? say('puesta', 'added') : say('+ añadir', '+ add')));
    pieceButtons[i].setAttribute('aria-pressed', String(used));
  });
  buildRobot.classList.toggle('looping', works);
  buildRobot.replaceChildren(robot(), element('strong', '', say('El mismo modelo', 'The same model')));
  const row = (key, ok, yes, no) => element('li', (ok ? 'yes' : 'no') + (key === lastPiece ? ' fresh' : ''), element('span', 'mark', ok ? '✓' : '✗'), ok ? yes : no);
  const list = element('ul', 'outcome',
    row('tools', works, say('Lee los 40 y guarda la tabla', 'Reads all 40 and saves the table'), say('No hay tabla', 'There is no table')),
    row('rules', works && on.has('rules'), say('Señala 2 recibos dudosos', 'Flags 2 doubtful receipts'), say('No señala los dudosos', 'Does not flag doubtful ones')),
    row('permits', works && on.has('permits'), say('Te pregunta antes de guardar', 'Asks you before saving'), works ? say('Guarda sin preguntarte', 'Saves without asking you') : say('Nada que permitir', 'Nothing to allow')),
    row('check', works && on.has('check'), say('Cuentas comprobadas', 'Sums checked'), works ? say('Cuentas sin comprobar', 'Sums not checked') : say('Nada que comprobar', 'Nothing to check')));
  $('build-result').replaceChildren(element('b', '', say('LO QUE TE ENTREGA', 'WHAT YOU GET')),
    works ? ledger() : element('p', 'only-words', say('«No puedo abrir tu carpeta. ¿Me pegas los 40 recibos?»', '“I cannot open your folder. Can you paste the 40 receipts?”')), list);
  $('build-status').textContent = buildStatus();
  const next = PIECES.find(piece => !on.has(piece.key));
  $('build-next').textContent = full ? say('Quitar todas ↺', 'Remove them all ↺') : say(`Añadir ${next.name().toLowerCase()} →`, `Add ${next.name().toLowerCase()} →`);
  $('build-live').textContent = [$('build-status').textContent, ...[...list.children].map(item => item.textContent)].join('\n');
}
$('build-next').addEventListener('click', () => {
  const next = PIECES.find(piece => !on.has(piece.key));
  if (next) return togglePiece(next.key);
  on.clear(); lastPiece = ''; renderBuild();
});

// ---------- 4 · The loop ----------
const ROUNDS = [
  { ask: () => say('Listar la carpeta', 'List the folder'), back: () => say('40 archivos', '40 files') },
  { ask: () => say('Leer los 40 archivos', 'Read the 40 files'), back: () => say('El texto de 40 recibos', 'The text of 40 receipts') },
  { ask: () => say('Ejecutar la suma', 'Run the sum'), back: () => euros(TOTAL) },
  { ask: () => say(`Guardar ${fileName()}`, `Save ${fileName()}`), back: () => say('Guardado, con tu permiso', 'Saved, with your permission') },
];
const LIMITS = [10, 3];
let round = 0, limit = LIMITS[0];
const limitButtons = LIMITS.map(value => makeButton('paper-choice', () => { limit = value; round = 0; renderRound(); }));
$('limit-choices').append(...limitButtons);
function renderRound({ move = false } = {}) {
  const stopped = round > limit, finished = !stopped && round > ROUNDS.length, over = stopped || finished, current = ROUNDS[round - 1];
  limitButtons.forEach((button, i) => { button.textContent = say(`Límite: ${LIMITS[i]} vueltas`, `Limit: ${LIMITS[i]} rounds`); button.setAttribute('aria-pressed', String(LIMITS[i] === limit)); });
  $('round-model').replaceChildren(robot(), element('strong', '', say('El modelo', 'The model')), element('span', '', finished ? say('responde', 'answers') : say('pide', 'asks')));
  const gears = element('div', 'gear-box' + (stopped ? ' stopped' : ''), stopped ? '✋' : '⚙'); gears.setAttribute('aria-hidden', 'true');
  $('round-harness').replaceChildren(gears, element('strong', '', say('El arnés', 'The harness')), element('span', '', stopped ? say('para', 'stops') : say('hace', 'acts')));
  const arrow = text => { const node = element('i', 'lane-arrow', text); node.setAttribute('aria-hidden', 'true'); return node; };
  const lane = (className, ...children) => element('div', 'lane ' + className, ...children);
  const request = current && !over ? note('', say('PIDE', 'ASKS'), current.ask()) : null;
  const answer = finished ? note('result', say('RESPONDE, SIN PEDIR NADA MÁS', 'ANSWERS, ASKING FOR NOTHING ELSE'), say(`La tabla está en ${fileName()}.`, `The table is in ${fileName()}.`)) : null;
  $('round-lanes').replaceChildren(...(stopped ? [lane('', note('halt', say('LÍMITE ALCANZADO', 'LIMIT REACHED'), say(`${limit} vueltas. La tabla se queda sin guardar.`, `${limit} rounds. The table is left unsaved.`)))]
    : finished ? [lane('', answer)]
    : request ? [lane('go', request, arrow('→')), lane('back' + (move ? ' later' : ''), arrow('←'), note('result', say('VUELVE', 'COMES BACK'), current.back()))]
    : [lane('go', element('p', 'gap-hint', say('Aquí irá lo que pide.', 'What it asks for goes here.')), arrow('→')), lane('back', arrow('←'), element('p', 'gap-hint', say('Aquí, lo que vuelve.', 'And here, what comes back.')))]));
  if (move && (request || answer)) travel(request || answer, $('round-model').getBoundingClientRect(), { duration: 600 });
  const done = Math.min(round, limit);
  $('round-count').textContent = round === 0 ? say('Sin empezar', 'Not started') : finished ? say('Terminado', 'Finished') : say(`Vuelta ${done} de ${limit} como mucho`, `Round ${done} of ${limit} at most`);
  $('round-status').textContent = stopped ? say('Lo para el arnés, no el modelo. Un límite evita que siga gastando, pero puede dejar el trabajo a medias.', 'The harness stops it, not the model. A limit keeps it from spending more, but may leave the work half done.')
    : finished ? say('El modelo ha contestado sin pedir nada más: el bucle termina.', 'The model answered without asking for anything else: the loop ends.')
    : round === 0 ? say('Cada vuelta: el modelo pide, el arnés hace y le enseña el resultado.', 'Each round: the model asks, the harness acts and shows it the result.')
    : say('Con lo que ha vuelto, el modelo decide qué pedir ahora.', 'With what came back, the model decides what to ask for next.');
  $('round-next').textContent = over ? say('Fin ✓', 'End ✓') : round === 0 ? say('Dar la primera vuelta →', 'Go round once →') : say('Otra vuelta ↻', 'Another round ↻');
  $('round-next').disabled = over; $('round-reset').disabled = round === 0;
  $('round-live').textContent = [$('round-count').textContent, ...[...$('round-lanes').querySelectorAll('.paper-note')].map(item => [...item.children].map(child => child.textContent).join(': ')), $('round-status').textContent].join('\n');
}
$('round-next').addEventListener('click', () => { round += 1; renderRound({ move: true }); if ($('round-next').disabled) $('round-reset').focus({ preventScroll: true }); });
$('round-reset').addEventListener('click', () => { round = 0; renderRound(); $('round-next').focus({ preventScroll: true }); });

// ---------- To know more ----------
const rows = list => element('ul', '', ...list.map(([name, what]) => element('li', '', element('strong', '', name), ' · ', what)));
const PARTS = [
  { name: () => say('Las instrucciones', 'The instructions'),
    text: () => say('Un texto que el modelo lee antes que tu encargo: quién es, cómo trabajar, qué no tocar. Claude Code trae las suyas y les suma las tuyas, por ejemplo las de un archivo CLAUDE.md.', 'A text the model reads before your task: who it is, how to work, what not to touch. Claude Code brings its own and adds yours, for example those in a CLAUDE.md file.'),
    example: () => element('blockquote', 'paper-note', say('Trabajas con los archivos de la carpeta actual. Cuando termines, explica en dos o tres frases qué has hecho.', 'You work with the files in the current folder. When you finish, explain in two or three sentences what you did.')) },
  { name: () => say('Las herramientas', 'The tools'),
    text: () => say('Una lista de acciones con su nombre y para qué sirven. El modelo escribe cuál quiere y con qué datos, y el arnés la ejecuta. Claude Code trae herramientas como estas:', 'A list of actions with their names and what they are for. The model writes which one it wants and with what data, and the harness runs it. Claude Code comes with tools like these:'),
    example: () => rows([['Read', say('abre un documento', 'opens a document')], ['Write', say('escribe un documento', 'writes a document')], ['Glob', say('busca archivos por su nombre', 'finds files by name')], ['Grep', say('busca un texto dentro de los documentos', 'searches for text inside documents')], ['Bash', say('ejecuta programas, por ejemplo para sumar', 'runs programs, for example to add up')]]) },
  { name: () => say('El bucle', 'The loop'),
    text: () => say('El arnés pregunta al modelo qué hacer, hace lo que pide, le enseña el resultado y vuelve a preguntar. Para cuando el modelo contesta sin pedir nada más, o cuando llega a un límite de tiempo, pasos o coste.', 'The harness asks the model what to do, does what it asks, shows it the result and asks again. It stops when the model answers without asking for anything else, or when it reaches a limit of time, steps or cost.'),
    example: () => '' },
  { name: () => say('Los permisos', 'The permissions'),
    text: () => say('El arnés decide qué deja hacer sin preguntarte. Es también una defensa cuando un texto de fuera intenta colar una orden (capítulo 12). Un ejemplo de reglas:', 'The harness decides what it allows without asking you. It is also a defence when outside text tries to slip in an order (chapter 12). An example of rules:'),
    example: () => rows([[say('Leer archivos', 'Reading files'), say('sin preguntar', 'without asking')], [say('Escribir archivos', 'Writing files'), say('te pregunta', 'asks you')], [say('Ejecutar programas', 'Running programs'), say('te pregunta', 'asks you')], [say('Borrar archivos', 'Deleting files'), say('no lo permite', 'not allowed')]]) },
  { name: () => say('El contexto', 'The context'),
    text: () => say('El modelo no recuerda nada de una petición a otra. El arnés le vuelve a mandar la conversación cada vez: tu encargo, lo que ha leído y lo que ha hecho. Si se alarga demasiado, la resume. Por eso importa tanto la caché del capítulo 13.', 'The model remembers nothing from one request to the next. The harness sends it the conversation again every time: your task, what it has read and what it has done. If it gets too long, it summarises it. That is why the cache in chapter 13 matters so much.'),
    example: () => '' },
];
let part = 0;
const partButtons = PARTS.map((_, i) => makeButton('paper-choice', () => { part = i; renderParts(); }));
$('parts-tabs').append(...partButtons);
function renderParts() {
  partButtons.forEach((button, i) => { button.textContent = PARTS[i].name(); button.setAttribute('aria-pressed', String(i === part)); });
  $('part-detail').replaceChildren(element('p', '', PARTS[part].text()), PARTS[part].example());
}

// A minimal harness written for this chapter. Its comments are the numbered phases below.
const CODE = `const client = new Anthropic();

async function runAgent({ tools, prompt, run, maxTurns = 25 }) {
  const messages = [{ role: 'user', content: prompt }];
  for (let turn = 1; turn <= maxTurns; turn++) {
    // 1
    const response = await client.messages.create({
      model: 'claude-sonnet-5-5', max_tokens: 16000,
      system: SYSTEM, tools: tools.map(tool => tool.definition), messages,
    });
    // 2
    messages.push({ role: 'assistant', content: response.content });
    // 3
    if (response.stop_reason !== 'tool_use') return messages;
    // 4
    const results = [];
    for (const call of response.content.filter(block => block.type === 'tool_use'))
      results.push(await run(call));
    messages.push({ role: 'user', content: results });
  }
  // 5
  return messages;
}`.split('\n');
const PHASES = [
  { lines: [5, 9], name: () => say('Preparar', 'Prepare'), comment: () => say('Prepara la petición: instrucciones, herramientas y toda la conversación.', 'Prepare the request: instructions, tools and the whole conversation.'), about: () => say('Cada vez se manda todo. El modelo no recuerda nada por su cuenta.', 'Everything is sent every time. The model remembers nothing by itself.') },
  { lines: [10, 11], name: () => say('Preguntar', 'Ask'), comment: () => say('El modelo solo escribe: texto o una petición de herramienta.', 'The model only writes: text or a tool request.'), about: () => say('La respuesta es texto, y a veces una o varias peticiones de herramienta. El arnés la guarda en la conversación.', 'The answer is text, and sometimes one or more tool requests. The harness keeps it in the conversation.') },
  { lines: [12, 13], name: () => say('¿Ha terminado?', 'Is it done?'), comment: () => say('Si no pide ninguna herramienta, ha terminado.', 'If it asks for no tool, it is done.'), about: () => say('Lo decide el modelo; el arnés solo lo mira.', 'The model decides; the harness only looks.') },
  { lines: [14, 18], name: () => say('Hacer', 'Act'), comment: () => say('El arnés hace lo que pide y le devuelve los resultados.', 'The harness does what it asks and returns the results.'), about: () => say('Aquí está el trabajo de verdad: abrir, escribir, ejecutar. Después, el bucle empieza otra vez.', 'Here is the real work: opening, writing, running. Then the loop starts again.') },
  { lines: [20, 21], name: () => say('Parar', 'Stop'), comment: () => say('El arnés, no el modelo, decide el límite.', 'The harness, not the model, sets the limit.'), about: () => say('Un modelo puede dar vueltas sin acabar. Cuántas, como mucho, lo decide el arnés: aquí, 25.', 'A model can go round without finishing. The harness decides how many times at most: here, 25.') },
];
let codePhase = 0;
const codeButtons = PHASES.map((_, i) => makeButton('paper-choice', () => { codePhase = i; renderCode(); }));
$('code-tabs').append(...codeButtons);
function renderCode() {
  codeButtons.forEach((button, i) => { button.textContent = `${i + 1}. ${PHASES[i].name()}`; button.setAttribute('aria-pressed', String(i === codePhase)); });
  const [from, to] = PHASES[codePhase].lines;
  $('code-caption').textContent = PHASES[codePhase].about();
  $('code-view').replaceChildren(...CODE.map((line, i) => {
    const comment = line.match(/^\s*\/\/ (\d)$/);
    return element('span', 'code-line' + (i >= from && i <= to ? ' lit' : '') + (comment ? ' comment' : ''), (comment ? line + '. ' + PHASES[comment[1] - 1].comment() : line) + '\n');
  }));
}
function renderJob() {
  $('request-text').textContent = say('En la carpeta recibos están los recibos del viaje del equipo a la feria de Colonia. Clasifícalos en comida, transporte, alojamiento y ocio, y hazme una tabla con cada recibo, su categoría y su importe, y al final lo que gastamos en cada cosa y el total. Guárdala en gastos.md.', 'The receipts folder has the receipts from the team trip to the Cologne trade fair. Sort them into food, transport, lodging and leisure, and make me a table with each receipt, its category and its amount, and at the end what we spent on each thing and the total. Save it in expenses.md.');
  $('receipt-sample').textContent = SAMPLE;
}

function renderAll() { renderAsk(); renderTwo(); renderBuild(); renderRound(); renderJob(); renderParts(); renderCode(); }
document.addEventListener('languagechange', renderAll);
renderAll();
