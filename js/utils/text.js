// Úprava textů od hráčů. Stejně ji dělá hra i server, dál se nic jiného nepošle.
export const NAME_LENGTH = 12;

export function cleanText(value, length) {
  if (typeof value !== 'string') return '';
  const text = value.slice(0, 400).normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(/\p{C}/gu, '')                    // neviditelné a směr textu měnící znaky
    .replace(/(\p{M}{2})\p{M}+/gu, '$1');      // věže diakritiky
  return [...text.trim()].slice(0, length).join('').trim();
}

export const cleanName = value => cleanText(value, NAME_LENGTH);
