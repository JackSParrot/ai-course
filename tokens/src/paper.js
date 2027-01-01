// The «paper desk» kit: robots, a person, desks covered in sheets and notes that travel between them.
// Drawings are inline SVG and HTML, so they stay sharp, scale down to a phone and follow the page's language.
import { element, reducedMotion } from './ui.js';

const INK = '#2b332e';
const eyes = (dx, y, rx, ry) => `<g class="paper-eyes"><ellipse cx="${-dx}" cy="${y}" rx="${rx}" ry="${ry}"/><ellipse cx="${dx}" cy="${y}" rx="${rx}" ry="${ry}"/></g>`;
const EXTRAS = {
  glasses: `<g fill="none" stroke="${INK}" stroke-width="6"><circle cx="-29" cy="-3" r="22"/><circle cx="29" cy="-3" r="22"/><path d="M-7 -3h14"/></g>`,
  coin: `<g><circle cx="80" cy="52" r="25" fill="#f3c65b" stroke="${INK}" stroke-width="5"/><path d="M80 40v24M73 46h14M73 58h14" stroke="${INK}" stroke-width="5" stroke-linecap="round"/></g>`,
  bolt: `<path d="M88 14 62 56h18l-8 34 34-46H88l10-30z" fill="#f3c65b" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`,
  lens: `<g fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"><circle cx="74" cy="46" r="20" fill="#dcebf3"/><path d="m88 62 16 18"/></g>`,
  tick: `<g><circle cx="80" cy="52" r="25" fill="#6d9a72" stroke="${INK}" stroke-width="5"/><path d="m69 52 8 9 15-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  phone: `<g><rect x="60" y="16" width="38" height="68" rx="8" fill="${INK}"/><rect x="66" y="25" width="26" height="46" rx="2" fill="#dcebf3"/></g>`,
};
function svg(className, viewBox, body) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('class', className); node.setAttribute('viewBox', viewBox); node.setAttribute('aria-hidden', 'true');
  node.innerHTML = body;
  return node;
}
// mood: 'ok', 'lost' (worried eyebrows and mouth). extra: one of EXTRAS.
export function robot({ color = '#c57350', mood = 'ok', extra } = {}) {
  const face = mood === 'lost'
    ? `<path d="m-42 -20 24 -9M42 -20l-24 -9M-11 34q11 -14 22 0"/>`
    : `<path d="M-11 17q11 12 22 0"/>`;
  return svg('paper-robot', '-112 -126 224 216',
    `<path d="M0 -70v-28" stroke="${color}" stroke-width="9"/><circle cy="-106" r="13" fill="#e9b44c"/>` +
    `<rect x="-92" y="-74" width="184" height="148" rx="54" fill="${color}"/><rect x="-70" y="-44" width="140" height="86" rx="38" fill="#fffaf0"/>` +
    `<g fill="${INK}">${eyes(27, -3, 9, 13)}</g><g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round">${face}</g>${extra === 'glasses' ? EXTRAS.glasses : extra ? `<g transform="translate(8 -38)">${EXTRAS[extra]}</g>` : ''}`);
}
export function person({ color = '#4f7ca8' } = {}) {
  return svg('paper-person', '-112 -112 224 244',
    `<path d="M-105 130C-105 40 -60 28 0 28S105 40 105 130z" fill="${color}"/><circle cy="-30" r="66" fill="#eec39a"/>` +
    `<path d="M-68 -34A68 68 0 0 1 68 -46C40 -62 -20 -52 -68 -34z" fill="#5b4636"/><g fill="${INK}">${eyes(22, -20, 7, 9)}</g>` +
    `<path d="M-12 -2q12 10 24 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`);
}

// Always the same «random» number for the same sheet: the pile does not jump when it is redrawn.
const noise = (i, salt) => { const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
// A desk whose surface is a scale: it fills from left to right, column by column.
// Every sheet is worth the same, so half a desk of paper is half the capacity.
export class PaperDesk {
  constructor(surface, { columns = 20, rows = 10 } = {}) {
    this.surface = surface; this.columns = columns; this.rows = rows; this.sheets = [];
    this.pile = element('div', 'paper-pile'); this.pile.setAttribute('aria-hidden', 'true');
    surface.append(this.pile);
  }
  // kinds: one CSS kind per sheet, in the order they landed. Only new sheets are animated.
  show(kinds, { animate = true } = {}) {
    const visible = kinds.slice(0, this.columns * this.rows);
    while (this.sheets.length > visible.length) this.sheets.pop().remove();
    const fresh = visible.length - this.sheets.length;
    for (let i = this.sheets.length; i < visible.length; i++) {
      const sheet = element('i', 'paper-sheet ' + visible[i]), column = Math.floor(i / this.rows), row = i % this.rows;
      sheet.style.left = (column + .5 + (noise(i, 1) - .5) * .35) / this.columns * 100 + '%';
      sheet.style.top = (row + .5 + (noise(i, 2) - .5) * .5) / this.rows * 100 + '%';
      sheet.style.setProperty('--turn', ((noise(i, 3) - .5) * 22).toFixed(1) + 'deg');
      if (animate && !reducedMotion) { sheet.classList.add('landing'); sheet.style.animationDelay = Math.min(600, 50 * fresh) * (this.sheets.length - visible.length + fresh) / fresh + 'ms'; }
      this.sheets.push(sheet); this.pile.append(sheet);
    }
  }
}
// Moves a node from another element's place to its own, like a note handed across the table.
export function travel(node, from, { duration = 750 } = {}) {
  if (reducedMotion || !from.width) return;
  const to = node.getBoundingClientRect();
  const dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2;
  node.animate([
    { transform: `translate(${dx}px, ${dy}px) rotate(-3deg)` },
    { transform: `translate(${dx / 2}px, ${dy / 2 - 46}px) rotate(4deg) scale(1.05)`, offset: .5 },
    { transform: 'none' },
  ], { duration, easing: 'cubic-bezier(.45,.05,.25,1)' });
}
