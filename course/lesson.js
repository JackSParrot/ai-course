import { getLanguage, getLocale } from '../i18n/i18n.js';
import { $, element, reducedMotion } from '../tokens/src/ui.js';
import { robot } from '../tokens/src/paper.js';
import { NAND, OR, XOR, score, hard, accuracy, boundarySegment, dialValue, dialAngle, dialDragValue, dialKeyValue, XOR_PARAMETER_KEYS, XOR_CHALLENGE, XOR_SOLUTION, xorHiddenModels, manualXor, litAreas } from './math.js';

// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const fmt = (value, digits = 1, most = digits) => value.toLocaleString(getLocale(), { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, most), signDisplay: 'negative' }).replace('-', '−');
// Switches left halfway give sums like −0,004: rounding those to 0 would contradict the light.
const fmtSum = z => motion ? fmt(z) : fmt(z, 1, 3);
// Typed values may use a comma or a point, and either minus sign.
const typed = text => text.trim().replace(',', '.').replace('−', '-');
const COLORS = { a: '#4f7ca8', b: '#8371ad', bias: '#4f8257' };
const LAMP = (x, y, size, className = '') => `<g class="bulb ${className}" transform="translate(${x} ${y}) scale(${size})"><g class="rays"><path d="M0 -46v-13M33 -33l9 -9M46 0h13M-33 -33l-9 -9M-46 0h-13"/></g><path class="glass" d="M-17 26C-17 14 -31 6 -31 -9A31 31 0 0 1 31 -9C31 6 17 14 17 26z"/><path class="cap" d="M-15 32h30M-11 41h22"/></g>`;

// ---------- Shared parameters: the drawings and the dials always read the same numbers ----------
const START = { nand: { 'weight-1': -1, 'weight-2': -1, bias: 1.5 } };
const SINGLE = Object.keys(START.nand), ONE = SINGLE.map(key => 'one-' + key), NET = XOR_PARAMETER_KEYS.map(key => 'xor-' + key);
const solutionOr = { 'weight-1': 1, 'weight-2': 1, bias: -.5 };
const one = values => Object.fromEntries(ONE.map((key, i) => [key, values[i]]));
const net = values => Object.fromEntries(XOR_PARAMETER_KEYS.map(key => ['xor-' + key, values[key]]));
// Four different lines for XOR: each one gets three of the four cases right.
const TRIES = [[1, 1, -.5], [-1, -1, 1.5], [1, -1, -.5], [-1, 1, -.5]];
const parameters = { ...START.nand, ...one(TRIES[0]), ...net(XOR_CHALLENGE) };
const modelOf = ([w1, w2, b]) => ({ weights: [parameters[w1], parameters[w2]], bias: parameters[b] });
const networkValues = () => Object.fromEntries(XOR_PARAMETER_KEYS.map(key => [key, parameters['xor-' + key]]));

// A prepared solution turns the dials in sight, so the line is seen moving with them.
let motion = null;
function finishMotion() {
  if (!motion) return false;
  clearTimeout(motion.timer);
  const { target, render } = motion; motion = null;
  Object.assign(parameters, target); render();
  return true;
}
function glide(target, render) {
  finishMotion();
  const from = Object.fromEntries(Object.keys(target).map(key => [key, parameters[key]])), began = performance.now();
  motion = { target, render };
  const step = () => {
    const t = (performance.now() - began) / 900;
    if (reducedMotion || t >= 1) return finishMotion();
    const k = t * t * (3 - 2 * t);
    for (const key in target) parameters[key] = from[key] + (target[key] - from[key]) * k;
    render();
    motion.timer = setTimeout(step, 16);
  };
  step();
}

// ---------- Drawings ----------
const caseName = ([a, b]) => a && b ? say('los dos encendidos', 'both on') : a ? say('solo A encendido', 'only A on') : b ? say('solo B encendido', 'only B on') : say('los dos apagados', 'both off');
const list = items => new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(items);
function plot(host, { samples, models, output, classify, probe, mini = false, label }) {
  const size = mini ? 100 : 330, low = mini ? 6 : 40, span = mini ? 88 : 276, top = mini ? 6 : 12;
  const X = x => +(low + (x + .2) / 1.4 * span).toFixed(1), Y = y => +(top + (1.2 - y) / 1.4 * span).toFixed(1);
  const areas = litAreas(models, output).map(area => `<polygon points="${area.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`).join('');
  const lines = models.map((model, i) => { const s = boundarySegment(model); return s.length ? `<line class="edge n${i}" x1="${X(s[0][0])}" y1="${Y(s[0][1])}" x2="${X(s[1][0])}" y2="${Y(s[1][1])}"/>` : ''; }).join('');
  const dots = samples.map(({ x, y }) => {
    const right = classify(x) === y, cx = X(x[0]), cy = Y(x[1]), k = mini ? .55 : 1;
    const mark = right ? '<path class="mark" d="M-7 0l5 6 9 -12"/>' : '<path class="mark" d="M-6 -6l12 12M6 -6l-12 12"/>';
    return `<g class="dot ${y ? 'want-on' : 'want-off'}${right ? '' : ' wrong'}" transform="translate(${cx} ${cy}) scale(${k})">${y ? '<path class="dot-rays" d="M0 -20v-6M0 20v6M20 0h6M-20 0h-6M14 -14l4 -4M-14 -14l-4 -4M14 14l4 4M-14 14l-4 4"/>' : ''}<circle r="15"/>${right ? '' : '<circle class="alarm" r="30"/>'}${mark}</g>`;
  }).join('');
  const names = mini ? '' : `<g class="axis"><text x="${X(0)}" y="308">${say('A apagado', 'A off')}</text><text x="${X(1)}" y="308">${say('A encendido', 'A on')}</text><text transform="translate(26 ${Y(0)}) rotate(-90)">${say('B apagado', 'B off')}</text><text transform="translate(26 ${Y(1)}) rotate(-90)">${say('B encendido', 'B on')}</text></g>`;
  const here = probe ? `<path class="probe-mark" transform="translate(${X(probe[0])} ${Y(probe[1])})" d="M0 -42L42 0L0 42L-42 0z"/>` : '';
  host.innerHTML = `<svg viewBox="0 0 ${size} ${mini ? 100 : 318}" ${mini ? 'aria-hidden="true"' : 'role="img"'}><rect class="dark-area" x="${low}" y="${top}" width="${span}" height="${span}"/><g class="lit-area">${areas}</g>${lines}${here}${dots}${names}</svg>`;
  if (label) host.firstChild.setAttribute('aria-label', label);
}
// Wires follow the real position of each piece, so the same code serves a phone and a big screen.
function wires(host, connections, pulse) {
  const svg = host.querySelector('.wires'), box = host.getBoundingClientRect();
  if (!box.width) return;
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  // A turned dial has a wider bounding box, so sizes come from the element itself.
  const place = node => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top, w: node.offsetWidth / 2, h: node.offsetHeight / 2 }; };
  svg.innerHTML = connections.map(([from, to, on, weight = 1, wave = 0]) => {
    const a = place(from), b = place(to), upward = Math.abs(a.x - b.x) < b.w;
    const d = upward ? `M${a.x} ${a.y - a.h}V${b.y + b.h - 4}` : `M${a.x + a.w - 4} ${a.y}L${b.x - b.w + 4} ${b.y + Math.sign(Math.round((a.y - b.y) / 20)) * Math.min(16, b.h * .4)}`;
    return `<path class="wire${on ? ' on' : ''}" style="stroke-width:${(3 + Math.min(3, Math.abs(weight)) * 3).toFixed(1)}px" d="${d}"/>${pulse && on ? `<path class="pulse" pathLength="1" style="animation-delay:${wave * 450}ms" d="${d}"/>` : ''}`;
  }).join('');
}
function lamp(host, on, delay = 0) {
  host.classList.toggle('late', delay > 0); host.style.setProperty('--late', delay + 'ms');
  host.innerHTML = `<svg viewBox="-64 -64 128 116" aria-hidden="true">${LAMP(0, 0, 1, on ? 'lit' : '')}</svg><span>${on ? say('encendida', 'on') : say('apagada', 'off')}</span>`;
}
function lever(button, name, value) {
  const on = value > 0;
  button.setAttribute('aria-checked', String(on)); button.setAttribute('aria-label', say('Interruptor ', 'Switch ') + name);
  button.innerHTML = `<b>${name}</b><i></i><span>${on && value < 1 ? fmt(value, 2) : on ? say('encendido', 'on') : say('apagado', 'off')}</span>`;
}

// ---------- Dials ----------
const DIALS = {};
const weightA = () => say('Peso de A', 'Weight of A'), weightB = () => say('Peso de B', 'Weight of B'), biasName = () => say('Sesgo', 'Bias');
for (const [keys, names] of [
  [SINGLE, [weightA, weightB, biasName]], [ONE, [weightA, weightB, biasName]], [NET.slice(0, 3), [weightA, weightB, biasName]], [NET.slice(3, 6), [weightA, weightB, biasName]],
  [NET.slice(6), [() => say('Peso de la 1', 'Weight of 1'), () => say('Peso de la 2', 'Weight of 2'), biasName]],
]) keys.forEach((key, i) => { DIALS[key] = { name: names[i], color: Object.values(COLORS)[i] }; });
function buildDial(box) {
  const id = box.dataset.dial;
  box.style.setProperty('--knob', DIALS[id].color);
  box.innerHTML = `<label class="knob-name" id="${id}-label" for="${id}"></label><div id="${id}-dial" class="knob" role="slider" tabindex="0" aria-labelledby="${id}-label" aria-describedby="dial-help" aria-orientation="vertical" aria-valuemin="-3" aria-valuemax="3"><i></i></div>
<div class="knob-inputs"><button type="button" data-step="-1">−</button><input id="${id}" class="knob-value" type="text" autocomplete="off" maxlength="6"><button type="button" data-step="1">+</button></div>`;
  const dial = $(id + '-dial'), input = $(id); let drag = null;
  const set = (raw, keepInput = false) => {
    finishMotion();
    const next = dialValue(raw);
    if (next === null) return false;
    parameters[id] = next;
    if (!keepInput) input.value = fmt(next);
    input.removeAttribute('aria-invalid');
    touched(id);
    return true;
  };
  dial.addEventListener('keydown', event => { const next = dialKeyValue(parameters[id], event.key); if (next !== null) { event.preventDefault(); set(next); } });
  dial.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault(); finishMotion(); dial.focus({ preventScroll: true });
    drag = { id: event.pointerId, value: parameters[id], y: event.clientY };
    dial.setPointerCapture(event.pointerId); dial.classList.add('dragging');
  });
  dial.addEventListener('pointermove', event => { if (drag && event.pointerId === drag.id) { event.preventDefault(); set(dialDragValue(drag.value, drag.y, event.clientY)); } });
  const finish = event => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null; dial.classList.remove('dragging');
    if (dial.hasPointerCapture(event.pointerId)) dial.releasePointerCapture(event.pointerId);
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) dial.addEventListener(name, finish);
  input.addEventListener('input', () => { const value = typed(input.value); if (value !== '' && Math.abs(value) <= 3) set(value, true); else input.setAttribute('aria-invalid', 'true'); });
  const commit = () => { const value = typed(input.value); if (dialValue(value) === parameters[id] || !set(value)) { input.value = fmt(parameters[id]); input.removeAttribute('aria-invalid'); } };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } else if (/^(Arrow|Page)(Up|Down)$/.test(event.key)) { event.preventDefault(); set(dialKeyValue(parameters[id], event.key)); } });
  for (const button of box.querySelectorAll('[data-step]')) button.addEventListener('click', () => { finishMotion(); set(parameters[id] + Number(button.dataset.step) * .1); });
}
function showDials(keys) {
  for (const id of keys) {
    const value = parameters[id], dial = $(id + '-dial'), name = DIALS[id].name(), [less, more] = dial.parentElement.querySelectorAll('[data-step]');
    $(id + '-label').textContent = name;
    dial.style.setProperty('--angle', dialAngle(value) + 'deg');
    dial.setAttribute('aria-valuenow', value.toFixed(1)); dial.setAttribute('aria-valuetext', fmt(value));
    less.setAttribute('aria-label', say('Bajar: ', 'Lower: ') + name); more.setAttribute('aria-label', say('Subir: ', 'Raise: ') + name);
    if (document.activeElement !== $(id)) { $(id).value = fmt(value); $(id).removeAttribute('aria-invalid'); }
  }
}
function touched(id) {
  if (NET.includes(id)) { visited = 0; flipped = false; renderNetwork(); }
  else if (ONE.includes(id)) renderOne();
  else renderSingle();
}
const failures = (classify, samples) => samples.filter(s => classify(s.x) !== s.y).map(s => caseName(s.x));
const tally = (classify, samples) => {
  const wrong = failures(classify, samples), right = 4 - wrong.length;
  return say(`Acierta ${right} de 4.`, `Gets ${right} of 4 right.`) + (wrong.length ? ' ' + say(`Falla ${list(wrong.map(name => 'con ' + name))}.`, `Wrong with ${list(wrong)}.`) : '');
};
const plotLabel = (rule, classify, samples) => say(`Los cuatro casos de ${rule}. `, `The four cases of ${rule}. `) + tally(classify, samples);

// ---------- 1 · A real neuron and an artificial one, part by part ----------
$('intro-robot').append(robot());
$('biological-neuron').innerHTML = `<g class="nerve" data-part="1"><path d="M452 60C380 58 330 62 262 50S140 34 74 38M330 58C270 74 210 78 120 74M262 50C220 26 180 18 128 14M456 74C390 84 330 100 250 100S140 112 78 108M250 100C210 112 180 122 140 122"/></g><g class="nerve axon" data-part="3"><path d="M506 66C600 60 700 72 800 65M800 65C840 58 850 34 892 24M800 65C840 66 860 68 900 66M800 65C840 74 850 98 892 108"/></g><g class="sheath"><rect x="560" y="54" width="58" height="22" rx="11"/><rect x="632" y="55" width="58" height="22" rx="11"/><rect x="704" y="57" width="58" height="22" rx="11"/></g><path class="soma" data-part="2" d="M440 68C436 44 452 26 478 28C500 16 526 34 524 58C532 82 516 104 490 104C462 112 440 92 440 68z"/><circle class="nucleus" cx="483" cy="66" r="15"/>
<g class="pulses" data-part="1"><path class="pulse" pathLength="1" d="M74 38C140 34 194 38 262 50S380 58 452 60"/><path class="pulse" pathLength="1" d="M78 108C140 112 170 100 250 100S390 84 456 74"/></g><g class="pulses" data-part="3"><path class="pulse" pathLength="1" d="M506 66C600 60 700 72 800 65C840 66 860 68 900 66"/></g>`;
$('artificial-neuron').innerHTML = `<g class="cord" data-part="1"><path d="M160 34L444 60M160 96L444 70"/></g><g class="cord" data-part="3"><path d="M516 65H770"/></g><g class="port" data-part="1"><circle cx="150" cy="32" r="24"/><text x="150" y="41">A</text><circle cx="150" cy="98" r="24"/><text x="150" y="107">B</text></g><g class="core" data-part="2"><circle cx="480" cy="65" r="42"/><path d="M480 45v40M460 65h40"/></g>${LAMP(804, 72, 1)}
<g class="pulses" data-part="1"><path class="pulse" pathLength="1" d="M174 35L440 59"/><path class="pulse" pathLength="1" d="M174 95L440 71"/></g><g class="pulses" data-part="3"><path class="pulse" pathLength="1" d="M522 65H770"/></g>`;
let introStep = 0;
function renderIntro() {
  const words = [
    say('Arriba, una neurona real. Abajo, la copia sencilla que usaremos. Envía una señal y síguela.', 'Above, a real neuron. Below, the simple copy we will use. Send a signal and follow it.'),
    say('Primero llegan las señales: por las dendritas en la real, por las entradas en la artificial.', 'First the signals arrive: through the dendrites in the real one, through the inputs in the artificial one.'),
    say('En el centro se juntan todas. En la artificial, juntarlas es sumar.', 'They all come together in the centre. In the artificial one, that means adding them up.'),
    say('Si hay suficiente, sale una respuesta. Aquí, la luz se enciende.', 'If there is enough, an answer comes out. Here, the light turns on.'),
  ][introStep];
  $('pairs').dataset.step = introStep;
  for (const zone of $('pairs').querySelectorAll('.pair-zone')) zone.classList.toggle('active', Number(zone.dataset.part) === introStep);
  $('artificial-neuron').querySelector('.bulb').classList.toggle('lit', introStep === 3);
  $('intro-words').textContent = words; $('intro-live').textContent = words;
  $('intro-next').textContent = [say('Enviar una señal →', 'Send a signal →'), say('Que se junten →', 'Bring them together →'), say('Que responda →', 'Get the answer →'), say('Otra vez ↺', 'Again ↺')][introStep];
}
$('intro-next').addEventListener('click', () => { introStep = (introStep + 1) % 4; renderIntro(); });

// ---------- 2 · Three dials, four points: NAND and then OR with the same neuron ----------
const GATES = {
  nand: { name: 'NAND', samples: NAND, solution: START.nand, rule: () => say('La luz se apaga solo si enciendes los dos.', 'The light turns off only if you switch both on.') },
  or: { name: 'OR', samples: OR, solution: solutionOr, rule: () => say('La luz se enciende con uno cualquiera, o con los dos.', 'The light turns on with either one, or with both.') },
};
const saved = {}, probe = [1, 0];
let gate = 'nand';
const singleValues = () => Object.fromEntries(SINGLE.map(key => [key, parameters[key]]));
const gateTabs = Object.keys(GATES).map(key => {
  const button = element('button', 'paper-choice', GATES[key].name); button.type = 'button';
  button.addEventListener('click', () => { chooseGate(key); remember(key === 'nand' ? 1 : 2); });
  return button;
});
$('gate-tabs').append(...gateTabs);
function chooseGate(next) {
  finishMotion();
  if (next !== gate) {
    saved[gate] = singleValues();
    // The first time, OR starts with the dials exactly as NAND left them: it is the same neuron.
    START[next] ??= singleValues();
    gate = next;
    Object.assign(parameters, saved[next] ?? START[next]);
  }
  renderSingle();
}
function renderSingle({ pulse = false } = {}) {
  const { name, samples, rule } = GATES[gate], model = modelOf(SINGLE), classify = x => hard(score(model, x)), z = score(model, probe), on = hard(z), solved = accuracy(classify, samples) === 4;
  showDials(SINGLE);
  gateTabs.forEach((button, i) => button.setAttribute('aria-pressed', String(Object.keys(GATES)[i] === gate)));
  $('gate-rule').textContent = rule();
  lever($('input-1'), 'A', probe[0]); lever($('input-2'), 'B', probe[1]);
  $('single-neuron').innerHTML = `<b>+</b><span>${fmtSum(z)}</span>`;
  lamp($('single-lamp'), on, pulse ? 1050 : 0);
  $('single-sum').textContent = say(`La suma da ${fmtSum(z)}. `, `The sum is ${fmtSum(z)}. `) + (on ? say('Llega a 0: luz encendida.', 'It reaches 0: light on.') : say('No llega a 0: luz apagada.', 'It does not reach 0: light off.'));
  wires($('machine'), [
    [$('input-1'), $('weight-1-dial'), probe[0] > 0, 1], [$('input-2'), $('weight-2-dial'), probe[1] > 0, 1],
    [$('weight-1-dial'), $('single-neuron'), probe[0] > 0 && model.weights[0], model.weights[0], 1], [$('weight-2-dial'), $('single-neuron'), probe[1] > 0 && model.weights[1], model.weights[1], 1],
    [$('bias-label'), $('single-neuron'), false, model.bias, 1], [$('single-neuron'), $('single-lamp'), on, 1, 2],
  ], pulse);
  plot($('single-plot'), { samples, models: [model], output: ([a]) => a, classify, probe, label: plotLabel(name, classify, samples) });
  if (!motion) {
    const flat = model.weights.every(w => w === 0), outside = !boundarySegment(model).length;
    const extra = flat ? say(' Sin pesos, los interruptores no cuentan: solo decide el sesgo.', ' With no weights, the switches do not count: only the bias decides.') : outside ? say(' La recta ha salido del dibujo: responde lo mismo a todo.', ' The line has left the drawing: it always gives the same answer.') : '';
    const intact = gate === 'nand' && SINGLE.every(key => parameters[key] === START.nand[key]);
    $('single-status').textContent = tally(classify, samples) + (intact ? say(' Mueve una rueda y mira qué punto falla.', ' Move a dial and see which point goes wrong.') : extra);
    $('single-next').textContent = !solved ? say('Colocar una solución', 'Set a solution') : gate === 'nand' ? say('Cambiar a la regla OR →', 'Switch to the OR rule →') : say('Probar con XOR ↓', 'Try XOR ↓');
    $('single-live').textContent = [$('single-sum').textContent, $('single-status').textContent].join('\n');
  }
  // The folded sums use the same neuron and the same switches.
  const term = (n, tail, first) => (first ? n < 0 ? '−' : '' : n < 0 ? ' − ' : ' + ') + fmt(Math.abs(n)) + tail, [w1, w2] = model.weights;
  $('boundary-equation').textContent = say('suma = ', 'sum = ') + term(w1, ' × A', true) + term(w2, ' × B') + term(model.bias, '');
  $('point-equation').textContent = say('suma = ', 'sum = ') + term(w1, ' × ' + fmt(probe[0], 2), true) + term(w2, ' × ' + fmt(probe[1], 2)) + term(model.bias, '') + ' = ' + fmt(z, 2, 3);
  $('decision-status').textContent = z === 0 ? say('Está justo en 0, y eso ya cuenta como llegar: la luz se enciende.', 'It is exactly 0, and that already counts as reaching it: the light turns on.') : on ? say('Llega a 0 o más: la luz se enciende.', 'It reaches 0 or more: the light turns on.') : say('Se queda por debajo de 0: la luz se apaga.', 'It stays below 0: the light turns off.');
  $('boundary-note').textContent = say('La recta del dibujo une todos los puntos donde la suma da exactamente 0.', 'The line in the drawing joins all the points where the sum is exactly 0.');
  probe.forEach((value, i) => { $('probe-' + (i + 1)).value = value; $(`probe-${i + 1}-value`).textContent = fmt(value, 2); });
}
[0, 1].forEach(i => {
  $('input-' + (i + 1)).addEventListener('click', () => { finishMotion(); probe[i] = probe[i] > 0 ? 0 : 1; renderSingle({ pulse: true }); });
  $('probe-' + (i + 1)).addEventListener('input', event => { finishMotion(); probe[i] = Number(event.target.value); renderSingle(); });
});
$('single-next').addEventListener('click', () => {
  if (finishMotion()) return;
  const model = modelOf(SINGLE), { samples, solution } = GATES[gate];
  if (accuracy(x => hard(score(model, x)), samples) < 4) glide(solution, renderSingle);
  else if (gate === 'nand') { chooseGate('or'); remember(2); }
  else { $('una-recta').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' }); $('one-next').focus({ preventScroll: true }); }
});
$('single-reset').addEventListener('click', () => {
  finishMotion();
  for (const key in saved) delete saved[key];
  delete START.or;
  gate = 'nand'; probe[0] = 1; probe[1] = 0;
  Object.assign(parameters, START.nand);
  if (location.hash === '#or') remember(1);
  renderSingle(); $('single-next').focus();
});

// ---------- 3 · One line is not enough for XOR ----------
let tried = 1;
const lineModel = ([a, b, bias]) => ({ weights: [a, b], bias });
function renderOne() {
  const model = modelOf(ONE), classify = x => hard(score(model, x));
  showDials(ONE);
  plot($('one-plot'), { samples: XOR, models: [model], output: ([a]) => a, classify, label: plotLabel('XOR', classify, XOR) });
  if (motion) return;
  $('tries').replaceChildren(...TRIES.map((values, i) => {
    const item = element('li', i < tried ? '' : 'waiting'), sheet = element('div', 'try-plot'), candidate = lineModel(values), answer = x => hard(score(candidate, x));
    if (i < tried) plot(sheet, { samples: XOR, models: [candidate], output: ([a]) => a, classify: answer, mini: true }); else sheet.textContent = '?';
    item.append(sheet, element('span', '', i < tried ? say(`${accuracy(answer, XOR)} de 4`, `${accuracy(answer, XOR)} of 4`) : say('sin probar', 'not tried')));
    return item;
  }));
  const over = tried === TRIES.length;
  $('one-status').textContent = tally(classify, XOR) + (over ? ' ' + say('No hay recta que los separe: los puntos iguales están en esquinas opuestas.', 'No line separates them: matching points sit in opposite corners.') : '');
  $('one-next').textContent = over ? say('Juntar tres neuronas ↓', 'Join three neurons ↓') : say('Probar otra recta →', 'Try another line →');
  $('one-live').textContent = $('one-status').textContent;
}
$('one-next').addEventListener('click', () => {
  if (finishMotion()) return;
  if (tried < TRIES.length) { tried += 1; glide(one(TRIES[tried - 1]), renderOne); }
  else { $('combinar').scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' }); $('net-next').focus({ preventScroll: true }); }
});
$('one-reset').addEventListener('click', () => { finishMotion(); tried = 1; Object.assign(parameters, one(TRIES[0])); renderOne(); $('one-next').focus(); });

// ---------- 4 · Three neurons, nine dials ----------
let netCase = 3, visited = 0, flipped = false, focusNode = '';
const NODES = [['h1', NET.slice(0, 3)], ['h2', NET.slice(3, 6)], ['out', NET.slice(6)]];
// The name comes from what the neuron answers, so it stays true when its dials are changed by hand.
function askedBy(model, out) {
  const answers = NAND.map(({ x }) => hard(score(model, x))).join('');
  return {
    '0111': out ? say('¿Alguna dice sí?', 'Does either say yes?') : say('¿Hay alguno encendido?', 'Is at least one on?'),
    1110: out ? say('¿Alguna dice no?', 'Does either say no?') : say('¿Hay alguno apagado?', 'Is at least one off?'),
    '0001': out ? say('¿Las dos dicen sí?', 'Do both say yes?') : say('¿Están los dos encendidos?', 'Are both on?'),
    1000: out ? say('¿Las dos dicen no?', 'Do both say no?') : say('¿Están los dos apagados?', 'Are both off?'),
    1111: say('Siempre dice sí', 'Always says yes'), '0000': say('Siempre dice no', 'Always says no'),
  }[answers] ?? say('Otra regla', 'Another rule');
}
const gateName = model => ({ '0111': 'OR', 1110: 'NAND', '0001': 'AND' })[NAND.map(({ x }) => hard(score(model, x))).join('')] ?? '';
const isPreset = preset => XOR_PARAMETER_KEYS.every(key => parameters['xor-' + key] === preset[key]);
function renderNetwork({ pulse = false } = {}) {
  const p = networkValues(), x = XOR[netCase].x, r = manualXor(p, x), classify = input => manualXor(p, input).output, answers = [...r.hidden, r.output], hidden = xorHiddenModels(p), models = [...hidden, { weights: [p.v1, p.v2], bias: p.bo }];
  const solved = accuracy(classify, XOR) === 4;
  showDials(NET);
  lever($('net-input-1'), 'A', x[0]); lever($('net-input-2'), 'B', x[1]);
  NODES.forEach(([node, keys], i) => {
    const card = $('net-' + node), out = i === 2, known = gateName(models[i]);
    card.classList.toggle('late', pulse); card.classList.toggle('yes', !!answers[i]); card.classList.toggle('focused', focusNode === node); card.style.setProperty('--late', (out ? 1000 : 500) + 'ms');
    card.innerHTML = `<b>${i + 1}${known ? ' · ' + known : ''}</b><p>${askedBy(models[i], out)}</p><div class="mini-dials">${keys.map(key => `<i style="--knob:${DIALS[key].color};--angle:${dialAngle(parameters[key])}deg"></i>`).join('')}</div><strong>${answers[i] ? say('sí', 'yes') : say('no', 'no')}</strong>`;
  });
  lamp($('net-lamp'), r.output, pulse ? 1450 : 0);
  wires($('network'), [
    [$('net-input-1'), $('net-h1'), x[0], p.h1w1], [$('net-input-2'), $('net-h1'), x[1], p.h1w2], [$('net-input-1'), $('net-h2'), x[0], p.h2w1], [$('net-input-2'), $('net-h2'), x[1], p.h2w2],
    [$('net-h1'), $('net-out'), r.hidden[0], p.v1, 1], [$('net-h2'), $('net-out'), r.hidden[1], p.v2, 1], [$('net-out'), $('net-lamp'), r.output, 1, 2],
  ], pulse);
  plot($('net-plot'), { samples: XOR, models: hidden, output: a => hard(score(models[2], a)), classify, probe: x, label: plotLabel('XOR', classify, XOR) });
  const term = (n, tail, first) => (first ? n < 0 ? '−' : '' : n < 0 ? ' − ' : ' + ') + fmt(Math.abs(n)) + tail;
  const sums = [...r.hiddenScores, r.outputScore], names = [say('Neurona 1', 'Neuron 1'), say('Neurona 2', 'Neuron 2'), say('Neurona 3: junta las otras dos', 'Neuron 3: joins the other two')];
  NODES.forEach(([node], i) => {
    const input = i < 2 ? x : r.hidden, m = models[i];
    document.querySelector(`.nine [data-node=${node}] legend`).textContent = names[i];
    $('calculation-' + node).textContent = term(m.weights[0], ' × ' + input[0], true) + term(m.weights[1], ' × ' + input[1]) + term(m.bias, '') + ' = ' + fmt(sums[i]) + ' → ' + (answers[i] ? say('sí', 'yes') : say('no', 'no'));
  });
  if (motion) return;
  const now = `${caseName(x)[0].toUpperCase()}${caseName(x).slice(1)}: ` + say(`la neurona 1 dice ${r.hidden[0] ? 'sí' : 'no'}, la 2 dice ${r.hidden[1] ? 'sí' : 'no'} y la luz queda ${r.output ? 'encendida' : 'apagada'}.`, `neuron 1 says ${r.hidden[0] ? 'yes' : 'no'}, neuron 2 says ${r.hidden[1] ? 'yes' : 'no'}, and the light is ${r.output ? 'on' : 'off'}.`);
  $('net-status').textContent = flipped && !solved ? now + ' ' + tally(classify, XOR) : isPreset(XOR_CHALLENGE)
    ? say('Las dos primeras hacen lo mismo, así que la segunda no aporta nada. ', 'The first two do the same, so the second adds nothing. ') + tally(classify, XOR)
    : solved && (visited || flipped) ? now + (visited > 3 && !flipped ? ' ' + say('Acierta los cuatro casos.', 'It gets all four cases right.') : '')
      : solved && !isPreset(XOR_SOLUTION) ? say('¡Acierta 4 de 4! Con estas ruedas, las tres neuronas también lo consiguen.', 'It gets 4 of 4 right! With these dials, the three neurons manage it too.')
      : solved ? say('¡Acierta 4 de 4! Dos rectas forman una franja: dentro, encendida; fuera, apagada.', 'It gets 4 of 4 right! Two lines make a band: on inside, off outside.') : tally(classify, XOR);
  $('net-next').textContent = !solved ? isPreset(XOR_CHALLENGE) ? say('Cambiar la segunda a NAND →', 'Change the second to NAND →') : say('Colocar una solución', 'Set a solution')
    : visited === 0 ? say('Probar los cuatro casos →', 'Try the four cases →') : visited > 3 ? say('Repetir los casos ↺', 'Repeat the cases ↺') : say('Siguiente caso →', 'Next case →');
  $('net-live').textContent = $('net-status').textContent;
}
$('net-next').addEventListener('click', () => {
  if (finishMotion()) return;
  if (accuracy(x => manualXor(networkValues(), x).output, XOR) < 4) { visited = 0; flipped = false; glide(net(XOR_SOLUTION), renderNetwork); return; }
  netCase = visited > 3 ? 0 : visited; visited = netCase + 1; flipped = false;
  renderNetwork({ pulse: true });
});
[0, 1].forEach(i => $('net-input-' + (i + 1)).addEventListener('click', () => {
  finishMotion();
  const next = [...XOR[netCase].x]; next[i] = 1 - next[i];
  netCase = XOR.findIndex(s => s.x[0] === next[0] && s.x[1] === next[1]); flipped = true;
  renderNetwork({ pulse: true });
}));
$('net-reset').addEventListener('click', () => { finishMotion(); netCase = 3; visited = 0; flipped = false; Object.assign(parameters, net(XOR_CHALLENGE)); renderNetwork(); $('net-next').focus(); });
for (const group of document.querySelectorAll('.nine fieldset')) {
  group.addEventListener('focusin', () => { focusNode = group.dataset.node; renderNetwork(); });
  group.addEventListener('focusout', event => { if (!group.contains(event.relatedTarget)) { focusNode = ''; renderNetwork(); } });
}

// ---------- The whole page ----------
document.querySelectorAll('[data-dial]').forEach(buildDial);
function render() {
  finishMotion();
  renderIntro(); renderSingle(); renderOne(); renderNetwork();
  for (const legend of document.querySelectorAll('.plot-legend')) legend.innerHTML = `<span><svg viewBox="-28 -28 56 56" aria-hidden="true"><g class="dot want-on"><path class="dot-rays" d="M0 -20v-6M0 20v6M20 0h6M-20 0h-6M14 -14l4 -4M-14 -14l-4 -4M14 14l4 4M-14 14l-4 4"/><circle r="15"/></g></svg>${say('la luz debe encenderse', 'the light should be on')}</span><span><svg viewBox="-28 -28 56 56" aria-hidden="true"><g class="dot want-off"><circle r="15"/></g></svg>${say('debe apagarse', 'it should be off')}</span><span><i class="swatch lit"></i>${say('zona donde la enciende', 'area where it turns it on')}</span><span><i class="swatch"></i>${say('zona donde la apaga', 'area where it turns it off')}</span><span><svg viewBox="-34 -34 68 68" aria-hidden="true"><g class="dot want-off wrong"><circle r="15"/><circle class="alarm" r="30"/><path class="mark" d="M-6 -6l12 12M6 -6l-12 12"/></g></svg>${say('fallo', 'wrong')}</span>`;
}
// Links to a scene, or straight to the OR rule. The offline course reads and writes its own address here.
const hashes = ['#introduccion', '#decidir', '#or', '#una-recta', '#combinar'];
function remember(n) { history.replaceState(null,'',hashes[n]); }
function readRoute() {
  const n = location.hash === '#nand' ? 1 : hashes.indexOf(location.hash);
  if (n < 0) return;
  if (n === 1 || n === 2) chooseGate(n === 2 ? 'or' : 'nand');
  if (n > 0) $(n === 2 ? 'decidir' : hashes[n].slice(1)).scrollIntoView();
}
render(); readRoute();
addEventListener('hashchange', readRoute);
document.addEventListener('languagechange', render);
let width = 0;
new ResizeObserver(([entry]) => { if (Math.abs(entry.contentRect.width - width) > 1) { width = entry.contentRect.width; if (!motion) { renderSingle(); renderNetwork(); } } }).observe(document.querySelector('main'));
