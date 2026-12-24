import { $ } from '../utils/dom.js';

import { icon } from './icons.js';

export function show(title, items, back, options = {}) {
  const m = $('menu');
  m.hidden = false;
  m.dataset.screen = options.screen || 'default';
  m.replaceChildren();

  const heading = document.createElement('h1');
  heading.textContent = title;
  m.append(heading);

  const shell = document.createElement('div');
  shell.className = 'screen-shell';

  if (['home', 'modes'].includes(options.screen)) {
    const logo = document.createElement('div');
    logo.className = 'riff-logo';
    logo.setAttribute('aria-hidden', 'true');
    logo.innerHTML = `
      <svg viewBox="0 0 100 100">
        <path d="M48 9 23 55h25l-8 36 39-55H54L65 9Z"
          fill="currentColor"/>
      </svg>
      <strong>RIFF</strong>
    `;
    shell.append(logo);
  }

  const content = document.createElement('div');
  content.className = 'screen-content';

  for (const [label, fn, meta = {}] of items) {
    if (!fn) {
      const p = document.createElement('p');
      p.textContent = label;
      content.append(p);
      continue;
    }

    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'riff-action';
    b.onclick = fn;

    const symbol = icon(meta.icon || 'arrow');
    const text = document.createElement('span');
    text.className = 'action-label';
    text.textContent = label;

    b.append(symbol, text);

    if (meta.description) {
      const desc = document.createElement('small');
      desc.textContent = meta.description;
      text.append(desc);
      b.setAttribute('aria-label', label);
    }

    content.append(b);
  }

  shell.append(content);
  m.append(shell);

  if (back) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'riff-back';
    b.append(icon('back'), document.createTextNode('Back'));
    b.onclick = back;
    const footer = document.createElement('div');
    footer.className = 'riff-footer';

    const brand = document.createElement('span');
    brand.className = 'footer-brand';
    brand.textContent = 'RIFF / GAME';

    footer.append(b, brand);
    m.append(footer);
  }

  m.scrollTop = 0;
}
