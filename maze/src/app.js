import { getLanguage, getLocale, translateText } from '../../i18n/i18n.js';
import { $, element, reducedMotion } from '../../tokens/src/ui.js';
import { robot, travel } from '../../tokens/src/paper.js';
import { Evolution, MAZES, ARROWS, copyMaze, validateMaze, distancesToGoal, evaluateDNA, compareResults, rankWeights, exportExperiment, restoreExperiment } from './evolution.js';

// Everything on this page comes from the real evolution in evolution.js: here it is only drawn and paced.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const STORAGE = 'neural-maze.evolution.v2';
const fmt = (n, digits = 0) => n.toLocaleString(getLocale(), { maximumFractionDigits: digits });
const smooth = reducedMotion ? 'auto' : 'smooth';
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attributes, text) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}
const ordinal = n => getLanguage() === 'es' ? `${n}.º` : n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');

let engine = new Evolution(), selected = '', step = 0, timer = 0, autoTimer = 0, auto = false;
let finished = false;   // the visible run has ended, so its result can be told
let newborn = '';       // the child followed from scene 4 into its first run
let firstArrival = false;
let viewed = null, archived = [];
let customMaze = null, storageBlocked = false, recovered = false, storageNote = 'new';

// ---------- Saved experiment ----------
function save() {
  if (storageBlocked) return;
  try { localStorage.setItem(STORAGE, JSON.stringify({ ...exportExperiment(engine), customMaze })); storageNote = 'saved'; }
  catch { storageNote = 'failed'; }
}
try {
  const saved = localStorage.getItem(STORAGE);
  if (saved) {
    const data = JSON.parse(saved); engine = restoreExperiment(data);
    if (data.customMaze) { validateMaze(data.customMaze); customMaze = copyMaze(data.customMaze); }
    else if (engine.maze.id === 'custom') customMaze = copyMaze(engine.maze);
    recovered = engine.generation > 0;
  }
} catch { engine = new Evolution(); storageBlocked = true; storageNote = 'blocked'; }
if (engine.phase === 'empty') engine.initialize();
if (engine.phase === 'evaluated') { step = engine.length; finished = true; }

// ---------- The population on screen ----------
const population = () => viewed === null ? engine.population : archived;
const generation = () => viewed ?? engine.generation;
const entryFor = n => engine.history.find(h => h.generation === n);
const number = p => Number(p.id.split('-')[1]);
const nameOf = p => say(`Explorador ${number(p)}`, `Explorer ${number(p)}`);
const colorAt = index => `hsl(${(index * 137.508 + 166) % 360} 58% 38%)`;
const colorFor = (p, list = population()) => colorAt(Math.max(0, list.findIndex(other => other.id === p.id)));
const resultFor = p => p.result ?? evaluateDNA(engine.maze, p.dna, engine.distances);
const ranked = () => viewed !== null ? [...archived].sort(compareResults) : engine.ranking;
const squares = n => n === 1 ? say('1 casilla', '1 square') : say(`${n} casillas`, `${n} squares`);
const chosen = () => population().find(p => p.id === selected) ?? population()[0];

// ---------- Drawing a maze ----------
const TURN = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const SIDE = 660;
function openBoard(canvas) {
  const ratio = Math.min(devicePixelRatio || 1, 2), width = Math.max(200, canvas.clientWidth);
  canvas.width = canvas.height = Math.round(width * ratio);
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / SIDE, 0, 0, canvas.height / SIDE, 0, 0);
  return c;
}
function drawMaze(c, maze, distances) {
  const cell = SIDE / maze.width, style = getComputedStyle(document.documentElement), color = name => style.getPropertyValue(name).trim();
  const floor = color('--maze-floor'), grid = color('--maze-grid'), wall = color('--maze-wall'), top = color('--maze-top'), side = color('--maze-side');
  c.fillStyle = grid; c.fillRect(0, 0, SIDE, SIDE);
  maze.cells.forEach((row, y) => [...row].forEach((kind, x) => {
    const px = x * cell, py = y * cell;
    if (kind === '.') {
      c.fillStyle = floor; c.fillRect(px + .5, py + .5, cell - 1, cell - 1);
      const far = distances?.[y * maze.width + x];
      if (far >= 0) { c.fillStyle = '#6b5f45'; c.font = `${cell * .5}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(far, px + cell / 2, py + cell / 2); }
      return;
    }
    c.fillStyle = side; c.fillRect(px, py, cell, cell);
    c.fillStyle = wall; c.fillRect(px + .6, py + .6, cell - 1.2, cell - 4);
    c.fillStyle = top; c.fillRect(px + 2, py + 2, cell - 4, 2.4);
  }));
  // The way in and the gem.
  const sx = (maze.start.x + .5) * cell, sy = (maze.start.y + .5) * cell, gx = (maze.goal.x + .5) * cell, gy = (maze.goal.y + .5) * cell, g = cell * .72;
  c.strokeStyle = '#a55131'; c.lineWidth = 3; c.beginPath(); c.arc(sx, sy, cell * .5, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#f3c65b'; c.strokeStyle = '#2b332e'; c.lineWidth = 1.8; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(gx - g, gy - g * .25); c.lineTo(gx - g * .5, gy - g * .85); c.lineTo(gx + g * .5, gy - g * .85); c.lineTo(gx + g, gy - g * .25); c.lineTo(gx, gy + g); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(gx - g, gy - g * .25); c.lineTo(gx + g, gy - g * .25); c.moveTo(gx - g * .35, gy - g * .25); c.lineTo(gx, gy + g); c.lineTo(gx + g * .35, gy - g * .25); c.lineWidth = 1; c.stroke();
  return cell;
}
function drawTrail(c, cell, trace, color, width, { alpha = 1, dash = [] } = {}) {
  c.save(); c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = width; c.lineJoin = c.lineCap = 'round'; c.setLineDash(dash);
  c.beginPath(); trace.forEach((p, i) => c[i ? 'lineTo' : 'moveTo']((p.x + .5) * cell, (p.y + .5) * cell)); c.stroke(); c.restore();
}
// A round explorer whose eyes look where its last arrow pointed.
function drawExplorer(c, x, y, size, color, gene, { main, hit } = {}) {
  c.save(); c.translate(x, y);
  if (main) { c.fillStyle = '#fffdf6'; c.strokeStyle = hit ? '#a83c2b' : '#2b332e'; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, size + 3.5, 0, Math.PI * 2); c.fill(); c.stroke(); }
  c.fillStyle = color; c.strokeStyle = '#fffdf6'; c.lineWidth = .9; c.beginPath(); c.arc(0, 0, size, 0, Math.PI * 2); c.fill(); c.stroke();
  c.rotate(TURN[gene] ?? 0); c.fillStyle = '#fffdf6';
  for (const eye of [-1, 1]) { c.beginPath(); c.arc(size * .38, eye * size * .4, size * .27, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

// ---------- 1 · A whole generation explores ----------
let onBoard = [];
// `ahead` is the share of the next move already covered, so a run glides between squares.
function drawBoard(ahead = 0) {
  const canvas = $('maze-canvas'), c = openBoard(canvas), maze = engine.maze, main = chosen();
  const cell = drawMaze(c, maze, $('show-distances').checked ? engine.distances : null);
  const list = ($('show-population').checked ? population() : [main]).map(p => ({ p, r: resultFor(p), color: colorFor(p), index: population().indexOf(p) }));
  list.sort((a, b) => (a.p.id === main.id) - (b.p.id === main.id));
  const headOf = r => { const at = Math.min(step, r.steps), a = r.trace[at], b = r.trace[Math.min(at + 1, r.steps)]; return { x: a.x + (b.x - a.x) * ahead, y: a.y + (b.y - a.y) * ahead }; };
  if ($('show-trails').checked) for (const { p, r, color } of list) {
    const isMain = p.id === main.id;
    drawTrail(c, cell, [...r.trace.slice(0, step + 1), headOf(r)], color, isMain ? cell * .3 : cell * .1, { alpha: isMain ? 1 : .4 });
  }
  onBoard = list.map(({ p, r, color, index }) => {
    const isMain = p.id === main.id, at = Math.min(step + (ahead ? 1 : 0), r.steps), head = headOf(r), spread = isMain ? 0 : cell * .22;
    const x = (head.x + .5) * cell + Math.cos(index * 2.4) * spread, y = (head.y + .5) * cell + Math.sin(index * 2.4) * spread;
    drawExplorer(c, x, y, cell * (isMain ? .56 : .38), color, p.dna[at - 1], { main: isMain, hit: r.trace[at].hit });
    return { id: p.id, x: x / SIDE, y: y / SIDE };
  });
  canvas.setAttribute('aria-label', say(`Laberinto con ${list.length} exploradores. Generación ${generation()}, movimiento ${step} de ${engine.length}. Con las flechas izquierda y derecha se elige a cuál seguir.`,
    `Maze with ${list.length} explorers. Generation ${generation()}, move ${step} of ${engine.length}. Use the left and right arrow keys to choose which one to follow.`));
  $('playhead').value = step; $('move-label').textContent = `${step} / ${engine.length}`;
}
function huntStatus() {
  const entry = entryFor(generation()), size = engine.size;
  if (!entry) return engine.generation === 1
    ? say(`${size} exploradores esperan en la entrada. Suéltalos y mira hasta dónde llegan.`, `${size} explorers are waiting at the entrance. Let them go and see how far they get.`)
    : say(`La generación ${engine.generation} espera en la entrada.`, `Generation ${engine.generation} is waiting at the entrance.`);
  if (!finished) return say('Cada uno sigue su lista, aunque choque o dé vueltas.', 'Each one follows its own list, even when it bumps into walls or goes in circles.');
  const best = ranked()[0], parts = [], child = newborn && population().find(p => p.id === newborn);
  if (recovered) parts.push(say('Sigues donde lo dejaste.', 'You are back where you left off.'));
  if (child) parts.push(child.result.solved ? say('El hijo que has visto nacer llega al tesoro.', 'The child you saw being born reaches the treasure.') : say(`El hijo que has visto nacer se acerca hasta ${squares(child.result.bestDistance)} del tesoro.`, `The child you saw being born gets within ${squares(child.result.bestDistance)} of the treasure.`));
  if (child && !entry.solved) parts.push(say(`El mejor, hasta ${best.result.bestDistance}.`, `The best one, within ${best.result.bestDistance}.`));
  if (entry.solved) {
    if (firstArrival) parts.push(say('¡Alguien encuentra el tesoro por primera vez!', 'Someone finds the treasure for the first time!'));
    parts.push(say(`La mejor ruta usa ${entry.bestSteps} de sus 100 flechas.`, `The best route uses ${entry.bestSteps} of its 100 arrows.`));
  } else if (!child) parts.push(say(`Nadie llega. El que más se acerca pasa a ${squares(best.result.bestDistance)} del tesoro.`, `Nobody gets there. The best one gets within ${squares(best.result.bestDistance)} of the treasure.`));
  const before = entryFor(generation() - 1);
  if (before && entry.mean < before.mean - .5) parts.push(say('Esta vez la media del grupo ha bajado: mejorar no está garantizado.', 'This time the group average went down: improvement is not guaranteed.'));
  return parts.join(' ');
}
function drawHistory() {
  const chart = $('history-chart'), upTo = finished ? generation() : generation() - 1;
  const all = engine.history.filter(h => h.generation <= upTo), stride = Math.max(1, Math.ceil(all.length / 200));
  const history = all.filter((h, i) => i % stride === 0 || i === all.length - 1);
  const x = i => 62 + i * 395 / Math.max(1, history.length - 1), y = v => 122 - v * 1.08;
  chart.replaceChildren(svg('line', { class: 'axis', x1: 62, x2: 457, y1: y(100), y2: y(100) }), svg('line', { class: 'axis', x1: 62, x2: 457, y1: y(0), y2: y(0) }),
    svg('text', { x: 0, y: y(100) + 5 }, say('tesoro', 'treasure')), svg('text', { x: 0, y: y(0) + 5 }, say('entrada', 'entrance')));
  if (history.length) {
    const last = history.at(-1), end = x(history.length - 1), apart = Math.max(0, 18 - (y(last.mean) - y(last.best))) / 2;
    for (const [key, shift] of [['mean', apart], ['best', -apart]]) {
      if (history.length > 1) chart.append(svg('polyline', { class: key, points: history.map((h, i) => `${x(i)},${y(h[key])}`).join(' ') }));
      chart.append(svg('circle', { class: key, cx: end, cy: y(last[key]), r: 5 }), svg('text', { class: key, x: end + 11, y: y(last[key]) + 5 + shift }, key === 'best' ? say('el mejor', 'the best') : say('la media', 'the average')));
    }
    chart.append(svg('text', { x: 62, y: 146 }, say(`generación ${history[0].generation}`, `generation ${history[0].generation}`)));
    if (history.length > 1) chart.append(svg('text', { x: 457, y: 146, 'text-anchor': 'end' }, fmt(last.generation)));
  }
  chart.setAttribute('aria-label', history.length
    ? say(`Parte del camino recorrida hasta la generación ${history.at(-1).generation}: el mejor, ${history.at(-1).best} %; la media, ${fmt(history.at(-1).mean, 1)} %.`, `Share of the way covered up to generation ${history.at(-1).generation}: the best, ${history.at(-1).best}%; the average, ${fmt(history.at(-1).mean, 1)}%.`)
    : say('Aquí se verá cuánto se acerca cada generación.', 'This will show how close each generation gets.'));
}
function renderHunt() {
  const entry = entryFor(generation());
  $('next').textContent = engine.phase === 'ready' ? say('Soltar a los exploradores', 'Let the explorers go') : say('Siguiente generación', 'Next generation');
  $('next-ten').textContent = say('Avanzar 10', 'Skip ahead 10');
  $('auto').textContent = auto ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir solo', '▶ Keep going');
  $('restart').textContent = say('Empezar de nuevo', 'Start again');
  for (const id of ['replay', 'next-move', 'playhead']) $(id).disabled = !entry;
  $('restart').hidden = engine.generation === 1 && engine.phase === 'ready';
  $('generation').textContent = say(`Generación ${generation()}`, `Generation ${generation()}`);
  $('arrivals').textContent = !entry ? say(`${engine.size} exploradores`, `${engine.size} explorers`) : finished ? say(`Llegan al tesoro: ${entry.solved} de ${engine.size}`, `Reached the treasure: ${entry.solved} of ${engine.size}`) : say('explorando…', 'exploring…');
  $('hunt-status').textContent = huntStatus();
  $('hunt-live').textContent = finished && !auto ? [$('generation').textContent, $('arrivals').textContent, $('hunt-status').textContent].join('. ') : '';
  $('picked').textContent = say(`Con anillo blanco, el explorador ${number(chosen())}.`, `With a white ring, explorer ${number(chosen())}.`);
  $('picked-link').textContent = say('Ver sus flechas ↓', 'See its arrows ↓');
  $('return-live').hidden = viewed === null; $('return-live').textContent = say(`Volver a la generación ${engine.generation}`, `Back to generation ${engine.generation}`);
  $('generation-view').replaceChildren(new Option(say(`${engine.generation} · la actual`, `${engine.generation} · current`), 'live'),
    ...engine.archive.filter(s => s.generation !== engine.generation).map(s => new Option(say(`${s.generation} · llegan ${entryFor(s.generation).solved}`, `${s.generation} · ${entryFor(s.generation).solved} arrive`), s.generation)));
  $('generation-view').value = viewed ?? 'live';
  drawHistory(); drawBoard();
}
const PACE = { watch: 14, brisk: 88, fast: 290 }; // moves per second
function stopRun() { cancelAnimationFrame(timer); clearTimeout(autoTimer); timer = autoTimer = 0; }
function pause() { stopRun(); auto = false; }
function play(from = 0) {
  stopRun(); step = reducedMotion ? engine.length : from;
  const end = () => {
    stopRun(); finished = finished || Boolean(entryFor(generation())); render();
    if (auto) autoTimer = setTimeout(() => advance(1), reducedMotion ? 1100 : 450);
  };
  if (step >= engine.length) return end();
  let at = step, last = performance.now();
  const frame = now => {
    at += Math.max(0, now - last) / 1000 * PACE[$('playback-speed').value]; last = now;
    step = Math.min(engine.length, Math.floor(at));
    if (step >= engine.length) return end();
    drawBoard(at - step); timer = requestAnimationFrame(frame);
  };
  timer = requestAnimationFrame(frame);
}
// Evaluates the waiting generation, or breeds and evaluates the next ones. It stops at the first arrival.
function advance(count, follow = false) {
  stopRun(); stopWalk(); viewed = null; recovered = false; newborn = ''; firstArrival = false;
  for (let i = 0; i < count && !firstArrival; i++) {
    const seen = Boolean(engine.best?.result.solved);
    if (engine.phase !== 'ready') engine.cycle();
    engine.evaluate(); firstArrival = !seen && engine.best.result.solved;
  }
  if (firstArrival) auto = false;
  selected = follow ? engine.population[eliteCount()].id : engine.ranking[0].id;
  if (follow) newborn = selected;
  resetBirth(); finished = false; step = 0; walkStep = 0; ownMode = false;
  save(); render(); play();
}
const eliteCount = () => Math.max(1, Math.floor(engine.size / 16));
$('next').addEventListener('click', () => { auto = false; advance(1); });
$('next-ten').addEventListener('click', () => { auto = false; advance(10); });
$('auto').addEventListener('click', () => {
  if (auto) { auto = false; clearTimeout(autoTimer); return renderHunt(); }
  auto = true;
  // A run in progress finishes first; its end calls the next generation.
  if (timer) renderHunt(); else advance(1);
});
function startAgain(maze, settings) {
  const next = new Evolution(maze, settings); // throws before anything is lost
  pause(); stopWalk(); next.initialize(); engine = next; viewed = null; archived = []; step = 0; walkStep = 0; ownMode = false;
  finished = recovered = firstArrival = storageBlocked = false; newborn = ''; selected = '';
  if (maze.id === 'custom') customMaze = copyMaze(maze);
  resetBirth(); resetEditor(); syncSettings(); save(); render();
}
$('restart').addEventListener('click', () => { startAgain(engine.maze, { seed: engine.seed, size: engine.size, mutationRate: engine.mutationRate }); $('next').focus({ preventScroll: true }); });
$('replay').addEventListener('click', () => { pause(); render(); play(); });
// Reaching the last move by hand also ends the run, so its result is told.
function seek(move) { pause(); step = move; finished = finished || step >= engine.length; renderHunt(); }
$('next-move').addEventListener('click', () => seek(step >= engine.length ? 1 : step + 1));
$('playhead').addEventListener('input', event => seek(Number(event.target.value)));
for (const id of ['show-population', 'show-trails', 'show-distances']) $(id).addEventListener('change', () => drawBoard());
function viewGeneration(value) {
  pause(); stopWalk(); viewed = value === 'live' ? null : Number(value); recovered = firstArrival = false;
  archived = viewed === null ? [] : engine.generationPopulation(viewed);
  selected = ranked()[0]?.id ?? ''; finished = Boolean(entryFor(generation())); step = finished ? engine.length : 0; walkStep = 0; ownMode = false; render();
}
$('generation-view').addEventListener('change', event => viewGeneration(event.target.value));
$('return-live').addEventListener('click', () => { viewGeneration('live'); $('next').focus({ preventScroll: true }); });
// Following someone else does not cut a run short.
function pick(id) { const running = timer !== 0; pause(); stopWalk(); selected = id; walkStep = 0; ownMode = false; render(); if (running) play(step); }
$('maze-canvas').addEventListener('click', event => {
  const box = event.currentTarget.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
  const near = onBoard.map(p => ({ id: p.id, far: Math.hypot(p.x - x, p.y - y) * box.width })).sort((a, b) => a.far - b.far)[0];
  if (near?.far < 20) pick(near.id);
});
$('maze-canvas').addEventListener('keydown', event => {
  if (!['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
  event.preventDefault(); const list = population(), index = list.indexOf(chosen());
  pick(list[(index + (event.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length].id);
});

// ---------- 2 · One list of arrows ----------
let walkStep = 0, walkTimer = 0, ownMode = false, ownDNA = [], drawnGenes = '';
const direction = gene => ({ up: say('arriba', 'up'), down: say('abajo', 'down'), left: say('izquierda', 'left'), right: say('derecha', 'right') })[gene];
function stopWalk() { clearInterval(walkTimer); walkTimer = 0; }
const walker = () => ownMode ? { dna: ownDNA, result: evaluateDNA(engine.maze, ownDNA, engine.distances) } : { dna: chosen().dna, result: resultFor(chosen()) };
function geneGrid(node, dna, classes = () => '') {
  node.replaceChildren(...dna.map((gene, i) => { const cell = element('span', `gene ${classes(i)}`, ARROWS[gene]); cell.title = `${i + 1}: ${direction(gene)}`; return cell; }),
    ...Array.from({ length: engine.length - dna.length }, () => element('span', 'gene empty')));
}
function walkText(dna, r) {
  if (ownMode && !dna.length) return say('Lista vacía: el explorador no se mueve. Añade una flecha.', 'Empty list: the explorer does not move. Add an arrow.');
  if (!walkStep) return say('Todavía no se ha movido. Pulsa y sigue la lista flecha a flecha.', 'It has not moved yet. Press the button and follow the list arrow by arrow.');
  if (r.solved && walkStep === r.steps) {
    const spare = dna.length - r.steps, arrival = say(`Llega al tesoro con la flecha ${r.steps}.`, `It reaches the treasure with arrow ${r.steps}.`);
    return spare ? `${arrival} ${spare === 1 ? say('La que sobra no se usa.', 'The one left over is not used.') : say(`Las ${spare} que sobran no se usan.`, `The ${spare} left over are not used.`)}` : arrival;
  }
  if (walkStep === engine.length) return r.bestStep ? say(`Se acabaron las flechas. Lo más cerca que estuvo: a ${squares(r.bestDistance)}, con la flecha ${r.bestStep}.`, `Out of arrows. The closest it got: ${squares(r.bestDistance)} away, with arrow ${r.bestStep}.`) : say('Se acabaron las flechas y nunca se acercó.', 'Out of arrows, and it never got any closer.');
  const gene = dna[walkStep - 1];
  return r.trace[walkStep].hit ? say(`Flecha ${walkStep}, ${direction(gene)}: hay piedra. Choca y pierde el turno.`, `Arrow ${walkStep}, ${direction(gene)}: there is stone. It bumps into it and loses the turn.`)
    : say(`Flecha ${walkStep}, ${direction(gene)}: avanza una casilla.`, `Arrow ${walkStep}, ${direction(gene)}: it moves one square.`);
}
function renderWalk() {
  const { dna, result: r } = walker(), end = Math.min(dna.length, r.steps); walkStep = Math.min(walkStep, end);
  const c = openBoard($('walk-canvas')), cell = drawMaze(c, engine.maze), pose = r.trace[walkStep], color = ownMode ? '#4f7ca8' : colorFor(chosen());
  drawTrail(c, cell, r.trace.slice(0, walkStep + 1), color, cell * .32);
  drawExplorer(c, (pose.x + .5) * cell, (pose.y + .5) * cell, cell * .74, color, dna[walkStep - 1], { main: true, hit: pose.hit });
  $('walk-canvas').setAttribute('aria-label', say(`El explorador está en la columna ${pose.x + 1}, fila ${pose.y + 1}.`, `The explorer is in column ${pose.x + 1}, row ${pose.y + 1}.`));
  // The arrows are rebuilt only when the list changes; each step only recolours them.
  const key = getLanguage() + dna.join(), genes = $('walk-genes');
  if (key !== drawnGenes) { geneGrid(genes, dna); drawnGenes = key; }
  dna.forEach((_, i) => { genes.children[i].className = `gene${i < walkStep ? r.trace[i + 1].hit ? ' hit' : ' done' : ''}${i === walkStep - 1 ? ' active' : ''}${r.solved && i >= r.steps ? ' unused' : ''}`; });
  genes.setAttribute('aria-label', dna.length ? say(`Sus flechas: ${dna.map(direction).join(', ')}.`, `Its arrows: ${dna.map(direction).join(', ')}.`) : say('Lista de flechas vacía', 'Empty list of arrows'));
  const best = ranked()[0], isBest = !ownMode && best && chosen().id === best.id;
  $('walk-name').textContent = ownMode ? say(`Tu lista: ${dna.length} de 100 flechas`, `Your list: ${dna.length} of 100 arrows`) : say(`Las 100 flechas del explorador ${number(chosen())}`, `The 100 arrows of explorer ${number(chosen())}`);
  $('walk-best').textContent = say(`El mejor de la generación ${generation()}`, `The best of generation ${generation()}`); $('walk-best').disabled = !best;
  $('walk-other').textContent = say('Otro explorador', 'Another explorer'); $('walk-own').textContent = say('Escribe tú las flechas', 'Write the arrows yourself');
  $('walk-best').setAttribute('aria-pressed', String(Boolean(isBest))); $('walk-other').setAttribute('aria-pressed', String(!ownMode && !isBest)); $('walk-own').setAttribute('aria-pressed', String(ownMode));
  document.querySelector('#flechas .paper-choices').setAttribute('aria-label', say('Elige una lista de flechas', 'Choose a list of arrows'));
  $('walk-next').textContent = say('Siguiente flecha', 'Next arrow'); $('walk-next').disabled = walkStep >= end;
  $('walk-play').textContent = walkTimer ? say('❚❚ Pausa', '❚❚ Pause') : say('▶ Seguir hasta el final', '▶ Go to the end'); $('walk-play').disabled = walkStep >= end;
  $('walk-reset').textContent = say('Volver a la entrada', 'Back to the entrance'); $('walk-reset').disabled = !walkStep;
  $('own-keys').hidden = !ownMode; $('own-keys').setAttribute('aria-label', say('Añadir flechas', 'Add arrows'));
  document.querySelectorAll('[data-gene]').forEach(b => { b.setAttribute('aria-label', say(`Añadir ${direction(b.dataset.gene)}`, `Add ${direction(b.dataset.gene)}`)); b.disabled = dna.length >= engine.length || r.solved; });
  $('own-undo').textContent = say('Quitar la última', 'Remove the last one'); $('own-clear').textContent = say('Vaciar', 'Clear');
  $('own-undo').disabled = $('own-clear').disabled = !ownDNA.length;
  $('walk-status').textContent = walkText(dna, r); if (!walkTimer) $('walk-live').textContent = $('walk-status').textContent;
}
$('walk-best').addEventListener('click', () => pick(ranked()[0].id));
$('walk-other').addEventListener('click', () => { const list = ranked().length ? ranked() : population(), index = list.findIndex(p => p.id === chosen().id); pick(list[(index + 1) % list.length].id); });
// New generations would send this explorer back to the entrance.
function takeOver() { stopWalk(); if (auto) { auto = false; clearTimeout(autoTimer); renderHunt(); } }
$('walk-own').addEventListener('click', () => { takeOver(); ownMode = true; walkStep = ownDNA.length; renderWalk(); });
$('walk-next').addEventListener('click', () => { takeOver(); walkStep += 1; renderWalk(); });
$('walk-play').addEventListener('click', () => {
  if (walkTimer) { stopWalk(); return renderWalk(); }
  takeOver();
  const { dna, result } = walker(), end = Math.min(dna.length, result.steps);
  if (reducedMotion) { walkStep = end; return renderWalk(); }
  walkTimer = setInterval(() => { walkStep += 1; if (walkStep >= end) stopWalk(); renderWalk(); }, 90); renderWalk();
});
$('walk-reset').addEventListener('click', () => { takeOver(); walkStep = 0; renderWalk(); });
document.querySelectorAll('[data-gene]').forEach(button => button.addEventListener('click', () => { takeOver(); ownDNA.push(button.dataset.gene); walkStep = ownDNA.length; renderWalk(); }));
$('own-undo').addEventListener('click', () => { takeOver(); ownDNA.pop(); walkStep = ownDNA.length; renderWalk(); });
$('own-clear').addEventListener('click', () => { takeOver(); ownDNA = []; walkStep = 0; renderWalk(); });

// ---------- 3 · The draw ----------
let drawn = 0, spinning = 0, mixed = 0; // parents shown, wheel timer, and how much of the child is shown
let wheelKey = '', hand = null, turn = 0;
function resetBirth() { clearTimeout(spinning); spinning = 0; drawn = 0; mixed = 0; turn = 0; }
const point = (share, radius) => [Math.sin(share * 2 * Math.PI) * radius, -Math.cos(share * 2 * Math.PI) * radius].map(v => v.toFixed(2)).join(' ');
function drawWheel() {
  const slots = engine.ranking.length ? rankWeights(engine.ranking) : [], key = `${getLanguage()}${engine.seed}-${engine.maze.id}-${slots.map(s => s.individual.id).join()}`;
  if (key !== wheelKey) {
    wheelKey = key; const wheel = $('wheel'); wheel.replaceChildren(svg('circle', { r: 104, fill: '#fffdf6' }));
    const labelled = new Set([1, engine.size / 8, engine.size / 4, engine.size / 2]); let sum = 0;
    slots.forEach((slot, i) => {
      const from = sum; sum += slot.probability;
      wheel.append(svg('path', { class: 'slice', d: `M0 0L${point(from, 100)}A100 100 0 0 1 ${point(sum, 100)}Z`, fill: colorFor(slot.individual, engine.population) }));
      if (labelled.has(i + 1)) { const [x, y] = point(from + slot.probability / 2, 121).split(' '); wheel.append(svg('text', { x, y }, ordinal(i + 1))); }
    });
    hand = svg('g', { class: 'hand' }); hand.append(svg('path', { d: 'M-7 14L0 -92L7 14Z', fill: '#fffdf6', stroke: '#2b332e', 'stroke-width': 3, 'stroke-linejoin': 'round' }), svg('circle', { r: 11, fill: '#f3c65b', stroke: '#2b332e', 'stroke-width': 3 }));
    wheel.append(hand);
  }
  hand.style.transform = `rotate(${turn}deg)`;
  const winners = (engine.pending?.draws ?? []).slice(0, drawn).map(d => d.individual.id);
  document.querySelectorAll('#wheel .slice').forEach((slice, i) => slice.classList.toggle('won', winners.includes(slots[i]?.individual.id)));
  $('wheel').setAttribute('aria-label', slots.length ? say(`Ruleta con ${engine.size} porciones. La del mejor es la más grande y la del último, la más pequeña.`, `Wheel with ${engine.size} slices. The best explorer has the largest one and the last has the smallest.`) : say('Ruleta vacía: todavía no hay clasificación.', 'Empty wheel: there is no ranking yet.'));
}
function parentCard(i) {
  const letter = i ? 'B' : 'A', draw = i < drawn ? engine.pending.draws[i] : null, card = element('div', `paper-note parent ${letter.toLowerCase()}${draw ? '' : ' waiting'}`);
  if (!draw) { card.append(element('b', '', say(`Padre ${letter}`, `Parent ${letter}`)), element('span', '', say('Lo decide el sorteo', 'The draw decides'))); return card; }
  const p = draw.individual, place = engine.ranking.findIndex(other => other.id === p.id) + 1;
  card.append(element('b', '', say(`Padre ${letter}`, `Parent ${letter}`)), robot({ color: colorFor(p, engine.population) }), element('strong', '', nameOf(p)),
    element('span', '', say(`Quedó el ${ordinal(place)} de ${engine.size}`, `Finished ${ordinal(place)} of ${engine.size}`)),
    element('span', '', p.result.solved ? say('Llegó al tesoro', 'Reached the treasure') : say(`Se acercó hasta ${squares(p.result.bestDistance)}`, `Got within ${squares(p.result.bestDistance)}`)),
    element('span', '', draw.weight === 1 ? say('Tenía una papeleta', 'Had one ticket') : say(`Tenía ${draw.weight} papeletas`, `Had ${draw.weight} tickets`)));
  return card;
}
function drawText() {
  if (engine.phase === 'ready') return say('Todavía no ha explorado nadie: no hay clasificación.', 'Nobody has explored yet, so there is no ranking.');
  if (spinning) return say('La ruleta gira…', 'The wheel is spinning…');
  if (!drawn) return say('Cada porción es un explorador. Cuanto más lejos llegó, más grande es.', 'Each slice is an explorer. The further it got, the larger its slice.');
  if (drawn === 1) return say('Ya hay un padre. El segundo sale de la misma ruleta.', 'That is one parent. The second comes from the same wheel.');
  const ids = engine.pending.draws.map(d => d.individual.id);
  if (ids[0] === ids[1]) return say('Ha salido dos veces el mismo. También puede pasar.', 'The same one came up twice. That can happen too.');
  return ids.includes(engine.ranking[0].id) ? say('Esta vez ha salido el mejor. No siempre ocurre.', 'This time the best one came up. That does not always happen.') : say('El mejor tenía más papeletas, pero no ha salido. Así se conserva la variedad.', 'The best one had more tickets, but it did not come up. That keeps variety alive.');
}
function renderDraw() {
  $('draw-lead').textContent = say(`Un sorteo elige a los padres. El mejor tiene ${engine.size} papeletas, el siguiente ${engine.size - 1}… y el último, una.`, `A draw chooses the parents. The best explorer has ${engine.size} tickets, the next one ${engine.size - 1}… and the last has one.`);
  $('draw-next').textContent = engine.phase === 'ready' ? say('Primero, que exploren', 'First, let them explore') : drawn || spinning ? say('Sortear el segundo padre', 'Draw the second parent') : say('Sortear el primer padre', 'Draw the first parent');
  const focused = document.activeElement === $('draw-next');
  $('draw-next').hidden = drawn === 2; $('draw-on').hidden = drawn < 2; if (focused && drawn === 2) $('draw-on').focus({ preventScroll: true }); $('draw-on').textContent = say('Ver nacer a su hijo ↓', 'See their child being born ↓');
  drawWheel(); $('parents').replaceChildren(parentCard(0), parentCard(1));
  $('draw-status').textContent = drawText(); $('draw-live').textContent = [...(engine.pending?.draws ?? []).slice(0, drawn).map((d, i) => say(`Padre ${i ? 'B' : 'A'}: explorador ${number(d.individual)}.`, `Parent ${i ? 'B' : 'A'}: explorer ${number(d.individual)}.`)), $('draw-status').textContent].join(' ');
}
function revealParent() {
  clearTimeout(spinning); spinning = 0; drawn += 1; renderDraw(); renderBirth();
  const card = $('parents').children[drawn - 1], won = document.querySelectorAll('#wheel .slice.won');
  travel(card, (won.length ? $('wheel') : card).getBoundingClientRect());
}
// The live generation has to be evaluated and on screen before it can have children.
function settle() {
  pause(); if (viewed !== null) { viewed = null; archived = []; selected = engine.ranking[0]?.id ?? ''; }
  if (engine.phase === 'ready') { engine.evaluate(); selected = engine.ranking[0].id; save(); }
  finished = true; step = engine.length;
}
$('draw-next').addEventListener('click', () => {
  if (engine.phase === 'ready') { settle(); return render(); }
  if (spinning) revealParent();
  if (drawn === 2) return;
  if (engine.phase === 'evaluated') { settle(); engine.chooseParents(); save(); render(); }
  const draw = engine.pending.draws[drawn];
  turn = (Math.floor(turn / 360) + 3 + draw.roll) * 360;
  spinning = setTimeout(revealParent, reducedMotion ? 0 : 1350); renderDraw();
});

// ---------- 4 · The child ----------
function member(kind, title, note, dna, classes, color) {
  const card = element('div', `member ${kind}`), grid = element('div', 'genes'); geneGrid(grid, dna, classes);
  grid.setAttribute('role', 'img'); grid.setAttribute('aria-label', dna.length ? say(`Flechas: ${dna.map(direction).join(', ')}.`, `Arrows: ${dna.map(direction).join(', ')}.`) : say('Todavía sin flechas', 'No arrows yet'));
  const heading = element('div', '', element('strong', '', title), element('span', '', note)), header = element('header', '', heading);
  if (color) header.prepend(robot({ color }));
  card.append(header, grid); return card;
}
function mutationText(changes) {
  if (!changes.length) return say(`Esta vez no ha cambiado ninguna: cada flecha tenía un ${fmt(engine.mutationRate * 100)} % de opciones.`, `This time none has changed: each arrow had a ${fmt(engine.mutationRate * 100)}% chance.`);
  if (changes.length > 3) return say(`Han cambiado ${changes.length} flechas al azar.`, `${changes.length} arrows have changed at random.`);
  return changes.map(m => say(`La flecha ${m.index + 1} era ${ARROWS[m.before]} y ahora es ${ARROWS[m.after]}.`, `Arrow ${m.index + 1} was ${ARROWS[m.before]} and is now ${ARROWS[m.after]}.`)).join(' ');
}
function renderBirth() {
  const ready = drawn === 2, pending = engine.pending, child = pending?.child;
  $('birth-next').textContent = engine.phase === 'ready' ? say('Primero, que exploren', 'First, let them explore') : !ready ? say('Sortear dos padres', 'Draw two parents') : !mixed ? say('Cortar y mezclar', 'Cut and mix') : mixed === 1 ? say('Probar suerte con cada flecha', 'Try each arrow’s luck') : say(`Soltar a la generación ${engine.generation + 1} ↑`, `Let generation ${engine.generation + 1} go ↑`);
  const cut = mixed ? child.cut : -1, parts = say('100 flechas', '100 arrows');
  const cards = [0, 1].map(i => {
    const p = ready ? pending.draws[i].individual : null, letter = i ? 'B' : 'A';
    const note = !p ? say('Falta el sorteo', 'Waiting for the draw') : !mixed ? parts : i ? cut === 99 ? say('Da la última', 'Gives the last one') : say(`Da las ${100 - cut} del final`, `Gives the last ${100 - cut}`) : cut === 1 ? say('Da la primera', 'Gives the first one') : say(`Da las ${cut} primeras`, `Gives the first ${cut}`);
    return member(letter.toLowerCase(), p ? say(`Padre ${letter} · ${nameOf(p)}`, `Parent ${letter} · ${nameOf(p)}`) : say(`Padre ${letter}`, `Parent ${letter}`), note, p?.dna ?? [], g => `from-${i ? 'b' : 'a'}${mixed && (i ? g < cut : g >= cut) ? ' out' : ''}`, p && colorFor(p, engine.population));
  });
  const changes = mixed === 2 ? child.mutations : [], changed = new Set(changes.map(m => m.index));
  cards.push(member('child', say('El hijo', 'The child'), !mixed ? say('Aún no ha nacido', 'Not born yet') : say(`${cut} de A y ${100 - cut} de B`, `${cut} from A and ${100 - cut} from B`), mixed === 2 ? child.dna : mixed ? child.before : [], g => `from-${g < cut ? 'a' : 'b'}${changed.has(g) ? ' mutated' : ''}`, mixed && '#5f8a5a'));
  $('family').replaceChildren(...cards);
  $('birth-status').textContent = !ready ? say('Hacen falta dos padres.', 'Two parents are needed.')
    : !mixed ? say('El corte cae en un punto al azar, el mismo en las dos listas.', 'The cut falls at a random point, the same one in both lists.')
      : mixed === 1 ? say(`Corte tras la flecha ${cut}. Las dos mitades pueden no encajar: la segunda empezará en otro sitio.`, `Cut after arrow ${cut}. The two halves may not fit together: the second one will start from a different place.`)
        : `${mutationText(changes)} ${say('¿Será mejor que sus padres? Hay que probarlo.', 'Is it better than its parents? It has to be tried.')}`;
  $('birth-live').textContent = $('birth-status').textContent;
}
// Each inherited arrow flies from its parent's list to the same place in the child's.
function inherit() {
  if (reducedMotion) return;
  const [a, b, child] = $('family').querySelectorAll('.genes'), cut = engine.pending.child.cut;
  const places = [a, b, child].map(grid => [...grid.children].map(g => g.getBoundingClientRect()));
  [...child.children].forEach((gene, i) => {
    const from = places[i < cut ? 0 : 1][i], to = places[2][i];
    gene.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 650, delay: (i < cut ? i : i + 45) * 7, fill: 'backwards', easing: 'cubic-bezier(.4,.05,.25,1)' });
  });
}
$('birth-next').addEventListener('click', () => {
  if (engine.phase === 'ready') { settle(); return render(); }
  if (spinning || drawn < 2) {
    clearTimeout(spinning); spinning = 0;
    if (engine.phase === 'evaluated') { settle(); engine.chooseParents(); save(); render(); }
    drawn = 2; turn = (Math.floor(turn / 360) + 1 + engine.pending.draws[1].roll) * 360; renderDraw(); return renderBirth();
  }
  if (!mixed) { engine.makeChild(); mixed = 1; save(); renderBirth(); return inherit(); }
  if (mixed === 1) { mixed = 2; return renderBirth(); }
  auto = false; advance(1, true);
  $('laberinto').scrollIntoView({ behavior: smooth, block: 'start' }); $('next').focus({ preventScroll: true });
});

// ---------- 5 · Another maze, the same list ----------
let draft = null, undo = [], walked = Infinity, editTimer = 0, cursor = { x: 2, y: 2 }, keyboard = false;
function resetEditor() { clearInterval(editTimer); editTimer = 0; draft = null; undo = []; walked = Infinity; }
const canEdit = (x, y) => x > 0 && y > 0 && x < draft.width - 1 && y < draft.height - 1 && !(x === draft.start.x && y === draft.start.y) && !(x === draft.goal.x && y === draft.goal.y);
const toggled = (maze, x, y) => maze.cells.map((row, i) => i !== y ? row : row.slice(0, x) + (row[x] === '.' ? '#' : '.') + row.slice(x + 1));
function mazeProblem(maze) { try { validateMaze(maze); return ''; } catch (error) { return translateText(error.message); } }
const champion = () => engine.best;
const onDraft = maze => evaluateDNA(maze, champion().dna, distancesToGoal(maze));
const endOf = r => r.solved ? say(`llega al tesoro con ${r.steps} flechas`, `reaches the treasure with ${r.steps} arrows`) : say(`se acerca hasta ${squares(r.bestDistance)} del tesoro`, `gets within ${squares(r.bestDistance)} of the treasure`);
// The stone nearest the middle of the champion's route that keeps the maze solvable and spoils its result.
function findStone() {
  const now = onDraft(draft), length = now.solved ? now.steps : now.bestStep, middle = Math.round(length / 2);
  const steps = Array.from({ length: Math.max(0, length - 1) }, (_, i) => i + 1).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  for (const i of steps) {
    const { x, y } = now.trace[i], next = canEdit(x, y) && draft.cells[y][x] === '.' ? { ...draft, cells: toggled(draft, x, y) } : null;
    if (next && !mazeProblem(next)) { const after = onDraft(next); if ((now.solved && !after.solved) || after.bestDistance > now.bestDistance) return { x, y }; }
  }
  return null;
}
function drawEditor() {
  const c = openBoard($('edit-canvas')), cell = drawMaze(c, draft);
  if (champion()) {
    const r = evaluateDNA(draft, champion().dna, distancesToGoal(draft)), at = Math.min(walked, r.steps), pose = r.trace[at];
    if (undo.length) drawTrail(c, cell, champion().result.trace, '#6b7f92', cell * .2, { dash: [cell * .45, cell * .45] });
    drawTrail(c, cell, r.trace.slice(0, at + 1), '#a55131', cell * .3);
    drawExplorer(c, (pose.x + .5) * cell, (pose.y + .5) * cell, cell * .7, '#a55131', champion().dna[at - 1], { main: true, hit: pose.hit });
  }
  for (let y = 0; y < draft.height; y++) for (let x = 0; x < draft.width; x++) if (draft.cells[y][x] !== engine.maze.cells[y][x]) { c.strokeStyle = '#a52d62'; c.lineWidth = 3.5; c.strokeRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2); }
  if (keyboard) { c.strokeStyle = '#2b332e'; c.lineWidth = 3; c.setLineDash([5, 3]); c.strokeRect(cursor.x * cell, cursor.y * cell, cell, cell); c.setLineDash([]); }
}
function renderEditor() {
  if (!draft) draft = copyMaze(engine.maze);
  const changed = undo.length > 0, problem = mazeProblem(draft), moving = editTimer !== 0;
  const now = champion() && !problem ? onDraft(draft) : null;
  $('stone').textContent = say('Poner una piedra en su camino', 'Put a stone in its way'); $('stone').disabled = !champion() || Boolean(problem);
  $('apply-maze').textContent = say('Evolucionar en este laberinto ↑', 'Evolve in this maze ↑'); $('apply-maze').disabled = !changed || Boolean(problem);
  $('undo-wall').textContent = say('Deshacer', 'Undo'); $('clear-edits').textContent = say('Quitar los cambios', 'Remove the changes'); $('undo-wall').disabled = $('clear-edits').disabled = !changed;
  $('zoom').textContent = say('Ampliar', 'Zoom in'); $('zoom').setAttribute('aria-pressed', String($('edit-scroll').classList.contains('zoomed')));
  for (const [id, main] of [['stone', !changed], ['apply-maze', changed]]) { $(id).classList.toggle('primary', main); $(id).classList.toggle('outline', !main); }
  $('edit-status').textContent = problem || (!champion() ? say('Primero suelta a los exploradores: aún no hay un mejor.', 'Let the explorers go first: there is no best one yet.')
    : moving ? say('Las mismas flechas, en el laberinto cambiado…', 'The same arrows, in the changed maze…')
      : !changed ? say(`El mejor hasta ahora ${endOf(champion().result)}.`, `The best so far ${endOf(champion().result)}.`)
        : JSON.stringify(now.trace) === JSON.stringify(champion().result.trace) ? say('Su recorrido no pasa por ahí: con las mismas flechas, todo sigue igual.', 'Its route does not go through there: with the same arrows, nothing changes.')
          : [champion().result.solved ? say('Antes, el mejor llegaba al tesoro.', 'Before, the best one reached the treasure.') : say(`Antes, el mejor se acercaba hasta ${squares(champion().result.bestDistance)}.`, `Before, the best one got within ${squares(champion().result.bestDistance)}.`),
            say(`Ahora, con las mismas flechas, ${endOf(now)}.`, `Now, with the same arrows, it ${endOf(now)}.`), now.solved || now.bestDistance < champion().result.bestDistance ? say('No ve los cambios: esta vez le ha salido bien por casualidad.', 'It cannot see the changes: this time it worked out by chance.') : say('No ve los cambios: hay que volver a evolucionar.', 'It cannot see the changes: evolution has to start again.')].join(' '));
  $('edit-live').textContent = moving ? '' : $('edit-status').textContent;
  $('edit-legend').replaceChildren(...(champion() && changed ? [element('span', '', element('i', 'before'), say('Su recorrido antes', 'Its route before')), element('span', '', element('i'), say('Su recorrido ahora', 'Its route now'))] : []));
  $('edit-canvas').setAttribute('aria-label', say('Editor del laberinto. Con el teclado: flechas para moverte y Entrar para poner o quitar una piedra.', 'Maze editor. With the keyboard: arrow keys to move and Enter to add or remove a stone.'));
  drawEditor();
}
function retry() {
  clearInterval(editTimer); editTimer = 0; walked = Infinity;
  if (champion() && !reducedMotion && !mazeProblem(draft)) {
    walked = 0; editTimer = setInterval(() => { walked += 2; if (walked >= engine.length) { clearInterval(editTimer); editTimer = 0; walked = Infinity; renderEditor(); } else drawEditor(); }, 34);
  }
  renderEditor();
}
function toggleStone(x, y) {
  if (!canEdit(x, y)) return;
  undo.push(draft.cells); if (undo.length > 100) undo.shift();
  draft = { ...draft, cells: toggled(draft, x, y) }; retry();
}
$('stone').addEventListener('click', () => {
  const at = findStone();
  if (at) toggleStone(at.x, at.y); else $('edit-status').textContent = $('edit-live').textContent = say('No queda sitio para otra piedra que le estorbe. Prueba a mano.', 'There is no room for another stone in its way. Try by hand.');
});
$('edit-canvas').addEventListener('click', event => {
  const box = event.currentTarget.getBoundingClientRect(); keyboard = false;
  toggleStone(Math.floor((event.clientX - box.left) / box.width * draft.width), Math.floor((event.clientY - box.top) / box.height * draft.height));
});
$('edit-canvas').addEventListener('keydown', event => {
  const move = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
  if (!move && event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault(); keyboard = true;
  if (!move) return toggleStone(cursor.x, cursor.y);
  cursor = { x: Math.max(1, Math.min(draft.width - 2, cursor.x + move[0])), y: Math.max(1, Math.min(draft.height - 2, cursor.y + move[1])) };
  drawEditor();
  $('edit-live').textContent = draft.cells[cursor.y][cursor.x] === '.' ? say(`Columna ${cursor.x + 1}, fila ${cursor.y + 1}: libre`, `Column ${cursor.x + 1}, row ${cursor.y + 1}: free`) : say(`Columna ${cursor.x + 1}, fila ${cursor.y + 1}: piedra`, `Column ${cursor.x + 1}, row ${cursor.y + 1}: stone`);
});
$('edit-canvas').addEventListener('blur', () => { if (keyboard) { keyboard = false; drawEditor(); } });
$('undo-wall').addEventListener('click', () => { draft = { ...draft, cells: undo.pop() }; retry(); });
$('clear-edits').addEventListener('click', () => { resetEditor(); renderEditor(); });
$('zoom').addEventListener('click', () => { $('edit-scroll').classList.toggle('zoomed'); renderEditor(); });
$('apply-maze').addEventListener('click', () => {
  startAgain({ ...draft, id: 'custom', name: 'Mi laberinto' }, { seed: engine.seed, size: engine.size, mutationRate: engine.mutationRate });
  $('laberinto').scrollIntoView({ behavior: smooth, block: 'start' }); $('next').focus({ preventScroll: true });
});

// ---------- Folded: settings, ranking and records ----------
function syncSettings() {
  $('population-size').value = engine.size; $('mutation-rate').value = engine.mutationRate; $('seed').value = engine.seed;
  $('maze-preset').querySelector('[value="custom"]').disabled = !customMaze; $('maze-preset').value = engine.maze.id;
}
$('settings').addEventListener('submit', event => {
  event.preventDefault();
  try {
    startAgain($('maze-preset').value === 'custom' ? customMaze : MAZES.find(m => m.id === $('maze-preset').value), { seed: Number($('seed').value), size: Number($('population-size').value), mutationRate: Number($('mutation-rate').value) });
    $('settings-message').textContent = ''; $('laberinto').scrollIntoView({ behavior: smooth, block: 'start' });
  } catch (error) { $('settings-message').textContent = translateText(error.message); }
});
const headings = () => [say('Explorador', 'Explorer'), say('Distancia al tesoro', 'Distance to treasure'), say('Pasos hasta ahí', 'Steps to get there'), say('Choques', 'Bumps'), say('Papeletas', 'Tickets')];
function recordOf(p) {
  const r = resultFor(p), family = viewed === null ? p.ancestry : null, box = element('div'), list = element('ul');
  const origin = { random: say('Nació con flechas al azar.', 'Born with random arrows.'), elite: say('Copia sin cambios de uno de los mejores.', 'An unchanged copy of one of the best.'), child: say('Hijo de dos padres.', 'Child of two parents.') }[p.origin];
  const lines = [origin, r.solved ? say(`Llega al tesoro en ${r.steps} movimientos.`, `Reaches the treasure in ${r.steps} moves.`) : say(`Lo más cerca: a ${squares(r.bestDistance)}, en el movimiento ${r.bestStep}.`, `Closest: ${squares(r.bestDistance)} away, at move ${r.bestStep}.`), say(`Choques: ${r.collisions}.`, `Bumps: ${r.collisions}.`)];
  if (family?.parentDNA) {
    const changes = family.mutations.map(m => `${m.index + 1}: ${ARROWS[m.before]} ${ARROWS[m.after]}`).join('; ');
    lines.push(say(`Padres: ${family.parents.join(' + ')}. Corte tras la flecha ${family.cut}.`, `Parents: ${family.parents.join(' + ')}. Cut after arrow ${family.cut}.`),
      changes ? say(`Flechas que cambiaron (antes y después): ${changes}.`, `Arrows that changed (before and after): ${changes}.`) : say('Ninguna flecha cambió al nacer.', 'No arrow changed at birth.'));
  }
  list.append(...lines.map(line => element('li', '', line))); box.append(element('strong', '', `${nameOf(p)} · ${p.id}`), list);
  if (family?.parentDNA) for (const [title, dna, side] of [[say('Flechas del padre A', 'Parent A’s arrows'), family.parentDNA[0], 'a'], [say('Flechas del padre B', 'Parent B’s arrows'), family.parentDNA[1], 'b'], [say('Flechas del hijo', 'The child’s arrows'), p.dna, '']]) {
    const more = element('details', '', element('summary', '', title)), grid = element('div', 'genes'), changed = new Set(side ? [] : family.mutations.map(m => m.index));
    geneGrid(grid, dna, i => `from-${side || (i < family.cut ? 'a' : 'b')}${changed.has(i) ? ' mutated' : ''}`); more.append(grid); box.append(more);
  }
  if (family?.mutationRolls) {
    const rows = family.mutationRolls.map((roll, i) => element('tr', '', element('td', '', String(i + 1)), element('td', '', `${fmt(roll * 100, 2)} %`), element('td', '', roll < family.mutationRate ? say('Cambia', 'Changes') : say('Se conserva', 'Stays'))));
    box.append(element('details', '', element('summary', '', say('El sorteo de cada flecha', 'The draw for each arrow')), element('p', '', say(`Cambia si el número al azar es menor que ${fmt(family.mutationRate * 100, 2)} %.`, `It changes if the random number is below ${fmt(family.mutationRate * 100, 2)}%.`)), element('div', '', element('table', '', element('tbody', '', ...rows)))));
  }
  return box;
}
function renderRecords() {
  const list = ranked().length ? ranked() : population(), slots = ranked().length ? rankWeights(list) : [], entry = entryFor(generation());
  const shortest = engine.distances[engine.maze.start.y * engine.maze.width + engine.maze.start.x];
  $('ranking-head').replaceChildren(element('tr', '', ...headings().map(text => { const th = element('th', '', text); th.scope = 'col'; return th; })));
  $('ranking-region').setAttribute('aria-label', say('Clasificación de la generación', 'Ranking of the generation'));
  $('population').replaceChildren(...list.map((p, i) => {
    const button = element('button', '', p.id), dot = element('i', 'dot'); dot.style.background = colorFor(p); button.type = 'button';
    button.setAttribute('aria-label', say(`Ver la ficha del explorador ${number(p)}`, `See the record of explorer ${number(p)}`));
    button.addEventListener('click', () => { pick(p.id); $('population').querySelector('.selected > td > button')?.focus({ preventScroll: true }); });
    return element('tr', p.id === chosen().id ? 'selected' : '', element('td', '', dot, button), ...[p.result?.bestDistance ?? '—', p.result?.bestStep ?? '—', p.result?.collisions ?? '—', slots[i] ? `${slots[i].weight} · ${fmt(slots[i].probability * 100, 2)} %` : '—'].map(value => element('td', '', String(value))));
  }));
  $('record').replaceChildren(recordOf(chosen()));
  $('stats').textContent = entry ? say(`Generación ${entry.generation}: listas distintas, ${new Set(population().map(p => p.dna.join())).size} de ${engine.size}; rutas distintas al tesoro, ${entry.routes}; el mejor recorre el ${entry.best} % del camino y la media, el ${fmt(entry.mean, 1)} %. La ruta más corta de este mapa tiene ${shortest} movimientos.`, `Generation ${entry.generation}: different lists, ${new Set(population().map(p => p.dna.join())).size} of ${engine.size}; different routes to the treasure, ${entry.routes}; the best covers ${entry.best}% of the way and the average, ${fmt(entry.mean, 1)}%. The shortest route on this map takes ${shortest} moves.`) : say('Todavía no hay resultados.', 'There are no results yet.');
  $('storage-note').textContent = { new: say('El experimento se guarda en este navegador al avanzar. No se envían datos.', 'The experiment is saved in this browser as you go. No data is sent.'), saved: say('Experimento guardado en este navegador. No se envían datos.', 'Experiment saved in this browser. No data is sent.'), failed: say('Este navegador no ha podido guardar. Puedes seguir durante esta sesión.', 'This browser could not save. You can carry on during this session.'), blocked: say('No se pudo recuperar el experimento guardado. Se conserva hasta que empieces uno nuevo.', 'The saved experiment could not be recovered. It is kept until you start a new one.') }[storageNote];
}

function render() { renderHunt(); renderWalk(); renderDraw(); renderBirth(); if (!undo.length) draft = null; renderEditor(); renderRecords(); }
function repaint() { drawBoard(); renderWalk(); drawEditor(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && (auto || walkTimer)) { auto = false; clearTimeout(autoTimer); stopWalk(); renderHunt(); renderWalk(); } });
window.addEventListener('resize', repaint);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);
document.addEventListener('languagechange', render);
selected = engine.ranking[0]?.id ?? ''; syncSettings(); render();
