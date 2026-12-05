// Tunel Cloudflare (trycloudflare.com): publiczny adres https bez konta, żeby telefony łączyły się z dowolnej sieci.
import fs from 'node:fs';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { log } from './log.js';

const CF_IPS = ['104.16.230.132', '104.16.231.132']; // adresy Cloudflare do sprawdzenia tunelu z pominięciem DNS

/**
 * Uruchamia cloudflared i pilnuje go. onChange(status, url) dostaje:
 * 'starting' | 'online' (z adresem) | 'error'.
 */
export function startTunnel({ port, bin, onChange }) {
  const state = { proc: null, url: null, restarts: 0, stopped: false };
  const exe = [bin, '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared'].find((p) => p && fs.existsSync(p)) ?? 'cloudflared';

  function launch() {
    state.url = null;
    onChange('starting');
    log('info', 'tunel', `uruchamiam ${exe}`);
    // http2 (TCP) zamiast QUIC (UDP), bo sieci uczelniane blokują UDP; IPv4, bo IPv6 często nie ma trasy.
    const proc = spawn(exe, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--edge-ip-version', '4',
      '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    state.proc = proc;
    proc.on('error', (err) => fail(err.code === 'ENOENT' ? 'brak cloudflared (brew install cloudflared)' : err.message, err.code !== 'ENOENT'));
    proc.on('exit', (code, signal) => { if (!state.stopped && state.proc === proc) fail(`cloudflared zakończył działanie (kod ${code}, ${signal})`, true); });
    for (const stream of [proc.stdout, proc.stderr]) {
      let buf = '';
      stream.on('data', (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); }
      });
    }
  }

  function onLine(line) {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(line);
    if (m && !state.url) { state.url = m[0]; verify(m[0]); }
    if (/\bERR\b/.test(line)) log('warn', 'tunel', line.trim().slice(0, 300));
  }

  async function verify(url) {
    // Nowa nazwa potrzebuje chwili w DNS, a lokalny DNS potrafi ją długo pamiętać jako brak.
    log('info', 'tunel', `adres ${url}, sprawdzam…`);
    for (let i = 0; i < 40 && state.url === url; i++) {
      if (await probe(`${url}/health`) || await probe(`${url}/health`, CF_IPS[0]) || await probe(`${url}/health`, CF_IPS[1])) {
        log('info', 'tunel', `działa: ${url}`);
        onChange('online', url);
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (state.url === url) log('warn', 'tunel', 'adres tunelu nie odpowiada; zostaje adres lokalny');
  }

  function fail(reason, retry) {
    log('error', 'tunel', reason);
    onChange('error');
    if (retry && state.restarts < 3 && !state.stopped) {
      state.restarts++;
      log('info', 'tunel', `ponawiam za 5 s (${state.restarts}/3)`);
      setTimeout(launch, 5000);
    }
  }

  launch();
  return { stop() { state.stopped = true; try { state.proc?.kill(); } catch {} } };
}

function probe(url, forceIp) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const lookup = forceIp ? (h, o, cb) => (o?.all ? cb(null, [{ address: forceIp, family: 4 }]) : cb(null, forceIp, 4)) : undefined;
    const req = https.request({ hostname: u.hostname, path: u.pathname, timeout: 4000, lookup }, (r) => { r.resume(); resolve(r.statusCode === 200); });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.end();
  });
}
