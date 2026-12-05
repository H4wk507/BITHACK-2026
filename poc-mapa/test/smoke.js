// Smoke test całego systemu: uruchamia serwer (osobny port, bez tunelu, przyspieszony czas),
// sprawdza strony, podłącza ekran TV i 2 „telefony”, dokłada 2 boty i gra pełną partię przez sieć.
// Na końcu sprawdza dziennik meczu, podsumowanie i brak błędów w logach. Uruchom: npm run smoke
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 18788;
const BASE = `http://127.0.0.1:${PORT}`;
const started = Date.now();
let failures = 0;
const ok = (cond, name) => { console.log(`${cond ? '\x1b[32m PASS' : '\x1b[31m FAIL'}\x1b[0m ${name}`); if (!cond) failures++; return cond; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT, env: { ...process.env, PORT: String(PORT), TUNNEL: '0', SPEED: '20', SEED: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOut = '';
server.stdout.on('data', (d) => { serverOut += d; });
server.stderr.on('data', (d) => { serverOut += d; });
const finish = (code) => { server.kill(); process.exit(code); };
setTimeout(() => { console.log('\x1b[31mTIMEOUT smoke testu\x1b[0m\n' + serverOut.slice(-2000)); finish(1); }, 90_000);

try {
  // 1. Serwer wstaje
  let up = false;
  for (let i = 0; i < 50 && !up; i++) { try { up = (await fetch(`${BASE}/health`)).ok; } catch { await sleep(200); } }
  if (!ok(up, 'serwer odpowiada na /health')) finish(1);

  // 2. Strony i zasoby
  for (const p of ['/host', '/join', '/admin', '/admin/state', '/assets/manifest.json', '/js/host.js', '/js/phone.js', '/js/render.js']) {
    const r = await fetch(BASE + p);
    ok(r.ok, `GET ${p} → ${r.status}`);
  }
  const manifest = await (await fetch(`${BASE}/assets/manifest.json`)).json();
  const missing = [];
  for (const s of Object.values(manifest.sprites)) if (!(await fetch(`${BASE}/assets/${s.file}`)).ok) missing.push(s.file);
  ok(!missing.length, `wszystkie grafiki z manifestu istnieją${missing.length ? `: brak ${missing.join(', ')}` : ''}`);

  // 3. Ekran TV
  const host = await connect({ t: 'hello', role: 'host', ua: 'smoke' });
  ok(!!(await host.wait('world')), 'ekran TV dostaje planszę');
  ok(!!(await host.wait('state')), 'ekran TV dostaje stan');

  // 4. Dwa telefony
  const phones = [];
  for (const [i, color] of [['0', 'red'], ['1', 'blue']]) {
    const ph = await connect({ t: 'hello', role: 'player', token: `smoketoken${i}`, ua: 'smoke' });
    await ph.wait('lobby');
    ph.send({ t: 'profile', nick: `Smoke${i}`, color });
    ok(!!(await ph.wait('joined')), `telefon ${i} dołącza`);
    const sc = await ph.wait('screen');
    ok(sc?.screen?.kind === 'dpad', `telefon ${i} dostaje ekran krzyżaka`);
    phones.push(ph);
  }
  phones[0].send({ t: 'move', dir: 'right' });
  phones[0].send({ t: 'tap' });

  // 5. Boty i start przez API admina
  for (const role of ['gornik', 'pakowacz']) ok((await admin({ cmd: 'add_bot', role })).ok, `admin: dodano bota ${role}`);
  ok((await admin({ cmd: 'start' })).ok, 'admin: start partii');

  // Telefony grają automatycznie: głosują, odpowiadają na ankietę, trochę chodzą.
  for (const ph of phones) {
    ph.onScreen = (s) => {
      if (s.kind === 'choice') ph.send({ t: 'choose', id: s.options[s.options.length - 1].id });
    };
    ph.walker = setInterval(() => { ph.send({ t: 'move', dir: ['up', 'down', 'left', 'right'][Math.floor(Math.random() * 4)] }); ph.send({ t: 'tap' }); }, 120);
  }

  // 6. Partia dochodzi do Wigilii
  const phasesSeen = new Set();
  let end = null;
  for (let i = 0; i < 600 && !end; i++) {
    const st = host.last.state;
    if (st) { phasesSeen.add(st.phase.id); if (st.phase.id === 'koniec') end = st; }
    await sleep(100);
  }
  for (const ph of phones) clearInterval(ph.walker);
  ok(!!end, `partia doszła do Wigilii (fazy: ${[...phasesSeen].join(' → ')})`);
  ok(['praca', 'inspekcja', 'wynik'].every((p) => phasesSeen.has(p)), 'wszystkie fazy dnia wystąpiły');
  ok(end?.view?.ranking?.length === 4, 'ranking ma 4 graczy');
  await sleep(500);

  // 7. Dziennik meczu, podsumowanie, ankieta, logi bez błędów
  const st = await (await fetch(`${BASE}/admin/state`)).json();
  ok(st.matchFile && fs.existsSync(st.matchFile), 'dziennik meczu zapisany');
  const lines = fs.readFileSync(st.matchFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const types = new Set(lines.map((l) => l.type));
  ok(['match_start', 'phase', 'positions', 'clues', 'vote', 'verdict', 'match_end'].every((t) => types.has(t)), `dziennik ma kluczowe zdarzenia (${types.size} typów)`);
  ok(types.has('survey'), 'ankieta z telefonu trafiła do dziennika');
  const summary = path.join(path.dirname(st.matchFile), `summary-${st.game.matchId}.json`);
  ok(fs.existsSync(summary), 'podsumowanie partii zapisane');
  const log = fs.readFileSync(st.logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => Date.parse(e.ts) >= started);
  const errors = log.filter((e) => e.level === 'error');
  ok(!errors.length, `brak błędów w logu serwera${errors.length ? `: ${errors.map((e) => e.msg).slice(0, 3).join(' | ')}` : ''}`);

  // 8. Odporność: śmieci od klienta nie wywracają serwera
  phones[1].ws.send('to nie json');
  phones[1].send({ t: 'move', dir: 'ukos' });
  phones[1].send({ t: 'host_cmd', cmd: 'reset' });
  await sleep(200);
  ok((await fetch(`${BASE}/health`)).ok, 'serwer żyje po złych wiadomościach');
  ok((await (await fetch(`${BASE}/admin/state`)).json()).game.players.length === 4, 'telefon nie może wysłać komendy hosta');

  console.log(failures ? `\n\x1b[31m${failures} sprawdzeń nie przeszło\x1b[0m` : `\n\x1b[32mSMOKE OK\x1b[0m (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  finish(failures ? 1 : 0);
} catch (err) {
  console.log(`\x1b[31mWYJĄTEK: ${err.stack}\x1b[0m\n${serverOut.slice(-2000)}`);
  finish(1);
}

async function admin(body) {
  const r = await fetch(`${BASE}/admin/cmd`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}

function connect(hello) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const c = { ws, inbox: [], last: {}, onScreen: null, send: (o) => ws.send(JSON.stringify(o)) };
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      c.last[m.t] = m;
      if (m.t === 'ping') { c.send({ t: 'pong', ts: m.ts }); return; }
      if (m.t === 'state') return; // stan przychodzi 20×/s: trzymamy tylko ostatni
      if (m.t === 'screen' && c.onScreen) c.onScreen(m.screen);
      c.inbox.push(m);
    });
    ws.on('open', () => { c.send(hello); resolve(c); });
    ws.on('error', reject);
    c.wait = async (t, ms = 3000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        if (t === 'state' && c.last.state) return c.last.state;
        const i = c.inbox.findIndex((m) => m.t === t);
        if (i >= 0) return c.inbox.splice(i, 1)[0];
        await sleep(20);
      }
      return null;
    };
  });
}
