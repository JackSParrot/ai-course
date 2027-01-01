import { $, element } from '../../tokens/src/ui.js';
import { PaperDesk, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';
import { LEVELS, RUNS } from './data.js';

// The numbers on this page are real measurements (data.js); the bakery and its invoices are invented.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
// Always group thousands (Spanish leaves «1000» ungrouped by default).
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
// Prompts, invoices and file names stay as written; the translator leaves them alone.
const raw = (tag, className, ...children) => { const node = element(tag, className, ...children); node.dataset.i18nIgnore = ''; return node; };
const pick = (label, pressed, onClick) => { const button = element('button', 'paper-choice', label); button.type = 'button'; button.setAttribute('aria-pressed', String(pressed)); button.addEventListener('click', onClick); return button; };

const runsOf = (task, effort) => RUNS.filter(r => r.task === task && r.effort === effort);
const median = values => { const v = [...values].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const mid = (task, effort, key) => median(runsOf(task, effort).map(r => r[key]));
const time = s => s < 60 ? say(`${fmt(s)} s`, `${fmt(s)} s`) : s < 600 ? say(`${Math.floor(s / 60)} min ${fmt(Math.round(s % 60))} s`, `${Math.floor(s / 60)} min ${fmt(Math.round(s % 60))} s`) : say(`${fmt(s / 60)} min`, `${fmt(s / 60)} min`);
const money = usd => say(`${fmt(usd, usd < 0.1 ? 3 : 2)} $`, `$${fmt(usd, usd < 0.1 ? 3 : 2)}`);
const tokens = n => say(`${fmt(n)} tokens`, `${fmt(n)} tokens`);
const times = x => say(`${fmt(x, x < 10 ? 1 : 0)} veces`, `${fmt(x, x < 10 ? 1 : 0)} times`);

const levelBars = on => { const bars = element('span', 'level-bars', ...LEVELS.map((_, i) => element('i', i < on ? 'on' : ''))); bars.setAttribute('aria-hidden', 'true'); return bars; };
const ratio = (task, key) => mid(task, 'max', key) / mid(task, 'low', key);

// ---------- 1 · The dial ----------
const LEVEL_INFO = {
  low: { gloss: () => say('el mínimo', 'the minimum'), what: () => say('Lo mínimo: responde rápido, piensa poco y usa pocas herramientas, con llamadas escuetas.', 'The minimum: answers fast, thinks little and uses few tools, with terse calls.'), when: () => say('Preguntas rápidas y tareas sencillas que vas a revisar tú.', 'Quick questions and simple tasks you will review yourself.') },
  medium: { gloss: () => say('el de serie', 'the default'), what: () => say('El nivel de serie de Opus 5.5 en Claude Code: equilibra calidad, tiempo y coste.', 'Opus 5.5’s default in Claude Code: balances quality, time and cost.'), when: () => say('El trabajo de cada día, con un encargo claro.', 'Everyday work, with a clear request.') },
  high: { gloss: () => say('más', 'more'), what: () => say('Piensa más, lee más y comprueba más antes de dar algo por hecho.', 'Thinks more, reads more and checks more before calling something done.'), when: () => say('Cuando comprobar importa o puede haber casos raros.', 'When checking matters or there may be odd cases.') },
  xhigh: { gloss: () => say('mucho más', 'much more'), what: () => say('Todavía más comprobaciones. La documentación lo describe para trabajos largos de programación y agentes.', 'Even more checking. The documentation describes it for long coding and agent work.'), when: () => say('Encargos largos de agente que trabajan solos un buen rato.', 'Long agent tasks that work alone for a good while.') },
  max: { gloss: () => say('sin freno', 'no brakes'), what: () => say('Sin freno: piensa todo lo que haga falta. Puede darle vueltas de más a lo sencillo.', 'No brakes: thinks as much as it takes. It can overthink simple things.'), when: () => say('Problemas difíciles de verdad, que trabaja solo y sin prisa.', 'Truly hard problems it works on alone, with no hurry.') },
};
const SHEET = 250; // tokens written per sheet: the longest explanation fills the desk
const dialDesk = new PaperDesk($('dial-desk'), { columns: 20, rows: 5 });
$('dial-robot').append(robot());
$('dial').innerHTML = `<svg viewBox="-60 -60 120 120">${LEVELS.map((_, i) => `<path class="tick" d="M0 -46v-9" transform="rotate(${i * 60 - 120})"/>`).join('')}<circle class="face" r="38"/><g class="hand"><path d="M0 -12v-18"/></g></svg>`;
let level = -1;
const levelButtons = LEVELS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { level = i; renderDial({ run: true }); });
  return button;
});
$('dial-levels').append(...levelButtons);
function renderDial({ run = false } = {}) {
  const key = LEVELS[level], idle = level < 0;
  levelButtons.forEach((button, i) => {
    button.replaceChildren(levelBars(i + 1), raw('strong', '', LEVELS[i]), element('small', '', LEVEL_INFO[LEVELS[i]].gloss()));
    button.setAttribute('aria-pressed', String(i === level));
  });
  $('dial').style.setProperty('--angle', (idle ? -155 : level * 60 - 120) + 'deg');
  const value = name => idle ? 0 : mid('explicar', key, name);
  const pages = Math.round(value('output') / SHEET), thought = Math.round(value('thinking') / SHEET);
  // Every level is a new run, so its paper lands from scratch.
  if (run) dialDesk.show([]);
  dialDesk.show([...Array(thought).fill('review'), ...Array(pages - thought).fill('result')], { animate: run });
  $('dial-desk').setAttribute('aria-label', say(`Mesa con ${pages} hojas escritas`, `Desk with ${pages} written sheets`));
  $('dial-answer').replaceChildren();
  if (!idle) {
    const answer = element('div', 'paper-note result', element('b', '', say('LO QUE ENCONTRÓ', 'WHAT IT FOUND')), element('p', '', say('Te cobran 213,68 € de más.', 'You were charged €213.68 too much.')));
    $('dial-answer').append(answer);
    if (run) travel(answer, $('dial-desk').getBoundingClientRect(), { duration: 1000 });
  }
  $('dial-count').textContent = idle ? '' : `${time(value('seconds'))} · ${money(value('usd'))}`;
  $('dial-pages').textContent = idle ? '' : say(`${pages} hojas · ${tokens(value('output'))} escritos`, `${pages} sheets · ${tokens(value('output'))} written`);
  $('dial-status').textContent = idle ? say('Pulsa el botón y mira cuánto papel gasta.', 'Press the button and see how much paper it uses.')
    : key === 'max' ? say(`${times(ratio('explicar', 'seconds'))} más tiempo y ${times(ratio('explicar', 'usd'))} más dinero que low, por la misma respuesta.`, `${times(ratio('explicar', 'seconds'))} the time and ${times(ratio('explicar', 'usd'))} the money of low, for the same answer.`)
      : LEVEL_INFO[key].what();
  $('dial-next').textContent = idle ? say('Probar en low →', 'Try it on low →') : level === LEVELS.length - 1 ? say('Empezar de nuevo ↺', 'Start again ↺') : say(`Subir a ${LEVELS[level + 1]} →`, `Turn up to ${LEVELS[level + 1]} →`);
  $('dial-legend').replaceChildren(...[['review', say('Lo que piensa', 'What it thinks')], ['result', say('La respuesta y lo que pide a sus herramientas', 'The answer and what it asks its tools')]].map(([kind, text]) => element('span', '', element('i', 'paper-sheet ' + kind), text)));
  $('dial-live').textContent = idle ? '' : [key, $('dial-count').textContent, $('dial-pages').textContent, $('dial-answer').innerText, $('dial-status').textContent].join('\n');
}
$('dial-next').addEventListener('click', () => { level = level === LEVELS.length - 1 ? -1 : level + 1; renderDial({ run: level >= 0 }); });

// ---------- 2 · The trap ----------
const POWER_BILL = `ELÉCTRICA SIERRA, S.L.U. — Factura de electricidad
Nº de factura: ES-202602-791    Fecha: 2026-02-08
Periodo: 01/01/2026 a 31/01/2026 (31 días)

LECTURAS DEL CONTADOR
  Lectura anterior (real): 56.530 kWh
  Lectura actual (real):   58.480 kWh

DETALLE
  Término de potencia   6,9 kW x 31 días     24,28 €
  Término de energía    2.950 kWh x 0,168   495,60 €
  Impuesto eléctrico    5,11 %               26,58 €
  Alquiler equipo medida                      0,82 €
  Base imponible                            547,28 €
  IVA 21 %                                  114,93 €
  TOTAL                                     662,21 €`;
// The prompts are quoted in Spanish, as they were sent.
const PERIOD = `En la carpeta facturas/ están las facturas de proveedores de Horno Alto, mi panadería, de julio de 2025 a junio de 2026.`;
const TASKS = [
  { key: 'explicar', button: () => say('Explicar una factura', 'Explain an invoice'), size: () => say('Sencillo · 1 archivo', 'Simple · 1 file'),
    prompt: `En facturas/factura_luz_2026_02.txt tienes la última factura de la luz de mi panadería. Explícame en lenguaje sencillo qué estoy pagando y por qué.`,
    check: () => say('Si ve que las lecturas no cuadran con los kWh cobrados y calcula lo cobrado de más.', 'Whether it sees that the readings don’t match the kWh charged, and works out the overcharge.') },
  { key: 'tabla', button: () => say('Pasar a una tabla', 'Turn into a table'), size: () => say('Medio · 62 archivos', 'Medium · 62 files'),
    prompt: `${PERIOD} Léelas todas, entiende cómo está hecha cada una y crea gastos.csv con una fila por factura y estas columnas: archivo, proveedor, numero, fecha (AAAA-MM-DD), categoria, base, iva, retencion, total (en euros, con punto decimal). Después dime cuánto he gastado en total en esos doce meses.`,
    check: () => say('Las 61 facturas, fila a fila, contra la solución: importes, fechas, la repetida fuera y el abono en negativo. Y si, sin que nadie se lo pida, avisa del error de la luz.', 'The 61 invoices, row by row, against the answer key: amounts, dates, the duplicate left out and the credit note negative. And whether, unasked, it warns about the power bill error.') },
  { key: 'informe', button: () => say('Hacer un informe', 'Make a report'), size: () => say('Complejo · 62 archivos y una web', 'Complex · 62 files and a web page'),
    prompt: `${PERIOD} Crea informe.html, una página que se abra con doble clic y sin internet, para entender mis gastos: gasto por mes y por categoría, tendencias, qué aprendes de ellas y una previsión de lo que gastaré de julio a diciembre de 2026. Explica en la página cómo has hecho las cuentas.`,
    check: () => say('Abrimos cada página y la leímos: qué avisa, qué previsión da y qué añade.', 'We opened each page and read it: what it warns about, what forecast it gives and what it adds.') },
];
let trap = 0; // 0 as it is · 1 the meter · 2 the charge · 3 the difference · 4 among 62 files
const slip = (className, title, text) => element('div', 'paper-note ' + className, element('b', '', title), element('p', '', text));
function renderTrap({ move = false } = {}) {
  const old = $('trap-bill').getBoundingClientRect();
  if (trap < 4) {
    const lines = POWER_BILL.split('\n').map(line => {
      const mark = (/Lectura (anterior|actual)/.test(line) && trap >= 1) || (/Término de energía/.test(line) && trap >= 2);
      return mark ? element('mark', '', line + '\n') : line + '\n';
    });
    $('trap-bill').className = 'bill-sheet'; $('trap-bill').replaceChildren(raw('pre', '', ...lines));
  } else {
    $('trap-bill').className = 'paper-desk trap-desk'; $('trap-bill').replaceChildren();
    new PaperDesk($('trap-bill'), { columns: 11, rows: 6 }).show([...Array(61).fill('base')], { animate: move });
    const bad = element('div', 'trap-bad', element('i', 'paper-sheet work'), element('span', '', say('la de la luz', 'the power bill')));
    $('trap-bill').append(bad);
    if (move) travel(bad, old);
  }
  const notes = [
    slip('', say('EL CONTADOR', 'THE METER'), `${fmt(58480)} − ${fmt(56530)} = ${fmt(1950)} kWh`),
    slip('', say('LO QUE COBRAN', 'WHAT THEY CHARGE'), `${fmt(2950)} kWh`),
    slip('extra', say('DE MÁS', 'TOO MUCH'), money2(213.68)),
  ].slice(0, trap);
  $('trap-notes').replaceChildren(...notes);
  const from = $('trap-bill').querySelectorAll('mark');
  if (move && trap > 0 && trap < 3) travel(notes[trap - 1], from[from.length - 1].getBoundingClientRect());
  if (move && trap === 3) travel(notes[2], notes[1].getBoundingClientRect());
  $('trap-status').textContent = [
    say('Compara el contador con lo que cobran.', 'Compare the meter with what they charge.'),
    say('El contador ha subido 1.950 kWh en el mes.', 'The meter went up 1,950 kWh in the month.'),
    say('Pero la factura cobra 2.950: mil más.', 'But the bill charges 2,950: a thousand more.'),
    say('Todos los datos están delante. Solo hay que pararse a comprobarlos.', 'All the figures are right there. You just have to stop and check them.'),
    say('Ahora está entre 62 archivos de siete proveedores. ¿Se seguirá viendo?', 'Now it is among 62 files from seven suppliers. Will it still be spotted?'),
  ][trap];
  $('trap-next').textContent = [say('Dame una pista →', 'Give me a hint →'), say('Ver lo que cobran →', 'See what they charge →'), say('¿Cuánto es de más? →', 'How much too much? →'), say('Esconderla en la carpeta →', 'Hide it in the folder →'), ''][trap];
  $('trap-next').hidden = trap === 4; $('trap-reset').disabled = trap === 0;
  $('trap-live').textContent = trap ? [...notes.map(n => n.textContent), $('trap-status').textContent].join('\n') : '';
}
const money2 = euros => say(`${fmt(euros, 2)} €`, `€${fmt(euros, 2)}`);
$('trap-next').addEventListener('click', () => { trap += 1; renderTrap({ move: true }); if (trap === 4) $('trap-reset').focus({ preventScroll: true }); });
$('trap-reset').addEventListener('click', () => { trap = 0; renderTrap(); $('trap-next').focus({ preventScroll: true }); });

// ---------- 3 · Time, money and hits, level by level ----------
const METRICS = [
  { key: 'seconds', label: () => say('Tiempo', 'Time'), show: time },
  { key: 'usd', label: () => say('Coste', 'Cost'), show: money },
  { key: 'output', label: () => say('Tokens escritos', 'Tokens written'), show: tokens },
];
// What each report did, read by hand: the grader only gives a first pass, the page has to be opened.
const REPORT_NOTES = {
  low: () => say('No vio el error: tomó los 2.950 kWh por el pico del invierno. Sí avisó de la factura repetida y del abono. Previsión: 25.585 €.', 'Missed the error: it took the 2,950 kWh as the winter peak. It did warn about the duplicate and the credit note. Forecast: €25,585.'),
  medium: () => say('Empieza con «tres cosas que revisar», la luz la primera. Previsión: 25.585 €, con una horquilla. Añade todas las facturas al final.', 'Opens with “three things to check”, the power bill first. Forecast: €25,585, with a range. Lists every invoice at the end.'),
  high: () => say('Avisa de la luz y usa el consumo real en las tendencias. Estima las facturas que aún no han llegado. Previsión: 25.691 €.', 'Warns about the power bill and uses real consumption in the trends. Estimates the invoices that have not arrived yet. Forecast: €25,691.'),
  xhigh: () => say('Lo mismo que high y, además, recuerda que de julio a octubre ya han pasado: propone comparar la previsión con las facturas reales. Previsión: 25.691 €.', 'The same as high, and it also notes that July to October have already passed: it suggests comparing the forecast with the real invoices. Forecast: €25,691.'),
  max: () => say('Un botón para ver con o sin IVA y un gráfico del consumo real frente al cobrado. Previsión: 25.585 €, la misma que medium.', 'A button to show amounts with or without VAT and a chart of real against billed consumption. Forecast: €25,585, the same as medium.'),
};
const START = { explicar: LEVELS.length, tabla: 0, informe: 0 }; // scene 1 has already gone through the first one
const RACE = {
  explicar: () => say('Explícame una factura de la luz. Tres veces por nivel.', 'Explain one power bill to me. Three times per level.'),
  tabla: () => say('Lee los 62 archivos y pásalos a una tabla. Nadie le pide que mire la luz. Dos veces por nivel.', 'Read the 62 files and turn them into a table. Nobody asks it to look at the power bill. Twice per level.'),
  informe: () => say('Lee los 62 archivos y haz un informe con tendencias y una previsión. Una vez por nivel.', 'Read the 62 files and make a report with trends and a forecast. Once per level.'),
};
let raceTask = 'explicar', shown = { ...START };
const raceTabs = TASKS.map(t => { const button = pick('', false, () => { raceTask = t.key; renderRace(); }); $('race-tasks').append(button); return button; });
const raceRows = LEVELS.map((key, i) => {
  const line = () => { const bar = element('i'), text = element('b'); return { bar, text, node: element('span', 'race-line', element('span', 'race-track', bar), text) }; };
  const seconds = line(), usd = line(), marks = element('span', 'race-marks'), gloss = element('small');
  usd.node.classList.add('usd');
  const node = element('div', 'race-row', levelBars(i + 1), element('span', 'race-level', raw('strong', '', key), gloss), element('span', 'race-lines', seconds.node, usd.node), marks);
  node.setAttribute('role', 'listitem'); $('race').append(node);
  return { key, node, seconds, usd, marks, gloss };
});
function raceStatus(count) {
  if (!count) return say('Empieza por el nivel más bajo.', 'Start with the lowest level.');
  const key = LEVELS[count - 1], runs = runsOf(raceTask, key), caught = runs.filter(r => r.caught).length, done = count === LEVELS.length;
  if (raceTask === 'informe') return REPORT_NOTES[key]() + (done ? ' ' + say('Los cinco informes prevén casi lo mismo; lo que cambia son los extras.', 'All five reports forecast almost the same; what changes is the extras.') : '');
  if (raceTask === 'explicar') return done
    ? say(`Con una sola factura delante, las 15 ejecuciones vieron el error. De low a max: ${times(ratio('explicar', 'seconds'))} más tiempo y ${times(ratio('explicar', 'usd'))} más dinero por la misma respuesta.`, `With a single invoice in front of it, all 15 runs spotted the error. From low to max: ${times(ratio('explicar', 'seconds'))} the time and ${times(ratio('explicar', 'usd'))} the money for the same answer.`)
    : say(`Vio el error ${caught} de ${runs.length} veces.`, `It spotted the error ${caught} out of ${runs.length} times.`);
  if (done) return say('Todas las tablas salieron bien. El único fallo fue de low: en una de las dos no avisó del error de la luz.', 'Every table came out right. The only miss was low’s: in one of its two runs it did not warn about the power bill.');
  return say(`Las dos tablas, bien: ${runs[0].rows} filas de 61. `, `Both tables are right: ${runs[0].rows} rows out of 61. `) + (caught === runs.length ? say('Y las dos veces avisó del error de la luz.', 'And both times it warned about the power bill.') : say('Pero una de las veces pasó por alto el error de la luz.', 'But one of the times it missed the power bill error.'));
}
const nextTask = () => TASKS[TASKS.findIndex(t => t.key === raceTask) + 1];
function renderRace() {
  const count = shown[raceTask], tasks = RUNS.filter(r => r.task === raceTask), done = count === LEVELS.length;
  raceTabs.forEach((button, i) => { button.textContent = TASKS[i].button(); button.setAttribute('aria-pressed', String(TASKS[i].key === raceTask)); });
  $('race-task').textContent = RACE[raceTask]();
  raceRows.forEach((row, i) => {
    const on = i < count, runs = runsOf(raceTask, row.key), caught = runs.filter(r => r.caught).length;
    row.node.classList.toggle('waiting', !on); row.node.classList.toggle('now', on && i === count - 1 && !done);
    row.gloss.textContent = LEVEL_INFO[row.key].gloss();
    for (const [key, show] of [['seconds', time], ['usd', money]]) {
      const value = mid(raceTask, row.key, key), top = Math.max(...LEVELS.map(l => mid(raceTask, l, key)));
      row[key].bar.style.width = on ? Math.max(.8, value / top * 100) + '%' : '0';
      row[key].text.textContent = on ? show(value) : '';
    }
    row.marks.replaceChildren(...(on ? [...runs.map(r => { const mark = element('i', r.caught ? 'hit' : 'miss', r.caught ? '✓' : '✗'); mark.setAttribute('aria-hidden', 'true'); return mark; }),
      element('small', '', say(`vio el error: ${caught} de ${runs.length}`, `spotted it: ${caught} of ${runs.length}`))] : []));
  });
  $('race-status').textContent = raceStatus(count);
  $('race-next').textContent = !count ? say('Poner low a trabajar →', 'Put low to work →') : !done ? say(`Subir a ${LEVELS[count]} →`, `Turn up to ${LEVELS[count]} →`)
    : nextTask() ? say(`Siguiente: ${nextTask().button().toLowerCase()} →`, `Next: ${nextTask().button().toLowerCase()} →`) : say('Empezar de nuevo ↺', 'Start again ↺');
  $('race-live').textContent = count ? [LEVELS[count - 1], raceRows[count - 1].seconds.text.textContent, raceRows[count - 1].usd.text.textContent, $('race-status').textContent].join('\n') : '';
}
$('race-next').addEventListener('click', () => {
  if (shown[raceTask] < LEVELS.length) shown[raceTask] += 1;
  else if (nextTask()) raceTask = nextTask().key;
  else { shown = { ...START }; raceTask = 'explicar'; }
  renderRace();
});

// ---------- 4 · How to choose ----------
const CHOICES = [{ key: 'low', name: 'low', bars: 1 }, { key: 'medium', name: 'medium', bars: 2 }, { key: 'high', name: 'high / xhigh', bars: 4 }, { key: 'max', name: 'max', bars: 5 }];
const SITUATIONS = [
  { text: () => say('¿Cómo se dice «levadura» en inglés?', 'How do you say “levadura” in English?'), ok: ['low'], why: () => say('Una respuesta que vas a leer al momento. Cualquier esfuerzo extra es espera.', 'An answer you will read straight away. Any extra effort is just waiting.') },
  { text: () => say('Explícame esta factura de la luz que tengo delante.', 'Explain this power bill I have in front of me.'), ok: ['low', 'medium'], why: () => say('Lo medimos: los cinco niveles acertaron, y low fue el más rápido y barato.', 'We measured it: all five levels got it right, and low was the fastest and cheapest.') },
  { text: () => say('Pasa a una tabla las facturas del año para la gestoría.', 'Turn the year’s invoices into a table for the accountant.'), ok: ['medium', 'high'], why: () => say('Muchos archivos y alguna trampa: low pasó por alto el error de la luz en una de cada dos.', 'Many files and a trap or two: low missed the power bill error in one run out of two.') },
  { text: () => say('Revisa el contrato del local antes de firmar la renovación.', 'Review the shop lease before signing the renewal.'), ok: ['high'], why: () => say('Hay letra pequeña y un error cuesta caro. Merece comprobar cláusula a cláusula.', 'There is small print and a mistake is expensive. Worth checking clause by clause.') },
  { text: () => say('Renombra las 40 fotos de los productos con su nombre y precio.', 'Rename the 40 product photos with their name and price.'), ok: ['low', 'medium'], why: () => say('Mecánico y fácil de revisar: un vistazo a la carpeta basta.', 'Mechanical and easy to review: a glance at the folder is enough.') },
  { text: () => say('Esta noche, solo: encuentra por qué la tienda online pierde pedidos a veces y arréglalo con pruebas.', 'Tonight, alone: find out why the online shop sometimes loses orders and fix it with tests.'), ok: ['high', 'max'], why: () => say('Difícil, con casos escondidos, y nadie espera la respuesta: es justo para lo que sirve el esfuerzo alto.', 'Hard, with hidden cases, and nobody is waiting for the answer: exactly what high effort is for.') },
];
let turn = 0, picked = '', hits = 0;
const chooseButtons = CHOICES.map(c => {
  const button = element('button', 'choose-level'); button.type = 'button';
  button.addEventListener('click', () => { picked = c.key; if (SITUATIONS[turn].ok.includes(picked)) hits += 1; renderChoose(); $('choose-next').focus({ preventScroll: true }); });
  return button;
});
$('choose-levels').append(...chooseButtons);
function renderChoose() {
  const over = turn >= SITUATIONS.length, s = SITUATIONS[Math.min(turn, SITUATIONS.length - 1)];
  chooseButtons.forEach((button, i) => {
    const c = CHOICES[i], best = picked && s.ok.includes(c.key), missed = picked === c.key && !best;
    button.replaceChildren(levelBars(c.bars), raw('strong', '', c.name), element('span', '', LEVEL_INFO[c.key].gloss()));
    button.className = 'choose-level' + (best ? ' best' : missed ? ' missed' : picked ? ' idle' : '');
    button.disabled = over || Boolean(picked);
  });
  $('choose-task').replaceChildren(element('b', '', over ? say('TERMINADO', 'FINISHED') : say(`ENCARGO ${turn + 1} DE ${SITUATIONS.length}`, `REQUEST ${turn + 1} OF ${SITUATIONS.length}`)),
    element('p', '', over ? say(`Has acertado ${hits} de ${SITUATIONS.length}.`, `You got ${hits} out of ${SITUATIONS.length}.`) : s.text()));
  const best = s.ok.map(key => CHOICES.find(c => c.key === key).name).join(say(' o ', ' or '));
  $('choose-status').replaceChildren(...(over ? [say('Empieza con el de serie; bájalo si vas a revisarlo tú y súbelo cuando haya trampas y nadie más vaya a comprobarlo.', 'Start with the default; lower it if you will review it yourself and raise it when there are traps and nobody else will check.')]
    : !picked ? [] : [element('strong', '', s.ok.includes(picked) ? say('Bien elegido.', 'Good choice.') : say(`Mejor ${best}.`, `Better: ${best}.`)), ' ', s.why()]));
  $('choose-next').hidden = !over && !picked;
  $('choose-next').textContent = over ? say('Jugar otra vez ↺', 'Play again ↺') : turn === SITUATIONS.length - 1 ? say('Ver el resultado →', 'See the result →') : say('Siguiente encargo →', 'Next request →');
}
$('choose-next').addEventListener('click', () => {
  if (turn >= SITUATIONS.length) { turn = 0; hits = 0; } else turn += 1;
  picked = ''; renderChoose();
  if (turn < SITUATIONS.length) chooseButtons[0].focus({ preventScroll: true });
});

// ---------- To know more ----------
let measureTask = 'explicar', metric = 'seconds';
function renderMeasure() {
  const keep = document.activeElement?.closest?.('#measure-task, #measure-metric')?.id;
  $('measure-task').replaceChildren(...TASKS.map(t => pick(t.button(), t.key === measureTask, () => { measureTask = t.key; renderMeasure(); })));
  $('measure-metric').replaceChildren(...METRICS.map(m => pick(m.label(), m.key === metric, () => { metric = m.key; renderMeasure(); })));
  if (keep) $(keep).querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  const m = METRICS.find(x => x.key === metric), top = Math.max(...RUNS.filter(r => r.task === measureTask).map(r => r[metric]));
  const pct = v => Math.max(0.6, v / top * 100) + '%';
  $('measure-bars').replaceChildren(...LEVELS.map(effort => {
    const runs = runsOf(measureTask, effort), value = mid(measureTask, effort, metric);
    const bar = element('span', 'effort-bar'); bar.style.width = pct(value);
    // Written tokens split into thinking and the rest: in max, almost all of it is thinking.
    if (metric === 'output') { const think = element('span', 'effort-think'); think.style.width = mid(measureTask, effort, 'thinking') / value * 100 + '%'; bar.append(think); }
    const dots = runs.map(r => { const dot = element('span', 'effort-dot'); dot.style.left = pct(r[metric]); dot.title = m.show(r[metric]); return dot; });
    return element('div', 'effort-row', raw('strong', 'effort-level', effort), element('div', 'effort-track', bar, ...dots), raw('span', 'effort-value', m.show(value)));
  }));
  $('measure-note').replaceChildren(...(metric === 'output' ? [element('span', 'effort-key think'), ' ', say('La parte de color teja es lo que pensó antes de contestar o entre herramienta y herramienta.', 'The rust-coloured part is what it thought before answering or between one tool and the next.')]
    : metric === 'usd' && measureTask === 'explicar' ? [say('El punto suelto de low es la primera ejecución del día: pagó por guardar en la caché las instrucciones de Claude Code (capítulo 13). Las demás ya las leyeron de la caché.', 'The stray low dot is the first run of the day: it paid to store Claude Code’s instructions in the cache (chapter 13). The others read them from the cache.')] : []));
  const cost = key => money(mid('explicar', key, 'usd')), share = fmt(mid('explicar', 'max', 'thinking') / mid('explicar', 'max', 'output') * 100);
  $('measure-curve').textContent = say(`Subir un nivel no cuesta siempre lo mismo. Al explicar la factura, de low a high el coste apenas cambia (de ${cost('low')} a ${cost('high')}); xhigh cuesta ${cost('xhigh')} y max, ${cost('max')}. En max, el ${share} % de lo que escribe es pensamiento que no llegas a leer.`,
    `Each step up does not always cost the same. Explaining the invoice, from low to high the cost barely changes (from ${cost('low')} to ${cost('high')}); xhigh costs ${cost('xhigh')} and max, ${cost('max')}. In max, ${share}% of what it writes is thinking you never read.`);
}
function renderMore() {
  $('level-list').replaceChildren(...LEVELS.map(key => element('li', '', raw('strong', '', key), ' · ', LEVEL_INFO[key].what(), ' ', element('em', '', LEVEL_INFO[key].when()))));
  $('prompts').replaceChildren(...TASKS.map(t => element('div', 'prompt', element('p', '', element('strong', '', t.button()), ' · ', t.size()), raw('p', 'paper-note', t.prompt), element('p', '', say('Qué comprobamos: ', 'What we checked: '), t.check()))));
  renderMeasure();
}

function renderAll() { renderDial(); renderTrap(); renderRace(); renderChoose(); renderMore(); }
document.addEventListener('languagechange', renderAll);
renderAll();
