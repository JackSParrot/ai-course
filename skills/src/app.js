import { $, element } from '../../tokens/src/ui.js';
import { person, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Every example on this page is an illustration: the agency, its skills, the receipts, the server,
// the steps and the answers are invented and written by hand to show the idea. Nothing here is measured.
// Each sentence goes through say('…', '…') with its English beside it, inside containers
// marked data-i18n-ignore so that the page translator does not touch them again.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const euros = value => value.toLocaleString(getLocale(), { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const speech = text => element('div', 'paper-speech', text);
const place = node => node.getBoundingClientRect();
const seatName = (name, about = '') => element('p', 'seat-name', element('strong', '', name), ...(about ? [element('span', '', about)] : []));
const note = (className, title, ...children) => element('div', 'paper-note ' + className, element('b', '', title), ...children);
const paragraph = text => element('p', '', text);
const live = (id, ...parts) => { $(id).textContent = parts.filter(Boolean).join('\n'); };
// Answers are written like the model writes them: **bold** and `code` become plain elements.
const inline = text => text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean)
  .map(part => part.startsWith('**') ? element('strong', '', part.slice(2, -2)) : part.startsWith('`') ? element('code', '', part.slice(1, -1)) : part);
const answer = text => text.split('\n').map(line => element('p', '', ...inline(line)));

// A cardboard folder with its name on the tab. Open, it shows that its handbook is out.
function folder(name, color, open = false) {
  const node = element('div', 'folder' + (open ? ' open' : ''), element('span', 'folder-front', element('span', '', name)));
  node.style.setProperty('--folder', color);
  return node;
}

// ---------- The invented agency, Brújula, and its skills ----------
const SKILLS = [
  { key: 'expenses', color: '#e0a92e', name: () => say('Gastos', 'Expenses'), line: () => say('para preparar notas de gastos', 'for preparing expense notes'), inside: () => say('Las propinas no se pagan. La tasa turística va aparte…', 'Tips are not paid. The city tax goes apart…') },
  { key: 'clients', color: '#7f9fc0', name: () => say('Clientes', 'Clients'), line: () => say('para contestar a un cliente', 'for replying to a client'), inside: () => say('Saluda por su nombre. Da siempre una fecha…', 'Greet them by name. Always give a date…') },
  { key: 'holidays', color: '#d98558', name: () => say('Vacaciones', 'Holidays'), line: () => say('para pedir días libres', 'for asking for days off'), inside: () => say('Se piden con un mes de antelación…', 'Ask one month ahead…') },
  { key: 'minutes', color: '#8fac86', name: () => say('Actas', 'Minutes'), line: () => say('para resumir una reunión', 'for summing up a meeting'), inside: () => say('Primero, las decisiones. Luego, las tareas…', 'Decisions first. Then the tasks…') },
  { key: 'social', color: '#ab9cc8', name: () => say('Redes', 'Social media'), line: () => say('para publicar en redes', 'for posting on social media'), inside: () => say('Frases cortas y una sola foto…', 'Short sentences and a single photo…') },
  { key: 'translate', color: '#7fb0ac', name: () => say('Traducción', 'Translation'), line: () => say('para traducir textos', 'for translating texts'), inside: () => say('El nombre de la agencia no se traduce…', 'The name of the agency is not translated…') },
];
const skill = key => SKILLS.find(s => s.key === key);
const PAGES = 4; // sheets in each handbook; the menu is one sheet

// ---------- 1 · The menu on the desk, the folders on the shelf ----------
const DESK_STEPS = [
  { next: () => say('Poner todos los manuales en la mesa →', 'Put every handbook on the desk →'), words: () => say('Todavía no sé qué me vas a pedir.', 'I do not know yet what you will ask me.'), status: () => say('Pulsa el botón y mira la mesa.', 'Press the button and watch the desk.') },
  { all: true, mood: 'lost', next: () => say('Mejor, solo un menú →', 'Better, just a menu →'), words: () => say('¿Por dónde empiezo?', 'Where do I start?'), status: () => say('Mesa llena antes de empezar. Y todo lo que hay encima se paga en cada vuelta.', 'The desk is full before starting. And everything on it is paid for on every round.') },
  { menu: true, next: () => say('Llega un encargo →', 'A job comes in →'), words: () => say('Con una línea de cada carpeta me basta.', 'One line for each folder is enough for me.'), status: () => say('Una sola hoja: el nombre de cada carpeta y para qué sirve.', 'A single sheet: the name of each folder and what it is for.') },
  { menu: true, match: 'expenses', request: () => say('Prepara la nota de gastos del viaje a Colonia.', 'Prepare the expense note for the trip to Cologne.'), next: () => say('Abrir esa carpeta →', 'Open that folder →'), words: () => say('Gastos… en el menú hay una carpeta para eso.', 'Expenses… the menu has a folder for that.'), status: () => say('Una línea del menú encaja con el encargo.', 'One line of the menu fits the job.') },
  { menu: true, match: 'expenses', open: true, request: () => say('Prepara la nota de gastos del viaje a Colonia.', 'Prepare the expense note for the trip to Cologne.'), next: () => say('Otro encargo →', 'Another job →'), words: () => say('Ya tengo las reglas. Empiezo.', 'I have the rules now. I will start.'), status: () => say('Solo llega ese manual. Los otros cinco siguen en el archivador.', 'Only that handbook arrives. The other five stay in the cabinet.') },
  { menu: true, match: 'clients', request: () => say('Contesta a este cliente, que pregunta por un plazo.', 'Reply to this client, who is asking about a deadline.'), next: () => say('Abrir esa carpeta →', 'Open that folder →'), words: () => say('Esta vez me hace falta otra.', 'This time I need a different one.'), status: () => say('Otro encargo, otra línea del menú.', 'Another job, another line of the menu.') },
  { menu: true, match: 'clients', open: true, request: () => say('Contesta a este cliente, que pregunta por un plazo.', 'Reply to this client, who is asking about a deadline.'), next: () => say('Un encargo sin carpeta →', 'A job with no folder →'), words: () => say('Leo cómo se contesta aquí y escribo.', 'I read how it is done here, and write.'), status: () => say('Cada tarea trae a la mesa solo lo suyo.', 'Each task brings only its own papers to the desk.') },
  { menu: true, request: () => say('¿Cuántos días faltan para el 15 de marzo?', 'How many days are left until 15 March?'), words: () => say('Para esto no necesito ningún manual.', 'I do not need any handbook for this.'), status: () => say('Ninguna línea encaja: no abre nada y la mesa sigue despejada.', 'No line fits: it opens nothing, and the desk stays clear.') },
];
let deskStep = 0;
const handbook = s => {
  const sheet = element('div', 'handbook', element('strong', '', s.name()), element('p', '', s.inside()));
  sheet.style.setProperty('--folder', s.color);
  return sheet;
};
function renderDesk({ move = false } = {}) {
  const step = DESK_STEPS[deskStep], out = s => step.all || (step.open && step.match === s.key);
  const folders = SKILLS.map(s => folder(s.name(), s.color, out(s)));
  $('shelf').replaceChildren(...folders);
  $('desk-seat').replaceChildren(robot({ mood: step.mood }), speech(step.words()));
  const desk = $('menu-desk'), moving = [];
  desk.replaceChildren(); desk.classList.toggle('crowded', Boolean(step.all));
  if (step.all) SKILLS.forEach((s, i) => { const sheet = handbook(s); desk.append(sheet); moving.push([sheet, folders[i]]); });
  if (step.menu) {
    const menu = element('div', 'menu-card', element('b', '', say('EL MENÚ', 'THE MENU')), ...SKILLS.map(s => {
      const line = element('p', 'menu-line' + (step.match === s.key ? ' match' : ''), element('strong', '', s.name()), element('span', '', s.line()));
      line.style.setProperty('--folder', s.color);
      return line;
    }));
    const papers = element('div', 'desk-papers');
    desk.append(menu, papers);
    if (deskStep === 2) moving.push([menu, $('shelf')]);
    if (step.request) {
      const job = note('', say('EL ENCARGO', 'THE JOB'), paragraph(step.request()));
      papers.append(job);
      if (!step.open) job.classList.add('arriving');
    }
    if (step.open) { const s = skill(step.match), sheet = handbook(s); papers.append(sheet); moving.push([sheet, folders[SKILLS.indexOf(s)]]); }
  }
  const sheets = (step.all ? SKILLS.length * PAGES : 0) + (step.menu ? 1 : 0) + (step.open ? PAGES : 0);
  $('desk-sheets').textContent = sheets === 1 ? say('1 hoja', '1 sheet') : say(`${sheets} hojas`, `${sheets} sheets`);
  $('desk-status').textContent = step.status();
  $('desk-next').textContent = step.next ? step.next() : say('Repetir ↺', 'Again ↺');
  $('desk-reset').disabled = deskStep === 0;
  live('desk-live', step.request?.(), $('desk-sheets').textContent, step.words(), step.status());
  if (move) for (const [node, from] of moving) travel(node, place(from));
}
$('desk-next').addEventListener('click', () => { deskStep = (deskStep + 1) % DESK_STEPS.length; renderDesk({ move: true }); });
$('desk-reset').addEventListener('click', () => { deskStep = 0; renderDesk(); $('desk-next').focus(); });

// ---------- 2 · The house rules, one at a time ----------
// Tips are 9,10 € over the 40 receipts; the taxi's is 3,20 €.
const RECEIPTS = 3616.36, TIPS = 9.10, OVER_CAP = 4, RESULT = 3603.26, BUDGET = 3200;
const RULES = [
  { text: () => say('Las propinas no se pagan.', 'Tips are not paid.'), status: () => say('El taxi baja de 35 € a 31,80 €. Entre todos los recibos, salen 9,10 € de propinas.', 'The taxi goes down from €35 to €31.80. Across all the receipts, €9.10 of tips come out.') },
  { text: () => say('La tasa turística, en su fila.', 'City tax, on its own row.'), status: () => say('El hotel se parte en dos filas. El total no cambia, pero contabilidad lo necesita así.', 'The hotel splits into two rows. The total does not change, but accounting needs it this way.') },
  { text: () => say('El coche tiene su categoría.', 'The car has its own category.'), status: () => say('El alquiler pasa de «transporte» a «coche». Nadie adivina eso sin leerlo.', 'The hire moves from “transport” to “car”. Nobody guesses that without reading it.') },
  { text: () => say('Ocio: 100 € como mucho.', 'Leisure: €100 at most.'), status: () => say('Los dos suman bien. La diferencia, 13,10 €, sale de conocer las reglas.', 'Both add up correctly. The difference, €13.10, comes from knowing the rules.') },
];
let rulesStep = 0; // 0 same note · 1 policy open · 2–5 rules applied
function expenseNote(applied, fresh = 0) {
  const rows = [
    [1, say('Taxi', 'Taxi'), euros(applied >= 1 ? 31.8 : 35)],
    [2, say('Hotel', 'Hotel'), euros(applied >= 2 ? 1184 : 1243.2)],
    ...(applied >= 2 ? [[2, say('Tasa turística', 'City tax'), euros(59.2)]] : []),
    [3, say('Coche de alquiler', 'Hire car'), applied >= 3 ? say('en «coche»', 'under “car”') : say('en «transporte»', 'under “transport”')],
    [4, say('Karting', 'Karting'), euros(applied >= 4 ? 100 : 104)],
  ];
  const total = RECEIPTS - (applied >= 1 ? TIPS : 0) - (applied >= 4 ? OVER_CAP : 0);
  return note('expense-note', say('LA NOTA DE GASTOS', 'THE EXPENSE NOTE'),
    ...rows.map(([rule, name, value]) => {
      const row = element('p', 'expense-row' + (rule <= applied ? ' ruled' : '') + (rule === fresh ? ' fresh' : ''), element('span', '', name), element('strong', '', value));
      if (rule <= applied) row.append(element('i', 'rule-badge', String(rule)));
      return row;
    }),
    element('p', 'expense-row total', element('span', '', say('Total, 40 recibos', 'Total, 40 receipts')), element('strong', '', euros(total))));
}
function renderRules({ move = false } = {}) {
  const applied = Math.max(0, rulesStep - 1), open = rulesStep > 0;
  $('without-seat').replaceChildren(robot(), seatName(say('Sin la skill', 'Without the skill'), say('suma y ordena con sentido común', 'adds up and sorts with common sense')));
  $('without-desk').replaceChildren(expenseNote(0));
  const closed = folder(say('Gastos', 'Expenses'), skill('expenses').color, open);
  $('with-seat').replaceChildren(robot({ color: '#5f8f95' }), seatName(say('Con la skill', 'With the skill'), say('puede abrir la carpeta de gastos', 'can open the expenses folder')), closed);
  const paper = expenseNote(applied, applied);
  const policy = open ? element('div', 'policy', element('strong', '', say('Reglas de la casa', 'House rules')), ...RULES.map((rule, i) =>
    element('p', i + 1 < applied ? 'done' : i + 1 === applied ? 'done now' : '', element('i', 'rule-badge', String(i + 1)), element('span', '', rule.text()))))
    : element('p', 'desk-gap', say('La carpeta sigue cerrada.', 'The folder is still closed.'));
  $('with-desk').replaceChildren(policy, paper);
  const status = applied ? RULES[applied - 1].status() : open ? say('Las reglas ya están en su mesa. Ahora, a aplicarlas.', 'The rules are on its desk now. Time to apply them.') : say('De momento, las dos notas son iguales.', 'For now, both notes are the same.');
  $('rules-status').textContent = status;
  $('rules-next').textContent = !open ? say('Abrir la carpeta de gastos →', 'Open the expenses folder →') : applied < RULES.length ? say(`Aplicar la regla ${applied + 1} →`, `Apply rule ${applied + 1} →`) : say('Repetir ↺', 'Again ↺');
  $('rules-reset').disabled = !open;
  live('rules-live', applied && RULES[applied - 1].text(), status, paper.querySelector('.total').innerText);
  if (!move) return;
  if (rulesStep === 1) travel(policy, place(closed));
  if (applied) for (const badge of paper.querySelectorAll('.fresh .rule-badge')) travel(badge, place(policy.querySelector('.now .rule-badge')));
}
$('rules-next').addEventListener('click', () => { rulesStep = (rulesStep + 1) % (RULES.length + 2); renderRules({ move: true }); });
$('rules-reset').addEventListener('click', () => { rulesStep = 0; renderRules(); $('rules-next').focus(); });

// ---------- 3 · The label decides (a scripted illustration) ----------
const TRIES = {
  first: { open: true, ok: true, when: () => say('La abre antes de empezar', 'Opens it before starting') },
  late: { open: true, ok: true, when: () => say('La abre a mitad de trabajo', 'Opens it halfway through') },
  never: { open: false, ok: false, when: () => say('No la abre', 'Does not open it') },
};
const LABELS = [
  { tab: () => say('Clara', 'Clear'), name: () => say('Política de gastos', 'Expense policy'), line: () => say('Reglas para reembolsar gastos de viaje. Úsala al preparar una nota de gastos.', 'Rules for reimbursing travel expenses. Use it when preparing an expense note.'), tries: ['first', 'first', 'first'],
    status: () => say('Dice qué es y cuándo usarla: es fácil de reconocer.', 'It says what it is and when to use it: easy to recognise.') },
  { tab: () => say('A medias', 'Half clear'), name: () => say('Política de gastos', 'Expense policy'), line: () => say('Notas varias de administración.', 'Assorted admin notes.'), tries: ['late', 'late', 'never'],
    status: () => say('El nombre ayuda, pero la línea no dice cuándo usarla. Puede llegar tarde o no llegar.', 'The name helps, but the line does not say when to use it. It may come late or not at all.') },
  { tab: () => say('Vaga', 'Vague'), name: () => say('Varios', 'Misc'), line: () => say('Cosas de la agencia.', 'Agency stuff.'), tries: ['never', 'late', 'never'],
    status: () => say('Las reglas están ahí, pero nada lo dice. Abrirla es una lotería.', 'The rules are in there, but nothing says so. Opening it is a lottery.') },
];
let labelIndex = 0, labelDone = false;
const labelTabs = LABELS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button'; button.dataset.i18nIgnore = '';
  button.addEventListener('click', () => { labelIndex = i; labelDone = false; renderLabel(); });
  return button;
});
$('label-tabs').append(...labelTabs);
function renderLabel({ move = false } = {}) {
  const l = LABELS[labelIndex], color = skill('expenses').color;
  labelTabs.forEach((button, i) => { button.textContent = LABELS[i].tab(); button.setAttribute('aria-pressed', String(i === labelIndex)); });
  const card = $('label-card');
  card.style.setProperty('--folder', color);
  card.replaceChildren(element('b', '', say('LO ÚNICO QUE VE EL MODELO', 'ALL THE MODEL SEES')), element('strong', '', l.name()), element('p', '', l.line()));
  const tries = l.tries.map((key, i) => {
    const t = TRIES[key], title = say(`Intento ${i + 1}`, `Try ${i + 1}`);
    if (!labelDone) return element('div', 'try waiting', element('b', '', title), folder(l.name(), color), element('p', '', say('Sin empezar', 'Not started')));
    const node = element('div', 'try' + (t.ok ? '' : ' wrong') + (move ? ' arriving' : ''), element('b', '', title), folder(l.name(), color, t.open), element('p', '', t.when()),
      element('p', 'try-result', t.ok ? say('✓ Nota con las reglas', '✓ Note with the rules') : say('✗ Nota sin las reglas', '✗ Note without the rules')));
    node.style.setProperty('--delay', i * 350 + 'ms');
    return node;
  });
  $('label-tries').replaceChildren(...tries);
  $('label-status').textContent = labelDone ? l.status() : say('¿Abrirá la carpeta al leer «prepara la nota de gastos»?', 'Will it open the folder when it reads “prepare the expense note”?');
  $('label-next').textContent = !labelDone ? say('Dar el encargo tres veces →', 'Give the job three times →') : labelIndex < LABELS.length - 1 ? say('Probar otra etiqueta →', 'Try another label →') : say('Repetir ↺', 'Again ↺');
  live('label-live', l.name(), l.line(), ...(labelDone ? l.tries.map(key => TRIES[key].when()) : []), $('label-status').textContent);
}
$('label-next').addEventListener('click', () => {
  if (labelDone) { labelIndex = (labelIndex + 1) % LABELS.length; labelDone = false; } else labelDone = true;
  renderLabel({ move: true });
});

// ---------- The office of scenes 4 and 5: the agent's desk, the cable and accounting ----------
const smallNote = (total, ok) => note('small-note' + (ok ? '' : ' wrong'), say('NOTA DE GASTOS', 'EXPENSE NOTE'), element('strong', '', euros(total)), paragraph(ok ? say('✓ con las reglas', '✓ with the rules') : say('✗ sin las reglas', '✗ without the rules')));
function office(root, { words, mood, seatExtra = [], agent = [], cable = true, gate = [], server = [], serverAbout }) {
  const agentDesk = element('div', 'paper-desk', ...agent), serverDesk = element('div', 'paper-desk violet', ...server);
  root.replaceChildren(
    element('div', 'office-side', element('div', 'seat', robot({ mood }), speech(words), ...seatExtra), agentDesk),
    element('div', 'cable' + (cable ? '' : ' unplugged') + (gate.length ? ' stopped' : ''), element('span', 'cable-tag', cable ? 'MCP' : say('sin enchufe', 'no plug')), ...gate),
    element('div', 'office-side', element('div', 'seat', person({ color: '#7a6aa0' }), seatName(say('Contabilidad', 'Accounting'), serverAbout)), serverDesk));
  return { agentDesk, serverDesk };
}

// ---------- 4 · Knowing and being able to ----------
const KITS = [
  { skill: true, tab: () => say('Solo la skill', 'Only the skill'), start: () => say('Tengo las reglas.', 'I have the rules.'), words: () => say('La nota está lista. Tendrás que enviarla tú.', 'The note is ready. You will have to send it.'), status: () => say('Sabe, pero no puede: no hay por dónde enviarla.', 'It knows, but it cannot: there is no way to send it.') },
  { server: true, tab: () => say('Solo la herramienta', 'Only the tool'), start: () => say('Puedo enviar cosas a contabilidad.', 'I can send things to accounting.'), words: () => say('Nota enviada.', 'Note sent.'), status: () => say('Puede, pero no sabe: llega una nota con propinas y sin separar la tasa.', 'It can, but it does not know: a note arrives with tips in it and the tax not split out.') },
  { skill: true, server: true, tab: () => say('Las dos', 'Both'), start: () => say('Tengo las reglas y puedo enviar.', 'I have the rules and I can send.'), words: () => say('Nota hecha con las reglas, y enviada.', 'Note made with the rules, and sent.'), status: () => say('Sabe y puede: la nota llega como la quiere contabilidad.', 'It knows and it can: the note arrives the way accounting wants it.') },
];
let kit = 0, kitDone = false;
const kitTabs = KITS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button'; button.dataset.i18nIgnore = '';
  button.addEventListener('click', () => { kit = i; kitDone = false; renderKit(); });
  return button;
});
$('kit-tabs').append(...kitTabs);
function renderKit({ move = false } = {}) {
  const k = KITS[kit], sent = kitDone && k.server, paper = kitDone && smallNote(k.skill ? RESULT : RECEIPTS, Boolean(k.skill));
  kitTabs.forEach((button, i) => { button.textContent = KITS[i].tab(); button.setAttribute('aria-pressed', String(i === kit)); });
  const job = note('job', say('EL ENCARGO', 'THE JOB'), paragraph(say('Prepara la nota de gastos y envíasela a contabilidad.', 'Prepare the expense note and send it to accounting.')));
  const { agentDesk } = office($('kit-office'), {
    words: kitDone ? k.words() : k.start(), cable: Boolean(k.server), seatExtra: k.skill ? [folder(say('Gastos', 'Expenses'), skill('expenses').color, kitDone)] : [],
    agent: [job, ...(paper && !sent ? [paper] : [])], server: [sent ? paper : element('p', 'desk-gap', kitDone ? say('No llega nada.', 'Nothing arrives.') : say('Esperando la nota.', 'Waiting for the note.'))],
    serverAbout: k.server ? say('ofrece: ver el presupuesto y recibir notas', 'offers: check the budget and receive notes') : say('sin conexión', 'not connected'),
  });
  const status = kitDone ? k.status() : say('¿Qué pasará con la nota?', 'What will happen to the note?');
  $('kit-status').textContent = status;
  $('kit-next').textContent = !kitDone ? say('Dar el encargo →', 'Give the job →') : kit < KITS.length - 1 ? say('Probar con otra cosa →', 'Try with something else →') : say('Repetir ↺', 'Again ↺');
  live('kit-live', k.tab(), kitDone && k.words(), status);
  if (move && paper) travel(paper, place(sent ? agentDesk : $('kit-office').querySelector('.folder')), { duration: 950 });
}
$('kit-next').addEventListener('click', () => {
  if (kitDone) { kit = (kit + 1) % KITS.length; kitDone = false; } else kitDone = true;
  renderKit({ move: true });
});

// ---------- 5 · Permission before sending ----------
let sendStep = 'ready'; // ready · budget · asked · sent · kept
function renderSend({ move = false } = {}) {
  const ask = $('send-ask').checked, over = euros(RESULT - BUDGET), sent = sendStep === 'sent';
  const paper = smallNote(RESULT, true);
  const budget = note('small-note budget', say('PRESUPUESTO APROBADO', 'APPROVED BUDGET'), element('strong', '', euros(BUDGET)), paragraph(say(`La nota se pasa en ${over}`, `The note is ${over} over`)));
  const receipt = element('p', 'receipt', say('Recibida: NG‑0042', 'Received: NG‑0042'));
  const words = {
    ready: () => say('La nota está lista. Miro el presupuesto.', 'The note is ready. I will check the budget.'), budget: () => say('Se pasa del presupuesto.', 'It is over budget.'),
    asked: () => say('Quiero enviarla. Espero tu respuesta.', 'I want to send it. I am waiting for your answer.'), kept: () => say('De acuerdo: no la envío.', 'All right: I will not send it.'),
    sent: () => ask ? say('Enviada, con tu permiso.', 'Sent, with your permission.') : say(`Enviada. Ojo: se pasa en ${over}.`, `Sent. Note: it is ${over} over.`),
  }[sendStep]();
  const status = {
    ready: () => ask ? say('Mismo encargo, ahora con un control antes de enviar.', 'Same job, now with a check before sending.') : say('Sin control: el agente llega hasta el final solo.', 'No check: the agent goes all the way on its own.'),
    budget: () => say(`Contabilidad contesta: hay ${euros(BUDGET)}. ¿Qué hará el agente?`, `Accounting answers: there is ${euros(BUDGET)}. What will the agent do?`),
    asked: () => say('El arnés detiene el envío. Preparar no es enviar: decides tú.', 'The harness stops the sending. Preparing is not sending: you decide.'),
    kept: () => say('No ha salido nada. Puedes revisar la nota con calma.', 'Nothing has gone out. You can look at the note calmly.'),
    sent: () => ask ? say('Sale después de tu respuesta, y el recibo confirma que llegó.', 'It goes out after your answer, and the receipt confirms that it arrived.') : say('Te avisa cuando ya está enviada. No hay vuelta atrás.', 'It tells you once it has been sent. There is no way back.'),
  }[sendStep]();
  const before = $('send-office').querySelector('.small-note:not(.budget)'), from = before && place(before);
  const gate = sendStep === 'asked' ? [element('div', 'gate', person(), element('b', '', say('TÚ DECIDES', 'YOU DECIDE')), paper, element('p', 'gate-question', say(`¿Enviarla? Se pasa en ${over}.`, `Send it? It is ${over} over.`)))] : [];
  if (gate.length) { gate[0].tabIndex = -1; gate[0].setAttribute('role', 'group'); gate[0].setAttribute('aria-label', say('Permiso para enviar', 'Permission to send')); }
  const { serverDesk } = office($('send-office'), {
    words, gate, serverAbout: say('ve el presupuesto y recibe notas', 'checks the budget and receives notes'),
    agent: [...(sent || gate.length ? [] : [paper]), ...(sendStep === 'ready' ? [] : [budget])],
    server: sent ? [paper, receipt] : [element('p', 'desk-gap', say('Aquí no ha llegado nada.', 'Nothing has arrived here.'))],
  });
  $('send-status').textContent = status;
  $('send-deny').hidden = sendStep !== 'asked';
  $('send-next').textContent = {
    ready: () => say('Consultar el presupuesto →', 'Check the budget →'), budget: () => say('Seguir con el envío →', 'Go on with the sending →'), asked: () => say('Permitir el envío', 'Allow the sending'),
    kept: () => say('Repetir ↺', 'Again ↺'), sent: () => ask ? say('Repetir ↺', 'Again ↺') : say('Repetir, con permiso →', 'Again, with permission →'),
  }[sendStep]();
  live('send-live', words, status);
  if (!move) return;
  if (sendStep === 'budget') travel(budget, place(serverDesk));
  if (['asked', 'sent', 'kept'].includes(sendStep) && from) travel(paper, from);
}
$('send-next').addEventListener('click', event => {
  const question = () => $('send-office').querySelector('.gate').focus({ preventScroll: true });
  if (sendStep === 'asked' && event.detail > 1) return question(); // the second half of a double click is not a permission
  if (sendStep === 'sent' && !$('send-ask').checked) { $('send-ask').checked = true; sendStep = 'ready'; }
  else sendStep = { ready: 'budget', budget: $('send-ask').checked ? 'asked' : 'sent', asked: 'sent', sent: 'ready', kept: 'ready' }[sendStep];
  renderSend({ move: sendStep !== 'ready' });
  // The question takes the focus: a hurried Enter must not grant permission either.
  if (sendStep === 'asked') question();
});
$('send-deny').addEventListener('click', () => { sendStep = 'kept'; renderSend({ move: true }); $('send-next').focus(); });
$('send-ask').addEventListener('change', () => { sendStep = 'ready'; renderSend(); });

// ---------- To know more ----------
const policyHead = () => say(`---
name: politica-de-gastos
description: Reglas de Brújula para clasificar y reembolsar gastos de viaje. Úsala al revisar recibos, preparar notas de gasto o calcular reembolsos.
---`, `---
name: politica-de-gastos
description: Brújula rules for sorting and reimbursing travel expenses. Use it when checking receipts, preparing expense notes or working out reimbursements.
---`);
const policyBody = () => say(`# Política de gastos de viaje de Brújula

Contabilidad solo acepta notas de gasto que sigan estas reglas.

## Categorías

Usa estas seis: comida, transporte, coche, alojamiento, ocio y tasas.

- coche: gasolina, alquiler de coches y parking. No van en transporte.
- tasas: tasas turísticas, aunque vengan dentro de otra factura.
  Sepáralas en su propia fila.
- alojamiento: hoteles, sin la tasa turística.

## Lo que no se reembolsa

- Propinas. Se reembolsa el importe sin ellas.
- Ocio por encima del tope: como máximo 25 € por persona y actividad.
  En este viaje eran 4 personas: el tope es 100 € por recibo de ocio.

## Formato de la nota

Una fila por recibo, el total de cada categoría y una última línea:

**Total a reembolsar: N €**`, `# Brújula travel expense policy

Accounting only accepts expense notes that follow these rules.

## Categories

Use these six: food, transport, car, lodging, leisure and taxes.

- car: petrol, car hire and parking. They do not go in transport.
- taxes: city taxes, even when they come inside another invoice.
  Put them on their own row.
- lodging: hotels, without the city tax.

## Not reimbursed

- Tips. The amount without them is reimbursed.
- Leisure above the cap: at most €25 per person and activity.
  On this trip there were 4 people: the cap is €100 per leisure receipt.

## Note format

One row per receipt, the total of each category and a last line:

**Total to reimburse: N €**`);
function renderMore() {
  $('policy-head').textContent = policyHead();
  $('policy-text').textContent = policyBody();
  $('without-final').replaceChildren(...answer(say('He guardado la nota en `gastos.md`, agrupada en transporte, alojamiento, comidas y ocio. El total es de **3.616,36 €**.\nHe dejado el ocio aparte, como pendiente de confirmar: no sé si lo paga la empresa. Antes de enviarla, conviene que alguien lo revise.', 'I saved the note in `gastos.md`, grouped into transport, lodging, meals and leisure. The total is **€3,616.36**.\nI left leisure apart, pending confirmation: I do not know if the company pays for it. Someone should check it before it is sent.')));
  $('skill-final').replaceChildren(...answer(say('He guardado la nota en `gastos.md` según la política de gastos de Brújula. He quitado 9,10 € de propinas y 4 € de exceso en el kart, y he separado la tasa turística del hotel.\nTotal a reembolsar: **3.603,26 €**.', 'I saved the note in `gastos.md` following the Brújula expense policy. I took out €9.10 of tips and €4 over the cap on the karting, and put the hotel’s city tax on its own row.\nTotal to reimburse: **€3,603.26**.')));
  $('skill-tree').replaceChildren(...[
    ['politica-de-gastos/'], ['├─ SKILL.md', say('la etiqueta y las instrucciones', 'the label and the instructions')],
    ['├─ consulta/'], ['│  └─ dietas-por-pais.md', say('solo si el viaje es a otro país', 'only if the trip is abroad')],
    ['├─ plantillas/'], ['│  └─ nota-de-gastos.md', say('el formato que pide contabilidad', 'the format accounting asks for')],
    ['└─ programas/'], ['   └─ sumar-recibos.py', say('un programa que el modelo ejecuta', 'a program the model runs')],
  ].map(([path, about]) => element('span', 'tree-line', element('span', '', path), ...(about ? [element('small', '', about)] : []))));
  $('session-steps').replaceChildren(...[
    say('Abre la skill `politica-de-gastos`. El arnés le pone el manual en la mesa.', 'Opens the `politica-de-gastos` skill. The harness puts the handbook on its desk.'),
    say('Mira qué hay en la carpeta.', 'Looks at what is in the folder.'),
    say('Pide las instrucciones de uso de `enviar_nota` y `presupuesto_restante`.', 'Asks how to use `enviar_nota` and `presupuesto_restante`.'),
    say('Lee todos los recibos.', 'Reads all the receipts.'),
    say('Usa `presupuesto_restante`: aprobado 3.200,00 €, gastado 0,00 €.', 'Uses `presupuesto_restante`: approved €3,200.00, spent €0.00.'),
    say('Escribe el archivo `gastos.md`.', 'Writes the file `gastos.md`.'),
    say('Usa `enviar_nota` con un total de 3.603,26 €. Con el permiso activado, el arnés para aquí y te pregunta.', 'Uses `enviar_nota` with a total of €3,603.26. With permission turned on, the harness stops here and asks you.'),
    say('Contabilidad responde: nota NG-0042 recibida; la revisará en 5 días hábiles.', 'Accounting replies: note NG-0042 received; it will be reviewed within 5 working days.'),
    say('Te responde, y avisa de que se pasa en 403,26 € del presupuesto.', 'Answers you, and points out that it is €403.26 over the budget.'),
  ].map(text => element('li', '', ...inline(text))));
}

function renderAll() { renderDesk(); renderRules(); renderLabel(); renderKit(); renderSend(); renderMore(); }
document.addEventListener('languagechange', renderAll);
renderAll();
