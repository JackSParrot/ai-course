import { Track } from "./track.js";
import { mapGeometryKey } from "./maps.js";
import { validateTopology, topologyKey } from "./topology.js";
import { networkFromData } from "./genetics.js";
import { validateTrainingSettings } from "./training-engine.js";
import { aggregateResults, scoreEpisode, EPISODE_SECONDS } from "./training-score.js";

export const TRAINING_STORAGE_KEY = "neural-racing.champions.v1";

export function validateChampions(bundle) {
  if (!bundle || bundle.version !== 1 || !Array.isArray(bundle.maps) || bundle.maps.length < 3 || bundle.maps.length > 4
    || !Array.isArray(bundle.champions) || !bundle.champions.length || bundle.champions.length > 6) throw new Error("El archivo de campeones no es válido.");
  validateTrainingSettings(bundle.settings);
  bundle.maps.forEach(map => new Track(map));
  if (new Set(bundle.maps.map(mapGeometryKey)).size !== bundle.maps.length) throw new Error("Los mapas del entrenamiento se repiten.");
  const ids = new Set();
  for (const champion of bundle.champions) {
    validateTopology(champion.type);
    if (ids.has(champion.type.id)) throw new Error("Hay campeones repetidos para el mismo tipo.");
    ids.add(champion.type.id);
    networkFromData(champion.network, champion.type);
    const bidirectional = Array.isArray(champion.results) && champion.results.some(result => result.direction !== undefined);
    if (typeof champion.id !== "string" || !champion.id || champion.id.length > 64
      || !Number.isInteger(champion.generation) || champion.generation < 1 || champion.generation > bundle.settings.generations
      || !Number.isFinite(champion.fitness?.score) || !Array.isArray(champion.results) || champion.results.length !== bundle.maps.length * (bidirectional ? 4 : 2)) throw new Error("Los resultados del campeón están incompletos.");
    const attempts = new Set();
    for (const result of champion.results) {
      const key = `${result.mapId}:${result.direction ?? 0}:${result.start}`;
      const map = bundle.maps.find(map => map.id === result.mapId);
      if (bidirectional && (![0, 1].includes(result.direction) || typeof result.reversed !== "boolean"
        || result.reversed !== (result.direction === 1 ? !map?.reversed : map?.reversed))) throw new Error("El sentido de un intento guardado no es válido.");
      if (!bundle.maps.some(map => map.id === result.mapId && map.name === result.mapName) || ![1, 2].includes(result.start) || attempts.has(key)
        || !Number.isFinite(result.progress) || result.progress < 0 || result.progress > 1
        || !Number.isInteger(result.checkpoints) || result.checkpoints < 0 || result.checkpoints > 32
        || [result.finished, result.crashed, result.stalled].some(flag => typeof flag !== "boolean")
        || Number(result.finished) + Number(result.crashed) + Number(result.stalled) > 1
        || result.finished !== (result.checkpoints === 32) || (result.finished && result.progress !== 1)
        || !Number.isFinite(result.elapsed) || result.elapsed <= 0 || result.elapsed > EPISODE_SECONDS + 1 / 60 + 0.000001) throw new Error("Los intentos guardados no son válidos.");
      const calculated = scoreEpisode(result);
      if (Object.keys(calculated).some(name => !Number.isFinite(result.score?.[name]) || Math.abs(calculated[name] - result.score[name]) > 0.000001)) throw new Error("La puntuación guardada no coincide con sus resultados.");
      attempts.add(key);
    }
    const fitness = aggregateResults(champion.results);
    if (Object.keys(fitness).some(name => !Number.isFinite(champion.fitness[name]) || Math.abs(fitness[name] - champion.fitness[name]) > 0.000001)) throw new Error("El resumen del campeón no coincide con sus intentos.");
  }
}

export function championForType(bundle, type) {
  return bundle.champions.find(champion => champion.type.id === type.id && topologyKey(champion.type) === topologyKey(type));
}

export function assertUnseenMap(bundle, map) {
  if (!map) throw new Error("Reserva un mapa de prueba en la biblioteca.");
  if (bundle.maps.some(trainingMap => mapGeometryKey(trainingMap) === mapGeometryKey(map))) throw new Error("Este trazado ya se usó para entrenar estos campeones. Reserva otro mapa para una prueba nueva.");
}

export class TrainedModelStore {
  constructor(storage) {
    this.storage = storage;
    this.saved = null;
    this.warning = "";
    this.readOnly = false;
    try {
      const text = storage?.getItem(TRAINING_STORAGE_KEY);
      if (text) {
        const bundle = JSON.parse(text);
        validateChampions(bundle);
        this.saved = bundle;
      }
    } catch {
      this.readOnly = true;
      this.warning = "No se pudieron leer los campeones guardados. Se mantienen los datos originales.";
    }
  }

  save(bundle) {
    validateChampions(bundle);
    if (!this.storage || this.readOnly) throw new Error("No se pueden guardar campeones en este navegador.");
    const next = structuredClone(bundle);
    next.savedAt = new Date().toISOString();
    try { this.storage.setItem(TRAINING_STORAGE_KEY, JSON.stringify(next)); }
    catch { throw new Error("No hay espacio o permiso para guardar los campeones."); }
    this.saved = next;
  }
}

// A champion ready for the first and fourth scenes, so the talk can start with a car that drives.
// It is what the third scene finds with its fixed seed in generation 8, rounded to 4 decimals.
export const SCENE_SEED = 2060;
export const SCENE_CHAMPION = { generation: 8, network: { sizes: [6, 6, 4], activation: 'relu',
  layers: [
    { weights: [[-0.9593, -0.7454, 0.0009, 0.262, 0.9127, -0.8143], [0.4521, 0.9419, -0.8332, -0.4869, -0.9034, -0.5268], [-0.8804, 0.5338, -0.5702, 0.195, 0.6322, 0.861], [0.0706, 0.0691, 0.5181, -0.9974, -0.0786, 0.0805], [-0.835, 0.0179, 0.5317, 0.7348, -0.3925, 0.9903], [0.3264, -0.7711, -0.5108, -0.8446, -0.808, -0.0367]],
      biases: [0.319, 0.3327, 0.1924, 0.0831, -0.003, -0.7169] },
    { weights: [[-0.7788, 0.1947, -0.9347, 0.7461, 0.272, -0.4732], [-0.2314, 0.7482, 0.67, 0.1652, -0.0456, -1.0279], [-0.0881, -1.0118, -0.1355, -0.297, 0.4865, 0.0669], [0.1152, 0.6073, -0.8377, -0.6854, -0.4827, -0.4365]],
      biases: [0.9956, 0.7258, -0.1328, -0.3673] },
  ] } };
