// Punkt startowy serwera: gra + HTTP + WebSocket + tunel + kod QR.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import type { QrInfo } from '../shared/protocol.ts';
import { config } from './config.ts';
import { log, LOG_FILE, errInfo } from './log.ts';
import { Game } from './game/game.ts';
import { generateMap, loadMapFile } from './game/map.ts';
import { createHub, type Hub } from './hub.ts';
import { createHttpServer } from './http.ts';
import { attachMatchLog } from './matchlog.ts';
import { startTunnel, type TunnelStatus } from './tunnel.ts';

if (!fs.existsSync(path.join(config.publicDir, 'build', 'host.js'))) {
  console.log('\n  Brak zbudowanego klienta (public/build). Uruchom: npm run build (npm start robi to sam).\n');
}

const map = loadMapFile(config.mapFile);
const fallbackMap = loadMapFile(config.fallbackMapFile);
const game = new Game({
  map, seed: config.seed, speed: config.speed,
  mapForMatch: (seed) => generateMap(seed, fallbackMap), randomMap: config.randomMap,
  onError: (e, where) => log('error', 'game', `${where}: ${errInfo(e).message}`, errInfo(e)),
});
const matchLog = attachMatchLog(game);
let hub: Hub | null = null;
const server = createHttpServer({ game: () => game, hub: () => hub!, matchLog: () => matchLog });
hub = createHub(server, game, fallbackMap);

// ------------------------------------------------------------------ adres i kod QR
function lanAddress(): { chosen: string; all: { name: string; address: string }[] } {
  const all: { name: string; address: string }[] = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) for (const a of addrs ?? []) if (a.family === 'IPv4' && !a.internal) all.push({ name, address: a.address });
  const score = (c: { name: string; address: string }): number => (c.name.startsWith('en') ? 2 : 0) + (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(c.address) ? 1 : 0);
  all.sort((a, b) => score(b) - score(a));
  return { chosen: config.hostIp ?? all[0]?.address ?? '127.0.0.1', all };
}
const lan = lanAddress();
const lanJoinUrl = `http://${lan.chosen}:${config.port}/join`;
let tunnelStatus: QrInfo['tunnel'] = config.tunnel ? 'starting' : 'off';

async function publishQr(url: string): Promise<void> {
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#140D06', light: '#FFF6E5' } });
  hub!.setQr({ url, svg, lanUrl: lanJoinUrl, tunnel: tunnelStatus });
}

// ------------------------------------------------------------------ start
let tunnel: { stop(): void } | null = null;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { tunnel?.stop(); log('info', 'server', `stop (${sig})`); process.exit(0); });

server.on('error', (e: NodeJS.ErrnoException) => {
  log('error', 'server', `nie mogę wystartować: ${e.message}`, { code: e.code });
  if (e.code === 'EADDRINUSE') console.log(`Port ${config.port} jest zajęty. Uruchom z innym: PORT=8789 npm start`);
  process.exit(1);
});

await publishQr(lanJoinUrl);
server.listen(config.port, '0.0.0.0', () => {
  log('info', 'server', 'start', { port: config.port, tunnel: config.tunnel, speed: config.speed, seed: config.seed, randomMap: config.randomMap });
  console.log(`\n  Ekran gry (TV):  http://localhost:${config.port}/host`);
  console.log(`  Panel admina:    http://localhost:${config.port}/admin`);
  console.log(`  Telefony w LAN:  ${lanJoinUrl}`);
  console.log(`  Klucz hosta:     ${config.hostKey} (tylko gdy ekran gry jest na innym komputerze)`);
  if (lan.all.length > 1) console.log(`  Inne interfejsy: ${lan.all.map((a) => `${a.name}=${a.address}`).join(', ')} (HOST_IP=... npm start)`);
  console.log(`  Logi:            ${LOG_FILE}`);
  console.log(config.tunnel ? '  Tunel:           uruchamiam…\n' : '  Tunel:           wyłączony (--lan)\n');
  if (!config.tunnel) return;
  tunnel = startTunnel({
    port: config.port,
    bin: config.cloudflared,
    onChange(status: TunnelStatus, url?: string) {
      tunnelStatus = status;
      publishQr(status === 'online' && url ? `${url}/join` : lanJoinUrl).catch((e) => log('error', 'server', 'QR', errInfo(e)));
      if (status === 'online' && url) {
        console.log(`\n  ONLINE, telefony z dowolnej sieci: ${url}/join`);
        console.log(`  Ekran gry z innego komputera:      ${url}/host?key=${config.hostKey}\n`);
      }
    },
  });
});
