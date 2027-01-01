import { $, element, reducedMotion } from '../../tokens/src/ui.js';
import { PaperDesk, person, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage } from '../../i18n/i18n.js';

// Every example on this page is an illustration: an invented shop, files, changes and costs.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const euros = value => say(`${value} €`, `€${value.replace(',', '.')}`);
const button = (className, onClick) => { const node = element('button', className); node.type = 'button'; node.addEventListener('click', onClick); return node; };
const times = (count, kind) => Array(count).fill(kind);
const place = node => node.getBoundingClientRect();
const land = (node, delay = 0) => { if (reducedMotion) return; node.classList.add('drop'); node.style.animationDelay = delay + 'ms'; };

// You on the left, the agent on the right, each with something to say.
function talk(id, you, agent, mood = 'ok') {
  const bubble = (text, side) => element('div', 'paper-speech ' + side, text);
  $(id).replaceChildren(element('div', 'talk-you', person(), ...(you ? [bubble(you, 'left')] : [])), element('div', 'talk-agent', ...(agent ? [bubble(agent, 'right')] : []), robot({ mood })));
}
// A file on the desk: its name and what has happened to it.
const FILES = [() => say('precios.csv', 'prices.csv'), () => say('web/precios', 'web/prices'), () => say('web/ofertas', 'web/offers')];
const FILE_STATES = { same: () => say('sin tocar', 'untouched'), changed: () => say('✎ cambiado', '✎ changed'), broken: () => say('✗ roto', '✗ broken'), restored: () => say('✓ como estaba', '✓ as it was') };
const fileCard = (name, state) => element('div', 'file-card ' + state, element('strong', '', name), element('i'), element('small', '', FILE_STATES[state]()));

// ---------- 1 · The brief ----------
// Each missing piece of the brief causes one typical mistake, drawn right below it.
const PIECES = [
  { key: 'where', ask: () => say('¿Qué archivo?', 'Which file?'), add: () => say('Decirle dónde está →', 'Tell it where it is →'),
    text: () => say('Los precios están en precios.csv.', 'The prices are in prices.csv.'),
    bad: () => [say('precios-2023.csv', 'prices-2023.csv'), say('Ha cambiado el archivo viejo.', 'It changed the old file.')],
    ok: () => [say('precios.csv', 'prices.csv'), say('Ha cambiado el archivo bueno.', 'It changed the right file.')] },
  { key: 'done', ask: () => say('¿Cuándo está hecho?', 'When is it done?'), add: () => say('Decirle cuándo está hecho →', 'Tell it when it is done →'),
    text: () => say('Está hecho cuando la web enseña los 40 precios.', 'It is done when the website shows all 40 prices.'),
    bad: () => [say('Web: precios viejos', 'Website: old prices'), say('Cambió la tabla y ahí paró.', 'It changed the table and stopped there.')],
    ok: () => [say('Web: precios nuevos', 'Website: new prices'), say('La tabla y la web coinciden.', 'The table and the website match.')] },
  { key: 'keep', ask: () => say('¿Suben todos?', 'Do they all go up?'), add: () => say('Decirle qué no tocar →', 'Tell it what not to touch →'),
    text: () => say('Las 6 ofertas no cambian. El centeno, a 3,20 €.', 'The 6 offers stay the same. Rye goes to €3.20.'),
    bad: () => [say('Oferta: 12,00 → 12,60 €', 'Offer: €12.00 → €12.60'), say('Ha subido las ofertas y el centeno.', 'It raised the offers and the rye loaf.')],
    ok: () => [say('Oferta: sigue a 12,00 €', 'Offer: still €12.00'), say('Y el centeno, a 3,20 €.', 'And the rye loaf, at €3.20.')] },
  { key: 'check', ask: () => say('¿Cómo lo compruebo?', 'How do I check it?'), add: () => say('Decirle cómo comprobarlo →', 'Tell it how to check →'),
    text: () => say('Al acabar, compara cada precio con el que toca.', 'At the end, compare each price with the right one.'),
    bad: () => [say('Bizcocho: 6,00 → 0,63 €', 'Cake: €6.00 → €0.63'), say('Una coma mal puesta, y nadie la ve.', 'A misplaced decimal point, and nobody sees it.')],
    ok: () => [say('Bizcocho: 6,00 → 6,30 €', 'Cake: €6.00 → €6.30'), say('Vio la coma mal puesta y la corrigió.', 'It saw the misplaced decimal point and fixed it.')] },
];
const brief = new Set();
let sent = false;
const briefCells = PIECES.map(piece => {
  const slot = button('brief-slot', () => togglePiece(piece)), result = element('div', 'brief-result');
  $('brief-desk').append(element('div', 'brief-cell', slot, element('span', 'brief-arrow', '↓'), result));
  return { slot, result };
});
function togglePiece(piece) {
  const adding = !brief.has(piece.key);
  if (adding) brief.add(piece.key); else brief.delete(piece.key);
  renderBrief({ changed: piece.key, adding });
}
function renderBrief({ changed, adding, arrive } = {}) {
  const missing = PIECES.find(p => !brief.has(p.key)), all = !missing;
  talk('brief-seat', say('Sube un 5 % los precios de la tienda.', 'Raise the shop’s prices by 5%.'), !sent ? '' : all ? say('¡Hecho! Y comprobado.', 'Done! And checked.') : say('¡Hecho!', 'Done!'));
  $('brief-desk').setAttribute('aria-label', say('Piezas del encargo y lo que pasa con cada una', 'Pieces of the request and what happens with each one'));
  PIECES.forEach((piece, i) => {
    const { slot, result } = briefCells[i], on = brief.has(piece.key);
    slot.textContent = on ? piece.text() : piece.ask();
    slot.setAttribute('aria-pressed', String(on));
    result.className = 'brief-result' + (sent ? on ? ' right' : ' wrong' : ' empty');
    const [what, why] = on ? piece.ok() : piece.bad();
    result.replaceChildren(...(sent ? [element('strong', '', element('b', '', on ? '✓' : '✗'), ' ', what), element('small', '', why)] : []));
    if (arrive) { void result.offsetWidth; land(result, i * 220); }
    if (changed === piece.key) {
      if (adding) travel(slot, place($('brief-seat').querySelector('.paper-speech')));
      if (sent) { void result.offsetWidth; land(result, adding ? 750 : 0); }
    }
  });
  $('brief-count').textContent = sent ? say(`${brief.size} de 4 como querías`, `${brief.size} of 4 as you wanted`) : '';
  $('brief-status').textContent = !sent ? say('Con una sola frase, el agente tiene cuatro dudas. Envíalo así y mira.', 'With a single sentence, the agent has four open questions. Send it like this and watch.')
    : all ? say('El agente es el mismo. Lo único que ha cambiado es lo que sabe.', 'It is the same agent. The only thing that changed is what it knows.')
    : brief.size === 0 ? say('Dice «hecho», y cada hueco lo ha rellenado por su cuenta.', 'It says “done”, and it filled every gap on its own.')
    : say('Cada frase que añades arregla su fallo.', 'Each sentence you add fixes its own mistake.');
  $('brief-next').textContent = !sent ? say('Enviar el encargo →', 'Send the request →') : all ? say('Encargo completo ✓', 'Request complete ✓') : missing.add();
  $('brief-next').disabled = sent && all; $('brief-reset').disabled = !sent && brief.size === 0;
  $('brief-live').textContent = [$('brief-count').textContent, ...(sent ? briefCells.map(c => c.result.innerText) : []), $('brief-status').textContent].join('\n');
}
$('brief-next').addEventListener('click', () => {
  if (!sent) { sent = true; return renderBrief({ arrive: true }); }
  const missing = PIECES.find(p => !brief.has(p.key));
  if (missing) togglePiece(missing);
  if (brief.size === PIECES.length) $('brief-reset').focus({ preventScroll: true });
});
$('brief-reset').addEventListener('click', () => { sent = false; brief.clear(); renderBrief(); $('brief-next').focus({ preventScroll: true }); });

// ---------- 2 · Plan first ----------
// How much paper the same correction costs, depending on when it is seen.
const COSTS = [
  { size: 1, when: () => say('En el plan', 'In the plan'), what: () => say('una frase', 'one sentence') },
  { size: 8, when: () => say('A mitad', 'Half-way'), what: () => say('deshacer lo hecho', 'undo what is done') },
  { size: 20, when: () => say('Al final', 'At the end'), what: () => say('revisarlo todo', 'check everything') },
  { size: 40, when: () => say('Publicado', 'Published'), what: () => say('ya lo han visto los clientes', 'customers have seen it') },
];
let planPhase = 0; // 0 asked · 1 the plan · 2 the misunderstanding · 3 corrected · 4 if you see it later
function planSheet() {
  const line = (n, text, kind = '') => element('li', kind, element('b', '', String(n)), element('span', '', text));
  const fixed = planPhase === 3;
  return element('div', 'plan-sheet', element('strong', '', say('EL PLAN', 'THE PLAN')), element('ol', '',
    line(1, say('Leer los precios y las ofertas.', 'Read the prices and the offers.')),
    line(2, fixed ? say('Subir un 5 % los otros 33 productos.', 'Raise the other 33 products by 5%.') : say('Subir un 5 % los 34 que no están en oferta.', 'Raise the 34 not on offer by 5%.'), planPhase === 2 ? 'suspect' : ''),
    ...(fixed ? [line(3, say('El pan de centeno, a 3,20 €.', 'The rye loaf, at €3.20.'), 'fixed')] : []),
    line(fixed ? 4 : 3, say('Comprobar y publicar.', 'Check and publish.'))));
}
function renderPlan({ move = false } = {}) {
  talk('plan-seat', ...[
    [say('Antes de cambiar nada, cuéntame qué vas a hacer.', 'Before changing anything, tell me what you will do.'), ''],
    ['', say('Esto es lo que voy a hacer. ¿Te parece bien?', 'This is what I will do. Is that all right?')],
    [say('¡Espera! ¿Y el centeno?', 'Wait! What about the rye?'), ''],
    [say('El centeno va a 3,20 €, sin el 5 %.', 'Rye goes to €3.20, without the 5%.'), say('Corregido.', 'Fixed.')],
    [say('¿Y si no hubiera mirado el plan?', 'What if I had not looked at the plan?'), ''],
  ][planPhase]);
  const desk = $('plan-desk');
  if (planPhase === 4) {
    desk.replaceChildren(element('div', 'cost-piles', ...COSTS.map(({ size, when, what }, i) => {
      const pile = element('div', 'cost-pile', ...times(size, 0).map(() => element('i', 'paper-sheet ' + (i ? 'test' : 'work')))); pile.setAttribute('aria-hidden', 'true');
      const column = element('div', '', pile, element('strong', '', when()), element('small', '', what()));
      if (move) land(column, i * 260);
      return column;
    })));
  } else {
    const sheet = planPhase ? planSheet() : element('p', 'plan-empty', say('Aquí irá el plan', 'The plan goes here'));
    const files = element('div', 'plan-files', ...FILES.map(name => fileCard(name(), 'same')));
    desk.replaceChildren(sheet, planPhase === 2 ? element('div', 'plan-side', files, element('div', 'paper-note catch', element('b', '', say('EL MALENTENDIDO', 'THE MISUNDERSTANDING')), element('p', '', say('El centeno también sube: 2,90 € → 3,05 €. Tú querías 3,20 €.', 'Rye goes up too: €2.90 → €3.05. You wanted €3.20.')))) : element('div', 'plan-side', files));
    if (move && planPhase === 1) travel(sheet, place($('plan-seat').querySelector('.paper-robot')));
    if (move && planPhase === 2) land(desk.querySelector('.catch'));
    if (move && planPhase === 3) travel(sheet.querySelector('.fixed'), place($('plan-seat').querySelector('.paper-speech')));
  }
  $('plan-status').textContent = [
    say('El agente puede leer los archivos, pero no cambiarlos.', 'The agent can read the files, but not change them.'),
    say('Se lee en un minuto. ¿Echas algo en falta?', 'It takes a minute to read. Is anything missing?'),
    say('Lo habías dicho, pero no está en el plan. Y todavía no se ha tocado nada.', 'You had said it, but it is not in the plan. And nothing has been touched yet.'),
    say('Una frase, y el plan cambia. Los archivos siguen intactos.', 'One sentence, and the plan changes. The files are still intact.'),
    say('El mismo malentendido, visto más tarde. Cuanto más tarde, más papel hay que rehacer.', 'The same misunderstanding, seen later. The later it is, the more paper has to be redone.'),
  ][planPhase];
  $('plan-next').textContent = [say('Pedir un plan →', 'Ask for a plan →'), say('Buscar el malentendido →', 'Find the misunderstanding →'), say('Corregirlo con una frase →', 'Fix it with one sentence →'), say('¿Y si lo ves más tarde? →', 'What if you see it later? →'), say('Repetir ↺', 'Again ↺')][planPhase];
  $('plan-live').textContent = [desk.innerText, $('plan-status').textContent].join('\n');
}
$('plan-next').addEventListener('click', () => { planPhase = (planPhase + 1) % 5; renderPlan({ move: true }); });

// ---------- 3 · Check, don't believe ----------
const CHANGES = [
  { what: () => say('Barra de pan', 'Baguette'), from: '1,00', to: '1,05', wrong: false },
  { what: () => say('Pan de centeno', 'Rye loaf'), from: '2,90', to: '3,20', wrong: false, why: () => say('El precio que pediste.', 'The price you asked for.') },
  { what: () => say('Tarta (oferta)', 'Tart (offer)'), from: '12,00', to: '12,60', wrong: true, why: () => say('Es una oferta: no debía subir.', 'It is an offer: it should not go up.') },
  { what: () => say('Cruasán', 'Croissant'), from: '1,20', to: '1,26', wrong: false },
  { what: () => say('Bizcocho', 'Sponge cake'), from: '6,00', to: '0,63', wrong: true, why: () => say('La coma, mal puesta: eran 6,30 €.', 'Misplaced decimal point: it was €6.30.') },
  { what: () => say('Magdalenas', 'Muffins'), from: '3,00', to: '3,15', wrong: false },
  { what: () => say('precios-2023.csv', 'prices-2023.csv'), gone: () => say('archivo borrado', 'file deleted'), wrong: true, why: () => say('Nadie pidió borrarlo.', 'Nobody asked for that.') },
  { what: () => say('Empanada', 'Tuna pie'), from: '8,50', to: '8,93', wrong: false, why: () => say('8,925 redondeado.', '8.925 rounded.') },
];
// Each rule of the test catches one fault: the index points at the change it stops.
const RULES = [
  { catches: 2, rule: () => say('Ninguna oferta cambia', 'No offer changes'), found: () => say('Tarta: 12,60 €', 'Tart: €12.60') },
  { catches: 4, rule: () => say('Cada precio es el que toca', 'Each price is the right one'), found: () => say('Bizcocho: 0,63 €', 'Sponge cake: €0.63') },
  { catches: 6, rule: () => say('No falta ningún archivo', 'No file is missing'), found: () => say('precios-2023.csv', 'prices-2023.csv') },
];
const marked = new Set();
let reviewPhase = 0; // 0 marking · 1 solved · 2 a test does it
const tags = CHANGES.map((_, i) => button('price-tag', () => { if (marked.has(i)) marked.delete(i); else marked.add(i); renderReview(); }));
$('review-tags').append(...tags);
function renderReview({ move = false } = {}) {
  const solved = reviewPhase > 0, wrong = CHANGES.filter(c => c.wrong).length;
  const found = CHANGES.filter((c, i) => c.wrong && marked.has(i)).length, alarms = marked.size - found;
  talk('review-seat', '', say('Hecho: precios subidos un 5 % y ofertas sin tocar.', 'Done: prices up 5% and offers untouched.'));
  $('review-tags').setAttribute('aria-label', say('Cambios que ha hecho el agente', 'Changes the agent made'));
  tags.forEach((tag, i) => {
    const change = CHANGES[i], mark = marked.has(i);
    const verdict = !solved ? mark ? say('¿Mal?', 'Wrong?') : '' : change.wrong ? '✗' : '✓';
    tag.className = 'price-tag' + (solved ? change.wrong ? ' wrong' : ' right' : '');
    tag.disabled = solved; tag.setAttribute('aria-pressed', String(mark));
    tag.replaceChildren(element('span', '', change.what()), element('strong', '', change.gone ? change.gone() : `${euros(change.from)} → ${euros(change.to)}`),
      ...(verdict ? [element('b', 'tag-mark', verdict)] : []), element('small', '', solved && change.why ? change.why() : ''));
  });
  $('review-test').replaceChildren(...(reviewPhase === 2 ? RULES.map(({ rule, found: stopped }) => element('div', 'paper-note', element('b', '', rule()), element('p', '', '✗ ' + stopped()))) : []));
  if (move && reviewPhase === 2) [...$('review-test').children].forEach((node, i) => travel(node, place(tags[RULES[i].catches]), { duration: 700 + i * 250 }));
  $('review-count').textContent = solved ? say(`Has visto ${found} de ${wrong}`, `You saw ${found} of ${wrong}`) : say(`Marcados: ${marked.size}`, `Marked: ${marked.size}`);
  $('review-status').textContent = [
    say('Toca las etiquetas que no cuadren. También se vale discutirlo en voz alta.', 'Tap the tags that look wrong. Arguing about it out loud is fine too.'),
    say('Decía «hecho» y había tres fallos.', 'It said “done” and there were three faults.') + (alarms > 0 ? ' ' + say(`Y has marcado ${alarms} que estaban bien.`, `And you marked ${alarms} that were fine.`) : ''),
    say('Tres reglas de sí o no encuentran los tres, aunque haya cuarenta etiquetas. Dáselas al agente y las pasará antes de decir «hecho».', 'Three yes-or-no rules find all three, even with forty tags. Give them to the agent and it will run them before saying “done”.'),
  ][reviewPhase];
  $('review-next').textContent = [say('Ver la solución →', 'See the solution →'), say('Que lo mire una prueba →', 'Let a test check it →'), say('Prueba hecha ✓', 'Test done ✓')][reviewPhase];
  $('review-next').disabled = reviewPhase === 2; $('review-reset').disabled = reviewPhase === 0 && marked.size === 0;
  $('review-live').textContent = [$('review-count').textContent, ...(solved ? [$('review-status').textContent, $('review-test').innerText] : [])].join('\n');
}
$('review-next').addEventListener('click', () => { reviewPhase = Math.min(2, reviewPhase + 1); renderReview({ move: true }); if (reviewPhase === 2) $('review-reset').focus({ preventScroll: true }); });
$('review-reset').addEventListener('click', () => { reviewPhase = 0; marked.clear(); renderReview(); $('review-next').focus({ preventScroll: true }); });

// ---------- 4 · Being able to undo ----------
let undoPhase = 0; // 0 nothing saved · 1 saved · 2 it went wrong · 3 back to the point
function renderUndo({ move = false } = {}) {
  const old = [...document.querySelectorAll('#undo-desk .undo-files .file-card')].map(place), copies = [...document.querySelectorAll('#undo-desk .undo-box .file-card')].map(place);
  talk('undo-seat', ...[
    [say('Antes de empezar, guarda una copia.', 'Before you start, save a copy.'), ''],
    [say('Ahora sí: sube los precios.', 'Now go ahead: raise the prices.'), ''],
    ['', say('¡Hecho! Precios subidos y clientes avisados.', 'Done! Prices raised and customers told.')],
    [say('Vuelve a como estaba.', 'Go back to how it was.'), say('Archivos recuperados.', 'Files restored.')],
  ][undoPhase]);
  const states = [['same', 'same', 'same'], ['same', 'same', 'same'], ['changed', 'changed', 'broken'], ['restored', 'restored', 'restored']][undoPhase];
  const files = element('div', 'undo-files', ...FILES.map((name, i) => fileCard(name(), states[i])));
  const box = element('div', 'undo-box' + (undoPhase ? ' full' : ''), element('strong', '', say('PUNTO DE VUELTA', 'RESTORE POINT')), undoPhase
    ? element('div', 'undo-copies', ...FILES.map(name => fileCard(name(), 'same')))
    : element('p', '', say('Vacío', 'Empty')), ...(undoPhase ? [element('small', '', say('Lunes, 10:02', 'Monday, 10:02'))] : []));
  const gone = undoPhase >= 2, letter = element('div', 'letter', element('i'), element('strong', '', say('Correo a 300 clientes', 'Email to 300 customers')), element('small', '', undoPhase === 3 ? say('✗ no vuelve', '✗ does not come back') : say('enviado', 'sent')));
  const world = element('div', 'undo-world' + (gone ? ' full' : ''), element('strong', '', say('FUERA DE TU ORDENADOR', 'OUTSIDE YOUR COMPUTER')), gone ? letter : element('p', '', say('Nada todavía', 'Nothing yet')));
  $('undo-desk').replaceChildren(element('div', 'paper-desk blue undo-home', box, files), world);
  if (move && undoPhase === 1) box.querySelectorAll('.file-card').forEach((card, i) => travel(card, old[i], { duration: 650 + i * 150 }));
  if (move && undoPhase === 2) { files.querySelectorAll('.file-card').forEach((card, i) => land(card, i * 150)); travel(letter, place($('undo-seat').querySelector('.paper-robot')), { duration: 1100 }); }
  if (move && undoPhase === 3) files.querySelectorAll('.file-card').forEach((card, i) => travel(card, copies[i], { duration: 650 + i * 150 }));
  $('undo-status').textContent = [
    say('Sin copia, un fallo puede ser para siempre.', 'Without a copy, a mistake can be for ever.'),
    say('Hay una copia de los tres archivos. Ya puedes dejarle trabajar.', 'There is a copy of all three files. Now you can let it work.'),
    say('La página de ofertas se ha roto. Y además ha enviado un correo.', 'The offers page is broken. And it has also sent an email.'),
    say('Los archivos vuelven en un paso. El correo, no: para eso, que pregunte antes.', 'The files come back in one step. The email does not: for that, have it ask first.'),
  ][undoPhase];
  $('undo-next').textContent = [say('Guardar un punto de vuelta →', 'Save a restore point →'), say('Que trabaje →', 'Let it work →'), say('Volver al punto →', 'Go back to the point →'), say('Repetir ↺', 'Again ↺')][undoPhase];
  $('undo-live').textContent = [files.innerText, world.innerText, $('undo-status').textContent].join('\n');
}
$('undo-next').addEventListener('click', () => { undoPhase = (undoPhase + 1) % 4; renderUndo({ move: true }); });

// ---------- 5 · A clean desk ----------
const DESKS = [
  { key: 'go', name: () => say('Seguir en esta', 'Carry on here'), about: () => say('con todo lo hablado', 'with everything said so far') },
  { key: 'new', name: () => say('Empezar de nuevo', 'Start again'), about: () => say('mesa limpia y un resumen', 'a clean desk and a summary') },
];
const CASES = [
  { ok: 'new', text: () => say('Los precios están listos. Ahora quieres un texto para las redes.', 'The prices are ready. Now you want a post for social media.'), why: () => say('Es otra tarea: los papeles de los precios solo estorban, y se pagan en cada vuelta.', 'It is another task: the price papers only get in the way, and you pay for them on every round.') },
  { ok: 'go', text: () => say('Va por la mitad de los envíos y todo va bien.', 'It is half-way through the delivery settings and all is going well.'), why: () => say('Lo que hay en la mesa es justo lo que necesita.', 'What is on the desk is exactly what it needs.') },
  { ok: 'new', text: () => say('Le has corregido lo mismo dos veces y sigue mal.', 'You have corrected the same thing twice and it is still wrong.'), why: () => say('Relee cada intento fallido. Mejor un encargo nuevo que incluya lo que has aprendido.', 'It rereads every failed attempt. Better a new request that includes what you have learned.') },
  { ok: 'new', text: () => say('Quieres que alguien revise lo que acaba de hacer.', 'You want someone to review what it has just done.'), why: () => say('Mejor unos ojos que no han visto cómo se hizo (capítulo 17).', 'Better eyes that did not see how it was done (chapter 17).') },
  { ok: 'go', text: () => say('Quieres ajustar un detalle del cambio que acaba de hacer.', 'You want to adjust a detail of the change it has just made.'), why: () => say('Necesita recordar ese cambio. En una mesa limpia habría que explicarlo otra vez.', 'It needs to remember that change. On a clean desk you would have to explain it again.') },
];
let current = 0, picked = '', hits = 0;
const deskButtons = DESKS.map(({ key }) => {
  const node = button('desk-option', () => { picked = key; if (CASES[current].ok === key) hits += 1; renderDesk(); $('desk-next').focus({ preventScroll: true }); });
  const top = element('span', 'paper-desk'), name = element('strong'), about = element('span', 'desk-about');
  top.setAttribute('aria-hidden', 'true');
  if (key === 'go') new PaperDesk(top, { columns: 12, rows: 4 }).show([...times(4, 'base'), ...times(12, 'search'), ...times(8, 'work'), ...times(6, 'review'), ...times(10, 'test')], { animate: false });
  else top.append(element('i', 'paper-sheet result'));
  node.append(top, name, about);
  return { node, name, about };
});
$('desk-options').append(...deskButtons.map(b => b.node));
function renderDesk() {
  const over = current >= CASES.length, item = CASES[Math.min(current, CASES.length - 1)];
  $('desk-options').setAttribute('aria-label', say('Elige una mesa', 'Pick a desk'));
  deskButtons.forEach(({ node, name, about }, i) => {
    const { key } = DESKS[i], best = picked && item.ok === key, missed = picked === key && !best;
    name.textContent = (best ? '✓ ' : missed ? '✗ ' : '') + DESKS[i].name(); about.textContent = DESKS[i].about();
    node.className = 'desk-option' + (best ? ' best' : missed ? ' missed' : picked ? ' idle' : '');
    node.disabled = over || Boolean(picked);
  });
  $('desk-case').replaceChildren(element('b', '', over ? say('TERMINADO', 'FINISHED') : say(`SITUACIÓN ${current + 1} DE ${CASES.length}`, `SITUATION ${current + 1} OF ${CASES.length}`)), element('p', '', over ? say(`Has acertado ${hits} de ${CASES.length}.`, `You got ${hits} out of ${CASES.length}.`) : item.text()));
  $('desk-status').replaceChildren(...(over ? [say('Antes de abrir otra mesa, guarda las decisiones, los resultados y las dudas. Sin ese resumen, se pierden.', 'Before opening another desk, save the decisions, the results and the open questions. Without that summary, they are lost.')]
    : !picked ? [] : [element('strong', '', picked === item.ok ? say('¡Eso es!', 'That’s it!') : say('Mejor la otra.', 'Better the other one.')), ' ', item.why()]));
  $('desk-next').hidden = !over && !picked;
  $('desk-next').textContent = over ? say('Jugar otra vez ↺', 'Play again ↺') : current === CASES.length - 1 ? say('Ver el resultado →', 'See the result →') : say('Siguiente →', 'Next →');
}
$('desk-next').addEventListener('click', () => {
  if (current >= CASES.length) { current = 0; hits = 0; } else current += 1;
  picked = ''; renderDesk();
  if (current < CASES.length) deskButtons[0].node.focus({ preventScroll: true });
});

// ---------- To know more ----------
const UNDO_OPTIONS = [{ key: 'undo', name: () => say('Se deshace', 'Can be undone') }, { key: 'final', name: () => say('No tiene vuelta atrás', 'No way back') }];
const UNDO = [
  { ok: 'undo', text: () => say('Cambiar los precios de la tabla', 'Change the prices in the table'), why: () => say('Es un archivo: vuelve con el punto de vuelta o con git.', 'It is a file: it comes back with the restore point or with git.') },
  { ok: 'undo', text: () => say('Cambiar los colores de la web en tu ordenador', 'Change the website colours on your computer'), why: () => say('Mientras no se publique, son solo archivos tuyos.', 'Until it is published, they are just your files.') },
  { ok: 'final', text: () => say('Enviar el boletín a los 300 clientes', 'Send the newsletter to the 300 customers'), why: () => say('Un correo enviado no vuelve. Que te lo enseñe y pregunte antes.', 'A sent email does not come back. Have it show you and ask first.') },
  { ok: 'final', text: () => say('Publicar la web nueva en la tienda de verdad', 'Publish the new website on the real shop'), why: () => say('Se puede volver a publicar la vieja, pero los clientes ya la han visto.', 'You can publish the old one again, but customers have already seen it.') },
  { ok: 'undo', text: () => say('Renombrar las 40 fotos de los productos', 'Rename the 40 product photos'), why: () => say('Si las fotos están guardadas en git, se deshace en un paso.', 'If the photos are saved in git, it is undone in one step.') },
  { ok: 'final', text: () => say('Borrar una carpeta que no estaba guardada en ningún sitio', 'Delete a folder that was not saved anywhere'), why: () => say('Sin copia no hay vuelta atrás. Guarda en git antes de dejarle trabajar.', 'Without a copy there is no way back. Save it in git before letting it work.') },
  { ok: 'final', text: () => say('Cobrar un pedido de prueba con una tarjeta real', 'Charge a test order to a real card'), why: () => say('El dinero se mueve de verdad. Para probar, una tarjeta de prueba.', 'The money really moves. To test, use a test card.') },
];
const undoAnswers = new Map();
const undoRows = UNDO.map((_, i) => {
  const task = element('p'), feedback = element('p', 'undo-feedback'), choices = UNDO_OPTIONS.map(({ key }) => button('paper-choice', () => { undoAnswers.set(i, key); renderUndoList(); }));
  const group = element('div', 'paper-choices', ...choices); group.setAttribute('role', 'group');
  $('undo-list').append(element('div', '', task, group, feedback));
  return { task, group, choices, feedback };
});
function renderUndoList() {
  UNDO.forEach((item, i) => {
    const { task, group, choices, feedback } = undoRows[i], answer = undoAnswers.get(i);
    task.textContent = item.text(); group.setAttribute('aria-label', item.text());
    choices.forEach((choice, k) => { choice.textContent = UNDO_OPTIONS[k].name(); choice.setAttribute('aria-pressed', String(answer === UNDO_OPTIONS[k].key)); });
    feedback.replaceChildren(...(answer ? [element('strong', '', answer === item.ok ? say('✓ Bien.', '✓ Right.') : say('✗ No del todo.', '✗ Not quite.')), ' ', item.why()] : []));
  });
  const right = UNDO.filter((item, i) => undoAnswers.get(i) === item.ok).length;
  $('undo-score').textContent = undoAnswers.size < UNDO.length ? say(`Llevas ${undoAnswers.size} de ${UNDO.length}.`, `${undoAnswers.size} of ${UNDO.length} done.`)
    : say(`${right} de ${UNDO.length}. Cuanto más hay guardado en git, más puedes delegar.`, `${right} out of ${UNDO.length}. The more is saved in git, the more you can delegate.`);
}

// ---------- The whole course, one card per chapter ----------
const ROAD = () => [say('Neuronas', 'Neurons'), say('Dígitos', 'Digits'), say('Comprimir', 'Compressing'), say('Ampliar', 'Enlarging'), say('Mazmorra', 'Dungeon'), say('Coches', 'Cars'), 'Tokens', say('Predecir', 'Predicting'), say('Atención', 'Attention'), say('Asistente', 'Assistant'), say('Pensar', 'Thinking'), say('Herramientas', 'Tools'), say('Caché', 'Cache'), say('Arnés', 'Harness'), 'Skills', say('Memoria', 'Memory'), say('Ayudantes', 'Helpers'), say('Esfuerzo', 'Effort'), say('Control', 'Control'), say('Tú y el agente', 'You and the agent')];
function renderRoad() {
  $('course-road').setAttribute('aria-label', say('Los capítulos del curso', 'The chapters of the course'));
  const names = ROAD();
  $('course-road').querySelectorAll('a').forEach((link, i) => link.replaceChildren(element('b', '', String(i + 1).padStart(2, '0')), names[i]));
}

function renderAll() { renderBrief(); renderPlan(); renderReview(); renderUndo(); renderDesk(); renderUndoList(); renderRoad(); }
document.addEventListener('languagechange', renderAll);
renderAll();
