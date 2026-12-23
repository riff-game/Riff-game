// Vykreslení překryvného menu. Obsah jednotlivých obrazovek je v ui/screens/
import { $ } from '../utils/dom.js';

// items: pole [popisek, akce]; položka bez akce je jen text
export function show(title, items, back) {
  const m = $('menu');
  m.hidden = false;
  m.innerHTML = '<h1></h1>';
  m.firstChild.textContent = title;
  if (back) items = [...items, ['Back', back]];
  for (const [label, fn] of items) {
    if (!fn) { const p = document.createElement('p'); p.textContent = label; m.append(p); continue }
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    m.append(b);
  }
}
