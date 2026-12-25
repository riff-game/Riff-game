// Zkouška serveru společných skladeb proti běžícímu Cloudflare Workeru. Nespouštět proti živému webu, zapisuje.
// Spuštění: npx wrangler dev --port 8787 --var UPLOAD_PASSWORD:zkusebni-heslo   a v druhém okně   node tests/e2e/song_server.mjs
const base = process.argv[2] ?? 'http://localhost:8787', api = `${base}/api/songs`;
if (!/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${base}/`)) { console.log('Jen pro místní server.'); process.exit(2) }
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++ };
const call = (method, path = '', { password = 'zkusebni-heslo', origin = base, body, info } = {}) => fetch(api + path, { method, body, headers: {
  Origin: origin, Authorization: `Bearer ${encodeURIComponent(password)}`, ...(info && { 'X-Song': encodeURIComponent(JSON.stringify(info)) }) } });
const list = async () => (await (await fetch(api)).json()).songs;
const info = { title: 'Žluťoučký riff', artist: '', level: 3, durationSec: 12.5 };
const audio = new Uint8Array(2.5 * 1024 * 1024).map((_, i) => i * 7 % 251);

const before = (await list()).length;
ok('/upload vede do hry', (await fetch(`${base}/upload`, { redirect: 'manual' })).headers.get('Location')?.endsWith('/?upload'));
let r = await call('POST', '', { body: audio, info, password: 'spatne-heslo' }); ok('špatné heslo', r.status === 401, r.status);
r = await call('POST', '', { body: audio, info, origin: 'https://evil.example' }); ok('cizí web', r.status === 403, r.status);
r = await call('POST', '/login'); ok('správné heslo', r.status === 204, r.status);
r = await call('POST', '', { body: audio, info: { ...info, level: 9 } }); ok('neplatné údaje', r.status === 400, r.status);
r = await call('POST', '', { body: new Uint8Array(20 * 1024 * 1024 + 1), info }); ok('moc velký soubor', r.status === 413, r.status);
ok('zatím nic nepřibylo', (await list()).length === before);
r = await call('POST', '', { body: audio, info }); const { id } = await r.json(); ok('přidáno', r.status === 201 && id, r.status);
const saved = (await list()).find(s => s.id === id); ok('v seznamu', saved?.title === info.title && saved.level === 3 && saved.durationSec === 12.5, saved);
r = await fetch(`${api}/${id}`); const back = new Uint8Array(await r.arrayBuffer());
ok('zvuk je bajt po bajtu stejný', back.length === audio.length && back.every((v, i) => v === audio[i]), back.length);
ok('zvuk se nedá otevřít jako stránka', r.headers.get('X-Content-Type-Options') === 'nosniff' && r.headers.get('Content-Type') === 'application/octet-stream');
r = await call('DELETE', `/${id}`, { password: 'spatne-heslo' }); ok('smazat jde jen s heslem', r.status === 401, r.status);
r = await call('DELETE', `/${id}`); ok('smazáno', r.status === 204 && !(await list()).some(s => s.id === id), r.status);
r = await fetch(`${api}/${id}`); ok('po smazání nejde stáhnout', r.status === 404, r.status);
r = await call('PUT', `/${id}`); ok('jiné metody ne', r.status === 405, r.status);
const guesses = await Promise.all(Array.from({ length: 14 }, () => call('POST', '/login', { password: 'hadam-heslo' })));
ok('hádání hesla se zablokuje i souběžně', guesses.filter(g => g.status === 401).length === 10 && guesses.filter(g => g.status === 429).length === 4, guesses.map(g => g.status));
r = await call('POST', '/login'); ok('pak neprojde ani správné', r.status === 429, r.status);
console.log(bad ? `${bad} chyb` : 'vše v pořádku'); process.exit(bad ? 1 : 0);
