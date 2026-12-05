// Punkt startowy: HTTP (strony, /log, /health, /debug) + hub WebSocket + tunel.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import { config } from './config.js';
import { log, LOG_FILE, LEVELS } from './log.js';
import { Game } from './game/game.js';
import { createHub, isLocalRequest } from './hub.js';
import { startTunnel } from './tunnel.js';
import { attachMatchLog } from './matchlog.js';
import { problems } from './log.js';

const map = JSON.parse(fs.readFileSync(path.join(config.root, 'content/map.json'), 'utf8'));
const game = new Game({
  map, maxPlayers: config.maxPlayers, seed: config.seed, speed: config.speed,
  onError: (err, where) => log('error', 'game', `${where}: ${err.message}`, { stack: err.stack }),
});
const matchLog = attachMatchLog(game);

// ---------------------------------------------------------------- HTTP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const beaconLimit = { minute: 0, count: 0 };

function serveFile(res, rel) {
  const file = path.normalize(path.join(config.publicDir, rel));
  if (!file.startsWith(config.publicDir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404).end('404'); log('warn', 'http', `404 ${rel}`); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}

function handleBeacon(req, res) {
  // Zapasowa droga dla błędów z przeglądarek, gdy WebSocket nie działa. Publiczna przez tunel, więc z limitem.
  const minute = Math.floor(Date.now() / 60000);
  if (beaconLimit.minute !== minute) Object.assign(beaconLimit, { minute, count: 0 });
  if (++beaconLimit.count > 120) { res.writeHead(429).end(); return; }
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 16_000) req.destroy(); });
  req.on('end', () => {
    try {
      const items = JSON.parse(body);
      for (const it of [].concat(items)) log(LEVELS.includes(it.level) ? it.level : 'info', `beacon:${it.who ?? '?'}`, String(it.msg ?? '').slice(0, 500), it.data);
    } catch (err) { log('warn', 'http', 'zły /log', { message: err.message }); }
    res.writeHead(204).end();
  });
}

function readJson(req, cb) {
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 16_000) req.destroy(); });
  req.on('end', () => { try { cb(null, JSON.parse(body || '{}')); } catch (err) { cb(err); } });
}

let hub;
const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  try {
    if (req.method === 'POST' && pathname === '/log') return handleBeacon(req, res);
    if (pathname === '/') { res.writeHead(302, { Location: isLocalRequest(req) ? '/host' : '/join' }).end(); return; }
    if (pathname === '/host') return serveFile(res, 'host.html');
    if (pathname === '/join' || pathname === '/j') return serveFile(res, 'join.html');
    if (pathname === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, ...hub.counts() })); return; }
    if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    if (pathname.startsWith('/admin') || pathname.startsWith('/debug/')) {
      if (!isLocalRequest(req)) { res.writeHead(403).end('tylko lokalnie'); return; }
    }
    if (pathname === '/admin') return serveFile(res, 'admin.html');
    if (pathname === '/admin/state') {
      const body = { game: game.adminState(), net: hub.netInfo(), recent: matchLog.recent.slice(-40), matchFile: matchLog.file(),
                     problems: problems.slice(-15), logFile: LOG_FILE, hostKey: config.hostKey };
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
      return;
    }
    if (pathname === '/admin/cmd' && req.method === 'POST') {
      readJson(req, (err, msg) => {
        const r = err ? { error: err.message } : hub.command(msg);
        res.writeHead(r.error ? 400 : 200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(r));
      });
      return;
    }
    if (pathname.startsWith('/debug/')) {
      if (!isLocalRequest(req)) { res.writeHead(403).end('tylko lokalnie'); return; }
      if (pathname === '/debug/snapshot') return hub.requestShot(res);
      if (pathname === '/debug/hostkey') { res.writeHead(200).end(config.hostKey); return; }
      res.writeHead(404).end(); return;
    }
    return serveFile(res, pathname.slice(1));
  } catch (err) {
    log('error', 'http', 'błąd obsługi żądania', { url: req.url, message: err.message, stack: err.stack });
    res.writeHead(500).end();
  }
});
server.on('clientError', (err, socket) => { log('debug', 'http', 'clientError', { message: err.message }); socket.destroy(); });
hub = createHub({ server, game });

// ---------------------------------------------------------------- adres i kod QR
function lanAddress() {
  const all = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) if (a.family === 'IPv4' && !a.internal) all.push({ name, address: a.address });
  }
  const score = (c) => (c.name.startsWith('en') ? 2 : 0) + (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(c.address) ? 1 : 0);
  all.sort((a, b) => score(b) - score(a));
  return { chosen: config.hostIp || all[0]?.address || '127.0.0.1', all };
}
const lan = lanAddress();
const lanJoinUrl = `http://${lan.chosen}:${config.port}/join`;
let tunnelStatus = config.tunnel ? 'starting' : 'off';

async function publishQr(url) {
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#140D06', light: '#FFF6E5' } });
  hub.setQr({ url, svg, lanUrl: lanJoinUrl, tunnel: tunnelStatus });
}

// ---------------------------------------------------------------- start
let tunnel = null;
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { tunnel?.stop(); log('info', 'server', `stop (${sig})`); process.exit(0); });

server.on('error', (err) => {
  log('error', 'server', `nie mogę wystartować: ${err.message}`, { code: err.code });
  if (err.code === 'EADDRINUSE') console.log(`Port ${config.port} jest zajęty. Uruchom z innym: PORT=8788 npm start`);
  process.exit(1);
});

await publishQr(lanJoinUrl);
server.listen(config.port, '0.0.0.0', () => {
  log('info', 'server', 'start', { port: config.port, maxPlayers: config.maxPlayers, tunnel: config.tunnel, speed: config.speed, seed: config.seed });
  console.log(`\n  Ekran gry (TV):  http://localhost:${config.port}/host`);
  console.log(`  Panel admina:    http://localhost:${config.port}/admin`);
  console.log(`  Telefony w LAN:  ${lanJoinUrl}`);
  console.log(`  Klucz hosta:     ${config.hostKey} (tylko gdy ekran gry jest na innym komputerze)`);
  if (lan.all.length > 1) console.log(`  Inne interfejsy: ${lan.all.map((a) => `${a.name}=${a.address}`).join(', ')} (HOST_IP=... npm start)`);
  console.log(`  Logi:            ${LOG_FILE}`);
  console.log(config.tunnel ? '  Tunel:           uruchamiam…\n' : '  Tunel:           wyłączony (TUNNEL=0)\n');
  if (!config.tunnel) return;
  tunnel = startTunnel({
    port: config.port,
    bin: config.cloudflared,
    onChange(status, url) {
      tunnelStatus = status;
      publishQr(status === 'online' ? `${url}/join` : lanJoinUrl).catch((err) => log('error', 'server', 'QR', { message: err.message }));
      if (status === 'online') {
        console.log(`\n  ONLINE, telefony z dowolnej sieci: ${url}/join`);
        console.log(`  Ekran gry z innego komputera:      ${url}/host?key=${config.hostKey}\n`);
      }
    },
  });
});
