// Bezpečný přístup k localStorage (JSON). Když je úložiště nedostupné
// (soukromý režim, testy v Node), hra běží dál, jen si nic nepamatuje.
export function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' ? value : fallback;
  } catch {
    return fallback;
  }
}

export function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
