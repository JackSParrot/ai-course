// Bilingual teaching corpus built from templates: no downloads and no copyrighted text.
// Short, regular sentences let a tiny model learn visible patterns in seconds.
export function random(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const pick = (rng, list) => list[Math.floor(rng() * list.length)];
const capital = text => text[0].toUpperCase() + text.slice(1);

const ES = {
  colors: ['rojo', 'azul', 'verde', 'amarillo', 'blanco', 'negro'],
  umbrella: ['está en la entrada', 'cuesta veinte euros', 'no cabe en el bolso', 'se queda en casa', 'es un regalo', 'combina con el abrigo {color2}'],
  events: ['la reunión', 'la cena', 'la cita', 'el examen'],
  days: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'],
  hours: ['nueve', 'diez', 'doce', 'cinco', 'ocho'],
  customer: ['compra', 'pide', 'paga', 'devuelve', 'recoge', 'busca'],
  item: ['una barra de pan', 'la factura', 'un café con leche', 'un billete de tren', 'el recibo', 'dos entradas'],
  dishes: ['la tortilla', 'la sopa', 'el arroz', 'la tarta'],
  recipe: ['lleva dos huevos', 'necesita media hora', 'está muy caliente', 'es para cuatro personas', 'no lleva azúcar', 'sale mejor con aceite'],
  characters: ['la abuela', 'el cartero', 'la profesora', 'el vecino', 'la jefa', 'el médico'],
  social: ['saluda', 'ayuda', 'espera', 'busca', 'encuentra'],
  places: ['mercado', 'colegio', 'hospital', 'hotel', 'taller'],
  tasks: ['cocinar', 'conducir', 'nadar', 'hablar inglés', 'hacer pan'],
  counts: ['diez', 'veinte', 'treinta', 'cien'],
  react: ['coge el paraguas', 'llega tarde', 'se queda en casa'],
};
const EN = {
  colors: ['red', 'blue', 'green', 'yellow', 'white', 'black'],
  umbrella: ['is by the front door', 'costs twenty euros', 'does not fit in the bag', 'stays at home', 'is a present', 'goes with the {color2} coat'],
  events: ['the meeting', 'the dinner', 'the appointment', 'the exam'],
  days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  hours: ['nine', 'ten', 'twelve', 'five', 'eight'],
  customer: ['buys', 'orders', 'pays for', 'returns', 'collects', 'looks for'],
  item: ['a loaf of bread', 'the invoice', 'a white coffee', 'a train ticket', 'the receipt', 'two tickets'],
  dishes: ['the omelette', 'the soup', 'the rice', 'the cake'],
  recipe: ['needs two eggs', 'takes half an hour', 'is very hot', 'serves four people', 'has no sugar', 'is better with oil'],
  characters: ['the grandmother', 'the postman', 'the teacher', 'the neighbour', 'the boss', 'the doctor'],
  social: ['greets', 'helps', 'meets', 'looks for', 'finds'],
  places: ['market', 'school', 'hospital', 'hotel', 'workshop'],
  tasks: ['cook', 'drive', 'swim', 'speak English', 'bake bread'],
  counts: ['ten', 'twenty', 'thirty', 'a hundred'],
  react: ['takes an umbrella', 'arrives late', 'stays at home'],
};

function sentence(language, rng) {
  const w = language === 'es' ? ES : EN, kind = Math.floor(rng() * 8);
  const price = 1 + Math.floor(rng() ** 2 * 900);
  const color = pick(rng, w.colors), other = pick(rng, w.colors.filter(c => c !== color));
  if (language === 'es') switch (kind) {
    case 0: return `El paraguas ${color} ${pick(rng, w.umbrella).replace('{color2}', other)}.`;
    case 1: return `${capital(pick(rng, w.events))} es el ${pick(rng, w.days)} a las ${pick(rng, w.hours)}.`;
    case 2: return `El cliente ${pick(rng, w.customer)} ${pick(rng, w.item)}.`;
    case 3: return `${capital(pick(rng, w.dishes))} ${pick(rng, w.recipe)}.`;
    case 4: { const a = pick(rng, w.characters), b = pick(rng, w.characters.filter(c => c !== a)); return `${capital(a)} ${pick(rng, w.social)} ${b.startsWith('el ') ? 'al ' + b.slice(3) : 'a ' + b} en el ${pick(rng, w.places)}.`; }
    case 5: return `Ana aprende a ${pick(rng, w.tasks)} en ${pick(rng, w.counts)} días.`;
    case 6: return `El pedido cuesta ${price} euros.`;
    default: return `Si llueve por la tarde, ${pick(rng, w.characters)} ${pick(rng, w.react)}.`;
  }
  switch (kind) {
    case 0: return `The ${color} umbrella ${pick(rng, w.umbrella).replace('{color2}', other)}.`;
    case 1: return `${capital(pick(rng, w.events))} is on ${pick(rng, w.days)} at ${pick(rng, w.hours)}.`;
    case 2: return `The customer ${pick(rng, w.customer)} ${pick(rng, w.item)}.`;
    case 3: return `${capital(pick(rng, w.dishes))} ${pick(rng, w.recipe)}.`;
    case 4: { const a = pick(rng, w.characters), b = pick(rng, w.characters.filter(c => c !== a)); return `${capital(a)} ${pick(rng, w.social)} ${b} in the ${pick(rng, w.places)}.`; }
    case 5: return `Ana learns to ${pick(rng, w.tasks)} in ${pick(rng, w.counts)} days.`;
    case 6: return `The order costs ${price} euros.`;
    default: return `If it rains in the afternoon, ${pick(rng, w.characters)} ${pick(rng, w.react)}.`;
  }
}

// Validation sentences never appear in training, so its error measures generalisation.
export function buildCorpus({ languages = ['es', 'en'], train = 700, validation = 120, seed = 7 } = {}) {
  const rng = random(seed), seen = new Set(), result = { train: [], validation: [] };
  for (const language of languages) {
    for (const [split, count] of [['validation', validation], ['train', train]]) {
      let attempts = 0, added = 0;
      while (added < count && attempts++ < count * 50) {
        const text = sentence(language, rng);
        if (seen.has(text)) continue;
        seen.add(text); result[split].push({ language, text }); added++;
      }
    }
  }
  const order = random(seed + 1);
  for (const list of Object.values(result)) for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(order() * (i + 1)); [list[i], list[j]] = [list[j], list[i]];
  }
  return result;
}
// One sentence per line: the line break becomes a token that separates sentences.
export const joinText = sentences => sentences.map(s => s.text).join('\n');

// A small, readable corpus for building a tokenizer by hand on screen.
export const DEMO_CORPUS = 'el gato come. el gato bebe. la gata come. los gatos comen. el perro come. los perros beben. la gata bebe. el gato juega. los gatos juegan. el perro juega.';

// Word groups used to colour the embedding map; a group shares a role in the templates.
export const CATEGORIES = {
  colors: [...ES.colors, ...EN.colors],
  characters: [...ES.characters, ...EN.characters].map(text => text.split(' ').at(-1)),
  places: [...ES.places, ...EN.places],
};

// Two-sentence stories for chapter 09: the place at the end repeats one mentioned
// about ten tokens earlier, too far back for a network that only sees 4 tokens.
function story(language, rng) {
  const w = language === 'es' ? ES : EN, a = pick(rng, w.characters), b = pick(rng, w.characters.filter(c => c !== a));
  const place = pick(rng, w.places), verb = pick(rng, w.social);
  const text = language === 'es'
    ? `${capital(a)} ${verb} ${b.startsWith('el ') ? 'al ' + b.slice(3) : 'a ' + b} en el ${place}. Después, ${a} vuelve al ${place}.`
    : `${capital(a)} ${verb} ${b} in the ${place}. Later, ${a} returns to the ${place}.`;
  return { language, text, answer: ' ' + place };
}
export function buildStories({ languages = ['es', 'en'], train = 300, validation = 60, seed = 11 } = {}) {
  const rng = random(seed), seen = new Set(), result = { train: [], validation: [] };
  for (const language of languages) for (const [split, count] of [['validation', validation], ['train', train]]) {
    let attempts = 0;
    while (result[split].filter(s => s.language === language).length < count && attempts++ < count * 50) {
      const item = story(language, rng);
      if (!seen.has(item.text)) { seen.add(item.text); result[split].push(item); }
    }
  }
  return result;
}
