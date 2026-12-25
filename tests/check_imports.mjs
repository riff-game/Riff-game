// Statická kontrola projektu: existence importovaných souborů, exportovaných názvů a cyklů v grafu importů.
// Spuštění z kořene repozitáře: node tests/check_imports.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [];
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
  const p = path.join(d, e.name);
  e.isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p);
});
walk(path.join(root, 'js'));
walk(path.join(root, 'vendor'));

const exportsOf = {}, importsOf = {};
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  exportsOf[f] = new Set([...src.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([\w$]+)/g)].map(m => m[1]));
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const s of m[1].split(',')) exportsOf[f].add(s.trim().split(/\s+as\s+/).pop());
  importsOf[f] = [...src.matchAll(/import\s+\{([^}]+)\}\s+from\s+'(\.[^']+)'/g)]
    .map(m => ({ names: m[1].split(',').map(s => s.trim()).filter(Boolean), from: m[2] }));
}

let errors = 0;
const graph = {};
for (const f of files) {
  graph[f] = [];
  // side-effect importy (import './x.js') i named importy
  const sideEffect = [...fs.readFileSync(f, 'utf8').matchAll(/import\s+'(\.[^']+)'/g)].map(m => path.normalize(path.join(path.dirname(f), m[1])));
  for (const imp of importsOf[f]) {
    const target = path.normalize(path.join(path.dirname(f), imp.from));
    graph[f].push(target);
    if (!fs.existsSync(target)) { console.log('CHYBĚJÍCÍ SOUBOR', path.relative(root, f), '->', imp.from); errors++; continue }
    for (const n of imp.names) if (!exportsOf[target]?.has(n)) { console.log('CHYBÍ EXPORT', n, 'v', path.relative(root, target), 'importovaný z', path.relative(root, f)); errors++ }
  }
  for (const t of sideEffect) { graph[f].push(t); if (!fs.existsSync(t)) { console.log('CHYBĚJÍCÍ SOUBOR', t); errors++ } }
}

// Detekce cyklů (DFS)
const color = {}, stack = [], cycles = [];
const dfs = n => {
  color[n] = 1; stack.push(n);
  for (const d of graph[n] || []) {
    if (!fs.existsSync(d)) continue;
    if (color[d] === 1) cycles.push([...stack.slice(stack.indexOf(d)), d]);
    else if (!color[d]) dfs(d);
  }
  stack.pop(); color[n] = 2;
};
files.forEach(f => { if (!color[f]) dfs(f) });
cycles.forEach(c => { console.log('CYKLUS:', c.map(p => path.relative(root, p)).join(' -> ')); errors++ });

const edges = Object.values(graph).flat().length;
console.log(`moduly: ${files.length}, hrany: ${edges}, cykly: ${cycles.length}, chyby: ${errors}`);
process.exitCode = errors ? 1 : 0;
