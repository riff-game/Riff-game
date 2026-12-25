// Vykreslení překryvného menu nad pódiem
import { $ } from '../utils/dom.js';
import { icon } from './icons.js';

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

// items: [popisek] = odstavec, [popisek, funkce, {description}] = tlačítko
export function show(title, items, back, options = {}) {
  const m = $('menu');
  m.hidden = false;
  m.dataset.screen = options.screen || 'default';
  m.replaceChildren(node('h1', '', title));

  const content = node('div', 'screen-content');
  for (const [label, fn, meta = {}] of items) {
    if (!fn) { content.append(node('p', '', label)); continue }
    const b = node('button', 'riff-action');
    b.type = 'button';
    b.onclick = fn;
    const text = node('span', 'action-label', label);
    if (meta.description) {
      text.append(node('small', '', meta.description));
      b.setAttribute('aria-label', label);
    }
    b.append(text);
    content.append(b);
  }
  m.append(content);

  if (back) {
    const b = node('button', 'riff-back');
    b.type = 'button';
    b.append(icon('back'), 'Back');
    b.onclick = back;
    m.append(b);
  }
  m.scrollTop = 0;
}
