import { $, element, reducedMotion } from '../../tokens/src/ui.js';
import { getLanguage, getLocale } from '../../i18n/i18n.js';
import { Simulation, FIXED_STEP } from "./simulation.js";
import { CONTROL_NAMES, CONTROL_LABELS } from "./controls.js";
import { SENSOR_HOURS, SENSOR_LENGTH } from "./sensor.js";
import { PaperStage, Renderer } from "./renderer.js";
import { MapStore } from "./map-store.js";
import { MapUI } from "./map-ui.js";
import { TopologyStore } from "./topology-store.js";
import { TopologyEditor } from "./topology-editor.js";
import { OUTPUT_OPTIONS, activeOutputIndexes, createDefaultTopologyState, topologySizes } from "./topology.js";
import { TrainingUI } from "./training-ui.js";
import { SCENE_CHAMPION, SCENE_SEED, TrainedModelStore, assertUnseenMap, championForType, validateChampions } from "./trained-models.js";
import { BUILT_IN_MAPS, DEFAULT_TRAINING_IDS } from "./maps.js";
import { Car } from "./car.js";
import { Track } from "./track.js";
import { NeuralNetwork } from "./neural-network.js";
import { createRandom } from "./geometry.js";
import { networkFromData } from "./genetics.js";
import { DEFAULT_TRAINING_SETTINGS, GeneticTrainer, ORIGIN_COLORS, PopulationEpisode } from "./training-engine.js";
import { CourseProgress, EPISODE_SECONDS, STALL_SECONDS } from "./training-score.js";

let storage = null;
try { storage = window.localStorage; } catch { /* El editor permitirá exportar si el guardado está bloqueado. */ }
const mapStore = new MapStore(storage);
const topologyStore = new TopologyStore(storage);
const modelStore = new TrainedModelStore(storage);
const simulation = new Simulation(4, mapStore.get(mapStore.state.activeId), topologyStore.state);
const trackCanvas = document.querySelector("#track-canvas");
const renderer = new Renderer(trackCanvas, document.querySelector("#network-canvas"), simulation.track);
const playButton = document.querySelector("#play-button");
const stepButton = document.querySelector("#step-button");
const showSensors = document.querySelector("#show-sensors");
const carPicker = document.querySelector("#car-picker");
const announcement = document.querySelector("#announcement");

let selectedId = 1;
let playing = false;
let simulationSpeed = 1;
let accumulator = 0;
let previousTime = null;
let lastPanelUpdate = 0;
let inspectedTopology = "";
let inputElements = [];
let outputElements = [];
let trainingUI = null;

// Crear los elementos repetidos una sola vez. Después solo cambian sus valores.
for (const car of simulation.cars) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "car-pick";
  button.style.setProperty("--car-color", car.color);
  button.setAttribute("aria-label", `Seleccionar coche ${car.id}`);
  button.innerHTML = `<i aria-hidden="true"></i>${String(car.id).padStart(2, "0")}`;
  button.addEventListener("click", () => selectCar(car.id));
  carPicker.append(button);
}

const sensorElements = SENSOR_HOURS.map(hour => {
  const element = document.createElement("div");
  element.className = "sensor-reading";
  element.innerHTML = `<span class="sensor-hour">${hour} h</span><div class="sensor-bar"><div class="sensor-bar-fill"></div></div><output class="sensor-value">0,00</output>`;
  document.querySelector("#sensor-readings").append(element);
  return { element, fill: element.querySelector(".sensor-bar-fill"), value: element.querySelector("output") };
});

const symbols = ["↑", "↓", "←", "→"];
const controlElements = CONTROL_NAMES.map((name, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control-button";
  // Estos botones los pulsa la red, no la persona que observa.
  button.disabled = true;
  button.setAttribute("aria-pressed", "false");
  button.innerHTML = `<span class="control-symbol" aria-hidden="true">${symbols[index]}</span>${CONTROL_LABELS[index]}<span class="control-value">0,00</span>`;
  document.querySelector("#control-buttons").append(button);
  return { button, value: button.querySelector(".control-value"), name };
});

function decimal(value) {
  return getLanguage() === "en" ? value.toFixed(2) : value.toFixed(2).replace(".", ",");
}

function prepareInspector(car) {
  const key = JSON.stringify(car.topology);
  if (key === inspectedTopology) return;
  inspectedTopology = key;
  const inputs = document.querySelector("#input-values");
  inputs.replaceChildren();
  inputElements = car.inputs.map((input, index) => {
    const row = document.createElement("tr");
    const label = document.createElement("td");
    label.textContent = `${index + 1}. ${input.label}`;
    const mode = document.createElement("span");
    mode.className = "input-mode";
    mode.textContent = input.mode === "raw" ? "ABS" : "0–1";
    label.append(mode);
    const raw = document.createElement("td");
    const value = document.createElement("td");
    row.append(label, raw, value);
    inputs.append(row);
    return { raw, value };
  });
  const outputs = document.querySelector("#output-values");
  outputs.replaceChildren();
  outputElements = car.topology.outputs.map((id, index) => {
    const row = document.createElement("div");
    row.className = "output-row";
    const indicator = document.createElement("i");
    indicator.className = "output-indicator";
    indicator.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = `${index + 1}. ${OUTPUT_OPTIONS.find(option => option.id === id).label}`;
    const value = document.createElement("strong");
    row.append(indicator, label, value);
    outputs.append(row);
    return { row, value };
  });
}

function selectCar(id) {
  selectedId = id;
  announcement.textContent = `Coche ${id} seleccionado.`;
  render();
}

function updatePlayback() {
  const allCrashed = simulation.cars.every(car => car.crashed);
  playButton.querySelector("use").setAttribute("href", playing ? "#pause" : "#play");
  playButton.querySelector("span").textContent = playing ? "Pausar" : simulation.elapsed > 0 ? "Continuar" : "Iniciar";
  playButton.setAttribute("aria-label", playing ? "Pausar simulación" : "Iniciar o continuar simulación");
  playButton.disabled = allCrashed;
  stepButton.disabled = playing || allCrashed;
  const state = document.querySelector("#run-state");
  state.textContent = allCrashed ? "FIN DE LA PRUEBA" : playing ? "EN MARCHA" : "EN PAUSA";
  state.classList.toggle("running", playing);
}

function updatePanel() {
  const car = simulation.cars.find(candidate => candidate.id === selectedId);
  prepareInspector(car);
  const number = String(car.id).padStart(2, "0");
  document.documentElement.style.setProperty("--selected", car.color);
  document.querySelector("#selected-label").textContent = number;
  document.querySelector("#car-name").textContent = `Coche ${number}`;
  document.querySelector("#car-type-name").textContent = car.topology.name;
  document.querySelector("#race-network-note").textContent = car.trainingInfo
    ? `Coche ${car.id}: campeón de la generación ${car.trainingInfo.generation} · ${decimal(car.trainingInfo.score)} puntos de entrenamiento. Pesos fijos. Reiniciar los conserva; Nuevas redes los sustituye por valores aleatorios.`
    : "Este coche usa una red aleatoria. Entrena arriba y aplica los campeones para comprobar lo que han aprendido.";
  document.querySelector("#input-count").textContent = `${car.inputs.length} ENTRADAS`;
  document.querySelector("#output-count").textContent = `${car.outputs.length} SALIDAS`;
  document.querySelector(".architecture").textContent = car.brain.sizes.join(" → ");
  document.querySelector("#network-description").textContent = `${car.brain.activation === "relu" ? "ReLU · valores sin límite superior" : "Sigmoide · valores de 0 a 1"}. E: entradas · C: ocultas · S: salidas. El color se satura en 1.`;
  document.querySelectorAll(".selected-number").forEach(element => { element.textContent = number; });
  document.querySelector("#car-state").textContent = car.crashed ? "Ha tocado el borde" : car.speed > 0 ? "En movimiento" : "Detenido";

  const tenths = Math.floor(simulation.elapsed * 10 + 0.000001);
  const minutes = Math.floor(tenths / 600).toString().padStart(2, "0");
  const seconds = Math.floor(tenths / 10 % 60).toString().padStart(2, "0");
  document.querySelector("#elapsed").textContent = `${minutes}:${seconds}.${tenths % 10}`;
  document.querySelector("#active-cars").textContent = simulation.cars.filter(candidate => !candidate.crashed).length;
  document.querySelector("#car-speed").textContent = Math.round(car.speed);
  document.querySelector("#car-distance").textContent = Math.round(car.distance);

  [...carPicker.children].forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index + 1 === selectedId));
    button.classList.toggle("crashed", simulation.cars[index].crashed);
  });
  sensorElements.forEach(({ element, fill, value }, index) => {
    const reading = car.sensor.distances[index];
    const used = car.topology.inputs.some(input => input.id === `sensor-${SENSOR_HOURS[index]}`);
    element.classList.toggle("unused", !used);
    fill.style.height = `${reading / SENSOR_LENGTH * 100}%`;
    value.textContent = reading.toFixed(0);
    element.setAttribute("aria-label", `Sensor ${SENSOR_HOURS[index]} horas: distancia ${decimal(reading)}. ${used ? "Entrada de la red" : "No llega a la red"}.`);
  });
  inputElements.forEach(({ raw, value }, index) => {
    const input = car.inputs[index];
    raw.textContent = `${decimal(input.raw)} ${input.unit}`;
    value.textContent = decimal(input.value);
  });
  const activeOutputs = activeOutputIndexes(car.outputs, car.topology.outputMode);
  outputElements.forEach(({ row, value }, index) => {
    row.classList.toggle("active", !car.crashed && activeOutputs.includes(index));
    value.textContent = decimal(car.outputs[index]);
  });
  controlElements.forEach(({ button, value, name }, index) => {
    const pressed = car.controls[name];
    button.setAttribute("aria-pressed", String(pressed));
    button.setAttribute("aria-label", `${CONTROL_LABELS[index]}: ${pressed ? "pulsado" : "sin pulsar"}.`);
    value.textContent = pressed ? "Pulsado" : "Libre";
  });
  document.querySelector("#control-hint").textContent = car.crashed
    ? "Coche detenido por colisión. Sus botones están desactivados."
    : car.topology.outputMode === "winner"
      ? "Solo actúa la salida de mayor valor positivo. En un empate gana la primera; todo ceros deja los botones libres."
      : "Cada salida > 0,50 activa su acción. El freno prevalece sobre el acelerador; los giros opuestos se cancelan.";
  renderer.drawNetwork(car.brain, car.topology);
  updatePlayback();
}

function render() {
  renderer.drawWorld(simulation.cars, selectedId, showSensors.checked);
  updatePanel();
}

playButton.addEventListener("click", () => {
  playing = !playing;
  accumulator = 0;
  previousTime = null;
  render();
  announcement.textContent = playing ? "Simulación en marcha." : "Simulación en pausa.";
});

stepButton.addEventListener("click", () => {
  simulation.step();
  render();
  announcement.textContent = "Avanzado un paso de 1/60 de segundo.";
});

document.querySelector("#reset-button").addEventListener("click", () => {
  playing = false;
  accumulator = 0;
  simulation.reset();
  render();
  announcement.textContent = "Coches en la salida. Se conservan las mismas redes.";
});

document.querySelector("#randomize-button").addEventListener("click", () => {
  playing = false;
  accumulator = 0;
  simulation.createCars(1 + Math.floor(Math.random() * 2147483646));
  render();
  announcement.textContent = "Seis nuevas redes aleatorias. Coches en la salida.";
});

document.querySelector("#simulation-speed").addEventListener("change", event => {
  simulationSpeed = Number(event.target.value);
});
showSensors.addEventListener("change", render);

// También se puede seleccionar un coche directamente sobre el circuito.
trackCanvas.addEventListener("click", event => {
  const bounds = trackCanvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * simulation.track.worldWidth / bounds.width;
  const y = (event.clientY - bounds.top) * simulation.track.worldHeight / bounds.height;
  const nearest = [...simulation.cars].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  if (Math.hypot(nearest.x - x, nearest.y - y) < 35) selectCar(nearest.id);
});

// Evitar saltos de tiempo al volver de otra pestaña.
document.addEventListener("visibilitychange", () => {
  previousTime = null;
  accumulator = 0;
  if (document.hidden) {
    playing = false;
    updatePlayback();
  }
});
window.addEventListener("resize", render);
document.addEventListener("languagechange", () => {
  render();
  if (topologyEditor.dialog.open) topologyEditor.updatePreview();
});

function frame(time) {
  const elapsed = previousTime === null ? 0 : Math.min((time - previousTime) / 1000, 0.1);
  previousTime = time;

  if (playing) {
    accumulator += elapsed * simulationSpeed;
    while (accumulator >= FIXED_STEP) {
      simulation.step();
      accumulator -= FIXED_STEP;
    }
    if (simulation.cars.every(car => car.crashed)) {
      playing = false;
      announcement.textContent = "Todos los coches han tocado el borde. Reinicia o crea nuevas redes.";
    }
    renderer.drawWorld(simulation.cars, selectedId, showSensors.checked);
    // Los números del panel se actualizan 10 veces por segundo para facilitar la lectura.
    if (time - lastPanelUpdate > 100 || !playing) {
      updatePanel();
      lastPanelUpdate = time;
    }
  }
  requestAnimationFrame(frame);
}

function pauseSimulation() {
  playing = false;
  accumulator = 0;
  previousTime = null;
  render();
}

function changeMap(map) {
  pauseSimulation();
  simulation.setMap(map);
  renderer.setTrack(simulation.track);
  trackCanvas.setAttribute("aria-label", `Circuito ${map.name} con seis coches. Los cinco rayos muestran los sensores del coche seleccionado.`);
  render();
}

function pauseForEditor() {
  pauseSimulation();
  trainingUI?.pause();
}

const mapUI = new MapUI(mapStore, changeMap, pauseForEditor, () => trainingUI?.refreshPlan());

const topologyEditor = new TopologyEditor(topologyStore, state => {
  const changed = simulation.setTopologies(state);
  trainingUI?.refreshPlan();
  render();
  return changed;
}, pauseForEditor);
document.querySelector("#edit-selected-topology").addEventListener("click", () => {
  topologyEditor.open(simulation.cars.find(car => car.id === selectedId).topology.id);
});

function useChampions(bundle) {
  pauseSimulation();
  simulation.applyChampions(bundle);
  render();
  announcement.textContent = "Campeones aplicados. Pulsa Iniciar para conducir con sus pesos fijos.";
  $("lab-race").open = true;
  document.querySelector("#carrera").scrollIntoView({ behavior: "smooth", block: "start" });
}

trainingUI = new TrainingUI(mapStore, topologyStore, modelStore, {
  pauseRace: pauseSimulation,
  use: useChampions,
  test: bundle => {
    const { testMap } = mapStore.getExperiment();
    assertUnseenMap(bundle, testMap);
    validateChampions(bundle);
    // Validar la compatibilidad antes de cambiar el mapa o los pesos de la carrera.
    if (simulation.cars.some(car => !championForType(bundle, car.topology))) {
      throw new Error("Las topologías de la carrera han cambiado. Usa las del entrenamiento o entrena de nuevo.");
    }
    mapStore.select(testMap.id);
    changeMap(testMap);
    mapUI.render();
    useChampions(bundle);
    announcement.textContent = `Prueba reservada en ${testMap.name}. Pulsa Iniciar: sus resultados no se usan para aprender.`;
  },
});

trackCanvas.setAttribute("aria-label", `Circuito ${simulation.track.name} con seis coches. Los cinco rayos muestran los sensores del coche seleccionado.`);
render();
requestAnimationFrame(frame);

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  render();
  if (topologyEditor.dialog.open) topologyEditor.updatePreview();
});

// ---------------------------------------------------------------------------------------------
// The talk: four scenes on top of the same car, track, network and evolution as the laboratory.
// Each sentence goes through say('…', '…') with its English beside it.
const say = (es, en) => getLanguage() === 'en' ? en : es;
const TYPE = createDefaultTopologyState().types.find(type => type.id === 'raw-relu'); // five distances and the speed
const STEP_LIMIT = 8; // simulation steps per frame, so a slow screen never freezes the page
const ORANGE = '#e0703f', VIOLET = '#a995e0';
const DRIVER_COLORS = ['#e0703f', '#5fc4b8', '#a995e0', '#e9b44c', '#7fb0ea', '#e79bbd'];
const builtIn = (id, reversed = false) => new Track({ ...BUILT_IN_MAPS.find(map => map.id === id), reversed });
const sceneBrain = data => networkFromData(data, TYPE);
const PAUSE = () => say('❚❚ Pausa', '❚❚ Pause');
const parameters = brain => brain.layers.flatMap(layer => [...layer.weights.flat(), ...layer.biases]);
function genome(brain) {
  const strip = element('div', 'genome');
  strip.setAttribute('aria-hidden', 'true');
  for (const value of parameters(brain)) {
    const cell = element('i', value < 0 ? 'negative' : '');
    cell.style.opacity = .18 + Math.min(1, Math.abs(value)) * .82;
    strip.append(cell);
  }
  return strip;
}

// Scenes only move while they are on screen.
const scenes = [];
function addScene(id, tick) {
  const scene = { tick, visible: false, left: 0 };
  new IntersectionObserver(entries => { scene.visible = entries.at(-1).isIntersecting; }).observe($(id));
  // Whole simulation steps for the time that has passed at this speed.
  scene.steps = (seconds, speed) => {
    scene.left = Math.min(scene.left + seconds * speed / FIXED_STEP, STEP_LIMIT);
    const count = Math.floor(scene.left);
    scene.left -= count;
    return count;
  };
  scenes.push(scene);
  return scene;
}
let lastSceneTime = null;
function sceneFrame(time) {
  const seconds = lastSceneTime === null ? 0 : Math.min((time - lastSceneTime) / 1000, .1);
  lastSceneTime = time;
  for (const scene of scenes) if (scene.visible) scene.tick(seconds, time);
  requestAnimationFrame(sceneFrame);
}

// Several cars that leave once: each one ends with a lap, a crash, three seconds without advancing, or no time left.
class Heat {
  constructor(track, brains) {
    this.track = track;
    this.elapsed = 0;
    this.runners = brains.map((brain, index) => {
      const start = track.getStart(index), car = new Car(index + 1, '', start, brain, TYPE);
      car.think(track);
      return { car, progress: new CourseProgress(track, start), state: 'ready', since: 0, best: 0 };
    });
  }
  step() {
    this.elapsed += FIXED_STEP;
    for (const runner of this.runners) {
      if (runner.state !== 'ready' && runner.state !== 'going') continue;
      const { car, progress } = runner, before = { x: car.x, y: car.y };
      runner.state = 'going';
      car.think(this.track);
      car.move(FIXED_STEP, this.track);
      if (car.crashed) { runner.state = 'crashed'; continue; }
      progress.update(before, car);
      if (progress.bestDistance >= runner.best + 1) { runner.best = progress.bestDistance; runner.since = this.elapsed; }
      if (progress.finished) { runner.state = 'lap'; runner.time = this.elapsed; }
      else if (this.elapsed - runner.since >= STALL_SECONDS) runner.state = car.distance < 1 ? 'parked' : 'stuck';
      else if (this.elapsed >= EPISODE_SECONDS) runner.state = 'slow';
    }
  }
  get done() { return this.runners.every(runner => !['ready', 'going'].includes(runner.state)); }
}
const RESULTS = {
  ready: () => say('En la salida', 'On the start line'), going: () => say('En marcha', 'Driving'), crashed: () => say('✕ Ha chocado', '✕ Crashed'),
  lap: () => say('✓ Vuelta completa', '✓ Full lap'), parked: () => say('No ha arrancado', 'Never set off'), stuck: () => say('Ha dejado de avanzar', 'Stopped advancing'), slow: () => say('Se le acabó el tiempo', 'Ran out of time'),
};
function driverCard(color, label, name, brain) {
  const chip = element('i', 'driver-chip', label), result = element('span', 'driver-result');
  chip.style.background = color;
  return { node: element('div', 'driver', chip, element('strong', '', name), result, genome(brain)), result };
}
const resultText = runner => RESULTS[runner.state]() + (['crashed', 'stuck', 'slow'].includes(runner.state) ? ` · ${Math.round(runner.progress.fraction * 100)} %` : '');
function showResults(cards, heat) {
  heat.runners.forEach((runner, index) => {
    const text = resultText(runner);
    if (cards[index].result.textContent !== text) cards[index].result.textContent = text;
    cards[index].node.dataset.state = runner.state;
  });
}

// ---------- 1 · Six numbers in, two decisions out ----------
const lookTrack = builtIn('oval');
const lookStage = new PaperStage($('look-canvas'), () => drawLook());
lookStage.setTrack(lookTrack);
const lookCar = new Car(1, ORANGE, lookTrack.getStart(0), sceneBrain(SCENE_CHAMPION.network), TYPE);
lookCar.think(lookTrack);
let lookPlaying = !reducedMotion, lookPlace = null, lookPanel = null, lookShown = null, lookTextTime = 0;
const SENSOR_NAMES = [() => say('Izquierda', 'Left'), () => say('Delante, izq.', 'Front left'), () => say('Delante', 'Ahead'), () => say('Delante, der.', 'Front right'), () => say('Derecha', 'Right')];
const PLACES = [
  { at: 0, side: -.3, name: () => say('Cerca del borde izquierdo', 'Near the left edge') },
  { at: 0, side: .3, name: () => say('Cerca del borde derecho', 'Near the right edge') },
  { at: .2, side: 0, name: () => say('En plena curva', 'In the bend') },
];
const lookButtons = PLACES.map((place, index) => {
  const button = element('button', 'paper-choice');
  button.type = 'button';
  button.addEventListener('click', () => {
    const pose = lookTrack.poseAt(lookTrack.startDistance + lookTrack.length * place.at);
    placeCar(pose, place.side * lookTrack.width, index);
  });
  $('look-places').append(button);
  return button;
});
$('look-places').dataset.i18nIgnore = '';
function placeCar(pose, side, index = null) {
  lookPlaying = false;
  lookPlace = index;
  Object.assign(lookCar, { x: pose.x - Math.sin(pose.angle) * side, y: pose.y + Math.cos(pose.angle) * side, angle: pose.angle, speed: 120, crashed: false });
  lookCar.think(lookTrack);
  lookShown = null;
  renderLook();
}
function svgNode(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}
function buildLookPanel() {
  const rows = [...SENSOR_NAMES, () => say('Velocidad', 'Speed')].map((name, index) => {
    const fill = element('i'), value = element('b');
    return { fill, value, node: element('div', 'reading' + (index === 5 ? ' speed' : ''), element('span', 'reading-chip', index === 5 ? '»' : String(index + 1)), element('span', '', name()), element('span', 'reading-bar', fill), value) };
  });
  const net = svgNode('svg', { viewBox: '0 0 200 226', class: 'mini-net', 'aria-hidden': 'true' });
  const sizes = lookCar.brain.sizes, at = (layer, neuron) => [16 + layer * 84, 113 + (neuron - (sizes[layer] - 1) / 2) * 38];
  lookCar.brain.layers.forEach((layer, l) => layer.weights.forEach((weights, to) => weights.forEach((weight, from) => {
    const [x1, y1] = at(l, from), [x2, y2] = at(l + 1, to);
    net.append(svgNode('line', { x1, y1, x2, y2, class: weight < 0 ? 'negative' : '', 'stroke-width': (.5 + Math.abs(weight) * 2.2).toFixed(2) }));
  })));
  const nodes = sizes.map((size, layer) => Array.from({ length: size }, (_, neuron) => {
    const [cx, cy] = at(layer, neuron), light = svgNode('circle', { cx, cy, r: 12, class: 'light' });
    net.append(svgNode('circle', { cx, cy, r: 12 }), light);
    return light;
  }));
  const wheel = svgNode('svg', { viewBox: '-50 -50 100 100', class: 'wheel', 'aria-hidden': 'true' });
  const turning = svgNode('g', {});
  turning.innerHTML = '<circle r="38" fill="none" stroke="#2b332e" stroke-width="11"/><path d="M-36 0H36M0 0V36" stroke="#2b332e" stroke-width="9"/><circle r="11" fill="#2b332e"/><path d="M-6 -38H6" stroke="#e0703f" stroke-width="12"/>';
  wheel.append(turning);
  const steer = element('strong'), gas = element('span', 'pedal', say('Acelerar', 'Accelerate')), brake = element('span', 'pedal', say('Frenar', 'Brake'));
  lookPanel = { rows, nodes, turning, steer, gas, brake };
  $('look-inside').replaceChildren(
    element('div', 'inside-part', element('h3', '', say('Entran', 'In')), ...rows.map(row => row.node)),
    element('div', 'inside-part inside-net', element('h3', '', say('La red', 'The network')), net),
    element('div', 'inside-part inside-out', element('h3', '', say('Salen', 'Out')), element('div', 'decision', wheel, element('span', '', say('Volante', 'Steering wheel')), steer), element('div', 'decision', element('div', 'pedals', brake, gas), element('span', '', say('Pedales', 'Pedals')))));
}
// While driving, the panel shows the average of the last moments: the network corrects 60 times a second.
function updateLookPanel(seconds, time) {
  const largest = values => Math.max(...values, 1e-9);
  const now = {
    inputs: lookCar.inputs.map(input => Math.min(1, input.raw / input.maximum)),
    layers: lookCar.brain.activations.map((values, layer) => values.map((value, i) => layer === 0 ? lookCar.inputs[i].raw / lookCar.inputs[i].maximum : value / largest(values))),
    turn: Number(lookCar.controls.right) - Number(lookCar.controls.left),
  };
  const blend = lookShown ? 1 - Math.exp(-seconds / .22) : 1, mix = (a, b) => a + (b - a) * blend;
  lookShown = lookShown ? { inputs: now.inputs, layers: now.layers.map((layer, l) => layer.map((value, i) => mix(lookShown.layers[l][i], value))), turn: mix(lookShown.turn, now.turn) } : now;
  // The network receives the speed first; the panel lists it last.
  const order = [1, 2, 3, 4, 5, 0];
  order.forEach((input, row) => { lookPanel.rows[row].fill.style.transform = `scaleX(${lookShown.inputs[input].toFixed(3)})`; });
  lookPanel.nodes.forEach((layer, l) => layer.forEach((node, i) => node.setAttribute('opacity', lookShown.layers[l][l === 0 ? order[i] : i].toFixed(2))));
  lookPanel.turning.setAttribute('transform', `rotate(${(lookShown.turn * 60).toFixed(1)})`);
  if (time - lookTextTime < 120) return;
  lookTextTime = time;
  order.forEach((input, row) => { lookPanel.rows[row].value.textContent = Math.round(lookCar.inputs[input].raw); });
  const turn = lookShown.turn;
  lookPanel.steer.textContent = turn > .3 ? say('Derecha', 'Right') : turn < -.3 ? say('Izquierda', 'Left') : say('Casi recto', 'Nearly straight');
  lookPanel.gas.classList.toggle('pressed', lookCar.controls.accelerate);
  lookPanel.brake.classList.toggle('pressed', lookCar.controls.brake);
}
const drawLook = () => lookStage.draw([{ car: lookCar, color: ORANGE }], lookCar);
function lookSentence() {
  if (lookCar.crashed) return say('Ha tocado el borde y se ha parado. Vuelve a la salida o colócalo en otro sitio.', 'It touched the edge and stopped. Go back to the start or put it somewhere else.');
  if (lookPlaying) return say('En marcha: cambian las seis medidas y, con ellas, el volante. Páralo o colócalo tú.', 'Driving: the six readings change and the wheel follows. Pause it or place it yourself.');
  const [left, , , , right] = lookCar.sensor.distances.map(Math.round), { controls } = lookCar;
  const turn = controls.left ? say('gira a la izquierda', 'turns left') : controls.right ? say('gira a la derecha', 'turns right') : say('sigue recto', 'goes straight on');
  const pedal = controls.brake ? say('frena', 'brakes') : controls.accelerate ? say('acelera', 'accelerates') : say('no pisa ningún pedal', 'presses no pedal');
  return say(`A la izquierda, el borde está a ${left}; a la derecha, a ${right}. La red ${pedal} y ${turn}.`, `The edge is ${left} away on the left and ${right} on the right. The network ${pedal} and ${turn}.`);
}
function renderLook() {
  buildLookPanel();
  lookTextTime = -1000;
  updateLookPanel(0, performance.now());
  $('look-play').textContent = lookCar.crashed ? say('Volver a la salida', 'Back to the start') : lookPlaying ? PAUSE() : say('▶ Conducir', '▶ Drive');
  $('look-play').dataset.i18nIgnore = '';
  lookButtons.forEach((button, index) => { button.textContent = PLACES[index].name(); button.setAttribute('aria-pressed', String(index === lookPlace)); });
  $('look-status').textContent = $('look-live').textContent = lookSentence();
  drawLook();
}
$('look-play').addEventListener('click', () => {
  if (lookCar.crashed) { lookCar.reset(); lookCar.think(lookTrack); lookPlaying = true; }
  else lookPlaying = !lookPlaying;
  lookPlace = null;
  renderLook();
});
$('look-canvas').addEventListener('click', event => {
  const point = lookStage.toTrack(event), pose = lookTrack.poseAt(lookTrack.closestDistance(point));
  const side = (point.y - pose.y) * Math.cos(pose.angle) - (point.x - pose.x) * Math.sin(pose.angle), room = lookTrack.width / 2 - 16;
  if (Math.abs(side) < lookTrack.width) placeCar(pose, Math.max(-room, Math.min(room, side)));
});
const lookScene = addScene('mirar', (seconds, time) => {
  if (!lookPlaying) return;
  for (let i = lookScene.steps(seconds, 1); i > 0; i--) { lookCar.think(lookTrack); lookCar.move(FIXED_STEP, lookTrack); }
  if (lookCar.crashed) { lookPlaying = false; return renderLook(); }
  // Sensors and network for the position that is being drawn.
  lookCar.think(lookTrack);
  updateLookPanel(seconds, time);
  drawLook();
});

// ---------- 2 · Same network, other numbers ----------
const randomTrack = builtIn('oval');
const randomStage = new PaperStage($('random-canvas'), () => drawRandom());
randomStage.setTrack(randomTrack);
let randomSeed = 3, randomBrains = [], randomHeat = null, randomCards = [], randomPlaying = false;
const drawRandom = () => randomStage.draw(randomHeat.runners.map((runner, index) => ({ car: runner.car, color: DRIVER_COLORS[index], label: String(index + 1) })));
function newBrains() {
  randomBrains = DRIVER_COLORS.map((_, index) => new NeuralNetwork(topologySizes(TYPE), createRandom(randomSeed + index * 1009), TYPE.activation));
  randomHeat = new Heat(randomTrack, randomBrains);
}
function randomSentence() {
  const { runners, elapsed, done } = randomHeat, count = state => runners.filter(runner => runner.state === state).length;
  if (!elapsed && !randomPlaying) return say('Seis redes nuevas, sin entrenar. ¿Alguna dará la vuelta?', 'Six new networks, untrained. Will any of them finish a lap?');
  if (!done) return randomPlaying ? say('Misma pista y mismas reglas: la diferencia está en los números.', 'Same track, same rules: the difference is in the numbers.') : say('En pausa.', 'Paused.');
  const laps = count('lap'), crashed = count('crashed'), still = runners.length - laps - crashed;
  const tally = say(`Vueltas completas: ${laps}. Choques: ${crashed}. Sin llegar: ${still}.`, `Full laps: ${laps}. Crashes: ${crashed}. Did not finish: ${still}.`);
  return tally + ' ' + (laps ? say('A veces el azar acierta, pero no conviene contar con ello.', 'Chance sometimes gets it right, but you cannot count on it.') : say('Con números al azar no basta: hay que buscar otros mejores.', 'Random numbers are not enough: better ones have to be found.'));
}
function renderRandom(rebuild = true) {
  if (rebuild) {
    randomCards = randomBrains.map((brain, index) => driverCard(DRIVER_COLORS[index], String(index + 1), say(`Coche ${index + 1}`, `Car ${index + 1}`), brain));
    $('random-cars').replaceChildren(...randomCards.map(card => card.node));
  }
  showResults(randomCards, randomHeat);
  $('random-go').textContent = randomPlaying ? PAUSE() : randomHeat.done ? say('Otras seis redes al azar', 'Six other random networks') : randomHeat.elapsed ? say('▶ Seguir', '▶ Continue') : say('▶ ¡Salida!', '▶ Go!');
  $('random-again').disabled = !randomHeat.elapsed;
  $('random-status').textContent = $('random-live').textContent = randomSentence();
  drawRandom();
}
$('random-go').dataset.i18nIgnore = '';
$('random-go').addEventListener('click', () => {
  if (randomHeat.done) { randomSeed++; newBrains(); return renderRandom(); }
  randomPlaying = !randomPlaying;
  renderRandom(false);
});
$('random-again').addEventListener('click', () => { randomHeat = new Heat(randomTrack, randomBrains); randomPlaying = true; renderRandom(false); });
const randomScene = addScene('azar', seconds => {
  if (!randomPlaying) return;
  for (let i = randomScene.steps(seconds, 1.5); i > 0 && !randomHeat.done; i--) randomHeat.step();
  if (randomHeat.done) { randomPlaying = false; return renderRandom(false); }
  showResults(randomCards, randomHeat);
  drawRandom();
});

// ---------- 3 · Real evolution, one generation after another ----------
// The laboratory's trainer with one car type and a fixed seed. While it evaluates all sixteen runs,
// the track shows the same population on one of them, sped up.
const evolveSetup = { maps: DEFAULT_TRAINING_IDS.map(id => BUILT_IN_MAPS.find(map => map.id === id)), types: [TYPE], settings: { ...DEFAULT_TRAINING_SETTINGS, generations: SCENE_CHAMPION.generation, seed: SCENE_SEED } };
const evolveTrack = builtIn('technical');
const evolveStage = new PaperStage($('evolve-canvas'), () => drawEvolve());
evolveStage.setTrack(evolveTrack);
const TRAIN_SHARE = .55; // of each frame: 9 of 16 ms, so the page stays smooth and a busy computer still advances
const TRAIN_SHARE_STILL = .85; // once the visible cars have stopped there is no movement to keep smooth
// On its own, the first round leaves time to read each step; the following ones only repeat it.
const evolvePause = seconds => trainer.generation === 1 ? seconds : seconds / 2;
let trainer, firstBrain, trainedBrain = null, evolveShow, evolvePhase, evolveRunning, evolveAuto = false, evolveWait = 0, evolveLaps, evolveAny;
const evolveGroup = () => trainer.groups[0];
function newShow() { evolveShow = new PopulationEpisode(evolveTrack, evolveGroup().population, TYPE, 0, 3); }
function resetEvolve() {
  trainer = new GeneticTrainer(evolveSetup);
  evolvePhase = 'evaluate'; evolveRunning = false; evolveAuto = false; evolveLaps = [];
  newShow();
}
function drawEvolve() {
  const chosen = evolvePhase === 'reproduce' || evolvePhase === 'complete', rank = new Map(evolveGroup().ranking.map((candidate, index) => [candidate, index]));
  const cars = evolveShow.runners.map(runner => {
    const place = rank.get(runner.individual) ?? 99;
    return { car: runner.car, color: ORIGIN_COLORS[runner.individual.origin], place, ring: chosen && place < trainer.plan.elite, faded: chosen ? place >= trainer.plan.parents : runner.stopped && evolveRunning };
  });
  // The best ones on top.
  if (chosen) cars.sort((a, b) => b.place - a.place);
  evolveStage.draw(cars);
}
const EVOLVE_STEPS = [
  { phase: 'evaluate', name: () => say('Probar', 'Test'), text: () => say('Las 24 redes corren los mismos 16 recorridos.', 'All 24 networks drive the same 16 runs.') },
  { phase: 'select', name: () => say('Elegir', 'Choose'), text: () => say('Se ordenan, sobre todo, por lo lejos que llegan.', 'They are ranked, above all, by how far they get.') },
  { phase: 'reproduce', name: () => say('Copiar con cambios', 'Copy with changes'), text: () => say('Pasan 2 intactas, 20 copias retocadas y 2 al azar.', '2 stay intact, plus 20 altered copies and 2 random ones.') },
];
const twoDecimals = value => value.toLocaleString(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function evolveSentence() {
  const { completedCases } = trainer, laps = evolveLaps.at(-1);
  if (evolvePhase === 'evaluate') {
    if (evolveRunning) return say('Ves un recorrido a cámara rápida. Los demás se calculan a la vez.', 'You see one run, sped up. The others are worked out at the same time.');
    if (completedCases || evolveShow.elapsed) return say('En pausa.', 'Paused.');
    // A real change that can be seen with two decimals.
    const example = evolveGroup().population.map(candidate => candidate.example).find(change => change && twoDecimals(change.before) !== twoDecimals(change.after));
    return example ? say(`Nueva generación. En una de las copias, un número pasa de ${twoDecimals(example.before)} a ${twoDecimals(example.after)}.`, `New generation. In one of the copies, a number goes from ${twoDecimals(example.before)} to ${twoDecimals(example.after)}.`)
      : say('Generación 1: 24 redes con números al azar. Pruébalas.', 'Generation 1: 24 networks with random numbers. Test them.');
  }
  if (evolvePhase === 'select') return say(`La mejor red completa ${laps} de los 16 recorridos; ${evolveAny} de las 24 completan alguno.`, `The best network completes ${laps} of the 16 runs; ${evolveAny} of the 24 complete at least one.`);
  if (evolvePhase === 'reproduce') return say('Con borde blanco, las 2 que pasan intactas. Las copias saldrán de las 6 mejores; las demás se descartan.', 'With a white outline, the 2 that stay intact. Copies will come from the best 6; the rest are dropped.');
  return say(`Generación ${trainer.generation}: la mejor completa ${laps} de los 16 recorridos. Nadie le ha dicho cuándo girar.`, `Generation ${trainer.generation}: the best completes ${laps} of the 16 runs. Nobody told it when to turn.`);
}
function renderEvolveCounter() {
  $('evolve-generation').textContent = say(`Generación ${trainer.generation} de ${trainer.settings.generations}`, `Generation ${trainer.generation} of ${trainer.settings.generations}`);
  $('evolve-case').textContent = say(`recorrido ${trainer.completedCases} de ${trainer.tracks.length * 2}`, `run ${trainer.completedCases} of ${trainer.tracks.length * 2}`);
}
function renderEvolve() {
  const complete = evolvePhase === 'complete', labels = { evaluate: () => say('1. Probar las 24 redes', '1. Test the 24 networks'), select: () => say('2. Elegir las mejores', '2. Choose the best'), reproduce: () => say('3. Copiar con cambios', '3. Copy with changes'), complete: () => say('Llevarla a una pista nueva ↓', 'Take it to a new track ↓') };
  $('evolve-next').textContent = labels[evolvePhase]();
  $('evolve-next').disabled = evolveRunning || evolveAuto;
  $('evolve-auto').textContent = evolveRunning || evolveAuto ? PAUSE() : say('▶ Repetir hasta la generación 8', '▶ Repeat up to generation 8');
  $('evolve-auto').disabled = complete;
  $('evolve-reset').disabled = trainer.generation === 1 && evolvePhase === 'evaluate' && !evolveShow.elapsed && !evolveRunning;
  $('evolve-steps').replaceChildren(...EVOLVE_STEPS.map((step, index) => {
    const item = element('li', '', element('b', '', String(index + 1)), element('strong', '', step.name()), element('span', '', step.text()));
    if (step.phase === evolvePhase) item.setAttribute('aria-current', 'step');
    return item;
  }));
  $('evolve-bars').replaceChildren(...Array.from({ length: trainer.settings.generations }, (_, index) => {
    const laps = evolveLaps[index], fill = element('i', laps === undefined ? 'empty' : '');
    fill.style.height = `${(laps ?? 0) / 16 * 100}%`;
    return element('div', '', element('b', '', laps === undefined ? '' : String(laps)), element('span', '', fill), element('small', '', String(index + 1)));
  }));
  $('evolve-bars').dataset.i18nIgnore = '';
  $('evolve-bars').setAttribute('aria-label', evolveLaps.length ? evolveLaps.map((laps, index) => say(`Generación ${index + 1}: ${laps}`, `Generation ${index + 1}: ${laps}`)).join('. ') : say('Todavía sin resultados', 'No results yet'));
  $('evolve-legend').replaceChildren(...[['random', say('Al azar', 'Random')], ['elite', say('Pasa intacta', 'Kept intact')], ['mutation', say('Copia con cambios', 'Altered copy')]].map(([origin, text]) => {
    const dot = element('i', 'origin-dot');
    dot.style.background = ORIGIN_COLORS[origin];
    return element('span', '', dot, text);
  }));
  renderEvolveCounter();
  $('evolve-status').textContent = evolveSentence();
  // On its own it announces results, not every phase.
  if (!evolveAuto || evolvePhase === 'select' || complete) $('evolve-live').textContent = evolveSentence();
  drawEvolve();
}
function evolveStep() {
  if (evolvePhase === 'evaluate') evolveRunning = true;
  else if (evolvePhase === 'select') {
    trainer.select();
    evolvePhase = trainer.phase;
    if (evolvePhase === 'complete') { evolveAuto = false; trainedBrain = sceneBrain(evolveGroup().champion.network); resetTest(); }
  } else if (evolvePhase === 'reproduce') {
    trainer.reproduce();
    evolvePhase = 'evaluate';
    newShow();
  }
  evolveWait = evolvePause(1);
  renderEvolve();
}
for (const id of ['evolve-next', 'evolve-auto']) $(id).dataset.i18nIgnore = '';
$('evolve-next').addEventListener('click', () => {
  if (evolvePhase === 'complete') { $('prueba').scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' }); return $('test-go').focus({ preventScroll: true }); }
  evolveStep();
});
$('evolve-auto').addEventListener('click', () => {
  if (evolveRunning || evolveAuto) { evolveRunning = evolveAuto = false; return renderEvolve(); }
  evolveAuto = true;
  evolveStep();
});
$('evolve-reset').addEventListener('click', () => { resetEvolve(); renderEvolve(); $('evolve-next').focus(); });
const evolveScene = addScene('evolucion', seconds => {
  if (evolveRunning) {
    const until = performance.now() + Math.max(9, Math.min(40, seconds * 1000 * (evolveShow.done ? TRAIN_SHARE_STILL : TRAIN_SHARE))), before = trainer.completedCases;
    while (trainer.phase === 'evaluate' && performance.now() < until) trainer.tick();
    for (let i = evolveScene.steps(seconds, evolveAuto ? 6 : 4); i > 0 && !evolveShow.done; i--) evolveShow.step();
    if (trainer.completedCases !== before) renderEvolveCounter();
    if (trainer.phase === 'evaluate' || !evolveShow.done) return drawEvolve();
    evolveRunning = false;
    evolvePhase = 'select';
    evolveWait = evolvePause(1.4);
    evolveLaps.push(evolveGroup().ranking[0].fitness.completed);
    evolveAny = evolveGroup().population.filter(candidate => candidate.fitness.completed).length;
    return renderEvolve();
  }
  if (evolveAuto && (evolveWait -= seconds) <= 0) evolveStep();
});

// ---------- 4 · A track it has never seen ----------
const TEST_TRACKS = [
  { id: 'reserve', name: () => say('Circuito sorpresa', 'Surprise circuit') },
  { id: 'triangle', name: () => say('Tres curvas', 'Three bends') },
  { id: 'triangle', reversed: true, name: () => say('Tres curvas, al revés', 'Three bends, backwards') },
];
const testStage = new PaperStage($('test-canvas'), () => drawTest());
let testTrack = 0, testHeat = null, testCards = [], testPlaying = false;
const testCars = [{ color: ORANGE, label: 'C' }, { color: VIOLET, label: '1' }];
const drawTest = () => testStage.draw(testHeat.runners.map((runner, index) => ({ car: runner.car, ...testCars[index] })).reverse());
function resetTest() {
  const { id, reversed } = TEST_TRACKS[testTrack], track = builtIn(id, reversed);
  testPlaying = false;
  testStage.setTrack(track);
  testHeat = new Heat(track, [trainedBrain ?? sceneBrain(SCENE_CHAMPION.network), firstBrain]);
  renderTest();
}
function testSentence() {
  const [champion, first] = testHeat.runners;
  if (!testHeat.elapsed && !testPlaying) return say('¿Le servirá lo aprendido en otras pistas?', 'Will what it learned on other tracks help here?');
  if (!testHeat.done) return testPlaying ? say('Aquí ya no aprende: sus números están fijos.', 'It is no longer learning: its numbers are fixed.') : say('En pausa.', 'Paused.');
  if (champion.state !== 'lap') return say('Tampoco el campeón puede con todo: esta curva le supera. Acertar en una pista no garantiza la siguiente.', 'Even the champion cannot do everything: this bend beats it. Success on one track does not guarantee the next.');
  return first.state === 'lap' ? say('Los dos dan la vuelta en esta pista. Prueba otra.', 'Both finish a lap here. Try another track.')
    : say('El campeón da la vuelta a una pista que no conocía. Lo aprendido le ha servido aquí.', 'The champion laps a track it had never seen. What it learned was useful here.');
}
function renderTest() {
  const brains = testHeat.runners.map(runner => runner.car.brain);
  testCards = [
    driverCard(ORANGE, 'C', say(`Campeón, generación ${SCENE_CHAMPION.generation}`, `Champion, generation ${SCENE_CHAMPION.generation}`), brains[0]),
    driverCard(VIOLET, '1', say('La mejor de la generación 1', 'The best of generation 1'), brains[1]),
  ];
  $('test-cars').replaceChildren(...testCards.map(card => card.node));
  showResults(testCards, testHeat);
  $('test-go').textContent = testPlaying ? PAUSE() : testHeat.done ? say('Repetir', 'Repeat') : testHeat.elapsed ? say('▶ Seguir', '▶ Continue') : say('▶ ¡Salida!', '▶ Go!');
  testButtons.forEach((button, index) => { button.textContent = TEST_TRACKS[index].name(); button.setAttribute('aria-pressed', String(index === testTrack)); });
  $('test-status').textContent = $('test-live').textContent = testSentence();
  $('test-origin').textContent = trainedBrain ? say('El campeón es el que acabas de entrenar en la escena anterior.', 'The champion is the one you have just trained in the previous scene.')
    : say('Este campeón ya venía entrenado con el mismo programa: es el que sale en la escena anterior al llegar a la generación 8.', 'This champion comes already trained with the same program: it is the one the previous scene finds at generation 8.');
  drawTest();
}
const testButtons = TEST_TRACKS.map((_, index) => {
  const button = element('button', 'paper-choice');
  button.type = 'button';
  button.addEventListener('click', () => { testTrack = index; resetTest(); });
  $('test-tracks').append(button);
  return button;
});
$('test-tracks').dataset.i18nIgnore = $('test-go').dataset.i18nIgnore = '';
$('test-go').addEventListener('click', () => {
  if (testHeat.done) resetTest();
  testPlaying = !testPlaying;
  renderTest();
});
const testScene = addScene('prueba', seconds => {
  if (!testPlaying) return;
  for (let i = testScene.steps(seconds, 1.4); i > 0 && !testHeat.done; i--) testHeat.step();
  if (testHeat.done) { testPlaying = false; return renderTest(); }
  showResults(testCards, testHeat);
  drawTest();
});

// ---------- The laboratory, folded ----------
// A canvas inside a closed fold has no width: draw it again when the fold opens.
$('lab-race').addEventListener('toggle', () => { if ($('lab-race').open) render(); else pauseSimulation(); });
$('lab-training').addEventListener('toggle', () => { if ($('lab-training').open) trainingUI.renderGraphics(); });
function openTarget() {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1))), fold = target?.closest('details');
  if (fold && !fold.open) { fold.open = true; target.scrollIntoView(); }
}
window.addEventListener('hashchange', openTarget);

function renderScenes() { renderLook(); renderRandom(); renderEvolve(); renderTest(); }
document.addEventListener('languagechange', renderScenes);
newBrains();
resetEvolve();
// The best network of generation 1 is the fourteenth of the first population (checked in the tests).
firstBrain = evolveGroup().population[13].brain;
resetTest();
renderScenes();
openTarget();
requestAnimationFrame(sceneFrame);
