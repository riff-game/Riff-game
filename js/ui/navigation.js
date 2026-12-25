// Navigace mezi obrazovkami: obrazovky se registrují pod jménem a volají přes go().
// Díky tomu moduly obrazovek nepotřebují importovat jedna druhou (žádné cyklické importy).
const routes = {};
let revision = 0;
let currentRoute = null;
let songSelectionActive = false;

export function hasSongSelection() {
  return songSelectionActive;
}

export function navigationRevision() {
  return revision;
}

export function route(name, fn) {
  routes[name] = fn;
}

export function go(name, ...args) {
  if (!routes[name]) throw new Error(`Unknown screen: ${name}`);
  revision++;
  currentRoute = name;

  if (name === 'songs') {
    songSelectionActive = true;
  } else if (['home', 'modes', 'own', 'editor', 'rack', 'duel', 'localDuel', 'room'].includes(name)) {
    songSelectionActive = false;
  }
  return routes[name](...args);
}
