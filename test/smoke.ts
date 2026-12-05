// Smoke test całego systemu przez sieć: serwer (osobny port, bez tunelu, przyspieszony czas), strony i grafiki,
// ekran gry + 2 telefony (górnik z minigierką, tragarz prezentów) + Lud + 2 boty grają pełną partię NORMY; dziennik, podsumowanie, brak błędów,
// odporność na złe wiadomości i ochrona panelu admina. Uruchom: npm run smoke
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { HostServerMessageSchema, PhoneServerMessageSchema, type HostState } from '../src/shared/protocol.ts';
import type { PhoneScreen } from '../src/shared/screens.ts';
import { MapDataSchema, type MapObject } from '../src/shared/map.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Wolny port od systemu: kilka smoke testów naraz (np. równoległe worktree) nie kłóci się o port.
const PORT = await new Promise<number>((resolve, reject) => {
  const srv = net.createServer();
  srv.once('error', reject);
  srv.listen(0, '127.0.0.1', () => { const a = srv.address(); const port = typeof a === 'object' && a ? a.port : 0; srv.close(() => resolve(port)); });
});
const BASE = `http://127.0.0.1:${PORT}`;
const started = Date.now();
let failures = 0;
const ok = (cond: boolean, name: string): boolean => { console.log(`${cond ? '\x1b[32m PASS' : '\x1b[31m FAIL'}\x1b[0m ${name}`); if (!cond) { failures++; failed.push(name); } return cond; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts', '--lan'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), SPEED: '15', SEED: '1', MAP: 'fallback' }, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOut = '';
server.stdout.on('data', (d: Buffer) => { serverOut += d.toString(); });
server.stderr.on('data', (d: Buffer) => { serverOut += d.toString(); });
const conns: { name: string; c: Conn }[] = [];
const failed: string[] = [];
/** Przy porażce: kontekst dla człowieka i agenta (stan gry, ekrany, błędy serwera) + logs/smoke-report.json. */
async function dumpContext(): Promise<void> {
  const report: Record<string, unknown> = { failed, serverOutTail: serverOut.slice(-3000) };
  try {
    const st = (await (await fetch(`${BASE}/admin/state`)).json()) as { matchFile: string | null; logFile: string; problems: unknown[]; game: { phase: unknown; players: unknown[] } };
    report.game = st.game;
    report.problems = st.problems;
    if (st.matchFile && fs.existsSync(st.matchFile)) report.matchLogTail = fs.readFileSync(st.matchFile, 'utf8').trim().split('\n').slice(-25);
  } catch (e) { report.adminStateError = String(e); }
  report.host = conns.find((x) => x.name === 'host')?.c.lastState ?? null;
  report.phones = Object.fromEntries(conns.filter((x) => x.name !== 'host').map((x) => [x.name, x.c.lastScreen]));
  fs.mkdirSync(path.join(ROOT, 'logs'), { recursive: true });
  const file = path.join(ROOT, 'logs', 'smoke-report.json');
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  const g = report.game as { phase?: { id?: string }; players?: { nick: string; x: number; y: number; score: number; minigame: string | null }[] } | undefined;
  console.log(`\n\x1b[33m--- kontekst porażki (pełny: logs/smoke-report.json)\x1b[0m`);
  console.log(`faza: ${g?.phase?.id ?? '?'} · gracze: ${(g?.players ?? []).map((p) => `${p.nick}(${p.x},${p.y}) ${p.score} pkt${p.minigame ? ` gra:${p.minigame}` : ''}`).join(', ')}`);
  for (const [name, sc] of Object.entries(report.phones as Record<string, PhoneScreen | null>)) console.log(`telefon ${name}: ${sc ? `${sc.header.title} / ${sc.body.kind}` : 'brak ekranu'}`);
  console.log(`problemy serwera: ${JSON.stringify(report.problems ?? []).slice(0, 800)}`);
  console.log(`ostatnie zdarzenia meczu:\n  ${((report.matchLogTail as string[] | undefined) ?? []).slice(-10).map((l) => l.slice(0, 160)).join('\n  ')}`);
}
const finish = async (code: number): Promise<never> => {
  if (code) await dumpContext().catch((e: unknown) => console.log(`nie udało się zebrać kontekstu: ${String(e)}`));
  server.kill();
  process.exit(code);
};
setTimeout(() => { console.log(`\x1b[31mTIMEOUT smoke testu\x1b[0m\n${serverOut.slice(-2000)}`); failed.push('timeout'); void finish(1); }, 120_000).unref();

interface Conn { ws: WebSocket; inbox: { t: string; [k: string]: unknown }[]; lastState: HostState | null; lastScreen: PhoneScreen | null; onScreen: ((s: PhoneScreen) => void) | null; invalid: number; send(o: unknown): void; wait(t: string, ms?: number): Promise<{ t: string; [k: string]: unknown } | null> }

function connect(hello: object, kind: 'host' | 'phone'): Promise<Conn> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const c: Conn = {
      ws, inbox: [], lastState: null, lastScreen: null, onScreen: null, invalid: 0,
      send: (o) => ws.send(JSON.stringify(o)),
      async wait(t, ms = 4000) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          const i = c.inbox.findIndex((m) => m.t === t);
          if (i >= 0) return c.inbox.splice(i, 1)[0] ?? null;
          await sleep(20);
        }
        return null;
      },
    };
    ws.on('message', (d: Buffer) => {
      const raw: unknown = JSON.parse(d.toString());
      const parsed = (kind === 'host' ? HostServerMessageSchema : PhoneServerMessageSchema).safeParse(raw);
      if (!parsed.success) { c.invalid++; console.log(`  wiadomość niezgodna ze schematem: ${JSON.stringify(raw).slice(0, 200)}`); return; }
      const m = parsed.data as { t: string; [k: string]: unknown };
      if (m.t === 'ping') { c.send({ t: 'pong', ts: m.ts }); return; }
      if (m.t === 'state') { c.lastState = (m as unknown as { state: HostState }).state; return; }
      if (m.t === 'screen') { c.lastScreen = (m as unknown as { screen: PhoneScreen }).screen; c.onScreen?.(c.lastScreen); }
      c.inbox.push(m);
    });
    ws.on('open', () => { c.send(hello); conns.push({ name: kind === 'host' ? 'host' : `phone${conns.length}`, c }); resolve(c); });
    ws.on('error', reject);
  });
}
const admin = async (body: object, headers: Record<string, string> = { 'Content-Type': 'application/json' }) =>
  (await fetch(`${BASE}/admin/cmd`, { method: 'POST', headers, body: JSON.stringify(body) })).json() as Promise<{ ok: boolean; error?: string }>;

try {
  let up = false;
  for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch(`${BASE}/health`)).ok; } catch { await sleep(200); } }
  if (!ok(up, 'serwer odpowiada na /health')) await finish(1);

  for (const p of ['/host', '/join', '/admin', '/admin/state', '/assets/manifest.json', '/build/host.js', '/build/phone.js', '/build/admin.js']) {
    const r = await fetch(BASE + p);
    ok(r.ok, `GET ${p} → ${r.status}`);
  }
  const manifest = (await (await fetch(`${BASE}/assets/manifest.json`)).json()) as { sprites: Record<string, { file: string }> };
  const missing: string[] = [];
  for (const s of Object.values(manifest.sprites)) if (!(await fetch(`${BASE}/assets/${s.file}`)).ok) missing.push(s.file);
  ok(!missing.length, `wszystkie grafiki z manifestu istnieją${missing.length ? `: brak ${missing.join(', ')}` : ''}`);

  // Ochrona panelu admina (code review: obca strona w przeglądarce)
  ok((await admin({ cmd: 'pause' }, { 'Content-Type': 'text/plain' })).ok === false, 'admin: odrzuca text/plain (żądanie z obcej strony)');
  ok((await admin({ cmd: 'pause' }, { 'Content-Type': 'application/json', Origin: 'https://zla-strona.example' })).ok === false, 'admin: odrzuca obcy Origin');
  ok((await admin({ cmd: 'teleport', pid: 'x', x: 1.5, y: 2 })).ok === false, 'admin: walidacja parametrów (x nie całkowite)');

  const host = await connect({ t: 'hello', role: 'host', ua: 'smoke' }, 'host');
  const worldMsg = await host.wait('world');
  ok(!!worldMsg, 'ekran gry dostaje mapę');
  const world = MapDataSchema.parse(worldMsg?.map);
  await sleep(200);
  ok(!!host.lastState, 'ekran gry dostaje stan');

  const phones: Conn[] = [];
  for (const [i, color] of [['0', 'red'], ['1', 'blue']] as const) {
    const ph = await connect({ t: 'hello', role: 'player', token: `smoketoken${i}`, ua: 'smoke' }, 'phone');
    await ph.wait('lobby');
    ph.send({ t: 'profile', nick: `Smoke${i}`, color });
    ok(!!(await ph.wait('joined')), `telefon ${i} dołącza jako elf`);
    const sc = await ph.wait('screen');
    ok((sc?.screen as PhoneScreen | undefined)?.body.kind === 'dpad', `telefon ${i} dostaje ekran krzyżaka`);
    phones.push(ph);
  }
  const lud = await connect({ t: 'hello', role: 'player', token: 'smoketokenlud', ua: 'smoke' }, 'phone');
  await lud.wait('lobby');
  lud.send({ t: 'profile', nick: 'Widz', color: 'red', role: 'lud' });
  ok(!!(await lud.wait('joined')), 'Lud dołącza (dowolny kolor)');

  for (let i = 0; i < 2; i++) ok((await admin({ cmd: 'add_bot' })).ok, `admin: bot ${i + 1}`);
  ok((await admin({ cmd: 'start' })).ok, 'admin: start partii');

  // Telefony grają w NORMĘ (sterowane skryptem przez teleport z /admin + AKCJA z telefonu – powtarzalnie):
  // Smoke0 = górnik: kopalnia → minigierka → węgiel → kotłownia. Smoke1 = tragarz: kupka przy pakowalni → stos
  // (pierwszy prezent partii do własnej daczy). Wieczorem głosują (ostatnia opcja = NIKOGO), na Wigilii odpowiadają na ankietę.
  // Minigierki kończą po 0,3 s (minimum serwera ~1,5 s gry przy SPEED 15 to ~0,1 s).
  let minigamesDone = 0;
  for (const ph of phones) {
    ph.onScreen = (s) => {
      if (s.body.kind === 'minigame') { const att = s.body.attempt; setTimeout(() => { ph.send({ t: 'minigame_done', attempt: att }); minigamesDone++; }, 300); }
      if (s.body.kind === 'choice') ph.send({ t: 'choose', id: s.body.options[s.body.options.length - 1]?.id ?? '' });
    };
  }
  interface LivePlayer { id: string; nick: string; slot: number | null; carry: string | null; minigame: string | null }
  interface Live { game: { phase: { id: string }; vars: { pile?: number }; players: LivePlayer[] } }
  const liveState = async (): Promise<Live> => (await (await fetch(`${BASE}/admin/state`)).json()) as Live;
  /** Postaw elfa obok obiektu (pierwsze wolne pole przy boku). */
  const stand = async (pid: string, o: MapObject): Promise<boolean> => {
    for (let dx = -1; dx <= o.w; dx++) for (let dy = -1; dy <= o.h; dy++) {
      const edge = (dx === -1 || dx === o.w) !== (dy === -1 || dy === o.h); // pole przy boku, bez narożników
      if (edge && (await admin({ cmd: 'teleport', pid, x: o.x + dx, y: o.y + dy })).ok) return true;
    }
    return false;
  };
  const objOf = (type: string, slot?: number | null): MapObject | undefined => world.objects.find((o) => o.type === type && (slot === undefined || o.slot === slot));
  let playing = true;
  let stashed = false;
  async function play(i: number, ph: Conn, role: 'gornik' | 'tragarz'): Promise<void> {
    while (playing) {
      await sleep(40);
      const live = await liveState();
      const me = live.game.players.find((p) => p.nick === `Smoke${i}`);
      if (!me || live.game.phase.id !== 'dzien' || me.minigame) continue;
      let target: MapObject | undefined;
      if (me.carry === 'coal') target = objOf('kotlownia');
      else if (me.carry === 'gift') target = !stashed ? objOf('dacza', me.slot) : objOf('stos');
      else if (role === 'gornik') target = objOf('kopalnia');
      else if ((live.game.vars.pile ?? 0) > 0) target = objOf('pakowalnia');
      if (!target || !(await stand(me.id, target))) continue;
      if (me.carry === 'gift' && target.type === 'dacza') stashed = true;
      ph.send({ t: 'action' });
    }
  }
  const players = [play(0, phones[0]!, 'gornik'), play(1, phones[1]!, 'tragarz')];

  const phasesSeen: string[] = [];
  let end: HostState | null = null;
  for (let i = 0; i < 900 && !end; i++) {
    const st = host.lastState;
    if (st) { if (phasesSeen[phasesSeen.length - 1] !== st.phase.id) phasesSeen.push(st.phase.id); if (st.phase.id === 'wigilia') end = st; }
    await sleep(100);
  }
  playing = false;
  await Promise.all(players);
  ok(!!end, `partia doszła do Wigilii (fazy: ${phasesSeen.join(' → ')})`);
  ok(phasesSeen.filter((ph) => ph !== 'lobby')[0] === 'dzien', 'start partii = dzień 1');
  ok(phasesSeen.includes('werdykt'), 'był wieczór z głosowaniem i werdykt (plan dnia wykonany)');
  ok(end?.panel?.rows.length === 4, 'panel Wigilii ma 4 elfów');
  ok(minigamesDone > 0, `telefony ukończyły minigierki (${minigamesDone})`);
  await sleep(600);

  const st = (await (await fetch(`${BASE}/admin/state`)).json()) as { matchFile: string; logFile: string; game: { matchId: string; players: { nick: string; score: number; stats: Record<string, number> }[] } };
  ok(st.game.players.some((p) => p.score > 0), 'ktoś zdobył punkty (worek z daczy / Przodownik Pracy)');
  ok((st.game.players.find((p) => p.nick === 'Smoke0')?.stats['coalMined'] ?? 0) > 0, 'górnik z telefonu wykopał węgiel (minigierka → węgiel)');
  ok(!!st.matchFile && fs.existsSync(st.matchFile), 'dziennik meczu zapisany');
  const lines = fs.readFileSync(st.matchFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { type: string });
  const types = new Set(lines.map((l) => l.type));
  const key = ['match_start', 'phase', 'positions', 'minigame_start', 'minigame_done', 'coal_mined', 'coal_delivered', 'gift_spawned', 'gift_picked', 'gift_stacked', 'gift_stashed', 'day_result', 'vote', 'verdict', 'match_end'];
  const absent = key.filter((t) => !types.has(t));
  ok(!absent.length, `dziennik ma kluczowe zdarzenia NORMY (${types.size} typów)${absent.length ? `: brak ${absent.join(', ')}` : ''}`);
  ok(types.has('survey'), 'ankieta z telefonu w dzienniku');
  ok(fs.existsSync(path.join(path.dirname(st.matchFile), `summary-${st.game.matchId}.json`)), 'podsumowanie partii zapisane');
  ok(host.invalid + phones.reduce((a, p) => a + p.invalid, 0) === 0, 'wszystkie wiadomości serwera zgodne ze schematami');

  const log = fs.readFileSync(st.logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { ts: string; level: string; msg: string }).filter((e) => Date.parse(e.ts) >= started);
  const errors = log.filter((e) => e.level === 'error');
  ok(!errors.length, `brak błędów w logu serwera${errors.length ? `: ${errors.map((e) => e.msg).slice(0, 3).join(' | ')}` : ''}`);

  // Odporność (code review): śmieci i kierunki-pułapki nie psują gry, telefon nie wyda komendy hosta.
  const p1 = phones[1]!;
  p1.ws.send('to nie json');
  p1.send({ t: 'move', dir: 'constructor' });
  p1.send({ t: 'host_cmd', cmd: 'reset' });
  await sleep(300);
  ok((await fetch(`${BASE}/health`)).ok, 'serwer żyje po złych wiadomościach');
  const after = (await (await fetch(`${BASE}/admin/state`)).json()) as { game: { players: { x: number }[] } };
  ok(after.game.players.length === 5 && after.game.players.every((p) => Number.isInteger(p.x)), 'telefon nie zresetował gry, pozycje poprawne');

  // Lud naciska strzałkę: zostaje widzem, nie wraca do ekranu profilu (code review).
  lud.inbox.length = 0;
  lud.send({ t: 'move', dir: 'up' });
  ok(!(await lud.wait('lobby', 500)), 'Lud po ruchu nie dostaje ekranu profilu');

  // Zalew logów z jednego telefonu: limit na połączenie (code review).
  for (let i = 0; i < 200; i++) p1.send({ t: 'log', level: 'info', msg: `flood ${i}` });
  await sleep(400);
  // Tylko wpisy z tego uruchomienia: plik logu jest dzienny, wcześniejsze smoke testy też tam piszą.
  const flood = fs.readFileSync(st.logFile, 'utf8').split('\n').filter((l) => l.includes('flood ')).filter((l) => {
    const ts = /"ts":"([^"]+)"/.exec(l)?.[1];
    return !ts || Date.parse(ts) >= started;
  }).length;
  ok(flood > 0 && flood <= 40, `limit logów od telefonu (${flood}/200 zapisanych)`);

  console.log(failures ? `\n\x1b[31m${failures} sprawdzeń nie przeszło\x1b[0m` : `\n\x1b[32mSMOKE OK\x1b[0m (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  await finish(failures ? 1 : 0);
} catch (e) {
  console.log(`\x1b[31mWYJĄTEK: ${e instanceof Error ? e.stack : String(e)}\x1b[0m\n${serverOut.slice(-2000)}`);
  failed.push(`wyjątek: ${e instanceof Error ? e.message : String(e)}`);
  await finish(1);
}
