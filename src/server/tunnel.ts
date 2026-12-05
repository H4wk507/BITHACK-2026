// Tunel Cloudflare (trycloudflare.com): publiczny adres https bez konta, telefony łączą się z dowolnej sieci.
import fs from 'node:fs';
import https from 'node:https';
import { spawn, type ChildProcess } from 'node:child_process';
import type { LookupFunction } from 'node:net';
import { log } from './log.ts';

export type TunnelStatus = 'starting' | 'online' | 'error';
const CF_IPS = ['104.16.230.132', '104.16.231.132']; // sprawdzenie tunelu z pominięciem lokalnego DNS

export function startTunnel(opts: { port: number; bin: string | null; onChange: (status: TunnelStatus, url?: string) => void }): { stop(): void } {
  const st: { proc: ChildProcess | null; url: string | null; restarts: number; stopped: boolean } = { proc: null, url: null, restarts: 0, stopped: false };
  const exe = [opts.bin, '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared'].find((p): p is string => !!p && fs.existsSync(p)) ?? 'cloudflared';

  function launch(): void {
    st.url = null;
    opts.onChange('starting');
    log('info', 'tunel', `uruchamiam ${exe}`);
    // http2 (TCP) zamiast QUIC (UDP): sieci uczelniane blokują UDP; IPv4: często brak trasy IPv6.
    const proc = spawn(exe, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--edge-ip-version', '4', '--url', `http://127.0.0.1:${opts.port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    st.proc = proc;
    proc.on('error', (err: NodeJS.ErrnoException) => fail(err.code === 'ENOENT' ? 'brak cloudflared (brew install cloudflared)' : err.message, err.code !== 'ENOENT'));
    proc.on('exit', (code, signal) => { if (!st.stopped && st.proc === proc) fail(`cloudflared zakończył działanie (kod ${code}, ${signal})`, true); });
    for (const s of [proc.stdout, proc.stderr]) {
      let buf = '';
      s?.on('data', (d: Buffer) => {
        buf += d.toString();
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
      });
    }
  }

  function onLine(line: string): void {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(line);
    if (m && !st.url) { st.url = m[0]; void verify(m[0]); }
    if (/\bERR\b/.test(line)) log('warn', 'tunel', line.trim().slice(0, 300));
  }

  async function verify(url: string): Promise<void> {
    log('info', 'tunel', `adres ${url}, sprawdzam…`);
    for (let i = 0; i < 40 && st.url === url; i++) {
      if ((await probe(`${url}/health`)) || (await probe(`${url}/health`, CF_IPS[0])) || (await probe(`${url}/health`, CF_IPS[1]))) {
        log('info', 'tunel', `działa: ${url}`);
        opts.onChange('online', url);
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (st.url === url) log('warn', 'tunel', 'adres tunelu nie odpowiada; zostaje adres lokalny');
  }

  function fail(reason: string, retry: boolean): void {
    log('error', 'tunel', reason);
    opts.onChange('error');
    if (retry && st.restarts < 3 && !st.stopped) {
      st.restarts++;
      log('info', 'tunel', `ponawiam za 5 s (${st.restarts}/3)`);
      setTimeout(launch, 5000);
    }
  }

  launch();
  return { stop() { st.stopped = true; try { st.proc?.kill(); } catch { /* już nie działa */ } } };
}

function probe(url: string, forceIp?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const u = new URL(url);
    const lookup: LookupFunction | undefined = forceIp
      ? ((_h, o, cb) => { if (o.all) cb(null, [{ address: forceIp, family: 4 }]); else cb(null, forceIp, 4); }) as LookupFunction
      : undefined;
    const req = https.request({ hostname: u.hostname, path: u.pathname, timeout: 4000, ...(lookup ? { lookup } : {}) }, (r) => { r.resume(); resolve(r.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}
