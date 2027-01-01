import { $, element } from '../../tokens/src/ui.js';
import { PaperDesk, person, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Every example and number on this page is an illustration: invented people and notes, and rough, hypothetical sizes.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
// Always group thousands (Spanish leaves «1000» ungrouped by default).
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const tokens = n => `${fmt(n)} tokens`;
const speech = (...children) => element('div', 'paper-speech', ...children);
const note = (className, title, text) => element('div', 'paper-note ' + className, element('b', '', title), element('p', '', text));

// One window of a million tokens and one sheet per 5.000, the same desk as chapter 17: 200 sheets fill it.
const WINDOW = 1_000_000;
const SHEET = 5_000;
const PRICE = 3; // hypothetical: dollars per million tokens read
const money = value => say(`${fmt(value, 2)} $`, `$${fmt(value, 2)}`);

// ---------- Two conversations: shared by scenes 1 and 3 ----------
const TEXT = {
  told: () => say('Prefiero no tener reuniones los viernes.', 'I prefer not to have meetings on Fridays.'),
  ask: () => say('Propón tres huecos para una reunión la semana que viene.', 'Suggest three slots for a meeting next week.'),
  noted: () => say('Entendido: nada de viernes.', 'Got it: no Fridays.'),
  wrong: () => [say('Martes a las 10, jueves a las 16 o ', 'Tuesday at 10, Thursday at 4 pm or '), element('mark', '', say('viernes a las 12', 'Friday at 12')), '.'],
  right: () => [say('Martes a las 10, miércoles a las 12 o jueves a las 16.', 'Tuesday at 10, Wednesday at 12 or Thursday at 4 pm.')],
};
const DAYS = { monday: () => say('Lunes', 'Monday'), tuesday: () => say('Martes', 'Tuesday'), wednesday: () => say('Miércoles', 'Wednesday') };
const you = text => note('', say('TÚ', 'YOU'), text);
// state: 'open', 'closed' (the conversation is over) or 'waiting' (it has not started).
function renderDay(root, { day, state = 'open', words, papers = [], user = false }) {
  root.className = 'day ' + state;
  root.querySelector('.seat').replaceChildren(robot(), ...(words ? [speech(...words)] : []), ...(user ? [person()] : []));
  const label = { open: say('mesa de esta conversación', 'the desk for this conversation'), closed: say('conversación terminada', 'conversation over'), waiting: say('conversación nueva', 'new conversation') }[state];
  root.querySelector('.paper-desk').replaceChildren(element('span', 'day-name', element('strong', '', DAYS[day]()), ' · ', label),
    ...(papers.length ? papers : [element('p', 'desk-empty', say('La mesa está limpia.', 'The desk is clean.'))]));
}

// ---------- 1 · What is not on the desk does not exist ----------
let daysPhase = 0; // 0 clean · 1 told · 2 another day · 3 answered
function renderDays({ move = false } = {}) {
  const from = document.querySelector('.day .paper-person')?.getBoundingClientRect(), later = daysPhase >= 2;
  const told = you(TEXT.told()), ask = you(TEXT.ask());
  renderDay($('days-monday'), { day: 'monday', state: later ? 'closed' : 'open', user: !later, words: daysPhase === 1 ? [TEXT.noted()] : null, papers: daysPhase >= 1 ? [told] : [] });
  renderDay($('days-tuesday'), { day: 'tuesday', state: later ? 'open' : 'waiting', user: later, words: daysPhase === 3 ? TEXT.wrong() : null, papers: later ? [ask] : [] });
  if (move && daysPhase === 1 && from) travel(told, from);
  if (move && daysPhase === 2) travel(ask, $('days-tuesday').querySelector('.paper-person').getBoundingClientRect());
  $('days-next').textContent = [say('Contarle algo →', 'Tell it something →'), say('Pasar al martes →', 'Move on to Tuesday →'), say('Ver qué responde →', 'See its answer →'), say('Empezar de nuevo ↺', 'Start again ↺')][daysPhase];
  $('days-status').textContent = [
    say('Es lunes. Empieza una conversación.', 'It is Monday. A conversation starts.'),
    say('La frase está en la mesa, así que la tiene en cuenta.', 'The sentence is on the desk, so it takes it into account.'),
    say('Conversación nueva, mesa limpia. La frase del lunes se quedó en la otra.', 'New conversation, clean desk. Monday’s sentence stayed on the other one.'),
    say('Propone un viernes. No se le ha olvidado: en esta mesa nunca estuvo.', 'It suggests a Friday. It has not forgotten: it was never on this desk.'),
  ][daysPhase];
  $('days-live').textContent = [$('days-status').textContent, daysPhase === 1 ? TEXT.told() : daysPhase === 2 ? TEXT.ask() : '', $(daysPhase >= 2 ? 'days-tuesday' : 'days-monday').querySelector('.paper-speech')?.textContent ?? ''].filter(Boolean).join('\n');
}
$('days-next').addEventListener('click', () => { daysPhase = (daysPhase + 1) % 4; renderDays({ move: true }); });

// ---------- 2 · Everything on the desk ----------
const BASE = 15_000; // instructions and tools, always there
const CHAT = 20_000; // this conversation, with your question in it
const LOADS = [
  { key: 'contract', kind: 'review', tokens: 10_000, name: () => say('El contrato de un cliente', 'A client’s contract'), how: () => say('20 páginas', '20 pages') },
  { key: 'mail', kind: 'search', tokens: 60_000, name: () => say('Los correos de una semana', 'A week of email'), how: () => say('300 correos de media página', '300 half-page emails') },
  { key: 'receipts', kind: 'test', tokens: 750_000, name: () => say('Los recibos de un año de la empresa', 'A year of the company’s receipts'), how: () => say('5.000 recibos de 150 tokens', '5,000 receipts of 150 tokens') },
  { key: 'contracts', kind: 'work', tokens: 10_000_000, name: () => say('Los contratos de 2.000 empleados', 'The contracts of 2,000 employees'), how: () => say('2.000 × 10 páginas', '2,000 × 10 pages') },
  { key: 'news', kind: 'base', tokens: 146_000_000, name: () => say('Las noticias de los últimos 5 años', 'The news of the last 5 years'), how: () => say('100 al día, de 800 tokens', '100 a day, 800 tokens each') },
];
const fullDesk = new PaperDesk($('full-desk')), loaded = new Set();
let shown = [];
const loadButtons = LOADS.map(load => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { loaded.has(load.key) ? loaded.delete(load.key) : loaded.add(load.key); renderFull(); });
  return button;
});
$('full-loads').append(...loadButtons);
function renderFull() {
  // Papers land in the order you add them, on top of what is always there.
  const papers = [...loaded].map(key => LOADS.find(l => l.key === key));
  const total = BASE + CHAT + papers.reduce((sum, l) => sum + l.tokens, 0), share = total / WINDOW, over = share > 1;
  const kinds = [['base', BASE], ['result', CHAT], ...papers.map(l => [l.kind, l.tokens])].flatMap(([kind, size]) => Array(Math.min(WINDOW, size) / SHEET).fill(kind)).slice(0, WINDOW / SHEET);
  let same = 0; while (same < shown.length && shown[same] === kinds[same]) same += 1;
  if (same < shown.length) fullDesk.show(shown.slice(0, same));
  fullDesk.show(kinds); shown = kinds;
  loadButtons.forEach((button, i) => {
    const load = LOADS[i], on = loaded.has(load.key), mark = element('i', '', on ? '✓' : '+'); mark.setAttribute('aria-hidden', 'true');
    button.replaceChildren(element('span', '', mark, load.name()), element('small', '', `${load.how()} · ${tokens(load.tokens)}`));
    button.setAttribute('aria-pressed', String(on));
  });
  $('full-desk').querySelector('.overflow-badge')?.remove();
  if (over) $('full-desk').append(element('span', 'overflow-badge', say('¡No cabe!', 'It does not fit!')));
  $('full-desk').setAttribute('aria-label', say(`Mesa con ${fmt(total)} de ${fmt(WINDOW)} tokens`, `Desk with ${fmt(total)} of ${fmt(WINDOW)} tokens`));
  $('full-tokens').textContent = tokens(total);
  $('full-share').textContent = over ? say(`${fmt(share, 1)} veces lo que cabe`, `${fmt(share, 1)} times what fits`) : say(`${fmt(share * 100, share < .1 ? 1 : 0)} % de la mesa`, `${fmt(share * 100, share < .1 ? 1 : 0)}% of the desk`);
  const cost = money(total / 1e6 * PRICE), pages = fmt(Math.round(total / 500));
  const [head, rest] = over ? [say('No cabe.', 'It does not fit.'), say('La petición no llega a enviarse: no hay sitio ni para tu pregunta.', 'The request is never sent: there is no room even for your question.')]
    : share > .5 ? [say('Cabe, pero cuesta y estorba.', 'It fits, but it costs money and gets in the way.'), say(`Todo se vuelve a enviar en cada vuelta: ${cost} cada vez. Y tu pregunta es 1 página entre ${pages}.`, `Everything is sent again on every round: ${cost} each time. And your question is 1 page among ${pages}.`)]
    : [say('Cabe, y queda sitio para trabajar.', 'It fits, and there is room to work.'), say(`Cada vuelta cuesta ${cost}. Tu pregunta es 1 página entre ${pages}.`, `Each round costs ${cost}. Your question is 1 page among ${pages}.`)];
  $('full-status').replaceChildren(element('strong', '', head), ' ', rest);
  $('full-next').disabled = loaded.size === LOADS.length; $('full-reset').disabled = loaded.size === 0;
  $('full-live').textContent = [$('full-tokens').textContent, $('full-share').textContent, $('full-status').textContent].join('\n');
}
$('full-next').addEventListener('click', () => {
  const next = LOADS.find(l => !loaded.has(l.key));
  if (next) loaded.add(next.key);
  renderFull();
  if (loaded.size === LOADS.length) $('full-reset').focus({ preventScroll: true });
});
$('full-reset').addEventListener('click', () => { loaded.clear(); renderFull(); $('full-next').focus({ preventScroll: true }); });

// ---------- 3 · A note, and reading it again ----------
let notePhase = 0; // 0 told · 1 written down · 2 another day · 3 note back on the desk · 4 answered · 5 note deleted
const memoryNote = () => note('memory', say('NOTA · REUNIONES', 'NOTE · MEETINGS'), say('Prefiere no tener reuniones los viernes.', 'Prefers not to have meetings on Fridays.'));
function renderNote({ move = false } = {}) {
  const slot = $('note-slot'), later = notePhase >= 2, gone = notePhase === 5;
  const stored = notePhase >= 1 && !gone ? memoryNote() : null, copy = notePhase === 3 || notePhase === 4 ? memoryNote() : null;
  renderDay($('note-monday'), { day: 'monday', state: later ? 'closed' : 'open', words: later ? null : [notePhase === 0 ? TEXT.noted() : say('Apuntado.', 'Noted.')], papers: [you(TEXT.told())] });
  renderDay($('note-later'), { day: gone ? 'wednesday' : 'tuesday', state: later ? 'open' : 'waiting', words: notePhase === 4 ? TEXT.right() : gone ? TEXT.wrong() : null, papers: later ? [you(TEXT.ask()), ...(copy ? [copy] : [])] : [] });
  slot.replaceChildren(...(stored ? [stored] : []));
  if (move && notePhase === 1) travel(stored, $('note-monday').querySelector('.paper-note').getBoundingClientRect());
  if (move && notePhase === 3) travel(copy, stored.getBoundingClientRect());
  $('note-next').textContent = [say('Apuntarlo en una nota →', 'Write it down in a note →'), say('Pasar al martes →', 'Move on to Tuesday →'), say('Traer la nota a la mesa →', 'Bring the note to the desk →'), say('Ver qué responde →', 'See its answer →'), say('¿Y si borras la nota? →', 'What if you delete the note? →'), say('Empezar de nuevo ↺', 'Start again ↺')][notePhase];
  $('note-status').textContent = [
    say('Es lunes y se lo cuentas, como antes.', 'It is Monday and you tell it, as before.'),
    say('La nota se guarda en un archivo, fuera de la mesa. El modelo sigue igual.', 'The note is kept in an archive, off the desk. The model stays the same.'),
    say('La mesa vuelve a estar limpia, pero la nota sigue en el archivo.', 'The desk is clean again, but the note is still in the archive.'),
    say('El programa que rodea al modelo busca la nota y pone una copia en la mesa.', 'The program around the model finds the note and puts a copy on the desk.'),
    say('Ningún viernes. No ha cambiado el modelo: ha cambiado lo que tiene delante.', 'No Fridays. The model has not changed: what is in front of it has.'),
    say('Sin nota, vuelve el viernes. La memoria es un archivo: puedes leerlo, corregirlo o borrarlo.', 'Without the note, Friday is back. Memory is a file: you can read it, correct it or delete it.'),
  ][notePhase];
  $('note-live').textContent = [$('note-status').textContent, $(later ? 'note-later' : 'note-monday').querySelector('.paper-speech')?.textContent ?? ''].filter(Boolean).join('\n');
}
$('note-next').addEventListener('click', () => { notePhase = (notePhase + 1) % 6; renderNote({ move: true }); });

// ---------- 4 · The index on the desk ----------
const NOTES = [
  { key: 'family', line: () => say('Familia: pareja, Javier; hija, Lucía, de 7 años', 'Family: partner, Javier; daughter, Lucía, aged 7'), title: () => say('FAMILIA', 'FAMILY'), text: () => say('Vivo con Javier y nuestra hija Lucía, de 7 años. Mis padres viven en Teruel.', 'I live with Javier and our daughter Lucía, aged 7. My parents live in Teruel.') },
  { key: 'allergy', line: () => say('Lucía: alérgica a los frutos secos', 'Lucía: allergic to nuts'), title: () => say('LUCÍA · ALERGIA', 'LUCÍA · ALLERGY'), text: () => say('Nada de frutos secos en recetas, menús o regalos de comida para Lucía.', 'No nuts in recipes, menus or food gifts for Lucía.') },
  { key: 'work', line: () => say('Trabajo: horario y reuniones', 'Work: hours and meetings'), title: () => say('TRABAJO', 'WORK'), text: () => say('Trabajo en una gestoría. Prefiero no tener reuniones los viernes.', 'I work at an accounting firm. I prefer not to have meetings on Fridays.') },
  { key: 'mortgage', line: () => say('Casa: hipoteca, cuota y fecha de revisión', 'Home: mortgage, payment and review date'), title: () => say('HIPOTECA', 'MORTGAGE'), text: () => say('Cuota de 640 € al mes. El tipo se revisa en marzo.', '€640 a month. The rate is reviewed in March.') },
  { key: 'budget', line: () => say('Dinero: presupuesto del mes y ahorro', 'Money: monthly budget and savings'), title: () => say('PRESUPUESTO', 'BUDGET'), text: () => say('Entran 3.900 € al mes. Ahorramos unos 400 €.', '€3,900 comes in each month. We save about €400.') },
  { key: 'car', line: () => say('Coche: modelo, seguro e ITV', 'Car: model, insurance and inspection'), title: () => say('COCHE', 'CAR'), text: () => say('Un coche de 2014. La ITV caduca en marzo; el seguro, en junio.', 'A 2014 car. The inspection expires in March; the insurance, in June.') },
  { key: 'holidays', line: () => say('Vacaciones: Asturias en agosto, casa reservada', 'Holidays: Asturias in August, house booked'), title: () => say('VACACIONES', 'HOLIDAYS'), text: () => say('Del 3 al 17 de agosto en una casa rural cerca de Llanes.', 'From 3 to 17 August in a country house near Llanes.') },
  { key: 'style', line: () => say('Cómo quiero las respuestas: cortas y con ejemplos', 'How I want answers: short and with examples'), title: () => say('RESPUESTAS', 'ANSWERS'), text: () => say('Prefiero respuestas cortas, con un ejemplo, y sin tecnicismos.', 'I prefer short answers, with an example, and no jargon.') },
];
const QUESTIONS = [
  { open: ['allergy'], ask: () => say('Una receta para el cumpleaños de Lucía', 'A recipe for Lucía’s birthday'), answer: () => say('Galletas de mantequilla con chocolate, sin frutos secos. Mira en la etiqueta que el chocolate no lleve trazas.', 'Butter cookies with chocolate, no nuts. Check the label to make sure the chocolate has no traces.') },
  { open: ['work'], ask: () => say('Propón huecos para una reunión', 'Suggest slots for a meeting'), answer: () => say('Martes a las 10, miércoles a las 12 o jueves a las 16.', 'Tuesday at 10, Wednesday at 12 or Thursday at 4 pm.') },
  { open: ['mortgage', 'budget', 'car'], ask: () => say('¿Me llega para cambiar de coche este año?', 'Can I afford a new car this year?'), answer: () => say('Ahorráis unos 400 € al mes. Una cuota del coche tendría que caber ahí, y la de la casa se revisa en marzo.', 'You save about €400 a month. A car payment would have to fit in that, and the mortgage is reviewed in March.') },
  { open: ['family', 'holidays'], ask: () => say('¿Qué hacemos en las vacaciones?', 'What shall we do on holiday?'), answer: () => say('Del 3 al 17 de agosto estáis cerca de Llanes: busco planes de playa y monte para ir con una niña de 7 años.', 'From 3 to 17 August you are near Llanes: I will look for beach and mountain plans with a 7-year-old.') },
];
const MEMORY_SIZE = { notes: 200, index: 4_000, note: 500 };
// A row of sheets next to its name: the same scale as the desks.
function stackRow(name, size, kind) {
  const stack = element('div', 'stack', ...Array.from({ length: Math.ceil(size / SHEET) }, () => element('i', 'paper-sheet ' + kind))); stack.setAttribute('aria-hidden', 'true');
  return element('div', 'stack-row', element('div', '', name, element('strong', '', tokens(size))), stack);
}
let question = 0, opened = -1; // -1 nothing searched yet · 0 lines found · then one more note per click
const questionButtons = QUESTIONS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { question = i; opened = -1; renderIndex(); });
  return button;
});
$('index-questions').append(...questionButtons);
function renderIndex({ move = false } = {}) {
  const q = QUESTIONS[question], picked = NOTES.filter(n => q.open.includes(n.key)), done = opened === picked.length;
  questionButtons.forEach((button, i) => { button.textContent = QUESTIONS[i].ask(); button.setAttribute('aria-pressed', String(i === question)); });
  $('index-seat').replaceChildren(robot(), speech(done ? q.answer() : opened < 0 ? say('Delante solo tengo el índice.', 'All I have in front of me is the index.') : picked.length === 1 ? say('Esta línea tiene que ver con la pregunta.', 'This line has to do with the question.') : say(`Estas ${picked.length} líneas tienen que ver con la pregunta.`, `These ${picked.length} lines have to do with the question.`)));
  $('index-sheet').replaceChildren(element('b', '', say('EL ÍNDICE', 'THE INDEX')),
    ...NOTES.map(n => element('div', 'index-line' + (opened >= 0 && picked.includes(n) ? ' picked' : ''), n.line())),
    element('div', 'index-line rest', say(`… y ${MEMORY_SIZE.notes - NOTES.length} líneas más`, `… and ${MEMORY_SIZE.notes - NOTES.length} more lines`)));
  const notes = picked.slice(0, Math.max(0, opened)).map(n => note('', n.title(), n.text()));
  $('index-notes').replaceChildren(...notes);
  if (move && opened > 0) travel(notes.at(-1), $('index-drawer').getBoundingClientRect());
  $('index-next').textContent = opened < 0 ? say('Buscar en el índice →', 'Look in the index →') : done ? say('Otra pregunta ↺', 'Another question ↺') : opened === 0 ? say('Abrir la nota →', 'Open the note →') : say('Abrir la siguiente →', 'Open the next one →');
  const left = MEMORY_SIZE.notes - picked.length;
  $('index-status').textContent = opened < 0 ? say('Llega una pregunta. ¿Qué nota hace falta?', 'A question comes in. Which note is needed?')
    : done ? say(`Responde con lo que necesita. Las otras ${left} notas ni se tocan.`, `It answers with what it needs. The other ${left} notes are never touched.`)
    : opened === 0 ? say('El índice dice cuál abrir.', 'The index says which one to open.') : say(`Nota ${opened} de ${picked.length} en la mesa.`, `Note ${opened} of ${picked.length} on the desk.`);
  const count = Math.max(0, opened);
  $('index-compare').replaceChildren(
    stackRow(count === 0 ? say('El índice', 'The index') : count === 1 ? say('El índice y 1 nota', 'The index and 1 note') : say(`El índice y ${count} notas`, `The index and ${count} notes`), MEMORY_SIZE.index + count * MEMORY_SIZE.note, 'work'),
    stackRow(say(`Las ${MEMORY_SIZE.notes} notas, siempre`, `All ${MEMORY_SIZE.notes} notes, always`), MEMORY_SIZE.notes * MEMORY_SIZE.note, 'test'));
  $('index-live').textContent = [$('index-status').textContent, $('index-seat').querySelector('.paper-speech').textContent, notes.at(-1)?.textContent ?? ''].filter(Boolean).join('\n');
}
$('index-next').addEventListener('click', () => {
  if (opened === QUESTIONS[question].open.length) { question = (question + 1) % QUESTIONS.length; opened = -1; } else opened += 1;
  renderIndex({ move: true });
});

// ---------- 5 · The map of knowledge ----------
const SHELVES = ['Academia Babel', 'Bodegas Cierzo', 'Clínica Sonrisas', 'Ferretería Lacasa', 'Gimnasio Forja', 'Horno Alto', 'Hotel Puerta del Ebro', 'Óptica Miravista'];
const HORNO = [
  { name: () => say('Ficha del cliente', 'Client details') }, { name: () => say('Presupuesto', 'Quote') }, { name: () => say('Acta del 9 de septiembre', 'Minutes, 9 September') },
  { name: () => say('Retraso de la imprenta', 'Printer’s delay'), text: () => say('Las bolsas llegaron tarde por culpa de la imprenta.', 'The bags arrived late because of the printer.') },
  { name: () => say('Correo de disculpa', 'Apology email'), text: () => say('Les ofrecemos 350 € de descuento en la próxima factura.', 'We offer them €350 off the next invoice.') },
  { name: () => say('Acta del 15 de octubre', 'Minutes, 15 October'), text: () => say('Lo de Navidad se hará con otra imprenta, Gráficas Moncayo.', 'The Christmas work will go to another printer, Gráficas Moncayo.') },
  { name: () => say('Calendario', 'Calendar') }, { name: () => say('Textos de la web', 'Website copy') },
];
const STRATEGIES = [
  { key: 'all', desk: 500_000, rounds: 1, read: 500_000, notes: 1000, kind: 'test', name: () => say('Las mil notas', 'The thousand notes') },
  { key: 'flat', desk: 40_000, rounds: 5, read: 200_000, notes: 3, kind: 'search', name: () => say('Un índice de mil líneas', 'An index of a thousand lines') },
  { key: 'map', desk: 1_000, rounds: 4, read: 10_000, notes: 3, kind: 'work', name: () => say('Un índice por niveles', 'An index in levels') },
];
let level = 0; // 0 catalogue · 1 the client's index · 2 the three notes · 3 answered
const mapList = (title, rows, rest) => element('div', 'paper-note result', element('b', '', title), ...rows.map(([text, picked]) => element('div', 'map-row' + (picked ? ' picked' : ''), text)), element('div', 'map-row', rest));
function renderMap({ move = false } = {}) {
  const old = $('map-columns').querySelectorAll('.picked'), from = [...old].at(-1)?.getBoundingClientRect(), found = HORNO.filter(n => n.text);
  const columns = [mapList(say('1 · EL CATÁLOGO', '1 · THE CATALOGUE'), SHELVES.map(name => [name, name === 'Horno Alto' && level >= 1]), say('… y 22 carpetas más', '… and 22 more folders'))];
  if (level >= 1) columns.push(mapList(say('2 · EL ÍNDICE DE HORNO ALTO', '2 · HORNO ALTO’S INDEX'), HORNO.map(n => [n.name(), Boolean(n.text) && level >= 2]), say('… y 22 notas más', '… and 22 more notes')));
  if (level >= 2) columns.push(element('div', 'map-found', ...found.map(n => note('found', n.name().toUpperCase(), n.text()))));
  $('map-columns').replaceChildren(...columns);
  if (move && (level === 1 || level === 2)) travel(columns.at(-1), $('map-columns').querySelectorAll('.picked').item(level === 1 ? 0 : 1)?.getBoundingClientRect() ?? from);
  $('map-seat').replaceChildren(robot(), speech(level === 3
    ? say('350 € de descuento en la próxima factura y otra imprenta para Navidad. Lo dicen el correo de disculpa y el acta del 15 de octubre.', '€350 off the next invoice and another printer for Christmas. It is in the apology email and the minutes of 15 October.')
    : say('Pregunta: ¿qué le prometimos a Horno Alto por el retraso de la imprenta?', 'Question: what did we promise Horno Alto over the printer’s delay?')));
  $('map-next').textContent = [say('Abrir Horno Alto →', 'Open Horno Alto →'), say('Abrir las tres notas →', 'Open the three notes →'), say('Ver qué responde →', 'See its answer →'), say('Empezar de nuevo ↺', 'Start again ↺')][level];
  $('map-status').textContent = [
    say('En la mesa solo hay un catálogo: una línea por cliente.', 'There is only a catalogue on the desk: one line per client.'),
    say('Cada cliente tiene su propio índice. Los demás siguen cerrados.', 'Each client has its own index. The others stay closed.'),
    say('Tres notas de mil. Las demás no han pasado por la mesa.', 'Three notes out of a thousand. The rest never reached the desk.'),
    say('Responde y dice de qué notas sale, para que puedas comprobarlo.', 'It answers and says which notes it comes from, so you can check.'),
  ][level];
  $('map-compare').replaceChildren(...STRATEGIES.map(s => stackRow(s.name(), s.desk, s.kind)));
  $('map-live').textContent = [$('map-status').textContent, $('map-seat').querySelector('.paper-speech').textContent].join('\n');
}
$('map-next').addEventListener('click', () => { level = (level + 1) % 4; renderMap({ move: true }); });

// ---------- To know more ----------
function renderMore() {
  const file = (name, text) => element('div', '', element('code', '', name), element('pre', '', text));
  $('note-files').replaceChildren(
    file(say('memoria/reuniones.md', 'memory/meetings.md'), say(`# Reuniones

Prefiere no tener reuniones los viernes.

Me lo contó el lunes 26 de octubre.`, `# Meetings

Prefers not to have meetings on Fridays.

Told me on Monday 26 October.`)),
    file(say('memoria/MEMORIA.md', 'memory/MEMORY.md'), say(`# Mi memoria

- [Lucía · alergia](lucia-alergia.md): alérgica a los frutos secos
- [Reuniones](reuniones.md): qué días evitar`, `# My memory

- [Lucía · allergy](lucia-allergy.md): allergic to nuts
- [Meetings](meetings.md): which days to avoid`)));
  $('sums-body').replaceChildren(...STRATEGIES.map(s => {
    const head = element('th', '', s.name()); head.scope = 'row';
    return element('tr', '', head, ...[tokens(s.desk), fmt(s.notes), fmt(s.rounds), fmt(s.read), money(s.read / 1e6 * PRICE)].map(value => element('td', '', value)));
  }));
}

function renderAll() { renderDays(); renderFull(); renderNote(); renderIndex(); renderMap(); renderMore(); }
document.addEventListener('languagechange', renderAll);
renderAll();
