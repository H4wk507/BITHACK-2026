// Sieć: połączenia WebSocket, routing wiadomości do gry, rozsyłanie stanu (TV) i ekranów (telefony).
// Protokół opisany w docs/protocol.md.
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { config } from './config.js';
import { log, LEVELS, problems, onProblem } from './log.js';

export function isLocalRequest(req) {
  const a = req.socket.remoteAddress ?? '';
  const loopback = a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  // cloudflared łączy się z localhost, ale dokłada nagłówki Cloudflare.
  return loopback && !(req.headers['cf-ray'] || req.headers['cf-connecting-ip'] || req.headers['cdn-loop']);
}

export function createHub({ server, game }) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: config.hostMaxBytes });
  const conns = new Set();
  const sockets = new Map();     // token gracza -> ws
  const lastScreen = new Map();  // token -> ostatnio wysłany ekran (JSON), żeby nie wysyłać tego samego
  const stats = { msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, startedAt: Date.now(), tickMsMax: 0 };
  const pendingShots = [];
  let qr = {};
  let nextCid = 1;

  // ------------------------------------------------------------ wysyłanie
  function send(ws, msg) {
    if (!ws || ws.readyState !== ws.OPEN) return false;
    try { ws.send(JSON.stringify(msg)); stats.msgsOut++; return true; }
    catch (err) { log('error', 'net', 'send nieudany', { conn: ws.meta?.cid, message: err.message }); return false; }
  }
  const hosts = () => [...conns].filter((c) => c.meta.role === 'host');
  function toHosts(msg) {
    const hs = hosts();
    if (!hs.length) return;
    const raw = JSON.stringify(msg);
    for (const ws of hs) if (ws.readyState === ws.OPEN) { ws.send(raw); stats.msgsOut++; }
  }
  function hostState() {
    return { t: 'state', ...game.hostState(), stats: { ...stats, conns: conns.size, uptimeS: Math.round((Date.now() - stats.startedAt) / 1000) } };
  }
  function lobbyMsg(token) {
    return { t: 'lobby', colors: game.world().colors, taken: game.takenColors(token), count: game.players.size, maxPlayers: game.maxPlayers,
             phase: game.phase.id };
  }
  /** Ekran telefonu: wysyłany tylko, gdy się zmienił (pomijamy pole z odliczaniem). */
  function pushScreen(token, force = false) {
    const ws = sockets.get(token);
    const p = game.get(token);
    if (!ws || !p) return;
    let screen;
    try { screen = game.phoneScreen(p); } catch (err) { log('error', 'game', `phoneScreen: ${err.message}`, { stack: err.stack }); return; }
    const sig = JSON.stringify({ ...screen, header: { ...screen.header, remainingMs: Math.ceil((screen.header.remainingMs ?? 0) / 1000) } });
    if (!force && lastScreen.get(token) === sig) return;
    lastScreen.set(token, sig);
    send(ws, { t: 'screen', screen });
  }
  function pushAllScreens(force = false) { for (const tok of sockets.keys()) pushScreen(tok, force); }
  function pushLobbyToUnjoined() {
    for (const ws of conns) if (ws.meta.role === 'player' && ws.meta.token && !game.get(ws.meta.token)) send(ws, lobbyMsg(ws.meta.token));
  }

  onProblem((entry) => toHosts({ t: 'problem', entry }));

  // Zdarzenia gry, które telefon ma poczuć (wibracja).
  game.bus.on('blocked', (e) => { const p = game.byId(e.pid); if (p) send(sockets.get(p.token), { t: 'bump', reason: e.reason }); });
  for (const type of ['mined', 'packed', 'stored', 'stashed', 'coal_delivered']) {
    game.bus.on(type, (e) => { const p = game.byId(e.pid); if (p) send(sockets.get(p.token), { t: 'buzz', ms: 40, event: type }); });
  }
  game.bus.on('pack_miss', (e) => { const p = game.byId(e.pid); if (p) send(sockets.get(p.token), { t: 'bump', reason: 'pudło' }); });
  game.bus.on('phase', () => { for (const ws of sockets.values()) send(ws, { t: 'buzz', ms: 120, event: 'phase' }); pushAllScreens(true); pushLobbyToUnjoined(); });

  // ------------------------------------------------------------ obsługa wiadomości
  const handlers = {
    hello(ws, msg) {
      const m = ws.meta;
      m.role = msg.role === 'host' ? 'host' : 'player';
      m.ua = String(msg.ua ?? '').slice(0, 200);
      log('info', 'net', `hello ${m.role}`, { conn: m.cid, via: m.via, ua: m.ua.slice(0, 80) });
      if (m.role === 'host') {
        if (!m.local && msg.key !== config.hostKey) {
          log('warn', 'net', 'odmowa hosta bez klucza', { conn: m.cid, ip: m.ip });
          m.role = 'rejected';
          send(ws, { t: 'error', code: 'host_key', msg: 'Ekran gry wymaga klucza hosta.' });
          ws.close(4003, 'host key');
          return;
        }
        send(ws, { t: 'world', ...game.world() });
        send(ws, { t: 'qr', ...qr });
        send(ws, { t: 'problems', list: problems });
        send(ws, hostState());
        return;
      }
      if (typeof msg.token !== 'string' || !/^[a-z0-9]{8,40}$/i.test(msg.token)) throw new Error('zły token');
      m.token = msg.token;
      const p = game.get(m.token);
      if (!p) { send(ws, lobbyMsg(m.token)); return; }
      const old = sockets.get(m.token);
      if (old && old !== ws && old.readyState === old.OPEN) {
        log('warn', 'net', 'ten sam gracz na dwóch połączeniach, zamykam starsze', { nick: p.nick });
        old.close(4001, 'replaced');
      }
      sockets.set(m.token, ws);
      game.setConnected(m.token, true);
      log('info', 'game', `powrót gracza ${p.nick}`);
      send(ws, { t: 'joined', you: { nick: p.nick, color: p.color } });
      pushScreen(m.token, true);
    },

    profile(ws, msg) {
      const m = ws.meta;
      if (m.role !== 'player' || !m.token) throw new Error('profile przed hello');
      const r = game.setProfile(m.token, msg.nick, msg.color);
      if (r.error) {
        send(ws, r.error.code === 'full' ? { t: 'full', maxPlayers: game.maxPlayers } : { t: 'error', ...r.error });
        log('info', 'game', `profil odrzucony: ${r.error.code}`, { conn: m.cid });
        if (r.error.code === 'color_taken') send(ws, lobbyMsg(m.token));
        return;
      }
      sockets.set(m.token, ws);
      game.setConnected(m.token, true);
      log('info', 'game', r.created ? `nowy gracz ${r.player.nick} (${r.player.color})` : `zmiana profilu: ${r.player.nick}`, { players: game.players.size });
      send(ws, { t: 'joined', you: { nick: r.player.nick, color: r.player.color } });
      pushScreen(m.token, true);
      pushLobbyToUnjoined();
    },

    move(ws, msg) {
      const res = game.move(ws.meta.token, msg.dir);
      if (res === 'not_joined') return send(ws, { t: 'error', code: 'not_joined', msg: 'Najpierw dołącz do gry.' });
      if (res === 'too_fast') { stats.tooFast++; return; }
      if (res === 'bump') send(ws, { t: 'bump', reason: 'przeszkoda' });
      pushScreen(ws.meta.token);
    },

    tap(ws) { if (game.action(ws.meta.token) !== 'not_joined') pushScreen(ws.meta.token); },

    choose(ws, msg) {
      const r = game.choose(ws.meta.token, msg.id);
      if (r === 'invalid') send(ws, { t: 'error', code: 'choice', msg: 'Nie można tego wybrać.' });
      pushScreen(ws.meta.token);
    },

    pong(ws, msg) {
      if (typeof msg.ts !== 'number') throw new Error('pong bez ts');
      ws.meta.rtt = Date.now() - msg.ts;
      const p = ws.meta.token && game.get(ws.meta.token);
      if (p && sockets.get(ws.meta.token) === ws) p.rtt = ws.meta.rtt;
    },

    log(ws, msg) {
      const m = ws.meta;
      const who = m.role === 'player' ? `phone:${game.get(m.token)?.nick ?? m.cid}` : `${m.role ?? 'client'}:${m.cid}`;
      log(LEVELS.includes(msg.level) ? msg.level : 'info', who, String(msg.msg ?? '').slice(0, 500), msg.data);
    },

    shot(ws, msg) {
      if (ws.meta.role !== 'host') throw new Error('shot od nie-hosta');
      const match = /^data:image\/(png|jpeg);base64,(.+)$/.exec(String(msg.data ?? ''));
      if (!match) throw new Error('zły format zrzutu');
      const file = path.join(config.logDir, `shot-${new Date().toISOString().replace(/[:.]/g, '-')}.${match[1] === 'png' ? 'png' : 'jpg'}`);
      fs.writeFile(file, Buffer.from(match[2], 'base64'), (err) => {
        if (err) log('error', 'debug', 'nie zapisano zrzutu', { message: err.message });
        for (const res of pendingShots.splice(0)) res.writeHead(err ? 500 : 200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(err ? 'błąd' : file);
      });
    },

    host_cmd(ws, msg) {
      if (ws.meta.role !== 'host') throw new Error('host_cmd od nie-hosta');
      const r = command(msg);
      if (r.error) send(ws, { t: 'error', code: 'cmd', msg: r.error });
    },
  };
  const PLAYER_ALLOWED = new Set(['hello', 'profile', 'move', 'tap', 'choose', 'pong', 'log']);

  /** Komendy z ekranu TV i z panelu /admin. Zwraca { ok } albo { error }. */
  function command(msg) {
    const { cmd } = msg;
    log('info', 'cmd', cmd, Object.keys(msg).length > 2 ? msg : undefined);
    switch (cmd) {
      case 'start': { const e = game.start(); return e ? { error: e } : { ok: true }; }
      case 'next': // klawisz S: start w lobby, nowa partia po Wigilii, w trakcie nic
        if (game.phase.id === 'lobby') { const e = game.start(); return e ? { error: e } : { ok: true }; }
        if (game.phase.id === 'koniec') { game.toLobby(); return { ok: true }; }
        return { error: 'partia trwa (pomiń fazę w /admin)' };
      case 'skip': game.skip(); return { ok: true };
      case 'pause': game.setPaused(true); return { ok: true };
      case 'resume': game.setPaused(false); return { ok: true };
      case 'lobby': game.toLobby(); return { ok: true };
      case 'reset':
        for (const ws of sockets.values()) send(ws, { t: 'reset' });
        sockets.clear(); lastScreen.clear();
        game.reset();
        log('warn', 'game', 'reset gry');
        pushLobbyToUnjoined();
        return { ok: true };
      case 'kick_disconnected':
        for (const [tok, p] of game.players) if (!p.connected && !p.isBot) { game.players.delete(tok); sockets.delete(tok); }
        return { ok: true };
      case 'add_bot': { const r = game.addBot(msg.role); return r.error ? { error: r.error } : { ok: true }; }
      case 'remove_bots': game.removeBots(); return { ok: true };
      case 'give': game.give(msg.pid, msg.item); return { ok: true };
      case 'teleport': return game.teleport(msg.pid, Number(msg.x), Number(msg.y)) ? { ok: true } : { error: 'pole zajęte' };
      case 'heat': game.eco.heat = Math.max(0, Math.min(game.balance.heatMax, Number(msg.value) || 0)); return { ok: true };
      case 'sack': { const p = game.byId(msg.pid); if (p) p.sack = Math.max(0, p.sack + (Number(msg.delta) || 0)); return { ok: true }; }
      case 'speed': game.speed = Math.max(0.25, Math.min(20, Number(msg.value) || 1)); return { ok: true };
      default: return { error: `nieznana komenda: ${cmd}` };
    }
  }

  // ------------------------------------------------------------ połączenia
  wss.on('connection', (ws, req) => {
    ws.meta = { cid: nextCid++, ip: req.headers['cf-connecting-ip'] || req.socket.remoteAddress, local: isLocalRequest(req),
                via: req.headers['cf-ray'] ? 'tunel' : 'lan', role: null, token: null, rtt: null, alive: true };
    conns.add(ws);
    log('debug', 'net', 'połączenie', { conn: ws.meta.cid, via: ws.meta.via });

    ws.on('message', (data, isBinary) => {
      stats.msgsIn++;
      const m = ws.meta;
      if (isBinary || (m.role !== 'host' && data.length > config.playerMaxBytes)) {
        stats.badMsgs++; log('warn', 'net', 'odrzucona wiadomość (binarna albo za duża)', { conn: m.cid, bytes: data.length }); return;
      }
      let msg;
      try { msg = JSON.parse(data); } catch { stats.badMsgs++; log('warn', 'net', 'niepoprawny JSON', { conn: m.cid }); return; }
      const handler = handlers[msg?.t];
      try {
        if (!handler) throw new Error(`nieznany typ: ${msg?.t}`);
        if (m.role !== 'host' && !PLAYER_ALLOWED.has(msg.t)) throw new Error(`niedozwolone: ${msg.t}`);
        handler(ws, msg);
      } catch (err) {
        stats.badMsgs++;
        log('warn', 'net', `odrzucona wiadomość: ${err.message}`, { conn: m.cid, t: msg?.t });
        send(ws, { t: 'error', code: 'bad_msg', msg: err.message });
      }
    });
    ws.on('pong', () => { ws.meta.alive = true; });
    ws.on('error', (err) => log('error', 'net', 'błąd gniazda', { conn: ws.meta.cid, message: err.message }));
    ws.on('close', (code) => {
      conns.delete(ws);
      const tok = ws.meta.token;
      if (tok && sockets.get(tok) === ws) {
        sockets.delete(tok);
        lastScreen.delete(tok);
        game.setConnected(tok, false);
        log('warn', 'net', `rozłączenie gracza ${game.get(tok)?.nick ?? '?'}`, { conn: ws.meta.cid, code });
      } else {
        log('debug', 'net', `rozłączenie ${ws.meta.role ?? '?'}`, { conn: ws.meta.cid, code });
      }
    });
  });
  wss.on('error', (err) => log('error', 'net', 'błąd serwera WebSocket', { message: err.message }));

  // ------------------------------------------------------------ pętle
  // Takt gry: symulacja + stan do TV + zmienione ekrany telefonów.
  setInterval(() => {
    const t0 = performance.now();
    try { game.tick(); } catch (err) { log('error', 'game', `tick: ${err.message}`, { stack: err.stack }); }
    toHosts(hostState());
    pushAllScreens();
    const ms = performance.now() - t0;
    if (ms > stats.tickMsMax) stats.tickMsMax = Math.round(ms * 10) / 10;
    if (ms > 30) log('warn', 'perf', `wolny takt gry: ${ms.toFixed(1)} ms`);
  }, config.tickMs);

  // Ping: RTT (aplikacyjny) + wykrywanie martwych połączeń (protokołowy).
  setInterval(() => {
    const now = Date.now();
    for (const ws of conns) {
      if (!ws.meta.alive) { log('warn', 'net', 'brak odpowiedzi na ping, zamykam', { conn: ws.meta.cid }); ws.terminate(); continue; }
      ws.meta.alive = false;
      try { ws.ping(); } catch {}
      send(ws, { t: 'ping', ts: now, rtt: ws.meta.rtt });
    }
    for (const p of game.dropStale(config.dropDisconnectedAfterMs)) log('info', 'game', `usunięto ${p.nick} po czasie bez połączenia`);
  }, config.pingEveryMs);

  return {
    command,
    setQr(info) { qr = info; toHosts({ t: 'qr', ...qr }); },
    requestShot(res) {
      const h = hosts()[0];
      if (!h) { res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' }).end('brak otwartego ekranu gry'); return; }
      pendingShots.push(res);
      send(h, { t: 'snap' });
      setTimeout(() => { const i = pendingShots.indexOf(res); if (i >= 0) { pendingShots.splice(i, 1); res.writeHead(504).end('ekran gry nie odpowiedział'); } }, 5000);
    },
    netInfo: () => ({ conns: conns.size, hosts: hosts().length, stats, qr: { url: qr.url, tunnel: qr.tunnel, lanUrl: qr.lanUrl } }),
    counts: () => ({ players: game.players.size, conns: conns.size }),
  };
}
