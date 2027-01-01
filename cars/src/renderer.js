import { getLanguage, translateText } from '../../i18n/i18n.js';
import { drawTrack, polygonPath } from "./track-drawing.js";
import { CAR_LENGTH, CAR_WIDTH } from "./car.js";
import { clamp, distance } from "./geometry.js";
import { INPUT_OPTIONS, OUTPUT_OPTIONS } from "./topology.js";
import { WORLD_WIDTH, WORLD_HEIGHT } from "./track.js";

function circle(context, x, y, radius, color) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

// Mantiene la imagen nítida en pantallas de alta densidad.
export function prepareCanvas(canvas, width, height) {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const actualWidth = Math.round(canvas.clientWidth * pixelRatio);
  const actualHeight = Math.round(actualWidth * height / width);
  if (canvas.width !== actualWidth || canvas.height !== actualHeight) {
    canvas.width = actualWidth;
    canvas.height = actualHeight;
  }
  const context = canvas.getContext("2d");
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  return context;
}

export class Renderer {
  constructor(trackCanvas, networkCanvas, track) {
    this.trackCanvas = trackCanvas;
    this.networkCanvas = networkCanvas;
    // El fondo solo cambia al cargar otro mapa, no en cada fotograma.
    this.background = document.createElement("canvas");
    this.background.width = WORLD_WIDTH;
    this.background.height = WORLD_HEIGHT;
    this.setTrack(track);
  }

  setTrack(track) {
    this.worldWidth = track.worldWidth;
    this.worldHeight = track.worldHeight;
    this.background.width = track.worldWidth;
    this.background.height = track.worldHeight;
    drawTrack(this.background.getContext("2d"), track);
  }

  drawWorld(cars, selectedId, showSensors) {
    const context = prepareCanvas(this.trackCanvas, this.worldWidth, this.worldHeight);
    context.drawImage(this.background, 0, 0);
    const selected = cars.find(car => car.id === selectedId);
    if (showSensors) this.drawSensors(context, selected);
    for (const car of cars) if (car.id !== selectedId) this.drawCar(context, car, false);
    this.drawCar(context, selected, true);
  }

  drawSensors(context, car) {
    context.save();
    context.font = "bold 11px Consolas, monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";

    for (const ray of car.sensor.rays) {
      const end = ray.hit || ray.end;
      context.strokeStyle = "#cfeea52c";
      context.lineWidth = 1;
      context.setLineDash([4, 5]);
      context.beginPath();
      context.moveTo(end.x, end.y);
      context.lineTo(ray.end.x, ray.end.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = "#d2ed93bd";
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(ray.start.x, ray.start.y);
      context.lineTo(end.x, end.y);
      context.stroke();
      circle(context, end.x, end.y, 3, "#e2f1b4");
      // Las etiquetas siguen siendo visibles aunque el alcance total
      // del rayo salga de la pantalla o el coche se acerque mucho al borde.
      const labelDistance = Math.max(64, distance(ray.start, end) + 18);
      const fullLength = distance(ray.start, ray.end);
      const labelX = clamp(ray.start.x + (ray.end.x - ray.start.x) * labelDistance / fullLength, 22, this.worldWidth - 22);
      const labelY = clamp(ray.start.y + (ray.end.y - ray.start.y) * labelDistance / fullLength, 65, this.worldHeight - 65);
      circle(context, labelX, labelY, 10, "#122b28df");
      context.fillStyle = "#c0d996";
      context.fillText(String(ray.hour), labelX, labelY);
    }
    context.restore();
  }

  drawCar(context, car, selected) {
    context.save();
    context.translate(car.x, car.y);
    if (selected) {
      context.beginPath();
      context.arc(0, 0, 27, 0, Math.PI * 2);
      context.strokeStyle = car.color + "8c";
      context.lineWidth = 1.1;
      context.setLineDash([3, 4]);
      context.stroke();
      context.setLineDash([]);
    }
    context.rotate(car.angle);
    context.globalAlpha = car.crashed ? 0.5 : 1;
    context.fillStyle = "#071d1d";
    context.fillRect(-11, -CAR_WIDTH / 2 - 3, 9, 5);
    context.fillRect(-11, CAR_WIDTH / 2 - 2, 9, 5);
    context.fillRect(7, -CAR_WIDTH / 2 - 3, 7, 5);
    context.fillRect(7, CAR_WIDTH / 2 - 2, 7, 5);
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
    context.fill();
    context.fillStyle = "#1a393b";
    context.beginPath();
    context.roundRect(-7, -6, 15, 12, 3);
    context.fill();
    context.fillStyle = "#96b8b899";
    context.fillRect(4, -5, 3, 10);
    context.fillStyle = "#fff2c9";
    context.fillRect(14, -6, 2, 3);
    context.fillRect(14, 3, 2, 3);
    context.fillStyle = "#3b2223";
    context.fillRect(-16, -6, 2, 3);
    context.fillRect(-16, 3, 2, 3);
    context.restore();

    context.save();
    context.font = "10px Consolas, monospace";
    context.textAlign = "center";
    context.fillStyle = selected ? car.color : car.color + "b3";
    context.fillText(car.crashed ? "×" : String(car.id).padStart(2, "0"), car.x, car.y - 34);
    context.restore();
  }

  drawNetwork(brain, topology) {
    drawNetwork(this.networkCanvas, brain, topology);
  }
}

// Lo comparten el inspector en vivo y la vista previa del editor.
export function drawNetwork(canvas, brain, topology) {
    const width = Math.max(340, brain.sizes.length * 85);
    const height = Math.max(210, Math.max(...brain.sizes) * 26 + 45);
    canvas.style.aspectRatio = `${width} / ${height}`;
    canvas.style.minWidth = brain.sizes.length > 4 ? `${width}px` : "0";
    canvas.setAttribute("aria-label", `Red ${brain.sizes.join(" → ")}. Activación ${brain.activation === "relu" ? "ReLU" : "sigmoide"}.`);
    const context = prepareCanvas(canvas, width, height);
    const dark = getComputedStyle(canvas).getPropertyValue("--plot-paper").trim() !== "";
    context.clearRect(0, 0, width, height);
    const positions = brain.sizes.map((size, layer) => {
      return Array.from({ length: size }, (_, neuron) => ({
        x: 46 + layer * (width - 92) / (brain.sizes.length - 1),
        y: height / 2 + 10 + (neuron - (size - 1) / 2) * 26,
      }));
    });

    brain.layers.forEach((layer, layerIndex) => {
      layer.weights.forEach((weights, neuron) => {
        weights.forEach((weight, input) => {
          const start = positions[layerIndex][input];
          const end = positions[layerIndex + 1][neuron];
          context.strokeStyle = weight >= 0 ? (dark ? "#b4c8a0" : "#718c5e") : (dark ? "#ddb197" : "#c78f70");
          context.globalAlpha = clamp((dark ? 0.25 : 0.12) + Math.abs(weight) * 0.32, 0, 1);
          context.lineWidth = 0.5 + Math.abs(weight) * 0.8;
          context.setLineDash(weight < 0 ? [3, 3] : []);
          context.beginPath();
          context.moveTo(start.x, start.y);
          context.lineTo(end.x, end.y);
          context.stroke();
        });
      });
    });
    context.globalAlpha = 1;
    context.setLineDash([]);

    positions.forEach((neurons, layerIndex) => {
      context.fillStyle = dark ? "#bec9bf" : "#839079";
      context.font = "10px Consolas, monospace";
      context.textAlign = "center";
      const english = getLanguage() === "en";
      const title = layerIndex === 0 ? (english ? "I" : "E") : layerIndex === brain.sizes.length - 1 ? (english ? "O" : "S") : `${english ? "H" : "C"}${layerIndex}`;
      context.fillText(`${title} · ${neurons.length}`, neurons[0].x, 15);
      neurons.forEach((position, neuronIndex) => {
        const value = brain.activations[layerIndex][neuronIndex];
        // Solo el color se limita. Los valores de ReLU y las entradas absolutas
        // conservan su valor real, que también aparece en las tablas del inspector.
        const intensity = clamp(value, 0, 1);
        circle(context, position.x, position.y, 10, dark ? "#303c3b" : "#fdfdf9");
        circle(context, position.x, position.y, 10, `rgba(${dark ? "76, 105, 61" : "112, 143, 83"}, ${0.08 + intensity * 0.8})`);
        context.strokeStyle = value > 0.5 ? "#829b6b" : "#bfc9b2";
        context.lineWidth = 1;
        context.stroke();
        context.fillStyle = dark ? "#f0f3eb" : value > 0.65 ? "#fff" : "#4b623b";
        context.font = "8px Consolas, monospace";
        context.textAlign = "center";
        context.textBaseline = "middle";
        const label = value < 10 ? value.toFixed(1) : value < 1000 ? String(Math.round(value)) : value.toExponential(0);
        context.fillText(label, position.x, position.y + 0.5);
        context.fillStyle = dark ? "#bec9bf" : "#839079";
        context.font = "9px Consolas, monospace";
        if (layerIndex === 0) context.fillText(translateText(INPUT_OPTIONS.find(input => input.id === topology.inputs[neuronIndex].id).short), 16, position.y);
        if (layerIndex === brain.sizes.length - 1) context.fillText(OUTPUT_OPTIONS.find(output => output.id === topology.outputs[neuronIndex]).short, width - 16, position.y);
      });
    });
}

// The talk's scenes draw the same track as a paper cut-out on the desk. The canvas is transparent:
// the desk underneath comes from the page's styles, so it follows the light and dark themes.
export class PaperStage {
  constructor(canvas, onResize) {
    this.canvas = canvas;
    this.track = null;
    this.base = null;
    new ResizeObserver(() => onResize()).observe(canvas);
  }

  setTrack(track) {
    this.track = track;
    this.base = null;
  }

  prepare() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(this.canvas.clientWidth * ratio), height = Math.round(this.canvas.clientHeight * ratio);
    if (!width || !height || !this.track) return null;
    if (!this.base || this.base.width !== width || this.base.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      const xs = this.track.outer.map(point => point.x), ys = this.track.outer.map(point => point.y), margin = 44;
      const left = Math.min(...xs) - margin, top = Math.min(...ys) - margin;
      const wide = Math.max(...xs) + margin - left, high = Math.max(...ys) + margin - top;
      this.scale = Math.min(width / wide, height / high);
      this.offset = { x: (width - wide * this.scale) / 2 - left * this.scale, y: (height - high * this.scale) / 2 - top * this.scale };
      this.ratio = ratio;
      this.base = document.createElement('canvas');
      this.base.width = width;
      this.base.height = height;
      this.paintTrack(this.place(this.base.getContext('2d')));
    }
    const context = this.canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.drawImage(this.base, 0, 0);
    return this.place(context);
  }

  place(context) {
    context.setTransform(this.scale, 0, 0, this.scale, this.offset.x, this.offset.y);
    return context;
  }

  // Page coordinates to track coordinates, to put the car where the person clicks.
  toTrack(event) {
    const box = this.canvas.getBoundingClientRect();
    return { x: ((event.clientX - box.left) * this.ratio - this.offset.x) / this.scale,
      y: ((event.clientY - box.top) * this.ratio - this.offset.y) / this.scale };
  }

  paintTrack(context) {
    const { outer, inner, center, start, width } = this.track;
    context.save();
    context.lineJoin = 'round';
    context.shadowColor = 'rgba(40, 32, 18, .45)';
    context.shadowBlur = 12 * this.ratio;
    context.shadowOffsetY = 5 * this.ratio;
    context.beginPath();
    for (const side of [outer, inner]) {
      side.forEach((point, index) => index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y));
      context.closePath();
    }
    context.fillStyle = '#5a605b';
    context.fill('evenodd');
    context.shadowColor = 'transparent';
    context.strokeStyle = '#fffdf6';
    context.lineWidth = 9;
    context.stroke();
    polygonPath(context, center);
    context.strokeStyle = 'rgba(255, 253, 246, .4)';
    context.lineWidth = 3;
    context.setLineDash([16, 20]);
    context.stroke();
    context.setLineDash([]);
    context.translate(start.x, start.y);
    context.rotate(start.angle);
    const cell = (width - 10) / 8;
    for (let row = 0; row < 8; row++) for (let column = 0; column < 2; column++) {
      context.fillStyle = (row + column) % 2 ? '#2b332e' : '#fffdf6';
      context.fillRect((column - 1) * cell, -width / 2 + 5 + row * cell, cell, cell);
    }
    context.restore();
  }

  // cars: { car, color, label, ring, faded }. rays: the car whose sensors are shown.
  draw(cars, rays) {
    const context = this.prepare();
    if (!context) return;
    // Cars never shrink below a size that can be followed from the back of a room.
    const zoom = clamp(30 * this.ratio / (CAR_LENGTH * this.scale), 1, 1.6), pixel = this.ratio / this.scale;
    if (rays) this.drawRays(context, rays, pixel);
    for (const item of cars) this.drawToy(context, item, zoom, pixel);
  }

  drawRays(context, car, pixel) {
    context.font = `600 ${13 * pixel}px 'Segoe UI', sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    car.sensor.rays.forEach((ray, index) => {
      const end = ray.hit || ray.end, length = distance(ray.start, end);
      context.strokeStyle = '#ffd97a';
      context.lineWidth = 2.5 * pixel;
      context.beginPath();
      context.moveTo(ray.start.x, ray.start.y);
      context.lineTo(end.x, end.y);
      context.stroke();
      circle(context, end.x, end.y, 4 * pixel, '#ffd97a');
      // The numbers match the bars beside the track.
      const at = (length + 15 * pixel) / (length || 1);
      const x = ray.start.x + (end.x - ray.start.x) * at, y = ray.start.y + (end.y - ray.start.y) * at;
      circle(context, x, y, 10 * pixel, '#fff3c9');
      context.fillStyle = '#2b332e';
      context.fillText(String(index + 1), x, y + pixel);
    });
  }

  drawToy(context, { car, color, label, ring, faded }, zoom, pixel) {
    context.save();
    context.translate(car.x, car.y);
    context.scale(zoom, zoom);
    context.globalAlpha = faded ? .3 : 1;
    context.save();
    context.rotate(car.angle);
    context.fillStyle = '#2b332e';
    for (const x of [-12, 5]) for (const y of [-CAR_WIDTH / 2 - 3, CAR_WIDTH / 2 - 2]) context.fillRect(x, y, 9, 5);
    context.beginPath();
    context.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
    context.fillStyle = color;
    context.fill();
    context.strokeStyle = ring ? '#fffdf6' : 'rgba(43, 51, 46, .55)';
    context.lineWidth = ring ? 4 : 1.2;
    context.stroke();
    context.fillStyle = '#fffdf6';
    context.beginPath();
    context.roundRect(-6, -6, 14, 12, 4);
    context.fill();
    context.fillStyle = '#2b332e';
    context.fillRect(3, -5, 4, 10);
    context.restore();
    if (car.crashed) {
      context.strokeStyle = '#a83c2b';
      context.lineWidth = 5;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(-10, -10); context.lineTo(10, 10); context.moveTo(10, -10); context.lineTo(-10, 10);
      context.stroke();
    }
    context.restore();
    if (label) {
      const y = car.y - 24 * zoom;
      context.font = `600 ${13 * pixel}px 'Segoe UI', sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      circle(context, car.x, y, 10 * pixel, '#fffdf6');
      context.fillStyle = '#2b332e';
      context.fillText(label, car.x, y + pixel);
    }
  }
}
