// Textury kreslené za běhu: písmena tlačítek, mřížky aparátů, plachta, dav, záře
import { CanvasTexture, SRGBColorSpace } from '../../../vendor/three/three.min.js';

export const BOLT = [[48, 5], [70, 5], [55, 39], [78, 39], [35, 95], [45, 54], [22, 54]];

export function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function boltPath(g, x, y, size) {
  g.beginPath();
  for (const [px, py] of BOLT) g.lineTo(x + (px - 50) / 100 * size, y + (py - 50) / 100 * size);
  g.closePath();
}

export const glowTexture = () => canvasTexture(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, '#fff'); r.addColorStop(.25, '#ffffff90'); r.addColorStop(.6, '#ffffff1c'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

// Plamen: několik překrytých jazyků zúžených vzhůru
export const flameTexture = () => canvasTexture(128, 256, (g, w, h) => {
  g.globalCompositeOperation = 'lighter';
  g.filter = 'blur(5px)';
  for (const [dx, width, top, a] of [[-22, 30, 90, .35], [20, 34, 70, .35], [-6, 44, 20, .4], [6, 26, 60, .7], [0, 16, 110, .9]]) {
    const x = w / 2 + dx, grad = g.createLinearGradient(0, h, 0, top);
    grad.addColorStop(0, `rgba(255,255,255,${a})`); grad.addColorStop(.5, `rgba(255,255,255,${a * .7})`); grad.addColorStop(1, '#fff0');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(x - width / 2, h - 14);
    g.bezierCurveTo(x - width, h * .62, x - width * .1, h * .5, x + dx * .3, top);
    g.bezierCurveTo(x + width * .3, h * .5, x + width, h * .65, x + width / 2, h - 14);
    g.fill();
  }
});

// Posuvka na notě: tmavý znak ve světlém kolečku, čitelný na všech barvách strun
export const signTexture = sign => canvasTexture(128, 128, (g, w) => {
  g.fillStyle = '#fff6df'; g.beginPath(); g.arc(w / 2, w / 2, 60, 0, 7); g.fill();
  g.fillStyle = g.strokeStyle = '#120c08'; g.lineWidth = 4;
  g.font = '700 112px "Segoe UI Symbol", "Noto Music", "Arial Unicode MS", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const m = g.measureText(sign), y = (w + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillText(sign, w / 2, y); g.strokeText(sign, w / 2, y);
});

export const letterTexture = letter => canvasTexture(128, 128, (g, w) => {
  g.fillStyle = '#120c08';
  g.font = `${letter.length > 1 ? 58 : 88}px "Dela Gothic One", Impact, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(letter, w / 2, w / 2 + 4);
});

// Čelo reproboxu 4×12: pletená látka, prosvítající reproduktory a krémový lem
export const cabTexture = () => canvasTexture(512, 512, (g, w) => {
  g.fillStyle = '#171310'; g.fillRect(0, 0, w, w);
  for (let y = 0; y < w; y += 5) for (let x = 0; x < w; x += 5) {
    g.fillStyle = (x + y) / 5 % 2 ? '#a08a6426' : '#00000060';
    g.fillRect(x, y, 4, 3);
  }
  for (const [x, y] of [[.28, .28], [.72, .28], [.28, .72], [.72, .72]]) {
    // Otvor s kovovým košem, membrána je samostatný díl
    g.fillStyle = '#5a5047'; g.beginPath(); g.arc(x * w, y * w, w * .208, 0, 7); g.fill();
    g.fillStyle = '#060404'; g.beginPath(); g.arc(x * w, y * w, w * .194, 0, 7); g.fill();
  }
  g.strokeStyle = '#cdb98c'; g.lineWidth = 9; g.strokeRect(12, 12, w - 24, w - 24);
});

// Ovládací panel hlavy aparátu
export const headTexture = () => canvasTexture(512, 180, (g, w, h) => {
  g.fillStyle = '#120e0c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#cdb98c'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#e9dcb9'; g.font = '62px "Dela Gothic One", Impact, sans-serif'; g.fillText('RIFF', 32, 82);
  const plate = g.createLinearGradient(0, 100, 0, 158);
  plate.addColorStop(0, '#d9ad55'); plate.addColorStop(1, '#8c6428');
  g.fillStyle = plate; g.fillRect(24, 100, w - 48, 58);
  for (let i = 0; i < 7; i++) {
    const x = 62 + i * 54;
    g.fillStyle = '#0d0a08'; g.beginPath(); g.arc(x, 129, 17, 0, 7); g.fill();
    g.strokeStyle = '#e9dcb9'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 129);
    g.lineTo(x + Math.sin(i * 1.9) * 13, 129 - Math.abs(Math.cos(i * 1.9)) * 13); g.stroke();
  }
  g.fillStyle = '#ff3b1c'; g.beginPath(); g.arc(w - 50, 129, 9, 0, 7); g.fill();
});

// Plachta za kapelou: sítotisk blesku s paprsky
export const bannerTexture = () => canvasTexture(1024, 512, (g, w, h) => {
  g.fillStyle = '#8f1d10'; g.fillRect(0, 0, w, h);
  g.save(); g.translate(w / 2, h * .56); g.fillStyle = '#6f130a';
  for (let i = 0; i < 24; i += 2) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w, i * Math.PI / 12, (i + 1) * Math.PI / 12); g.fill() }
  g.restore();
  g.fillStyle = '#ecd9ae'; g.font = '268px "Dela Gothic One", Impact, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('RI', w * .29, h * .53); g.fillText('FF', w * .73, h * .53);
  g.fillStyle = '#f0a12b'; g.strokeStyle = '#5a0e07'; g.lineWidth = 18; g.lineJoin = 'miter';
  boltPath(g, w * .505, h * .5, 470); g.stroke(); g.fill();
  // Záhyby látky a otřelý tisk
  for (let x = 0; x < w; x += 4) {
    g.fillStyle = `rgba(0,0,0,${.13 + .13 * Math.sin(x * .045) + .06 * Math.sin(x * .13)})`; g.fillRect(x, 0, 4, h);
  }
  g.fillStyle = '#00000038';
  for (let i = 0; i < 1500; i++) g.fillRect((i * 733) % w, (i * i * 7) % h, 1 + i % 4, 1 + i % 3);
});

// Siluety publika. seed odlišuje řady, ruce jsou nahoře u části lidí
// Publikum: siluety vedle sebe, poslední dvě mají ruce nahoře a použijí se při jásotu
export const PEOPLE = 8;
export const CHEERING = 2;
export const crowdTexture = () => canvasTexture(2048, 512, (g, w, h) => {
  const cell = w / PEOPLE;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < PEOPLE; i++) {
    const x = cell * (i + .5), y = h * .62, r = 33 + i % 3 * 3, happy = i >= PEOPLE - CHEERING;
    g.fillStyle = g.strokeStyle = '#fff'; // barvu dává materiál řady
    g.beginPath(); g.ellipse(x, y, r * .82, r, 0, 0, 7); g.fill();
    if (i % 3 === 1) { g.beginPath(); g.ellipse(x, y + 16, r * 1.15, r * 1.5, 0, 0, 7); g.fill() }       // dlouhé vlasy
    if (i === 3) { g.beginPath(); g.moveTo(x - 30, y - 8); g.lineTo(x - 26, y - 40); g.lineTo(x + 26, y - 40); g.lineTo(x + 30, y - 12); g.lineTo(x + 58, y - 6); g.lineTo(x + 56, y + 2); g.fill() } // kšiltovka
    if (i === 5) for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 9 - 7, y - r * .8); g.lineTo(x + k * 11, y - r - 26 + Math.abs(k) * 5); g.lineTo(x + k * 9 + 7, y - r * .8); g.fill() } // číro
    g.beginPath(); g.moveTo(x - 72, h); g.quadraticCurveTo(x - 68, y + r + 20, x - 16, y + r + 8);
    g.lineTo(x + 16, y + r + 8); g.quadraticCurveTo(x + 68, y + r + 20, x + 72, h); g.fill();
    const arm = (side, hx, hy, fingers) => {
      g.lineWidth = 22; g.beginPath(); g.moveTo(x + side * 54, y + 72); g.lineTo(x + side * 72, y - 12); g.lineTo(hx, hy); g.stroke();
      g.beginPath(); g.arc(hx, hy - 8, 17, 0, 7); g.fill();
      g.lineWidth = 9;
      for (const d of fingers) { g.beginPath(); g.moveTo(hx + d, hy - 12); g.lineTo(hx + d * 1.3, hy - 48); g.stroke() }
    };
    if (happy) { arm(-1, x - 62, y - 150 + i % 2 * 24, i % 2 ? [-12, 12] : [-8, 0, 8]); arm(1, x + 66, y - 168 - i % 2 * 20, i % 2 ? [-8, 0, 8] : [-12, 12]) }
    else if (i % 2) arm(i % 4 === 1 ? 1 : -1, x + (i % 4 === 1 ? 62 : -58), y - 120 - i * 9, i === 3 ? [0] : [-12, 12]);
    // Světlo z pódia zezadu: nahoře jasnější obrys
    g.globalCompositeOperation = 'source-atop';
    const rim = g.createLinearGradient(0, y - 170, 0, h);
    rim.addColorStop(0, '#fff'); rim.addColorStop(.45, '#bbb'); rim.addColorStop(1, '#777');
    g.fillStyle = rim; g.fillRect(cell * i, 0, cell, h);
    g.globalCompositeOperation = 'source-over';
  }
});
