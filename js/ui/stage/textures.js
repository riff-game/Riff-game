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
  for (const [x, y] of [[.28, .28], [.72, .28], [.28, .72], [.72, .72]]) {
    const r = g.createRadialGradient(x * w, y * w, 8, x * w, y * w, w * .2);
    r.addColorStop(0, '#2c2620'); r.addColorStop(.3, '#0a0806'); r.addColorStop(.86, '#1b1612'); r.addColorStop(.93, '#38302a'); r.addColorStop(1, '#171310');
    g.fillStyle = r; g.beginPath(); g.arc(x * w, y * w, w * .2, 0, 7); g.fill();
  }
  for (let y = 0; y < w; y += 5) for (let x = 0; x < w; x += 5) {
    g.fillStyle = (x + y) / 5 % 2 ? '#a08a6426' : '#00000060';
    g.fillRect(x, y, 4, 3);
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
export const crowdTexture = seed => canvasTexture(1024, 256, (g, w, h) => {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = g.strokeStyle = '#fff'; // barvu dává materiál řady
  const base = g.createLinearGradient(0, h * .72, 0, h * .95);
  base.addColorStop(0, '#fff0'); base.addColorStop(1, '#fff');
  g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let x = 10; x < w - 10; x += 42 + rnd() * 26) {
    const y = h * (.58 + rnd() * .14), r = 15 + rnd() * 4;
    g.beginPath(); g.ellipse(x, y, r * .82, r, 0, 0, 7); g.fill();
    if (rnd() < .35) { g.beginPath(); g.ellipse(x, y + 8, r * 1.15, r * 1.5, 0, 0, 7); g.fill() }
    g.beginPath(); g.moveTo(x - 36, h); g.quadraticCurveTo(x - 34, y + r + 10, x - 8, y + r + 4);
    g.lineTo(x + 8, y + r + 4); g.quadraticCurveTo(x + 34, y + r + 10, x + 36, h); g.fill();
    if (rnd() < .5) {
      const side = rnd() < .5 ? -1 : 1, hx = x + side * (26 + rnd() * 10), hy = y - 48 - rnd() * 45;
      g.lineWidth = 11; g.beginPath(); g.moveTo(x + side * 27, y + 36); g.lineTo(x + side * 35, y - 6); g.lineTo(hx, hy); g.stroke();
      g.beginPath(); g.arc(hx, hy - 4, 8.5, 0, 7); g.fill();
      g.lineWidth = 4.5; // zdvižené prsty
      for (const d of rnd() < .6 ? [-6, 6] : [0]) { g.beginPath(); g.moveTo(hx + d, hy - 6); g.lineTo(hx + d * 1.3, hy - 24); g.stroke() }
    }
  }
});
