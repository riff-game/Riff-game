// Úprava jména hráče. Stejně ji dělá hra i server, soupeři se nic jiného nepošle.
export const NAME_LENGTH = 12;

export function cleanName(value) {
  if (typeof value !== 'string') return '';
  const text = value.slice(0, 200).normalize('NFC')
    .replace(/\s+/gu, ' ')
    .replace(/\p{C}/gu, '')                    // neviditelné a směr textu měnící znaky
    .replace(/(\p{M}{2})\p{M}+/gu, '$1');      // věže diakritiky
  return [...text.trim()].slice(0, NAME_LENGTH).join('').trim();
}
