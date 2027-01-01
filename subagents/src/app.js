import { $, element } from '../../tokens/src/ui.js';
import { PaperDesk, person, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Every example and number on this page is an illustration: an invented shop, task, profiles and sizes.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
// Always group thousands (Spanish leaves «1000» ungrouped by default).
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const speech = text => element('div', 'paper-speech', text);
const times = (count, kind) => Array(count).fill(kind);

// The desk: one window of a million tokens, as in chapter 16. One sheet is 5.000 tokens, so 200 sheets fill it.
const WINDOW = 1_000_000;
const BASE = 20_000; // instructions, tools and the task itself
const SHEET = 5_000;
const PARTS = {
  alone: { search: 30_000, work: 5_000, review: 5_000, test: 20_000 },
  helped: { search: 2_000, work: 5_000, review: 1_000, test: 2_000 },
};
const perStep = mode => Object.values(PARTS[mode]).reduce((sum, n) => sum + n, 0);
const onDesk = (mode, steps) => BASE + steps * perStep(mode);
const HALF = mode => Math.ceil((WINDOW / 2 - BASE) / perStep(mode));
const FULL = mode => Math.floor((WINDOW - BASE) / perStep(mode)) + 1; // the first step that no longer fits
// Alone, a step leaves 12 sheets. With helpers it leaves the work and one sheet with the three short results.
const STEP_SHEETS = {
  alone: Object.entries(PARTS.alone).flatMap(([kind, size]) => times(size / SHEET, kind)),
  helped: ['work', 'result'],
};
const sheets = (mode, steps) => [...times(BASE / SHEET, 'base'), ...Array(steps).fill(STEP_SHEETS[mode]).flat()];
const deskLabel = (mode, steps) => say(`Mesa con ${fmt(onDesk(mode, steps))} de ${fmt(WINDOW)} tokens`, `Desk with ${fmt(onDesk(mode, steps))} of ${fmt(WINDOW)} tokens`);

const KINDS = {
  base: () => say('El encargo', 'The job'), search: () => say('Buscar en el manual', 'Look it up in the manual'), work: () => say('Hacer el trabajo', 'Do the work'),
  review: () => say('Revisarlo', 'Check it'), test: () => say('Probarlo en el móvil', 'Test it on the phone'), result: () => say('Lo que devuelven los tres ayudantes', 'What the three helpers return'),
};
const legend = kinds => kinds.map(kind => element('span', '', element('i', 'paper-sheet ' + kind), KINDS[kind]()));

// ---------- 1 · The desk fills up ----------
const loopDesk = new PaperDesk($('loop-desk'));
let loopStep = 0, loopTimer = 0;
const LOST = HALF('alone'), STUCK = FULL('alone');
function loopScene() {
  if (loopStep >= STUCK) return { mood: 'lost', words: say('Ya no cabe nada más.', 'Nothing else fits.'), status: say('Mesa llena. Alguien tiene que resumir o empezar de nuevo, y decidir qué se guarda.', 'The desk is full. Someone has to summarise or start again, and decide what to keep.') };
  if (loopStep >= 12) return { mood: 'lost', words: say('¡Hecho! La página de pago está lista.', 'Done! The payment page is ready.'), status: say('Dice «hecho», pero el pago falla con tarjetas extranjeras. Alguien tiene que probarlo para descubrirlo.', 'It says “done”, but payment fails with foreign cards. Someone has to test it to find out.') };
  if (loopStep >= LOST) return { mood: 'lost', words: say('Me he perdido: ¿qué estábamos haciendo con los envíos?', 'I am lost: what were we doing about delivery?'), status: say('Media mesa ocupada. En cada vuelta se vuelve a enviar todo, y lo importante se pierde entre papeles.', 'Half the desk is taken. Everything is sent again on every round, and what matters gets lost among the papers.') };
  if (loopStep >= 4) return { words: say('Cada vez me cuesta más encontrar lo importante.', 'It is getting harder to find what matters.'), status: '' };
  if (loopStep >= 2) return { words: say('Siguiente paso. Lo anterior sigue aquí.', 'Next step. Everything from before is still here.'), status: '' };
  if (loopStep === 1) return { words: say('Un paso hecho. He leído 60 páginas del manual, y aquí se quedan.', 'One step done. I read 60 pages of the manual, and here they stay.'), status: '' };
  return { words: say('Me encargan la tienda: 40 productos, pago con tarjeta y envíos.', 'My job is the shop: 40 products, card payments and delivery.'), status: say('Pulsa «Dar un paso» y mira la mesa.', 'Press “Take a step” and watch the desk.') };
}
function renderLoop() {
  const scene = loopScene();
  $('loop-seat').replaceChildren(robot({ mood: scene.mood }), speech(scene.words), ...(loopStep >= LOST ? [person()] : []));
  loopDesk.show(sheets('alone', loopStep));
  $('loop-desk').setAttribute('aria-label', deskLabel('alone', loopStep));
  const over = loopStep >= STUCK;
  $('loop-tokens').textContent = say(`${fmt(onDesk('alone', loopStep))} tokens`, `${fmt(onDesk('alone', loopStep))} tokens`);
  $('loop-step').textContent = over
    ? say(`paso ${loopStep}: no cabe en ${fmt(WINDOW)}`, `step ${loopStep}: more than ${fmt(WINDOW)}`)
    : say(`paso ${loopStep} · de ${fmt(WINDOW)} que caben`, `step ${loopStep} · out of ${fmt(WINDOW)} that fit`);
  $('loop-status').textContent = scene.status;
  $('loop-next').disabled = over; $('loop-play').disabled = over; $('loop-reset').disabled = loopStep === 0;
  $('loop-play').textContent = loopTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
  $('loop-legend').replaceChildren(...legend(['base', 'search', 'work', 'review', 'test']));
  $('loop-live').textContent = [$('loop-step').textContent, $('loop-tokens').textContent, scene.words, scene.status].join('\n');
}
function stopLoop() { clearInterval(loopTimer); loopTimer = 0; }
function advanceLoop() {
  loopStep += 1;
  // On its own it stops where a person has to step in: at half the desk and when it is full.
  if (loopStep === LOST || loopStep >= STUCK) stopLoop();
  renderLoop();
}
$('loop-next').addEventListener('click', () => { stopLoop(); advanceLoop(); });
$('loop-play').addEventListener('click', () => {
  if (loopTimer) { stopLoop(); return renderLoop(); }
  loopTimer = setInterval(advanceLoop, 1100);
  advanceLoop();
});
$('loop-reset').addEventListener('click', () => { stopLoop(); loopStep = 0; renderLoop(); $('loop-next').focus(); });

// ---------- 2 · One mission, one clean desk ----------
const MISSIONS = [
  { extra: 'lens', kind: 'search', size: PARTS.alone.search, back: PARTS.helped.search,
    tab: () => say('Buscar en el manual', 'Look it up in the manual'), name: () => say('El buscador', 'The searcher'), profile: () => say('modelo barato · solo puede leer', 'cheap model · can only read'),
    mission: () => say('Busca en el manual cómo se cobra el envío por código postal. Devuélveme los pasos, con el apartado de cada uno.', 'Search the manual for how to charge delivery by postcode. Give me the steps, with the section for each one.'),
    working: () => say('Lee 60 páginas en su mesa. La del jefe no cambia.', 'It reads 60 pages on its own desk. The lead’s desk does not change.'),
    result: () => say('1. Ajustes → Envíos → Zonas (4.2)\n2. Una zona por grupo de códigos postales (4.3)\n3. Precio por zona y pedido mínimo (4.5)', '1. Settings → Shipping → Zones (4.2)\n2. One zone per group of postcodes (4.3)\n3. Price per zone and minimum order (4.5)'),
    gain: () => say('Vuelve un resumen corto. Las 60 páginas no llegan a la mesa del jefe.', 'A short summary comes back. The 60 pages never reach the lead’s desk.'),
    catch: () => say('La pega: un resumen pierde detalles. Por eso pide el apartado de cada dato.', 'The catch: a summary loses detail. That is why it asks for the section of each fact.') },
  { extra: 'tick', kind: 'review', size: PARTS.alone.review, back: PARTS.helped.review,
    tab: () => say('Revisar el pago', 'Review the payment page'), name: () => say('El revisor', 'The reviewer'), profile: () => say('buen modelo · piensa despacio', 'good model · thinks slowly'),
    mission: () => say('Revisa la página de pago con la lista de requisitos y ejecuta las pruebas. Devuelve «aprobado» o la lista de fallos.', 'Check the payment page against the requirements and run the tests. Return “approved” or the list of faults.'),
    working: () => say('Mira el resultado tal cual: no sabe con qué prisas se hizo.', 'It looks at the result as it is: it does not know how rushed the work was.'),
    result: () => say('No aprobado.\nEl pago falla con tarjetas extranjeras.', 'Not approved.\nPayment fails with foreign cards.'),
    gain: () => say('Unos ojos nuevos encuentran lo que el jefe daba por hecho.', 'Fresh eyes find what the lead thought was done.'),
    catch: () => say('La pega: si usa el mismo modelo, puede tener los mismos puntos ciegos. Mejor otro, y con pruebas que ejecutar.', 'The catch: with the same model, it may have the same blind spots. Better another one, and with tests to run.') },
  { extra: 'phone', kind: 'test', size: PARTS.alone.test, back: PARTS.helped.test,
    tab: () => say('Probar en el móvil', 'Test on the phone'), name: () => say('El probador', 'The tester'), profile: () => say('modelo muy rápido · usa un móvil', 'very fast model · uses a phone'),
    mission: () => say('Compra un pan de centeno en la tienda con envío al 50001. Si algo falla, devuelve una captura y qué hiciste justo antes.', 'Buy a rye loaf in the shop for delivery to 50001. If anything fails, return a screenshot and what you did just before.'),
    working: () => say('Toca, mira y vuelve a tocar decenas de veces. Las capturas se quedan en su mesa.', 'It taps, looks and taps again dozens of times. The screenshots stay on its desk.'),
    result: () => say('Falla al calcular el envío.\nJusto antes: escribí 50001 y pulsé «Continuar». Va una captura.', 'It fails when working out delivery.\nJust before: I typed 50001 and pressed “Continue”. Screenshot attached.'),
    gain: () => say('El jefe recibe el fallo y una captura, no la prueba entera.', 'The lead gets the fault and one screenshot, not the whole test.'),
    catch: () => say('La pega: encuentra lo que se rompe, pero no juzga si la tienda es bonita o cómoda.', 'The catch: it finds what breaks, but it does not judge whether the shop is pretty or pleasant to use.') },
  { extra: 'lens', kind: 'search', size: PARTS.alone.search, back: PARTS.helped.search,
    tab: () => say('Una misión vaga', 'A vague mission'), name: () => say('El buscador', 'The searcher'), profile: () => say('modelo barato · solo puede leer', 'cheap model · can only read'),
    mission: () => say('Mira lo de los envíos.', 'Look into the delivery thing.'),
    working: () => say('¿Qué de los envíos? No ha visto la conversación, así que elige por su cuenta.', 'What about delivery? It has not seen the conversation, so it picks for itself.'),
    result: () => say('Comparativa de empresas de mensajería: plazos, seguros y embalajes.', 'Comparison of courier companies: delivery times, insurance and packaging.'),
    gain: () => say('Está muy bien resumido, pero no es lo que hacía falta.', 'It is very well summarised, but it is not what was needed.'),
    catch: () => say('Escribe la misión para alguien que acaba de llegar: qué hacer, dónde, qué no tocar y qué devolver.', 'Write the mission for someone who has just arrived: what to do, where, what not to touch and what to return.') },
];
const bossDesk = new PaperDesk($('boss-desk'), { columns: 9, rows: 1 }), helperDesk = new PaperDesk($('helper-desk'), { columns: 9, rows: 1 });
$('boss-robot').append(robot());
let mission = 0, phase = 0; // 0 written · 1 handed over · 2 working · 3 returned
const missionTabs = MISSIONS.map((_, i) => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { mission = i; phase = 0; renderMission(); });
  return button;
});
$('mission-tabs').append(...missionTabs);
const note = (className, title, text) => element('div', 'paper-note ' + className, element('b', '', title), element('p', '', text));
function renderMission({ move = false } = {}) {
  const m = MISSIONS[mission], old = document.querySelector('.mission-desks .paper-note')?.getBoundingClientRect(), helperSeat = $('helper-robot').getBoundingClientRect();
  missionTabs.forEach((button, i) => { button.textContent = MISSIONS[i].tab(); button.setAttribute('aria-pressed', String(i === mission)); });
  for (const node of document.querySelectorAll('.mission-desks :is(.paper-note, .desk-hint)')) node.remove();
  const awake = phase === 1 || phase === 2;
  $('helper-side').classList.toggle('empty', !awake);
  $('helper-robot').replaceChildren(robot({ color: '#7f97b8', extra: m.extra }));
  $('helper-name').textContent = m.name();
  $('helper-count').textContent = phase === 2 ? say(`${fmt(m.size)} tokens en su mesa`, `${fmt(m.size)} tokens on its desk`) : m.profile();
  bossDesk.show(times(BASE / SHEET, 'base'), { animate: false });
  helperDesk.show(phase === 2 ? times(m.size / SHEET, m.kind) : []);
  $('boss-count').textContent = phase === 3
    ? say(`${fmt(BASE + m.back)} tokens en su mesa`, `${fmt(BASE + m.back)} tokens on its desk`)
    : say(`${fmt(BASE)} tokens en su mesa`, `${fmt(BASE)} tokens on its desk`);
  const paper = phase === 3 ? note('result', say(`EL RESULTADO · ${fmt(m.back)} tokens`, `THE RESULT · ${fmt(m.back)} tokens`), m.result()) : note('', say('LA MISIÓN', 'THE MISSION'), m.mission());
  (awake ? $('helper-desk') : $('boss-desk')).append(paper);
  if (!awake) $('helper-desk').append(element('p', 'desk-hint', phase === 0 ? say('Todavía no hay nadie.', 'Nobody here yet.') : say('Terminó. Su mesa se tira.', 'It is done. Its desk is thrown away.')));
  if (move && phase === 1) travel(paper, old);
  if (move && phase === 3) travel(paper, helperSeat);
  $('mission-caption').replaceChildren(...[
    [say('El jefe escribe qué hay que hacer y qué quiere de vuelta.', 'The lead writes what to do and what it wants back.')],
    [say('El ayudante empieza de cero. No ha visto la conversación: solo la misión.', 'The helper starts from scratch. It has not seen the conversation: only the mission.')],
    [m.working()],
    [m.gain(), element('small', '', m.catch())],
  ][phase]);
  $('mission-live').textContent = [paper.innerText, $('mission-caption').innerText].join('\n');
  $('mission-next').textContent = [say('Enviar la misión →', 'Send the mission →'), say('Que trabaje →', 'Let it work →'), say('Que devuelva el resultado →', 'Get the result back →'), say('Repetir ↺', 'Again ↺')][phase];
}
$('mission-next').addEventListener('click', () => { phase = (phase + 1) % 4; renderMission({ move: true }); });

// ---------- 3 · Who does what ----------
const PROFILES = [
  { key: 'smart', color: '#c57350', extra: 'glasses', name: () => say('El listo', 'The smart one'), about: () => say('Piensa mejor. Caro y lento.', 'Thinks better. Expensive and slow.') },
  { key: 'cheap', color: '#d9a03c', extra: 'coin', name: () => say('El barato', 'The cheap one'), about: () => say('Cuesta la décima parte. Para lo sencillo.', 'Costs a tenth of the price. For simple things.') },
  { key: 'fast', color: '#5f8f95', extra: 'bolt', name: () => say('El rápido', 'The fast one'), about: () => say('Responde al instante. Menos fino.', 'Answers instantly. Less careful.') },
];
const TASKS = [
  { ok: ['cheap'], text: () => say('Leer 200 páginas para encontrar un dato', 'Read 200 pages to find one fact'), why: () => say('Hay mucho que leer y poco que pensar.', 'There is a lot to read and little to think about.') },
  { ok: ['smart'], text: () => say('Decidir cómo se organiza la tienda', 'Decide how the shop is organised'), why: () => say('Todo lo demás depende de esa decisión.', 'Everything else depends on that decision.') },
  { ok: ['fast'], text: () => say('Probar 50 pantallas en el móvil', 'Test 50 screens on the phone'), why: () => say('Son cientos de toques: manda la velocidad.', 'It takes hundreds of taps: speed matters most.') },
  { ok: ['cheap', 'fast'], text: () => say('Cambiar el nombre a las fotos de 40 productos', 'Rename the photos of 40 products'), why: () => say('Es mecánico: cualquiera de los dos pequeños lo hace bien.', 'It is mechanical: either of the two small ones does it well.') },
  { ok: ['smart'], text: () => say('Revisar la página de pago antes de publicarla', 'Review the payment page before publishing it'), why: () => say('Un fallo aquí cuesta dinero.', 'A fault here costs money.') },
];
let task = 0, picked = '', hits = 0;
const whoButtons = PROFILES.map(p => {
  const button = element('button', 'who-robot'); button.type = 'button';
  button.addEventListener('click', () => { picked = p.key; if (TASKS[task].ok.includes(picked)) hits += 1; renderWho(); $('who-next').focus({ preventScroll: true }); });
  return button;
});
$('who-robots').append(...whoButtons);
function renderWho() {
  const over = task >= TASKS.length, t = TASKS[Math.min(task, TASKS.length - 1)];
  whoButtons.forEach((button, i) => {
    const p = PROFILES[i], best = picked && t.ok.includes(p.key), missed = picked === p.key && !best;
    button.replaceChildren(robot(p), element('strong', '', p.name()), element('span', '', p.about()));
    button.className = 'who-robot' + (best ? ' best' : missed ? ' missed' : picked ? ' idle' : '');
    button.disabled = over || Boolean(picked);
  });
  $('who-task').replaceChildren(element('b', '', over ? say('TERMINADO', 'FINISHED') : say(`TAREA ${task + 1} DE ${TASKS.length}`, `TASK ${task + 1} OF ${TASKS.length}`)),
    element('p', '', over ? say(`Has acertado ${hits} de ${TASKS.length}.`, `You got ${hits} out of ${TASKS.length}.`) : t.text()));
  const names = t.ok.map(key => PROFILES.find(p => p.key === key).name().toLowerCase()).join(say(' o ', ' or '));
  $('who-status').replaceChildren(...(over ? [say('El listo decide y revisa lo importante. Lo largo y lo repetitivo, para los pequeños.', 'The smart one decides and reviews what matters. Long and repetitive jobs go to the small ones.')]
    : !picked ? [] : [element('strong', '', t.ok.includes(picked) ? say('¡Eso es!', 'That’s it!') : say(`Mejor, ${names}.`, `Better: ${names}.`)), ' ', t.why()]));
  $('who-next').hidden = !over && !picked;
  $('who-next').textContent = over ? say('Jugar otra vez ↺', 'Play again ↺') : task === TASKS.length - 1 ? say('Ver el resultado →', 'See the result →') : say('Siguiente tarea →', 'Next task →');
}
$('who-next').addEventListener('click', () => {
  if (task >= TASKS.length) { task = 0; hits = 0; } else task += 1;
  picked = ''; renderWho();
  if (task < TASKS.length) whoButtons[0].focus({ preventScroll: true });
});

// ---------- 4 · Both desks, step by step ----------
const runDesks = { alone: new PaperDesk($('alone-desk')), helped: new PaperDesk($('helped-desk')) };
let runStep = 1, runTimer = 0;
function renderRun() {
  $('run-steps').value = String(runStep);
  const count = say(`Paso ${runStep} de 50`, `Step ${runStep} of 50`);
  $('run-count').textContent = count; $('run-steps').setAttribute('aria-valuetext', count);
  $('run-legend').replaceChildren(...legend(['work', 'result']));
  $('run-play').textContent = runTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Reproducir', '▶ Play');
  for (const mode of ['alone', 'helped']) {
    const used = onDesk(mode, runStep), over = used > WINDOW, half = used >= WINDOW / 2, desk = $(mode + '-desk');
    runDesks[mode].show(sheets(mode, runStep), { animate: Boolean(runTimer) });
    desk.setAttribute('aria-label', deskLabel(mode, runStep));
    desk.querySelector('.overflow-badge')?.remove();
    if (over) desk.append(element('span', 'overflow-badge', say('¡No cabe!', 'It does not fit!')));
    const name = mode === 'alone' ? say('Un agente solo', 'One agent alone') : say('Con tres ayudantes', 'With three helpers');
    const helpers = ['lens', 'tick', 'phone'].map(extra => { const r = robot({ color: '#7f97b8', extra }); r.classList.add('mini'); return r; });
    $(mode + '-seat').replaceChildren(robot({ mood: half ? 'lost' : 'ok' }), ...(mode === 'helped' ? helpers : []), element('p', 'seat-name', element('strong', '', name)));
    $(mode + '-tokens').textContent = over ? say(`${fmt(used / WINDOW, 1)} veces lo que cabe`, `${fmt(used / WINDOW, 1)} times what fits`) : say(`${fmt(used)} tokens`, `${fmt(used)} tokens`);
    $(mode + '-status').textContent = say(`Suma ${fmt(perStep(mode))} por paso. Llega a la mitad en el paso ${HALF(mode)}.`, `Adds ${fmt(perStep(mode))} per step. Reaches half at step ${HALF(mode)}.`);
  }
}
function stopRun() { clearInterval(runTimer); runTimer = 0; }
// Playing changes the count four times a second, so it is read out only when it stops.
const announceRun = () => { $('run-live').textContent = [$('run-count').textContent, $('alone-desk').getAttribute('aria-label'), $('helped-desk').getAttribute('aria-label')].join('\n'); };
$('run-steps').addEventListener('input', event => { runStep = Number(event.target.value); stopRun(); renderRun(); });
$('run-play').addEventListener('click', () => {
  if (runTimer) { stopRun(); renderRun(); return announceRun(); }
  if (runStep >= 50) runStep = 1;
  runTimer = setInterval(() => { runStep += 1; if (runStep >= 50) stopRun(); renderRun(); if (!runTimer) announceRun(); }, 260);
  renderRun();
});

// ---------- To know more ----------
function renderMore() {
  const row = (name, ...values) => { const head = element('th', '', name); head.scope = 'row'; return element('tr', '', head, ...values.map(n => element('td', '', fmt(n)))); };
  $('sums-body').replaceChildren(...Object.keys(PARTS.alone).map(key => row(KINDS[key](), PARTS.alone[key], PARTS.helped[key])));
  $('sums-foot').replaceChildren(row(say('Tokens por paso', 'Tokens per step'), perStep('alone'), perStep('helped')));
  // Everything on the desk is sent again on every step: 1 + 2 + … + 8.
  const resent = mode => { let sum = 0; for (let i = 1; i <= 8; i++) sum += onDesk(mode, i); return fmt(sum / 1e6, 1); };
  $('sums-resent').textContent = say(`Todo lo que hay en la mesa se vuelve a enviar en cada paso (capítulo 13). En ocho pasos, contando un envío por paso, suman ${resent('alone')} millones de tokens solo y ${resent('helped')} con ayudantes, sin contar lo que gastan ellos.`, `Everything on the desk is sent again on every step (chapter 13). Over eight steps, counting one send per step, that adds up to ${resent('alone')} million tokens alone and ${resent('helped')} with helpers, not counting what they use themselves.`);
  $('agent-path').textContent = say('.claude/agents/buscador-docs.md', '.claude/agents/docs-searcher.md');
  $('agent-file').textContent = say(`---
name: buscador-docs
description: Busca en la documentación y devuelve un resumen corto con referencias. Úsalo cuando haya mucho que leer para encontrar un dato.
tools: Read, Grep, Glob
model: haiku
---

Busca lo que te pidan en la carpeta docs/.
Devuelve como mucho una página: la respuesta y,
para cada dato, el archivo y el apartado de donde sale.
No cambies ningún archivo.`, `---
name: docs-searcher
description: Searches the documentation and returns a short summary with references. Use it when there is a lot to read to find one fact.
tools: Read, Grep, Glob
model: haiku
---

Search the docs/ folder for what you are asked.
Return one page at most: the answer and, for each
fact, the file and section it comes from.
Do not change any file.`);
}

function renderAll() { renderLoop(); renderMission(); renderWho(); renderRun(); renderMore(); }
document.addEventListener('languagechange', renderAll);
renderAll();
