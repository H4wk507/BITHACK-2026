// Sieć: połączenia WebSocket, walidacja wiadomości (zod), routing do gry, rozsyłanie stanu (TV) i ekranów (telefony).
// Protokół: src/shared/protocol.ts i docs/protocol.md.
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { COLORS, COLOR_IDS } from '../shared/constants.ts';
import { t } from '../shared/teksty.ts';
import {
  parseClientMessage, PLAYER_MESSAGE_TYPES,
  type AdminCmd, type ClientMessage, type CmdResult, type HostServerMessage, type HostState, type PhoneServerMessage, type QrInfo,
} from '../shared/protocol.ts';
import { config } from './config.ts';
import { log, problems, onProblem, errInfo } from './log.ts';
import type { Game } from './game/game.ts';
import { addBot } from './game/bots.ts';
import { generateMap } from './game/map.ts';

interface ConnMeta {
  cid: number;
  ip: string;
  local: boolean;
  via: 'tunel' | 'lan';
  role: 'host' | 'player' | 'rejected' | null;
  token: string | null;
  rtt: number | null;
  alive: boolean;
  /** Limit logów od klienta (okno 10 s). */
  logWindowAt: number;
  logCount: number;
}
type Conn = WebSocket & { meta: ConnMeta };
type Msg<T extends ClientMessage['t']> = Extract<ClientMessage, { t: T }>;

export function isLocalRequest(req: IncomingMessage): boolean {
  const a = req.socket.remoteAddress ?? '';
  const loopback = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  // cloudflared łączy się z localhost, ale dokłada nagłówki Cloudflare.
  return loopback && !(req.headers['cf-ray'] || req.headers['cf-connecting-ip'] || req.headers['cdn-loop']);
}

export interface Hub {
  command(cmd: AdminCmd): CmdResult;
  setQr(qr: QrInfo): void;
  requestShot(res: ServerResponse): void;
  netInfo(): { conns: number; hosts: number; stats: HostState['stats']; qr: QrInfo | null };
  counts(): { players: number; conns: number };
}

export function createHub(server: Server, game: Game, mapFallback: Parameters<typeof generateMap>[1]): Hub {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: config.hostMaxBytes });
  const conns = new Set<Conn>();
  const sockets = new Map<string, Conn>();     // token gracza -> połączenie, które nim steruje
  const lastScreen = new Map<string, string>(); // token -> ostatni wysłany ekran (bez wysyłania duplikatów)
  const stats = { msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, startedAt: Date.now() };
  const pendingShots: ServerResponse[] = [];
  let qr: QrInfo | null = null;
  let nextCid = 1;

  // ------------------------------------------------------------------ wysyłanie
  const rawSend = (ws: Conn | undefined, json: string): boolean => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try { ws.send(json); stats.msgsOut++; return true; } catch (err) { log('error', 'net', 'send nieudany', { conn: ws.meta.cid, ...errInfo(err) }); return false; }
  };
  const toPhone = (ws: Conn | undefined, msg: PhoneServerMessage): boolean => rawSend(ws, JSON.stringify(msg));
  const toHost = (ws: Conn | undefined, msg: HostServerMessage): boolean => rawSend(ws, JSON.stringify(msg));
  const hosts = (): Conn[] => [...conns].filter((c) => c.meta.role === 'host');
  const toHosts = (msg: HostServerMessage): void => { const j = JSON.stringify(msg); for (const h of hosts()) rawSend(h, j); };

  const netStats = (): HostState['stats'] => ({
    conns: conns.size, msgsIn: stats.msgsIn, msgsOut: stats.msgsOut, badMsgs: stats.badMsgs, tooFast: stats.tooFast,
    tickMsMax: stats.tickMsMax, uptimeS: Math.round((Date.now() - stats.startedAt) / 1000),
  });
  const lobbyMsg = (token: string | null): PhoneServerMessage => ({
    t: 'lobby', colors: COLOR_IDS.map((id) => ({ id, ...COLORS[id] })), taken: game.takenColors(token ?? undefined),
    elves: game.elves().length, maxElves: game.maxElves(), phase: game.phase.id, canJoinAsElf: game.phase.id === 'lobby' && game.elves().length < game.maxElves(),
  });
  const worldMsg = (): HostServerMessage => ({ t: 'world', map: game.map, maxElves: game.maxElves(), seed: game.seed });

  function pushScreen(token: string, force = false): void {
    const ws = sockets.get(token);
    const p = game.get(token);
    if (!ws || !p) return;
    let screen;
    try { screen = game.phoneScreen(p); } catch (err) { log('error', 'game', 'phoneScreen', errInfo(err)); return; }
    // Podpis bez odliczania co do ms (inaczej wysyłalibyśmy ekran 20×/s).
    const sig = JSON.stringify({ ...screen, header: { ...screen.header, remainingMs: Math.ceil((screen.header.remainingMs ?? 0) / 1000) } });
    if (!force && lastScreen.get(token) === sig) return;
    lastScreen.set(token, sig);
    toPhone(ws, { t: 'screen', screen });
  }
  const pushAllScreens = (force = false): void => { for (const tok of sockets.keys()) pushScreen(tok, force); };
  const pushLobbyToUnjoined = (): void => {
    for (const c of conns) if (c.meta.role === 'player' && !game.get(c.meta.token)) toPhone(c, lobbyMsg(c.meta.token));
  };
  /** Podepnij połączenie pod gracza (zamyka starsze połączenie tego samego gracza). */
  function bind(ws: Conn, token: string): void {
    const old = sockets.get(token);
    if (old && old !== ws) {
      log('warn', 'net', 'ten sam gracz na dwóch połączeniach, zamykam starsze', { token: token.slice(0, 6) });
      old.meta.token = null;
      old.close(4001, 'replaced');
    }
    sockets.set(token, ws);
  }
  /** Odepnij połączenie od tokenu (gdy klient zmienia token albo się rozłącza). */
  function unbind(ws: Conn): void {
    const tok = ws.meta.token;
    if (tok && sockets.get(tok) === ws) {
      sockets.delete(tok);
      lastScreen.delete(tok);
      game.setConnected(tok, false);
    }
  }

  onProblem((entry) => toHosts({ t: 'problem', entry }));

  // Zdarzenia gry, które telefon ma poczuć.
  const socketOf = (pid: string): Conn | undefined => { const p = game.byId(pid); return p ? sockets.get(p.token) : undefined; };
  game.bus.on('blocked', (e) => toPhone(socketOf(e.pid), { t: 'bump', reason: e.reason }));
  game.bus.on('minigame_rejected', (e) => toPhone(socketOf(e.pid), { t: 'bump', reason: e.reason }));
  game.bus.on('score', (e) => toPhone(socketOf(e.pid), { t: 'buzz', ms: 60 }));
  // Obiekt dodany / usunięty w trakcie gry (zaspa): TV dostaje nową mapę.
  game.bus.on('object_added', () => toHosts(worldMsg()));
  game.bus.on('object_removed', () => toHosts(worldMsg()));
  // Start partii: nowa mapa (B2) trafia na TV przed pierwszym stanem partii.
  game.bus.on('match_start', () => toHosts(worldMsg()));
  game.bus.on('phase', () => {
    for (const ws of sockets.values()) toPhone(ws, { t: 'buzz', ms: 120 });
    pushAllScreens(true);
    pushLobbyToUnjoined();
    if (game.phase.id === 'lobby' || game.round === 1) toHosts(worldMsg());
  });

  // ------------------------------------------------------------------ obsługa wiadomości (już zwalidowanych)
  const handlers: { [T in ClientMessage['t']]: (ws: Conn, msg: Msg<T>) => void } = {
    hello(ws, msg) {
      const m = ws.meta;
      if (msg.role === 'host') {
        if (!m.local && msg.key !== config.hostKey) {
          log('warn', 'net', 'odmowa ekranu gry bez klucza', { conn: m.cid, ip: m.ip });
          m.role = 'rejected';
          toHost(ws, { t: 'error', code: 'host_key', msg: 'Ekran gry wymaga klucza hosta.' });
          ws.close(4003, 'host key');
          return;
        }
        m.role = 'host';
        log('info', 'net', 'ekran gry połączony', { conn: m.cid, via: m.via });
        toHost(ws, worldMsg());
        if (qr) toHost(ws, { t: 'qr', qr });
        toHost(ws, { t: 'problems', list: problems });
        toHost(ws, { t: 'state', state: game.hostState(netStats()) });
        return;
      }
      if (!msg.token) throw new Error('telefon bez tokenu');
      if (m.token && m.token !== msg.token) unbind(ws); // klient zmienił token: stary gracz już nie jest tu sterowany
      m.role = 'player';
      m.token = msg.token;
      log('info', 'net', 'telefon połączony', { conn: m.cid, via: m.via, ua: msg.ua.slice(0, 80) });
      const p = game.get(m.token);
      if (!p) { toPhone(ws, lobbyMsg(m.token)); return; }
      bind(ws, m.token);
      game.setConnected(m.token, true);
      log('info', 'game', `powrót gracza ${p.nick}`);
      toPhone(ws, { t: 'joined', nick: p.nick, color: p.color, role: p.role });
      pushScreen(m.token, true);
    },

    profile(ws, msg) {
      const m = ws.meta;
      if (m.role !== 'player' || !m.token) throw new Error('profile przed hello');
      const r = game.setProfile(m.token, msg.nick, msg.color, msg.role);
      if ('error' in r) {
        toPhone(ws, r.error.code === 'full' ? { t: 'full', maxElves: game.maxElves() } : { t: 'error', ...r.error });
        log('info', 'game', `profil odrzucony: ${r.error.code}`, { conn: m.cid });
        toPhone(ws, lobbyMsg(m.token));
        return;
      }
      bind(ws, m.token);
      game.setConnected(m.token, true);
      log('info', 'game', `${r.created ? 'nowy' : 'zmiana profilu'}: ${r.player.nick} (${r.player.color}, ${r.player.role})`, { players: game.players.size });
      toPhone(ws, { t: 'joined', nick: r.player.nick, color: r.player.color, role: r.player.role });
      pushScreen(m.token, true);
      pushLobbyToUnjoined();
    },

    move(ws, msg) {
      const res = game.move(ws.meta.token ?? '', msg.dir);
      if (res === 'not_joined') {
        // Lud (widz) też dostaje 'not_joined' z ruchu: nie wyrzucamy go do ekranu profilu.
        if (game.get(ws.meta.token)) return;
        toPhone(ws, { t: 'error', code: 'not_joined', msg: t('gra.dolaczanie.najpierwDolacz') });
        toPhone(ws, lobbyMsg(ws.meta.token));
        return;
      }
      if (res === 'too_fast') { stats.tooFast++; return; }
      if (res === 'bump') toPhone(ws, { t: 'bump', reason: 'przeszkoda' });
      if (ws.meta.token) pushScreen(ws.meta.token);
    },

    stick(ws, msg) {
      // Ruch ciągły: bez odpowiedzi (wiadomość co ~100 ms); ekran telefonu odświeża pętla taktu.
      const res = game.stick(ws.meta.token ?? '', msg.x, msg.y);
      if (res === 'not_joined' && !game.get(ws.meta.token)) toPhone(ws, { t: 'error', code: 'not_joined', msg: t('gra.dolaczanie.najpierwDolacz') });
    },

    action(ws) {
      const r = game.action(ws.meta.token ?? '');
      if (r === 'not_joined') return;
      if (ws.meta.token) pushScreen(ws.meta.token);
    },

    choose(ws, msg) {
      const r = game.choose(ws.meta.token ?? '', msg.id);
      if (r === 'invalid') toPhone(ws, { t: 'error', code: 'choice', msg: t('gra.telefon.nieMoznaWybrac') });
      if (ws.meta.token) pushScreen(ws.meta.token);
    },

    minigame_done(ws, msg) {
      game.minigameDone(ws.meta.token ?? '', msg.attempt);
      if (ws.meta.token) pushScreen(ws.meta.token, true);
    },

    minigame_cancel(ws, msg) {
      const p = game.get(ws.meta.token);
      if (p?.minigame?.attempt === msg.attempt) game.cancelMinigame(p, 'przerwana na telefonie');
      if (ws.meta.token) pushScreen(ws.meta.token, true);
    },

    pong(ws, msg) {
      ws.meta.rtt = Date.now() - msg.ts;
      const p = game.get(ws.meta.token);
      if (p && sockets.get(p.token) === ws) p.rtt = ws.meta.rtt;
    },

    log(ws, msg) {
      const m = ws.meta;
      // Limit: telefon nie może zasypać logu i panelu problemów na TV.
      const now = Date.now();
      if (now - m.logWindowAt > 10_000) { m.logWindowAt = now; m.logCount = 0; }
      if (++m.logCount > config.clientLogsPer10s) { if (m.logCount === config.clientLogsPer10s + 1) log('warn', 'net', 'za dużo logów od klienta, pomijam', { conn: m.cid }); return; }
      const who = m.role === 'player' ? `phone:${game.get(m.token)?.nick ?? m.cid}` : `${m.role ?? 'klient'}:${m.cid}`;
      log(msg.level, who, msg.msg.slice(0, 500), msg.data);
    },

    shot(ws, msg) {
      if (ws.meta.role !== 'host') throw new Error('shot od nie-hosta');
      const match = /^data:image\/(png|jpeg);base64,(.+)$/.exec(msg.data);
      if (!match) throw new Error('zły format zrzutu');
      const file = path.join(config.logDir, `shot-${new Date().toISOString().replace(/[:.]/g, '-')}.${match[1] === 'png' ? 'png' : 'jpg'}`);
      fs.writeFile(file, Buffer.from(match[2] ?? '', 'base64'), (err) => {
        if (err) log('error', 'debug', 'nie zapisano zrzutu', errInfo(err));
        for (const res of pendingShots.splice(0)) res.writeHead(err ? 500 : 200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(err ? 'błąd' : file);
      });
    },

    host_cmd(ws, msg) {
      if (ws.meta.role !== 'host') throw new Error('host_cmd od nie-hosta');
      let r: CmdResult;
      if (msg.cmd === 'next') {
        if (game.phase.id === 'lobby') r = command({ cmd: 'start' });
        else if (game.phase.id === 'wigilia') r = command({ cmd: 'lobby' });
        else r = { ok: false, error: t('gra.ekran.dalejPartiaTrwa') };
      } else if (msg.cmd === 'random_map_on' || msg.cmd === 'random_map_off') {
        r = command({ cmd: 'random_map', on: msg.cmd === 'random_map_on' });
      } else if (msg.cmd === 'set') {
        r = msg.setting && msg.value !== undefined ? command({ cmd: 'set', setting: msg.setting, value: msg.value }) : { ok: false, error: 'set bez ustawienia' };
      } else if (msg.cmd === 'add_bot') {
        r = game.phase.id === 'lobby' ? command({ cmd: 'add_bot' }) : { ok: false, error: t('gra.ekran.botyTylkoWLobby') };
      } else if (msg.cmd === 'kick') {
        r = msg.pid ? command({ cmd: 'kick', pid: msg.pid }) : { ok: false, error: 'kick bez pid' };
      } else r = command({ cmd: msg.cmd });
      if (!r.ok) toHost(ws, { t: 'error', code: 'cmd', msg: r.error });
    },
  };

  /** Komendy z ekranu gry i panelu /admin (wejście już zwalidowane schematem AdminCmd). */
  function command(c: AdminCmd): CmdResult {
    log('info', 'cmd', c.cmd, Object.keys(c).length > 1 ? c : undefined);
    game.emit('admin', { cmd: c.cmd });
    const err = (e: string | null): CmdResult => (e ? { ok: false, error: e } : { ok: true });
    switch (c.cmd) {
      case 'start': return err(game.start());
      case 'skip': return err(game.skip());
      case 'pause': game.setPaused(true); return { ok: true };
      case 'resume': game.setPaused(false); return { ok: true };
      case 'lobby': game.toLobby(); return { ok: true };
      case 'reset':
        for (const ws of sockets.values()) toPhone(ws, { t: 'reset' });
        sockets.clear();
        lastScreen.clear();
        game.reset();
        log('warn', 'game', 'reset gry');
        pushLobbyToUnjoined();
        return { ok: true };
      case 'kick_disconnected':
        for (const p of game.playersList()) {
          if (p.connected || p.isBot) continue;
          game.remove(p.token);
          sockets.delete(p.token);
          lastScreen.delete(p.token);
          log('info', 'game', `usunięto rozłączonego: ${p.nick}`);
        }
        pushLobbyToUnjoined();
        return { ok: true };
      case 'kick': {
        // Tylko w lobby: w trakcie partii wyrzucenie zepsułoby głosowanie (werdykt) i worki z prezentami.
        if (game.phase.id !== 'lobby') return { ok: false, error: t('gra.ekran.wyrzucTylkoWLobby') };
        const p = game.byId(c.pid);
        if (!p) return { ok: false, error: 'nie ma gracza' };
        const ws = sockets.get(p.token);
        game.remove(p.token);
        sockets.delete(p.token);
        lastScreen.delete(p.token);
        log('info', 'game', `wyrzucono z lobby: ${p.nick}`);
        // Połączenie zostaje otwarte (ws.meta.token bez gracza): telefon dostaje komunikat, a pushLobbyToUnjoined
        // poniżej wysyła mu 'lobby' = powrót do ekranu profilu, skąd może dołączyć ponownie.
        toPhone(ws, { t: 'error', code: 'kicked', msg: t('gra.dolaczanie.wyrzuconyPrzezProwadzacego') });
        pushLobbyToUnjoined();
        return { ok: true };
      }
      case 'add_bot': { const r = addBot(game); pushLobbyToUnjoined(); return 'error' in r ? { ok: false, error: r.error } : { ok: true }; }
      case 'remove_bots': for (const p of game.playersList()) if (p.isBot) game.remove(p.token); pushLobbyToUnjoined(); return { ok: true };
      case 'new_map':
        if (game.phase.id !== 'lobby') return { ok: false, error: 'nowa mapa tylko w lobby' };
        game.chooseMap(generateMap(c.seed ?? Math.floor(Math.random() * 1e9), mapFallback));
        toHosts(worldMsg());
        return { ok: true };
      case 'random_map': {
        const e = game.setRandomMap(c.on, Math.floor(Math.random() * 1e9));
        if (e) return { ok: false, error: e };
        toHosts(worldMsg());
        pushLobbyToUnjoined(); // liczba miejsc dla elfów zależy od mapy
        return { ok: true };
      }
      case 'set': return err(game.setSetting(c.setting, c.value));
      case 'teleport': return game.teleport(c.pid, c.x, c.y) ? { ok: true } : { ok: false, error: 'pole zajęte albo zły gracz' };
      case 'score': { const p = game.byId(c.pid); if (!p) return { ok: false, error: 'nie ma gracza' }; game.addScore(p, c.delta, 'admin'); return { ok: true }; }
      case 'speed': game.setSpeed(c.value); return { ok: true };
    }
  }

  // ------------------------------------------------------------------ połączenia
  wss.on('connection', (raw: WebSocket, req: IncomingMessage) => {
    const ws = raw as Conn;
    ws.meta = {
      cid: nextCid++, ip: String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress ?? '?'), local: isLocalRequest(req),
      via: req.headers['cf-ray'] ? 'tunel' : 'lan', role: null, token: null, rtt: null, alive: true, logWindowAt: 0, logCount: 0,
    };
    conns.add(ws);
    log('debug', 'net', 'połączenie', { conn: ws.meta.cid, via: ws.meta.via });

    ws.on('message', (data: RawData, isBinary: boolean) => {
      stats.msgsIn++;
      const m = ws.meta;
      const size = Array.isArray(data) ? data.reduce((a, b) => a + b.length, 0) : (data as Buffer).length;
      if (isBinary || (m.role !== 'host' && size > config.playerMaxBytes)) {
        stats.badMsgs++; log('warn', 'net', 'odrzucona wiadomość (binarna albo za duża)', { conn: m.cid, bytes: size }); return;
      }
      let json: unknown;
      try { json = JSON.parse(data.toString()); } catch { stats.badMsgs++; log('warn', 'net', 'niepoprawny JSON', { conn: m.cid }); return; }
      const parsed = parseClientMessage(json);
      if (!parsed.ok) {
        stats.badMsgs++;
        log('warn', 'net', `wiadomość niezgodna z protokołem: ${parsed.error}`, { conn: m.cid });
        rawSend(ws, JSON.stringify({ t: 'error', code: 'bad_msg', msg: parsed.error }));
        return;
      }
      const msg = parsed.msg;
      try {
        if (m.role !== 'host' && !PLAYER_MESSAGE_TYPES.has(msg.t) && msg.t !== 'hello') throw new Error(`niedozwolone dla telefonu: ${msg.t}`);
        (handlers[msg.t] as (ws: Conn, msg: ClientMessage) => void)(ws, msg);
      } catch (e) {
        stats.badMsgs++;
        log('warn', 'net', `odrzucona wiadomość: ${errInfo(e).message}`, { conn: m.cid, t: msg.t });
        rawSend(ws, JSON.stringify({ t: 'error', code: 'bad_msg', msg: errInfo(e).message }));
      }
    });
    ws.on('pong', () => { ws.meta.alive = true; });
    ws.on('error', (e) => log('error', 'net', 'błąd gniazda', { conn: ws.meta.cid, ...errInfo(e) }));
    ws.on('close', (code) => {
      conns.delete(ws);
      const tok = ws.meta.token;
      if (tok && sockets.get(tok) === ws) {
        unbind(ws);
        log('warn', 'net', `rozłączenie gracza ${game.get(tok)?.nick ?? '?'}`, { conn: ws.meta.cid, code });
      } else log('debug', 'net', `rozłączenie ${ws.meta.role ?? '?'}`, { conn: ws.meta.cid, code });
    });
  });
  wss.on('error', (e) => log('error', 'net', 'błąd serwera WebSocket', errInfo(e)));

  // ------------------------------------------------------------------ pętle
  setInterval(() => {
    const t0 = performance.now();
    try { game.tick(); } catch (e) { log('error', 'game', 'tick', errInfo(e)); }
    if (hosts().length) toHosts({ t: 'state', state: game.hostState(netStats()) });
    pushAllScreens();
    const ms = performance.now() - t0;
    if (ms > stats.tickMsMax) stats.tickMsMax = Math.round(ms * 10) / 10;
    if (ms > 30) log('warn', 'perf', `wolny takt gry: ${ms.toFixed(1)} ms`);
  }, config.tickMs);

  setInterval(() => {
    const now = Date.now();
    for (const ws of conns) {
      if (!ws.meta.alive) { log('warn', 'net', 'brak odpowiedzi na ping, zamykam', { conn: ws.meta.cid }); ws.terminate(); continue; }
      ws.meta.alive = false;
      try { ws.ping(); } catch { /* zamknięte */ }
      rawSend(ws, JSON.stringify({ t: 'ping', ts: now, rtt: ws.meta.rtt }));
    }
    const dropped = game.dropStale(config.dropDisconnectedAfterMs);
    for (const p of dropped) log('info', 'game', `usunięto ${p.nick} po czasie bez połączenia`);
    if (dropped.length) pushLobbyToUnjoined();
  }, config.pingEveryMs);

  return {
    command,
    setQr(info) { qr = info; toHosts({ t: 'qr', qr: info }); },
    requestShot(res) {
      const h = hosts()[0];
      if (!h) { res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' }).end('brak otwartego ekranu gry'); return; }
      pendingShots.push(res);
      toHost(h, { t: 'snap' });
      setTimeout(() => { const i = pendingShots.indexOf(res); if (i >= 0) { pendingShots.splice(i, 1); res.writeHead(504).end('ekran gry nie odpowiedział'); } }, 5000);
    },
    netInfo: () => ({ conns: conns.size, hosts: hosts().length, stats: netStats(), qr }),
    counts: () => ({ players: game.players.size, conns: conns.size }),
  };
}
