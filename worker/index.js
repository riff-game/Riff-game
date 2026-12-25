// Server online duelů a společných skladeb (library.js). Každá místnost je jeden Durable Object, spojení drží přes WebSocket hibernaci.
import { DurableObject } from 'cloudflare:workers';
import { songsApi } from './library.js';
import { parseMessage, CLOSE, CODE_PATTERN, HEARTBEAT, PLAYER_PATTERN } from '../js/game/protocol.js';

const MAX_PLAYERS = 2;
const START_LEAD_MS = 5000;             // od „oba připraveni“ do první doby
const EMPTY_ROOM_MS = 15 * 60 * 1000;   // prázdná místnost počká na návrat hráčů

export { Library } from './library.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url), code = /^\/api\/room\/([^/]+)$/.exec(url.pathname)?.[1];
    if (url.pathname === '/upload') return Response.redirect(`${url.origin}/?upload`, 302);
    if (/^\/api\/songs(\/|$)/.test(url.pathname)) return songsApi(request, env, url);
    if (!code || !CODE_PATTERN.test(code)) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (request.headers.get('Origin') !== url.origin) return new Response('Forbidden', { status: 403 });
    if (!PLAYER_PATTERN.test(url.searchParams.get('player') ?? '')) return new Response('Bad request', { status: 400 });
    return env.ROOMS.getByName(code).fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Udržovací zprávy vyřídí Cloudflare bez probouzení místnosti
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(HEARTBEAT, HEARTBEAT));
  }

  async fetch(request) {
    const url = new URL(request.url), id = url.searchParams.get('player');
    const { 0: client, 1: server } = new WebSocketPair();
    const refusal = await this.join(server, id, url.searchParams.has('create'));
    // Zavření hibernovaného spojení před odpovědí se ke hráči nedostane, proto accept()
    if (refusal) { server.accept(); server.close(refusal, 'refused') }
    return new Response(null, { status: 101, webSocket: client });
  }

  // Vrací kód odmítnutí, nebo undefined
  async join(ws, id, create) {
    let room = await this.ctx.storage.get('room');
    if (!room) {
      if (!create) return CLOSE.notFound;
      room = { host: id, song: { level: 0, index: 0 }, round: 0 };
    }
    // Nová místnost se nesmí trefit do cizí
    if (create && room.host !== id) return CLOSE.full;
    // Návrat téhož hráče po výpadku nahradí jeho staré spojení
    for (const { ws: old, player } of this.players()) {
      if (player.id === id) { old.serializeAttachment(null); old.close(CLOSE.replaced, 'replaced') }
    }
    const players = this.players();
    if (players.length >= MAX_PLAYERS) return CLOSE.full;
    if (room.host !== id && !players.some(p => p.player.id === room.host)) room.host = players[0]?.player.id ?? id;
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ id, ready: false, name: '' });
    await this.ctx.storage.put('room', room);
    await this.ctx.storage.deleteAlarm();
    this.broadcastRoom(room);
  }

  players() {
    return this.ctx.getWebSockets()
      .map(ws => ({ ws, player: ws.deserializeAttachment() }))
      .filter(p => p.player && p.ws.readyState === WebSocket.OPEN);
  }

  send(ws, message) {
    try { ws.send(JSON.stringify(message)) } catch { /* spojení se právě zavírá */ }
  }

  // except: spojení, kterému se zpráva neposílá
  broadcastRoom(room, except) {
    const players = this.players();
    for (const { ws, player } of players) {
      if (ws === except) continue;
      const rival = players.find(p => p.ws !== ws)?.player;
      this.send(ws, {
        type: 'room', host: room.host === player.id, song: room.song,
        ready: player.ready, rival: rival ? { ready: rival.ready, name: rival.name ?? '' } : null,
      });
    }
  }

  async webSocketMessage(ws, raw) {
    const player = ws.deserializeAttachment(), message = parseMessage(raw);
    if (!player || !message) return;

    if (message.type === 'ping') { this.send(ws, { type: 'pong', sent: message.sent, now: Date.now() }); return }
    if (message.type === 'score' || message.type === 'finish') {
      for (const p of this.players()) if (p.ws !== ws) this.send(p.ws, message);
      return;
    }

    const room = await this.ctx.storage.get('room');
    if (!room) return;
    if (message.type === 'name') {
      ws.serializeAttachment({ ...player, name: message.value });
      this.broadcastRoom(room, ws); // odesílatel své jméno zná
      return;
    }
    if (message.type === 'song') {
      if (room.host !== player.id) return;
      room.song = { level: message.level, index: message.index };
      await this.ctx.storage.put('room', room);
      this.setReady(false); // jiná skladba, nové potvrzení
    } else {
      ws.serializeAttachment({ ...player, ready: message.value });
    }

    const players = this.players();
    if (players.length === MAX_PLAYERS && players.every(p => p.player.ready)) {
      room.round++;
      await this.ctx.storage.put('room', room);
      this.setReady(false);
      for (const p of this.players()) this.send(p.ws, { type: 'start', at: Date.now() + START_LEAD_MS, round: room.round, song: room.song });
    }
    this.broadcastRoom(room);
  }

  setReady(ready) {
    for (const { ws, player } of this.players()) ws.serializeAttachment({ ...player, ready });
  }

  async webSocketClose(ws, code) {
    const sendable = code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code);
    try { sendable ? ws.close(code) : ws.close() } catch { /* už zavřené */ }
    await this.left(ws);
  }

  async webSocketError(ws) { await this.left(ws) }

  async left(ws) {
    if (!ws.deserializeAttachment()) return; // odmítnuté nebo nahrazené spojení
    ws.serializeAttachment(null);
    const room = await this.ctx.storage.get('room'), players = this.players();
    if (!room) return;
    if (!players.length) { await this.ctx.storage.setAlarm(Date.now() + EMPTY_ROOM_MS); return }
    if (!players.some(p => p.player.id === room.host)) {
      room.host = players[0].player.id;
      await this.ctx.storage.put('room', room);
    }
    this.setReady(false);
    this.broadcastRoom(room);
  }

  async alarm() {
    if (!this.players().length) await this.ctx.storage.deleteAll();
  }
}
