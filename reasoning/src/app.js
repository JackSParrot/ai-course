import { $, element, reducedMotion } from '../../tokens/src/ui.js';
import { PaperDesk, robot, travel } from '../../tokens/src/paper.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';

// Every answer, score and curve on this page is an illustration: scripted, not produced or measured by a model.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 0) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: 'always' });
const pct = value => say(`${fmt(value)} %`, `${fmt(value)}%`);
const times = (count, kind) => Array(count).fill(kind);
// A button that has just been disabled would drop the keyboard focus: hand it to the one that goes on.
const handFocus = id => { if (document.activeElement?.disabled) $(id).focus({ preventScroll: true }); };

// ---------- The shell game ----------
// Each swap exchanges two cups; if the ball is under one of them, it moves to the other.
const move = (ball, [a, b]) => ball === a ? b : ball === b ? a : ball;
const trace = (start, swaps) => { const steps = []; let ball = start; for (const swap of swaps) steps.push(ball = move(ball, swap)); return steps; };
const game = (start, swaps) => { const steps = trace(start, swaps); return { start, swaps, steps, ball: steps.at(-1) }; };
const PAIRS = [[1, 2], [1, 3], [2, 3]];
const SWAPS = 6;
// Answering at once, the network barely knows more than chance: a fixed, almost flat guess per game.
function guessAtOnce(g) {
  const seed = g.swaps.reduce((sum, pair, i) => sum + (PAIRS.findIndex(p => p[0] === pair[0] && p[1] === pair[1]) + 1) * (i + 2), g.start * 5);
  const pick = 1 + seed % 3, beliefs = [1, 2, 3].map(cup => cup === pick ? 36 : cup === 1 + (seed + 1) % 3 ? 33 : 31);
  return { pick, beliefs };
}
// The same «random» games in the same order, so a talk can be rehearsed.
const dealer = seed => () => {
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return game(1 + Math.floor(next() * 3), Array.from({ length: SWAPS }, () => PAIRS[Math.floor(next() * 3)]));
};
const example = game(3, [[2, 3], [1, 2], [1, 3], [1, 2], [1, 3], [2, 3]]);

const arrow = ([a, b]) => `${a} ↔ ${b}`;
const cupName = cup => say(`Vaso ${cup}`, `Cup ${cup}`);
const startText = cup => say(`La bola empieza en el vaso ${cup}.`, `The ball starts under cup ${cup}.`);
// state(i) gives each swap its class: 'done', 'now' or nothing.
const swapList = (list, swaps, state = () => '') => list.replaceChildren(...swaps.map((swap, i) => element('li', state(i), arrow(swap))));
const miniCups = (cups, ball) => {
  const row = element('span', 'mini-cups', ...Array.from({ length: cups }, (_, i) => element('i', 'mini-cup' + (i + 1 === ball ? ' ball' : ''))));
  row.setAttribute('aria-hidden', 'true');
  return row;
};
const stepLabel = (g, i) => i ? arrow(g.swaps[i - 1]) : say('Inicio', 'Start');
const fillNote = (node, g, i, cup) => { node.replaceChildren(element('span', '', stepLabel(g, i)), element('b', '', String(cup)), miniCups(3, cup)); return node; };
const slip = (cup, right) => element('div', 'answer-slip ' + (right ? 'good' : 'bad'), element('span', '', say('Responde', 'It answers')), element('strong', '', `${cupName(cup)} ${right ? '✓' : '✗'}`));

// ---------- 1 · Follow the ball ----------
const CENTRES = [0, 20, 50, 80]; // where each place sits on the table, in percent
let played = example, turn = -1, chosen = 0; // turn: -1 ball in sight · 0 covered · 1–6 swaps made; chosen: 0 none · -1 just lifted
let dealt = dealer(7);
const slots = [1, 2, 3].map(place => {
  const button = element('button', 'slot', element('span', '', String(place))); button.type = 'button'; button.style.left = CENTRES[place] + '%';
  button.addEventListener('click', () => { chosen = place; renderPlay(); $('play-next').focus({ preventScroll: true }); });
  return button;
});
const CUP = '<svg viewBox="0 0 100 112" aria-hidden="true"><path d="M22 6h56q7 0 8 7l12 90q1 8-8 8H10q-9 0-8-8L14 13q1-7 8-7z" fill="#c57350"/><path d="M8 88h84l2 14H6z" fill="#a65a3c"/><path d="M27 18 20 78" stroke="#e3a183" stroke-width="7" stroke-linecap="round"/></svg>';
const cups = [1, 2, 3].map(place => { const cup = element('div', 'shell-cup'); cup.innerHTML = '<i class="shell-ball"></i>' + CUP; cup.setAttribute('aria-hidden', 'true'); cup.start = place; return cup; });
$('play-table').append(...slots, ...cups);
function renderPlay(swapped = null) {
  const g = played, ready = turn === SWAPS, open = turn < 0 || Boolean(chosen);
  swapList($('play-swaps'), g.swaps, i => i < turn - 1 || (i < turn && open) ? 'done' : i === turn - 1 ? 'now' : '');
  for (const cup of cups) {
    const place = turn > 0 ? trace(cup.start, g.swaps.slice(0, turn)).at(-1) : cup.start, before = swapped ? move(place, swapped) : place;
    cup.getAnimations().forEach(a => a.cancel());
    cup.style.left = CENTRES[place] + '%';
    cup.firstChild.hidden = cup.start !== g.start;
    cup.classList.toggle('up', open && (cup.start === g.start || place === chosen));
    if (before !== place && !reducedMotion) {
      const front = before < place; cup.style.zIndex = front ? 2 : 1;
      cup.animate([{ left: CENTRES[before] + '%', translate: '0 0', scale: 1 }, { translate: front ? '0 26px' : '0 -34px', scale: front ? 1.1 : .9, offset: .5 }, { left: CENTRES[place] + '%', translate: '0 0', scale: 1 }], { duration: 700, easing: 'ease-in-out' });
    }
  }
  slots.forEach((button, i) => {
    const place = i + 1;
    button.disabled = !ready || Boolean(chosen);
    button.setAttribute('aria-label', cupName(place));
    button.className = 'slot' + (!chosen ? '' : place === g.ball ? ' right' : place === chosen ? ' wrong' : '');
  });
  $('play-next').textContent = turn < 0 ? say('Tapar la bola', 'Cover the ball') : !ready ? say(`Hacer el cambio ${turn + 1} →`, `Make swap ${turn + 1} →`) : chosen ? say('Otra partida →', 'Another game →') : say('Levantar los vasos', 'Lift the cups');
  $('play-reset').disabled = turn < 0;
  $('play-status').textContent = turn < 0 ? say(`Empieza en el vaso ${g.start}. «2 ↔ 3» quiere decir que se cambian los vasos de los sitios 2 y 3.`, `It starts under cup ${g.start}. “2 ↔ 3” means that the cups in places 2 and 3 swap.`)
    : turn === 0 ? say('Tapada. Ahora no pierdas de vista el vaso.', 'Covered. Now keep your eye on the cup.')
    : !ready ? say(`Cambio ${turn} de ${SWAPS}: ${arrow(g.swaps[turn - 1])}.`, `Swap ${turn} of ${SWAPS}: ${arrow(g.swaps[turn - 1])}.`)
    : !chosen ? say('¿Dónde está la bola? Toca un vaso.', 'Where is the ball? Touch a cup.')
    : chosen > 0 && chosen !== g.ball ? say(`Estaba en el vaso ${g.ball}. Con perderse en un solo cambio, ya no hay forma de acertar más que por suerte.`, `It was under cup ${g.ball}. Lose track in a single swap, and only luck can get it right.`)
    : say(`Vaso ${g.ball}. Nadie ha calculado los seis cambios a la vez: son seis pasos fáciles, uno detrás de otro.`, `Cup ${g.ball}. Nobody worked out the six swaps at once: they are six easy steps, one after another.`);
  $('play-live').textContent = $('play-status').textContent;
}
$('play-next').addEventListener('click', () => {
  if (turn === SWAPS && chosen) { played = dealt(); turn = -1; chosen = 0; return renderPlay(); }
  if (turn === SWAPS) { chosen = -1; return renderPlay(); }
  turn += 1; renderPlay(turn ? played.swaps[turn - 1] : null);
});
$('play-reset').addEventListener('click', () => { played = example; dealt = dealer(7); turn = -1; chosen = 0; renderPlay(); $('play-next').focus(); });

// ---------- 2 · One pass per note ----------
let pass = 0, passTimer = 0; // 0 question · 1 answered at once · 2–8 notes on the draft · 9 answered from them
const LAST_PASS = SWAPS + 3;
$('pass-robot').append(robot());
function renderPass({ move: moving = false } = {}) {
  const g = example, notes = Math.max(0, Math.min(SWAPS + 1, pass - 1)), over = pass === LAST_PASS, guess = guessAtOnce(g).pick;
  const values = [g.start, ...g.steps].slice(0, notes);
  $('pass-start').textContent = startText(g.start);
  swapList($('pass-swaps'), g.swaps, i => pass === 1 ? 'now' : over || i < notes - 2 ? 'done' : pass > 2 && i === notes - 2 ? 'now' : '');
  const papers = values.map((cup, i) => fillNote(element('div', 'step-note' + (!over && notes > 1 && i === notes - 2 || over && i === notes - 1 ? ' read' : '')), g, i, cup));
  if (pass === 1) { const answer = slip(guess, guess === g.ball); answer.classList.add('alone'); papers.push(answer); }
  if (over) papers.push(slip(g.ball, true));
  $('pass-paper').replaceChildren(...(papers.length ? papers : [element('p', 'draft-hint', say('Aquí escribirá.', 'It will write here.'))]));
  if (moving && papers.length) travel(papers.at(-1), $('pass-robot').getBoundingClientRect(), { duration: 600 });
  const now = notes > 1 && !over ? { swap: arrow(g.swaps[notes - 2]), from: values[notes - 2], to: values[notes - 1] } : null;
  $('pass-speech').textContent = pass === 0 ? say('Tengo la pregunta. ¿Contesto ya?', 'I have the question. Shall I answer now?')
    : pass === 1 ? say(`Está en el vaso ${guess}.`, `It is under cup ${guess}.`)
    : pass === 2 ? say(`Apunto: empieza en el ${g.start}.`, `I write down: it starts at ${g.start}.`)
    : over ? say(`Leo la última nota: está en el vaso ${g.ball}.`, `I read the last note: it is under cup ${g.ball}.`)
    : say(`Estaba en el ${now.from}. Con ${now.swap}, queda en el ${now.to}.`, `It was at ${now.from}. With ${now.swap}, it ends at ${now.to}.`);
  const passes = pass < 2 ? pass : pass - 1;
  $('pass-count').textContent = passes === 1 ? say('1 pasada', '1 pass') : say(`${passes} pasadas`, `${passes} passes`);
  $('pass-status').textContent = pass === 0 ? say('Primero, sin papel: una sola pasada para toda la pregunta.', 'First, with no paper: a single pass for the whole question.')
    : pass === 1 ? say(`Seis cambios en una sola pasada: a una red pequeña no le caben. Responde casi al azar, y falla: está en el vaso ${g.ball}.`, `Six swaps in a single pass: too many for a small network. It answers almost at random, and gets it wrong: it is under cup ${g.ball}.`)
    : pass === 2 ? say('Primera pasada: copia el vaso donde empieza la bola.', 'First pass: it copies the cup where the ball starts.')
    : over ? say('Ocho pasadas fáciles en vez de una demasiado difícil. Como tú con 347 × 28: de cabeza cuesta; en papel, sale.', 'Eight easy passes instead of one that is too hard. Like you with 347 × 28: hard in your head, fine on paper.')
    : now.from === now.to ? say('Lee la nota anterior y un solo cambio. Esta vez la bola no se mueve.', 'It reads the previous note and a single swap. This time the ball does not move.')
    : say('Lee la nota anterior y un solo cambio. Eso sí cabe en una pasada.', 'It reads the previous note and a single swap. That does fit in one pass.');
  $('pass-next').textContent = pass === 0 ? say('Que responda de golpe', 'Let it answer at once') : pass === 1 ? say('Ahora, con papel →', 'Now, with paper →') : pass === LAST_PASS - 1 ? say('Que responda →', 'Let it answer →') : say('Otra pasada →', 'Another pass →');
  $('pass-next').disabled = over; $('pass-play').disabled = pass < 2 || over; $('pass-reset').disabled = pass === 0;
  if (over) handFocus('pass-reset');
  $('pass-play').textContent = passTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
  $('pass-live').textContent = [$('pass-speech').textContent, $('pass-status').textContent].join('\n');
}
function stopPass() { clearInterval(passTimer); passTimer = 0; }
function advancePass() { pass = Math.min(LAST_PASS, pass + 1); if (pass === LAST_PASS) stopPass(); renderPass({ move: true }); }
$('pass-next').addEventListener('click', () => { stopPass(); advancePass(); });
$('pass-play').addEventListener('click', () => {
  if (passTimer) { stopPass(); return renderPass(); }
  passTimer = setInterval(advancePass, 1700); advancePass();
});
$('pass-reset').addEventListener('click', () => { stopPass(); pass = 0; renderPass(); $('pass-next').focus(); });

// ---------- 3 · The same games, two ways ----------
// Rough count: «Está en el vaso 1.» is about 6 tokens; thinking adds «Pienso:», seven digits and a full stop.
const COST = { direct: 6, think: 16 };
const MATCHES = 10;
const matches = [example, ...Array.from({ length: MATCHES - 1 }, dealer(7))];
const matchDesks = { direct: new PaperDesk($('direct-desk'), { columns: 20, rows: 8 }), think: new PaperDesk($('think-desk'), { columns: 20, rows: 8 }) };
const matchSheets = { direct: times(COST.direct, 'base'), think: [...times(COST.think - COST.direct, 'work'), ...times(COST.direct, 'base')] };
let done = 0;
function renderMatch() {
  const g = matches[Math.max(0, done - 1)], guess = guessAtOnce(g).pick, over = done === MATCHES;
  const hits = { direct: matches.slice(0, done).filter(m => guessAtOnce(m).pick === m.ball).length, think: done };
  $('match-start').textContent = startText(g.start); swapList($('match-swaps'), g.swaps);
  $('match-truth').textContent = done ? say(`→ Acaba en el vaso ${g.ball}.`, `→ It ends under cup ${g.ball}.`) : say('→ ¿Dónde acaba?', '→ Where does it end?');
  $('match-count').textContent = done ? say(`Partida ${done} de ${MATCHES}`, `Game ${done} of ${MATCHES}`) : '';
  const seat = (mode, options, name, words) => $(mode + '-seat').replaceChildren(robot(options), element('div', 'paper-speech', done ? words : name));
  seat('direct', { color: '#8371ad', extra: 'bolt' }, say('Yo contesto de golpe.', 'I answer at once.'), `${cupName(guess)} ${guess === g.ball ? say('✓ (por suerte)', '✓ (by luck)') : '✗'}`);
  seat('think', {}, say('Yo apunto cada paso.', 'I write down every step.'), `${[g.start, ...g.steps].join(' → ')} · ${cupName(g.ball)} ✓`);
  for (const mode of ['direct', 'think']) {
    const used = done * COST[mode];
    matchDesks[mode].show(Array(done).fill(matchSheets[mode]).flat());
    $(mode + '-hits').textContent = say(`Acierta ${hits[mode]} de ${done}`, `${hits[mode]} right out of ${done}`);
    $(mode + '-tokens').textContent = say(`${fmt(used)} tokens`, `${fmt(used)} tokens`);
    $(mode + '-desk').setAttribute('aria-label', say(`Mesa con ${fmt(used)} tokens`, `Desk with ${fmt(used)} tokens`));
  }
  $('match-status').textContent = !done ? say('Pulsa «Jugar una partida» y compara los aciertos y las hojas.', 'Press “Play one game” and compare the right answers and the sheets.')
    : over ? say(`De golpe acierta más o menos lo que daría la suerte. Con pasos acierta todas, pero gasta ${fmt(COST.think / COST.direct, 1)} veces más: más tokens, más espera y más dinero.`, `Answering at once does about as well as luck. With steps it gets them all, but uses ${fmt(COST.think / COST.direct, 1)} times as much: more tokens, more waiting and more money.`)
    : say('Los pasos también son tokens: se escriben, se esperan y se pagan.', 'The steps are tokens too: they are written, waited for and paid for.');
  $('match-next').disabled = over; $('match-all').disabled = over; $('match-reset').disabled = done === 0;
  if (over) handFocus('match-reset');
  $('match-legend').replaceChildren(...[['work', say('Un token de los pasos', 'A token of the steps')], ['base', say('Un token de la respuesta', 'A token of the answer')]].map(([kind, text]) => element('span', '', element('i', 'paper-sheet ' + kind), text)));
  $('match-live').textContent = [$('match-count').textContent, $('direct-seat').textContent, $('direct-hits').textContent, $('think-seat').textContent, $('think-hits').textContent, $('match-status').textContent].join('\n');
}
$('match-next').addEventListener('click', () => { done = Math.min(MATCHES, done + 1); renderMatch(); });
$('match-all').addEventListener('click', () => { done = MATCHES; renderMatch(); });
$('match-reset').addEventListener('click', () => { done = 0; renderMatch(); $('match-next').focus(); });

// ---------- 4 · Spoil a step ----------
let spoiled = 0, wrongCup = 0; // which note was changed (0 = the start) and what it says now
let intact = true;
const spoilNotes = Array.from({ length: SWAPS + 1 }, (_, i) => {
  const button = element('button', 'step-note'); button.type = 'button';
  // Each touch moves the note on to the next cup, starting from what it says now.
  button.addEventListener('click', () => spoil(i, draft()[i] % 3 + 1));
  return button;
});
const spoilAnswer = element('div', '');
$('mistake-notes').append(...spoilNotes, spoilAnswer);
const truth = [example.start, ...example.steps];
// Right up to the changed note; every later note starts from it.
const draft = () => intact ? truth : [...truth.slice(0, spoiled), wrongCup, ...trace(wrongCup, example.swaps.slice(spoiled))];
function spoil(index, cup) { spoiled = index; wrongCup = cup; intact = cup === truth[index]; renderMistake(true); }
function renderMistake(moving = false) {
  const g = example, values = draft(), final = values.at(-1);
  spoilNotes.forEach((button, i) => {
    fillNote(button, g, i, values[i]);
    const mine = !intact && i === spoiled, off = values[i] !== truth[i];
    button.className = 'step-note' + (mine ? ' mine' : off ? ' off' : '');
    if (moving && i > spoiled) { void button.offsetWidth; button.classList.add('rewritten'); button.style.animationDelay = (i - spoiled) * 130 + 'ms'; }
    button.setAttribute('aria-label', say(`${stepLabel(g, i)}: vaso ${values[i]}. Cambiar`, `${stepLabel(g, i)}: cup ${values[i]}. Change`));
  });
  spoilAnswer.className = 'answer-slip ' + (final === g.ball ? 'good' : 'bad');
  spoilAnswer.replaceChildren(...slip(final, final === g.ball).childNodes);
  if (moving) { void spoilAnswer.offsetWidth; spoilAnswer.classList.add('rewritten'); spoilAnswer.style.animationDelay = (SWAPS + 1 - spoiled) * 130 + 'ms'; }
  const where = spoiled ? say(`En el paso ${spoiled}`, `At step ${spoiled}`) : say('Al empezar', 'At the start');
  $('mistake-status').textContent = intact ? say('Todos los pasos están bien, y la respuesta también.', 'Every step is right, and so is the answer.')
    : say(`${where} pone ${wrongCup} y era ${truth[spoiled]}. Desde ahí aplica bien los cambios, pero parte de un error: responde el vaso ${final} y la bola está en el ${g.ball}.`, `${where} it says ${wrongCup} and it was ${truth[spoiled]}. From there it applies the swaps properly, but it starts from a mistake: it answers cup ${final}, and the ball is under cup ${g.ball}.`);
  $('mistake-live').textContent = $('mistake-status').textContent;
  $('mistake-make').disabled = !intact; $('mistake-reset').disabled = intact;
}
$('mistake-make').addEventListener('click', () => { spoil(2, truth[2] % 3 + 1); $('mistake-reset').focus({ preventScroll: true }); });
$('mistake-reset').addEventListener('click', () => { spoil(spoiled, truth[spoiled]); $('mistake-make').focus({ preventScroll: true }); });

// ---------- 5 · Rewards ----------
// Nine cups: only the final cup is known. The answers of both rounds are invented.
const nine = game(4, [[4, 7], [2, 9], [1, 7], [3, 5], [1, 8], [2, 6]]);
const ROUNDS = [
  [[7, 7, 1, 1, 8, 8], [7, 7, 1, 1, 1, 1], [7, 2, 2, 2, 8, 8], [7, 7, 7, 7, 7, 7], [7, 7, 1, 1, 8, 8], [4, 4, 4, 4, 4, 4]],
  [[7, 7, 1, 1, 8, 8], [7, 7, 1, 1, 8, 8], [7, 7, 1, 1, 8, 8], [7, 7, 7, 7, 7, 7], [7, 7, 1, 1, 8, 8], [7, 7, 1, 1, 8, 8]],
].map(round => round.map(steps => ({ steps, final: steps.at(-1), right: steps.at(-1) === nine.ball, chain: steps.every((s, i) => s === nine.steps[i]) })));
let reward = 0; // 0 question · 1 six answers · 2 checked · 3 the lucky one · 4 trained · 5 second round, checked
function rewardNote(c) {
  const checked = reward > 1, suspect = reward === 3 && c.right && !c.chain;
  const path = element('p', 'path', ...[nine.start, ...c.steps].flatMap((cup, i) => [...(i ? [element('i', '', '→')] : []), element('span', suspect && i && cup !== nine.steps[i - 1] ? 'off' : '', String(cup))]));
  const mark = suspect ? say('Acierta con pasos falsos', 'Right, with false steps') : c.right ? say('✓ Acierta: premio', '✓ Right: reward') : say('✗ Falla', '✗ Wrong');
  return element('div', 'reward-note' + (!checked ? '' : c.right ? ' right' : ' missed') + (suspect ? ' suspect' : ''), path, element('p', '', say(`Responde: vaso ${c.final}`, `Answers: cup ${c.final}`)), ...(checked ? [element('span', 'mark', mark)] : []));
}
function renderReward({ move: moving = false } = {}) {
  for (const note of document.querySelectorAll('body > .reward-note')) note.remove();
  const round = ROUNDS[reward > 4 ? 1 : 0], right = ROUNDS[0].filter(c => c.right).length;
  $('reward-start').textContent = say(`Nueve vasos. ${startText(nine.start)}`, `Nine cups. ${startText(nine.start)}`);
  swapList($('reward-swaps'), nine.swaps);
  $('reward-truth').textContent = say(`Solución: vaso ${nine.ball}`, `Solution: cup ${nine.ball}`);
  $('reward-robot').replaceChildren(robot());
  $('reward-checker').replaceChildren(robot({ color: '#7f97b8', extra: 'tick' }), element('p', 'seat-name', element('strong', '', say('Un programa', 'A program')), element('span', '', say('solo mira el final', 'only looks at the end'))));
  $('reward-speech').textContent = [
    say('Nadie me ha enseñado los pasos.', 'Nobody has shown me the steps.'), say('Pruebo seis veces.', 'I try six times.'), say(`${right} de 6 aciertan.`, `${right} out of 6 are right.`),
    say('Esta también ha acertado.', 'This one was right too.'), say('Entreno con las premiadas.', 'I train on the rewarded ones.'), say(`Ahora aciertan ${ROUNDS[1].filter(c => c.right).length} de 6.`, `Now ${ROUNDS[1].filter(c => c.right).length} out of 6 are right.`),
  ][reward];
  $('reward-round').textContent = say(`Ronda ${reward > 4 ? 2 : 1}`, `Round ${reward > 4 ? 2 : 1}`);
  const old = [...$('reward-notes').querySelectorAll('.right')].map(note => ({ note, box: note.getBoundingClientRect() }));
  const notes = reward === 0 || reward === 4 ? [] : round.map(rewardNote), seat = $('reward-robot').getBoundingClientRect();
  $('reward-notes').replaceChildren(...notes);
  if (moving && (reward === 1 || reward === 5)) notes.forEach(note => travel(note, seat, { duration: 650 }));
  // The rewarded answers go back to the robot: that is what it trains on.
  if (moving && reward === 4 && !reducedMotion) for (const { note, box } of old) {
    Object.assign(note.style, { position: 'fixed', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', margin: 0, zIndex: 5 }); note.setAttribute('aria-hidden', 'true');
    document.body.append(note);
    note.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${seat.left + seat.width / 2 - box.left - box.width / 2}px, ${seat.top + seat.height / 2 - box.top - box.height / 2}px) scale(.25)`, opacity: .3 }], { duration: 800, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => note.remove(), 800);
  }
  $('reward-status').textContent = [
    say('Solo se conoce la solución. Los pasos los tiene que encontrar el modelo.', 'Only the solution is known. The model has to find the steps.'),
    say('Con algo de azar, cada intento sale distinto: unos siguen bien la bola y otros se pierden.', 'With a little chance, each attempt comes out different: some follow the ball and others lose it.'),
    say('El programa compara el último vaso con la solución. No hace falta que nadie lea los pasos.', 'The program compares the last cup with the solution. Nobody needs to read the steps.'),
    say('La trampa: acierta por suerte. La bola nunca pasó por el vaso 2, pero el programa la premia igual.', 'The catch: it is right by luck. The ball never went through cup 2, but the program rewards it all the same.'),
    say('Se ajusta la red para que las respuestas premiadas salgan más a menudo.', 'The network is adjusted so that the rewarded answers come up more often.'),
    say('Se repite muchas veces, con muchas partidas. Cuanto mejor razona, menos aciertos se deben a la suerte.', 'This is repeated many times, with many games. The better it reasons, the fewer right answers are down to luck.'),
  ][reward];
  $('reward-next').textContent = [say('Que lo intente seis veces', 'Let it try six times'), say('Comprobar el final →', 'Check the end →'), say('Mirar los pasos →', 'Look at the steps →'), say('Entrenar con las premiadas →', 'Train on the rewarded ones →'), say('Que lo intente otra vez →', 'Let it try again →'), say('Terminado', 'Finished')][reward];
  $('reward-next').disabled = reward === 5; $('reward-reset').disabled = reward === 0;
  if (reward === 5) handFocus('reward-reset');
  $('reward-live').textContent = [$('reward-speech').textContent, $('reward-status').textContent].join('\n');
}
$('reward-next').addEventListener('click', () => { reward = Math.min(5, reward + 1); renderReward({ move: true }); });
$('reward-reset').addEventListener('click', () => { reward = 0; renderReward(); $('reward-next').focus(); });

// ---------- To know more ----------
const option = (value, label) => Object.assign(element('option', '', label), { value });
let own = example;
const dealOwn = dealer(23);
function buildControls() {
  $('game-start').replaceChildren(...[1, 2, 3].map(cup => option(cup, String(cup))));
  $('game-swaps').replaceChildren(...own.swaps.map((swap, i) => {
    const select = element('select', '', ...PAIRS.map((pair, p) => option(p, arrow(pair))));
    select.value = PAIRS.findIndex(p => p[0] === swap[0] && p[1] === swap[1]);
    return element('label', '', say(`Cambio ${i + 1}`, `Swap ${i + 1}`), select);
  }));
  $('game-start').value = own.start;
}
const bar = (label, value, width, className, text) => { const fill = element('span', className); fill.style.width = width + '%'; return element('div', 'compare-row', element('span', '', label), element('div', 'compare-track', fill), element('strong', '', text)); };
function renderOwn() {
  const g = own, { pick, beliefs } = guessAtOnce(g), right = pick === g.ball;
  $('game-result').replaceChildren(
    element('p', '', element('strong', '', say('De golpe. ', 'At once. ')), say('Lo que cree tras una sola pasada:', 'What it believes after a single pass:')),
    element('div', 'compare-bars', ...beliefs.map((value, i) => bar(cupName(i + 1), value, value / 40 * 100, i + 1 === pick ? 'good' : 'muted', pct(value)))),
    element('p', '', right ? say(`Responde el vaso ${pick}. ✓ Acierta, pero por casualidad.`, `It answers cup ${pick}. ✓ Right, but by chance.`) : say(`Responde el vaso ${pick}. ✗ Falla: la bola está en el ${g.ball}.`, `It answers cup ${pick}. ✗ Wrong: the ball is under cup ${g.ball}.`)),
    element('p', '', element('strong', '', say('Con pasos. ', 'With steps. ')), `${[g.start, ...g.steps].join(' → ')}. ${say(`Responde el vaso ${g.ball}. ✓`, `It answers cup ${g.ball}. ✓`)}`));
}
for (const id of ['game-start', 'game-swaps']) $(id).addEventListener('change', () => {
  own = game(Number($('game-start').value), [...$('game-swaps').querySelectorAll('select')].map(select => PAIRS[Number(select.value)])); renderOwn();
});
$('game-random').addEventListener('click', () => { own = dealOwn(); buildControls(); renderOwn(); });

// Hypothetical curves: share of correct reasoning per round, and of rewarded answers that were right by luck.
const MODES = [
  { key: 'answer', label: () => say('Comprueba la respuesta', 'Checks the answer'), curve: [55, 63, 71, 78, 84, 89, 92, 95, 97, 98, 99, 99], luck: [18, 1],
    verdict: () => say('Los razonamientos correctos suben ronda a ronda. Al principio se cuelan aciertos por suerte, pero cuanto mejor razona, menos depende de la suerte.', 'Correct reasoning rises round after round. At first some lucky answers slip in, but the better it reasons, the less it depends on luck.') },
  { key: 'steps', label: () => say('Comprueba cada paso', 'Checks every step'), curve: [55, 70, 82, 90, 95, 97, 98, 99, 99, 100, 100, 100], luck: [0, 0],
    verdict: () => say('Sube más deprisa y nunca premia la suerte. Pero exige poder revisar cada paso, y eso no siempre se puede.', 'It rises faster and never rewards luck. But every step has to be checked, and that is not always possible.') },
  { key: 'random', label: () => say('No comprueba nada', 'Checks nothing'), curve: [55, 54, 52, 51, 50, 48, 47, 46, 45, 44, 43, 42], luck: null,
    verdict: () => say('Sin comprobar, premia lo bueno y lo malo por igual. El modelo no aprende a razonar mejor.', 'Without checking, it rewards good and bad alike. The model does not learn to reason better.') },
];
let mode = 'answer';
const modeButtons = MODES.map(m => {
  const button = element('button', 'paper-choice'); button.type = 'button';
  button.addEventListener('click', () => { mode = m.key; renderModes(); });
  return button;
});
$('reward-modes').append(...modeButtons);
function renderModes() {
  const m = MODES.find(x => x.key === mode);
  modeButtons.forEach((button, i) => { button.textContent = MODES[i].label(); button.setAttribute('aria-pressed', String(MODES[i].key === mode)); });
  $('reward-chart').replaceChildren(...m.curve.map(value => { const column = element('span', 'round-bar ' + m.key); column.style.height = value + '%'; return element('div', 'round-col', element('small', '', String(value)), column); }));
  $('reward-chart').setAttribute('aria-label', say(`De ${pct(m.curve[0])} en la ronda 1 a ${pct(m.curve.at(-1))} en la ronda 12`, `From ${pct(m.curve[0])} in round 1 to ${pct(m.curve.at(-1))} in round 12`));
  $('reward-luck').textContent = m.luck === null ? say('Premia también las que fallan.', 'It rewards the wrong ones too.')
    : m.luck[0] === 0 ? say('Premiadas por suerte: ninguna.', 'Rewarded by luck: none.')
    : say(`Premiadas por suerte: del ${pct(m.luck[0])} en la primera ronda al ${pct(m.luck[1])} en la última.`, `Rewarded by luck: from ${pct(m.luck[0])} in the first round to ${pct(m.luck[1])} in the last.`);
  $('reward-verdict').textContent = m.verdict();
}
function renderMore() {
  $('paper-sum').textContent = `347 × 8  = ${fmt(2776)}\n347 × 20 = ${fmt(6940)}\n${fmt(2776)} + ${fmt(6940)} = ${fmt(9716)}`;
  $('cost-body').replaceChildren(...[[say('Respuesta de golpe', 'Answer at once'), fmt(COST.direct)], [say('Con los pasos escritos', 'With the steps written down'), fmt(COST.think)], [say('Cuántas veces más', 'How many times more'), '× ' + fmt(COST.think / COST.direct, 1)]].map(([name, value]) => { const head = element('th', '', name); head.scope = 'row'; return element('tr', '', head, element('td', '', value)); }));
  $('compare-bars').replaceChildren(...[[say('Adivinar al azar', 'Guessing at random'), 33, 'muted'], [say('De golpe', 'At once'), 36, 'bad'], [say('Con pasos', 'With steps'), 99, 'good']].map(([label, value, className]) => bar(label, value, value, className, '≈ ' + pct(value))));
}

function renderAll() { renderPlay(); renderPass(); renderMatch(); renderMistake(); renderReward(); buildControls(); renderOwn(); renderModes(); renderMore(); }
document.addEventListener('languagechange', renderAll);
renderAll();
