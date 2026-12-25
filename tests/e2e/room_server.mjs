// Zkouška serveru online místností proti běžícímu Cloudflare Workeru.
// Spuštění: npx wrangler dev --port 8787   a v druhém okně   node tests/e2e/room_server.mjs [adresa]
const base = process.argv[2] ?? 'http://localhost:8787', wait = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); if (!v) bad++ };
function open(code, player, create, origin = base) {
  const s = new WebSocket(`${base.replace('http', 'ws')}/api/room/${code}?player=${player}${create ? '&create' : ''}`, { headers: { Origin: origin } });
  const c = { s, all: [], closed: null, last: t => c.all.filter(m => m.type === t).at(-1), send: m => s.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  s.onmessage = e => { if (e.data === 'hb') c.hb = true; else c.all.push(JSON.parse(e.data)) };
  s.onclose = e => { c.closed = e.code }; s.onerror = () => { c.error = true };
  return c;
}
const code = 'T' + [...crypto.getRandomValues(new Uint8Array(4))].map(x => 'ABCDEFGH'[x % 8]).join('');
const a = open(code, 'player-aaaa', true); await wait(1500);
ok('hostitel', a.last('room')?.host === true && a.last('room').rival === null, a.all);
const b = open(code, 'player-bbbb'); await wait(400);
ok('host nevidí sám sebe', b.last('room')?.host === false && b.last('room').rival, b.all); ok('soupeř vidí', a.last('room').rival?.ready === false);
const c = open(code, 'player-cccc'); await wait(400); ok('třetí odmítnut', c.closed === 4409, c.closed);
const k = open(code, 'player-dddd', true); await wait(300); ok('založení cizího kódu odmítnuto', k.closed === 4409, k.closed);
const x = open('ZZZZZ', 'player-xxxx'); await wait(500); ok('neznámá místnost', x.closed === 4404, x.closed);
const o = open(code, 'player-oooo', false, 'https://evil.example'); await wait(300); ok('cizí web odmítnut', o.error && !o.all.length);
a.send('hb'); a.send({ type: 'ping', sent: 12.5 }); await wait(300); ok('hb+ping', a.hb && a.last('pong')?.sent === 12.5);
const sent = Date.now(); a.send({ type: 'ping', sent }); await wait(300);
const clock = a.last('pong').now - sent; // hodiny počítače a serveru se mohou lišit
b.send({ type: 'song', level: 3, index: 2 }); await wait(200); ok('skladbu mění jen hostitel', a.last('room').song.level === 0);
a.send({ type: 'song', level: 3, index: 2 }); await wait(200); ok('skladba', b.last('room').song.level === 3);
b.send({ type: 'ready', value: true }); await wait(200); ok('ready vidět', a.last('room').rival.ready && !a.last('start'));
a.send({ type: 'ready', value: true }); await wait(300);
ok('start oběma stejně', a.last('start')?.at === b.last('start')?.at && a.last('start').at - clock - Date.now() > 4000, a.all.at(-1)); ok('ready zrušeno', !a.last('room').ready);
b.send({ type: 'name', value: ' Bára\u202E  ' }); await wait(300); ok('jméno vidí soupeř, bez skrytých znaků', a.last('room').rival?.name === 'Bára' && b.last('room').rival?.name === '', a.last('room'));
a.send({ type: 'score', score: 100, combo: 1, best: 1, hits: 1, perfects: 1, evil: 'x' }); a.send('{"type":"score","score":-5}'); a.send('smetí'); await wait(300);
ok('skóre jen soupeři a čisté', b.last('score')?.score === 100 && !('evil' in b.last('score')) && b.all.filter(m => m.type === 'score').length === 1 && !a.last('score'));
const a2 = open(code, 'player-aaaa'); await wait(400); ok('návrat nahradí spojení', a.closed === 4410 && a2.last('room')?.host === true && a2.last('room').rival, [a.closed, a2.all]);
a2.s.close(); await wait(400); ok('hostitel odešel', b.last('room').host === true && b.last('room').rival === null, b.last('room'));
b.s.close(); await wait(300); const b2 = open(code, 'player-bbbb'); await wait(400); ok('místnost po odchodu všech čeká', b2.last('room')?.song.level === 3, b2.closed);
for (const [p, want] of [['worker/index.js', 404], ['README.md', 404], ['tests/sync_test.mjs', 404], ['wrangler.jsonc', 404], ['tools/lobby-music.html', 404], ['.assetsignore', 404], ['api/room/bad', 404], [`api/room/${code}?player=player-aaaa`, 426], ['js/main.js', 200], ['assets/music/lobby.mp3', 200], ['?room=' + code, 200], ['songs/index.json', 200], ['assets/icons/LICENSE', 200]]) {
  const r = await fetch(`${base}/${p}`); ok(`${r.status} ${p}`, r.status === want, r.status);
}
b2.s.close(); console.log(bad ? `${bad} chyb` : 'vše v pořádku'); process.exit(bad ? 1 : 0);
