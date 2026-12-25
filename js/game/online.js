// Spojení s místností online duelu (server je ve worker/index.js)
import { state } from '../core/state.js';
import { typedName } from '../core/names.js';
import { cleanName } from '../utils/playerName.js';
import { CLOSE, CODE_LENGTH, CODE_LETTERS, HEARTBEAT, RESULT_KEYS } from './protocol.js';

const HEARTBEAT_MS = 30000;
const RETRY_MS = [500, 1000, 2000, 4000, 8000, 8000];
const REPORT_MS = 200;       // nejčastější odesílání skóre
const CLOCK_SAMPLES = 6;

// status: idle, connecting, open, reconnecting, nebo důvod konce: full, missing, replaced, offline
export const room = { code: null, status: 'idle', host: false, song: { level: 0, index: 0 }, ready: false, rival: null, rivalName: '' };
export const roomEvents = { change() {}, start() {} };

let socket = null, creating = false, everOpened = false, attempt = 0;
let retryTimer = 0, heartbeatTimer = 0, lastSeen = 0;
let clock = null;            // {offset, trip}: čas serveru = performance.now() + offset
let lastReport = '', reportedAt = 0, finishMessage = null;

// Hráče pozná server i po obnovení stránky; dvě záložky jsou dva hráči
let id = null;
function playerId() {
  if (id) return id;
  try { id = sessionStorage.getItem('riff.player') } catch { /* zakázané úložiště */ }
  id ??= [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
  try { sessionStorage.setItem('riff.player', id) } catch { /* zakázané úložiště */ }
  return id;
}

const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))]
  .map(b => CODE_LETTERS[b % CODE_LETTERS.length]).join('');

export const inviteLink = () => {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('room', room.code);
  return url.href;
};

export const createRoom = () => enter(newCode(), true);
export const joinRoom = code => enter(code, false);

function enter(code, create) {
  leaveRoom();
  Object.assign(room, { code, status: 'connecting', host: create, song: { level: 0, index: 0 }, ready: false, rival: null, rivalName: '' });
  creating = create; everOpened = false; attempt = 0;
  connect();
}

export function leaveRoom() {
  clearTimeout(retryTimer); clearInterval(heartbeatTimer);
  const old = socket;
  socket = null; finishMessage = null;
  room.status = 'idle'; room.code = null; room.rival = null; room.ready = false;
  old?.close(1000);
}

function connect() {
  const url = new URL(`api/room/${room.code}`, location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('player', playerId());
  if (creating) url.searchParams.set('create', '1');
  const ws = socket = new WebSocket(url);
  // Události starého spojení se po odchodu nebo novém připojení ignorují
  ws.onmessage = e => { if (ws === socket) receive(e.data) };
  ws.onclose = e => { if (ws === socket) closed(e.code) };
}

function opened() {
  everOpened = true; creating = false; attempt = 0; clock = null;
  room.status = 'open';
  clearInterval(heartbeatTimer);
  heartbeatTimer = setInterval(() => {
    if (performance.now() - lastSeen > HEARTBEAT_MS * 2.5) socket?.close(); // spojení tiše umřelo
    else sendRaw(HEARTBEAT);
  }, HEARTBEAT_MS);
  syncClock();
  if (typedName(0)) sendName();
  if (finishMessage) sendRaw(finishMessage);
}

function closed(code) {
  clearInterval(heartbeatTimer);
  socket = null;
  room.rival = null; room.ready = false;
  if (creating && code === CLOSE.full) { room.code = newCode(); connect(); return } // kód už někdo má
  const reason = { [CLOSE.notFound]: 'missing', [CLOSE.full]: 'full', [CLOSE.replaced]: 'replaced' }[code];
  if (reason) room.status = reason;
  else if (!everOpened || attempt >= RETRY_MS.length) room.status = 'offline';
  else {
    room.status = 'reconnecting';
    retryTimer = setTimeout(connect, RETRY_MS[attempt++]);
  }
  roomEvents.change();
}

function sendRaw(text) { if (socket?.readyState === WebSocket.OPEN) socket.send(text) }
const send = message => sendRaw(JSON.stringify(message));

// Několik měření, platí to s nejkratší cestou tam a zpět
function syncClock(left = CLOCK_SAMPLES) {
  if (!left || room.status !== 'open') return;
  send({ type: 'ping', sent: performance.now() });
  setTimeout(syncClock, 150, left - 1);
}

function receive(data) {
  lastSeen = performance.now();
  if (data === HEARTBEAT) return;
  const m = JSON.parse(data);
  if (m.type === 'pong') {
    const trip = lastSeen - m.sent;
    if (!clock || trip < clock.trip) clock = { trip, offset: m.now - (m.sent + lastSeen) / 2 };
    return;
  }
  if (m.type === 'start') {
    finishMessage = null; lastReport = '';
    const offset = clock?.offset ?? Date.now() - performance.now();
    roomEvents.start(m.song, () => (m.at - offset - performance.now()) / 1000);
    return;
  }
  if (m.type === 'room') {
    if (room.status !== 'open') opened();
    Object.assign(room, { host: m.host, song: m.song, ready: m.ready, rival: m.rival });
    if (m.rival) room.rivalName = cleanName(m.rival.name); // zůstane i po jeho odchodu
  } else if (state.duel?.online) {
    const rival = state.duel.rival;
    for (const k of RESULT_KEYS) rival[k] = m[k];
    rival.finished = m.type === 'finish';
  }
  roomEvents.change();
}

export const sendName = () => send({ type: 'name', value: typedName(0) });

export const setSong = (level, index) => send({ type: 'song', level, index });

export function setReady(value) {
  if (value) syncClock(3);
  send({ type: 'ready', value });
}

const result = type => JSON.stringify({ type, ...Object.fromEntries(RESULT_KEYS.map(k => [k, state[k]])) });

// Volá smyčka hry každý snímek
export function reportScore(now) {
  if (now - reportedAt < REPORT_MS) return;
  const message = result('score');
  if (message === lastReport) return;
  lastReport = message; reportedAt = now;
  sendRaw(message);
}

export function reportFinish() {
  finishMessage = result('finish');
  sendRaw(finishMessage);
}
