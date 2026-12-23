// Navigace mezi obrazovkami: obrazovky se registrují pod jménem a volají přes go().
// Díky tomu moduly obrazovek nepotřebují importovat jedna druhou (žádné cyklické importy).
const routes = {};
let revision = 0;

export function navigationRevision() {
  return revision;
}

export function route(name, fn) {
  routes[name] = fn;
}

export function go(name, ...args) {
  if (!routes[name]) throw new Error(`Unknown screen: ${name}`);
  revision++;
  return routes[name](...args);
}
