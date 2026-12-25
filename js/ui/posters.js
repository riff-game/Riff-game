// Koncertní plakáty skladeb: dvoubarevný „sítotisk“ v SVG, stálý pro danou skladbu
const INKS = [
  ['#ecdcb8', '#c2341a', '#17100c'], ['#f0a12b', '#17100c', '#a8230f'], ['#17100c', '#f0a12b', '#ecdcb8'],
  ['#b92c14', '#ecdcb8', '#17100c'], ['#2c6f69', '#ecdcb8', '#12201f'], ['#ecdcb8', '#1f5a63', '#c2341a'],
  ['#d9c08a', '#17100c', '#c2341a'],
];
const BOLT = '144,0 210,0 165,112 234,112 105,280 135,157 66,157';
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// Rastr teček, které se dolů zvětšují
const halftone = (ink, from, rows, max) => range(rows, r => range(16, c =>
  `<circle cx="${c * 20 + (r % 2 ? 10 : 0)}" cy="${from + r * 12}" r="${(max * (r + 1) / rows).toFixed(1)}" fill="${ink}"/>`));

const MOTIFS = [
  (a, b) => `<g transform="translate(150 285)">${range(18, i => `<path d="M0 0L-26 -420L26 -420Z" fill="${a}" transform="rotate(${i * 20})"/>`)}<circle r="82" fill="${b}"/></g>`,
  (a, b) => range(9, i => `<circle cx="150" cy="400" r="${270 - i * 30}" fill="${i % 2 ? b : a}"/>`),
  (a, b) => `<g transform="translate(-6 118) rotate(6 150 140)"><polygon points="${BOLT}" fill="${b}" transform="translate(12 9)"/><polygon points="${BOLT}" fill="${a}"/></g>`,
  (a, b) => `<circle cx="205" cy="190" r="58" fill="${b}"/><path d="M0 330L62 205L104 270L170 160L235 285L268 235L300 300V400H0Z" fill="${a}"/><path d="M170 160L148 197L166 214L178 196L196 210Z" fill="${b}"/>`,
  (a, b) => range(9, i => `<path d="M-20 ${190 + i * 25}q42 -46 85 0t85 0t85 0t85 0" fill="none" stroke="${i % 3 ? a : b}" stroke-width="${7 + i}"/>`),
  (a, b) => range(6, r => range(8, c => (r + c) % 2 ? `<rect x="${c * 38}" y="${175 + r * 38}" width="38" height="38" fill="${a}"/>` : '')) + `<circle cx="150" cy="285" r="74" fill="${b}"/>`,
  (a, b) => `<circle cx="150" cy="290" r="135" fill="${a}"/>${range(6, i => `<circle cx="150" cy="290" r="${122 - i * 13}" fill="none" stroke="${b}" stroke-width="1.6"/>`)}<circle cx="150" cy="290" r="44" fill="${b}"/><circle cx="150" cy="290" r="7" fill="${a}"/>`,
  (a, b) => range(9, i => `<rect x="${i * 34 - 2}" y="${200 + (i * 67) % 110}" width="31" height="220" fill="${i % 3 === 1 ? b : a}"/>`) + halftone(b, 160, 5, 3),
  (a, b) => range(5, i => `<rect x="${52 + i * 48}" y="150" width="${7 - i}" height="260" fill="${a}"/>`) + [[76, 225, -14], [172, 290, 20], [220, 200, 8]].map(([x, y, r]) => `<path d="M0 -36C32 -36 40 -20 30 6C22 26 10 40 0 44C-10 40 -22 26 -30 6C-40 -20 -32 -36 0 -36Z" fill="${b}" transform="translate(${x} ${y}) rotate(${r})"/>`).join(''),
  (a, b) => `<g transform="translate(150 288)">${range(2, k => `<polygon fill="${k ? a : b}" transform="scale(${k ? .74 : 1.05})" points="${Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 62 : 140 + (i * 37) % 30, t = i * Math.PI / 16; return `${(Math.cos(t) * r).toFixed(1)},${(Math.sin(t) * r).toFixed(1)}` }).join(' ')}"/>`)}</g>`,
];

function hashOf(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

const escape = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

// Rozdělí název na nejvýš tři řádky zhruba stejné délky
function lines(title) {
  const words = title.toUpperCase().split(/\s+/), out = [''];
  const limit = Math.max(8, Math.ceil(title.length / 3));
  for (const w of words) {
    const joined = `${out.at(-1)} ${w}`.trim();
    if (joined.length <= limit || !out.at(-1)) out[out.length - 1] = joined; else out.push(w);
  }
  if (out.length > 3) { out.length = 3; out[2] += '…' }
  return out;
}

export function poster({ title, footer, seed = title, motif }) {
  const h = hashOf(seed), [paper, a, b] = INKS[h % INKS.length];
  let y = 22;
  const type = lines(title).map(line => {
    const size = Math.min(66, 268 / (Math.max(3, line.length) * .8));
    y += size * .92;
    return `<text x="16" y="${y.toFixed(1)}" font-size="${size.toFixed(1)}" textLength="268" lengthAdjust="spacingAndGlyphs">${escape(line)}</text>`;
  }).join('');
  const art = MOTIFS[(motif ?? h >>> 8) % MOTIFS.length](a, b);
  const box = document.createElement('div');
  box.className = 'poster';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<svg viewBox="0 0 300 400"><rect width="300" height="400" fill="${paper}"/>${art}
    <rect width="300" height="${(y + 14).toFixed(1)}" fill="${paper}"/><g fill="${a === '#17100c' || b !== '#17100c' ? a : b}" class="poster-title">${type}</g>
    <rect y="368" width="300" height="32" fill="${b}"/><text x="150" y="390" text-anchor="middle" fill="${paper}" class="poster-footer">${escape(footer)}</text></svg>`;
  return box;
}
