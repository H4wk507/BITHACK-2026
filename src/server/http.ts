// HTTP: strony (public/), zbudowany JS klientów (public/build/), /health, zapasowe logi z przeglądarek (/log),
// panel /admin (tylko lokalnie), podgląd grafik /podglad (tylko lokalnie) i /debug/* (tylko lokalnie).
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { z } from 'zod';
import { LOG_LEVELS } from '../shared/constants.ts';
import { AdminCmdSchema, type AdminState } from '../shared/protocol.ts';
import { config } from './config.ts';
import { log, LOG_FILE, problems, errInfo } from './log.ts';
import type { Game } from './game/game.ts';
import type { Hub } from './hub.ts';
import { isLocalRequest } from './hub.ts';
import type { MatchLogEntry } from './matchlog.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2',
};
const BeaconSchema = z.array(z.object({ level: z.enum(LOG_LEVELS), msg: z.string().max(2000), data: z.unknown().optional(), who: z.string().max(60).optional() })).max(50);

export function createHttpServer(deps: { game: () => Game; hub: () => Hub; matchLog: () => { recent: MatchLogEntry[]; file(): string | null } }): http.Server {
  const beaconLimit = { minute: 0, count: 0 };

  const send = (res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
  };
  const json = (res: ServerResponse, status: number, body: unknown): void => send(res, status, JSON.stringify(body), 'application/json; charset=utf-8');

  function serveFile(res: ServerResponse, rel: string): void {
    const file = path.normalize(path.join(config.publicDir, rel));
    if (!file.startsWith(config.publicDir + path.sep)) return send(res, 403, 'forbidden');
    fs.readFile(file, (err, buf) => {
      if (err) { send(res, 404, '404'); log('warn', 'http', `404 ${rel}`); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(buf);
    });
  }

  function readBody(req: IncomingMessage, max: number, cb: (err: Error | null, body: string) => void): void {
    let body = '';
    let tooBig = false;
    req.on('data', (c: Buffer) => { body += c.toString(); if (body.length > max) { tooBig = true; req.destroy(); } });
    req.on('end', () => cb(tooBig ? new Error('za duże') : null, body));
    req.on('error', (e) => cb(e, ''));
  }

  /** Czas ostatniej zmiany każdego PNG i JSON-a w public/assets (/podglad odświeża się po zapisie w LibreSprite). Kilkadziesiąt plików – stat na żądanie. */
  function assetTimes(): Record<string, number> {
    const root = path.join(config.publicDir, 'assets');
    const out: Record<string, number> = {};
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) walk(abs);
        else if (/\.(png|json)$/.test(e.name)) out[path.relative(root, abs).split(path.sep).join('/')] = Math.round(fs.statSync(abs).mtimeMs);
      }
    };
    walk(root);
    return out;
  }

  /** Komendy admina tylko z panelu: JSON + Origin z localhost (chroni przed obcą stroną otwartą w przeglądarce). */
  function adminRequestOk(req: IncomingMessage): string | null {
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return 'wymagany Content-Type: application/json';
    const origin = req.headers.origin;
    if (origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return `obcy Origin: ${origin}`;
    return null;
  }

  return http.createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://x');
    try {
      if (req.method === 'POST' && pathname === '/log') {
        const minute = Math.floor(Date.now() / 60000);
        if (beaconLimit.minute !== minute) { beaconLimit.minute = minute; beaconLimit.count = 0; }
        if (++beaconLimit.count > config.beaconsPerMinute) return send(res, 429, 'za dużo');
        return readBody(req, 16_000, (err, body) => {
          if (!err) {
            try {
              const items = BeaconSchema.parse(JSON.parse(body));
              for (const it of items) log(it.level, `beacon:${it.who ?? '?'}`, it.msg, it.data);
            } catch (e) { log('warn', 'http', 'zły /log', errInfo(e)); }
          }
          res.writeHead(204).end();
        });
      }
      if (pathname === '/') { res.writeHead(302, { Location: isLocalRequest(req) ? '/host' : '/join' }).end(); return; }
      if (pathname === '/host') return serveFile(res, 'host.html');
      if (pathname === '/join' || pathname === '/j') return serveFile(res, 'join.html');
      if (pathname === '/teaser') return serveFile(res, 'teaser.html'); // zwiastun 30 s (docs/PREZENTACJA.md)
      if (pathname === '/health') return json(res, 200, { ok: true, ...deps.hub().counts() });
      if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }

      // Podgląd grafik dla grafików (strona public/podglad.html): bez gry, tylko lokalnie – jak panel admina.
      if (pathname === '/podglad' || pathname.startsWith('/podglad/')) {
        if (!isLocalRequest(req)) return send(res, 403, 'tylko lokalnie');
        if (pathname === '/podglad') return serveFile(res, 'podglad.html');
        if (pathname === '/podglad/zmiany') return json(res, 200, { files: assetTimes() });
        return send(res, 404, '404');
      }
      if (pathname.startsWith('/admin') || pathname.startsWith('/debug/')) {
        if (!isLocalRequest(req)) return send(res, 403, 'tylko lokalnie');
        if (pathname === '/admin') return serveFile(res, 'admin.html');
        if (pathname === '/admin/state') {
          const ml = deps.matchLog();
          const state: AdminState = { game: deps.game().adminState(), net: deps.hub().netInfo(), recent: ml.recent.slice(-40), matchFile: ml.file(), problems: problems.slice(-15), logFile: LOG_FILE, hostKey: config.hostKey };
          return json(res, 200, state);
        }
        if (pathname === '/admin/cmd' && req.method === 'POST') {
          const bad = adminRequestOk(req);
          if (bad) { log('warn', 'http', `odrzucona komenda admina: ${bad}`); return json(res, 403, { ok: false, error: bad }); }
          return readBody(req, 4000, (err, body) => {
            if (err) return json(res, 400, { ok: false, error: err.message });
            let parsed;
            try { parsed = AdminCmdSchema.safeParse(JSON.parse(body)); } catch { return json(res, 400, { ok: false, error: 'niepoprawny JSON' }); }
            if (!parsed.success) return json(res, 400, { ok: false, error: parsed.error.issues.map((i) => i.message).join('; ') });
            const r = deps.hub().command(parsed.data);
            json(res, r.ok ? 200 : 400, r);
          });
        }
        if (pathname === '/debug/snapshot') return deps.hub().requestShot(res);
        if (pathname === '/debug/hostkey') return send(res, 200, config.hostKey);
        return send(res, 404, '404');
      }
      return serveFile(res, pathname.slice(1));
    } catch (e) {
      log('error', 'http', 'błąd obsługi żądania', { url: req.url, ...errInfo(e) });
      send(res, 500, 'błąd');
    }
  });
}
