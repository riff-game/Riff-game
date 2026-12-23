// Navigace mezi obrazovkami: obrazovky se registrují pod jménem a volají přes go().
// Díky tomu moduly obrazovek nepotřebují importovat jedna druhou (žádné cyklické importy).
const routes = {};

export function route(name, fn) {
  routes[name] = fn;
}

export function go(name, ...args) {
  if (!routes[name]) throw new Error(`Unknown screen: ${name}`);
  return routes[name](...args);
}
