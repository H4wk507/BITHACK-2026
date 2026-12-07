// Warstwa sieci (src/server/hub.ts) przez prawdziwe połączenia WebSocket – to, co widzą telefon i ekran gry.
// Serwer HTTP w tym samym procesie (port od systemu), gra z udawanym zegarem, a pętle huba (setInterval: takt 50 ms,
// ping co 2 s) na zegarze z node:test (mock.timers) – takt gry to `tick()`, bez czekania i bez losowości czasu.
// Smoke test sprawdza, że całość „żyje”; ten plik sprawdza, CO dokładnie dostaje który klient (testy mutacyjne
// z test/README.md: bez niego 9 z 10 celowych błędów w hub.ts przechodziło niezauważonych).
import test, { mock, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { config } from '../src/server/config.ts';
import { createHub, type Hub } from '../src/server/hub.ts';
import { Game } from '../src/server/game/game.ts';
import {
  HostServerMessageSchema, PhoneServerMessageSchema, type HostServerMessage, type PhoneServerMessage,
} from '../src/shared/protocol.ts';
import type { MapData } from '../src/shared/map.ts';
import { MAP } from './helpers.ts';

// Logi serwera (konsola) zaciemniałyby wynik testów; plik logs/game-*.log dalej się zapisuje.
mock.method(console, 'log', () => {});
// Pętle huba na udawanym zegarze: setInterval nie trzyma procesu przy życiu i nie tyka sam.
mock.timers.enable({ apis: ['setInterval'] });
after(() => mock.timers.reset());

type Kind = 'host' | 'phone';
type MsgOf<K extends Kind> = K extends 'host' ? HostServerMessage : PhoneServerMessage;

interface Client<K extends Kind> {
  ws: WebSocket;
  /** Wszystkie wiadomości (zwalidowane schematem protokołu) od początku połączenia. */
  all: MsgOf<K>[];
  /** Wiadomości niezgodne ze schematem (klient by je odrzucił). */
  invalid: unknown[];
  send(o: unknown): void;
  /** Czekaj na wiadomość typu t (spełniającą warunek), która przyszła PO ostatnim mark(). */
  next<T extends MsgOf<K>['t']>(t: T, pred?: (m: Extract<MsgOf<K>, { t: T }>) => boolean, ms?: number): Promise<Extract<MsgOf<K>, { t: T }>>;
  /** Od teraz next() patrzy tylko na nowe wiadomości. */
  mark(): void;
  /** Czy od mark() przyszła wiadomość typu t. */
  got(t: MsgOf<K>['t']): boolean;
  closed: Promise<number>;
}

/** Ile czekamy na wiadomość. Pod `test/mutacje.ts` krócej: zepsuty hub ma szybko paść, a nie czekać 2 s w każdym teście. */
const WAIT_MS = process.env['MUTACJE'] ? 300 : 2000;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => boolean, what: string, ms = WAIT_MS): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) assert.fail(`nie doczekano się: ${what}`);
    await sleep(5);
  }
}

/** Serwer z hubem i grą na udawanym zegarze. */
async function server(opts: { elvesMap?: MapData } = {}) {
  const clock = { t: 1_000_000 };
  const errors: string[] = [];
  const game = new Game({ map: opts.elvesMap ?? MAP, now: () => clock.t, seed: 5, onError: (e, w) => errors.push(`${w}: ${String(e)}`) });
  const srv = http.createServer();
  const hub: Hub = createHub(srv, game, MAP);
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const port = (srv.address() as AddressInfo).port;
  const clients: WebSocket[] = [];

  function connect<K extends Kind>(kind: K, headers: Record<string, string> = {}): Promise<Client<K>> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers });
    clients.push(ws);
    const schema = kind === 'host' ? HostServerMessageSchema : PhoneServerMessageSchema;
    let from = 0;
    const c: Client<K> = {
      ws, all: [], invalid: [],
      send: (o) => ws.send(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)),
      mark() { from = c.all.length; },
      got: (t) => c.all.slice(from).some((m) => m.t === t),
      async next(t, pred, ms = WAIT_MS) {
        type M = Extract<MsgOf<K>, { t: typeof t }>;
        let found: M | undefined;
        await waitFor(() => {
          found = c.all.slice(from).find((m): m is M => m.t === t && (!pred || pred(m as M)));
          return found !== undefined;
        }, `wiadomość „${t}” (${kind})`, ms);
        if (!found) throw new Error('nieosiągalne');
        from = c.all.indexOf(found) + 1;
        return found;
      },
      closed: new Promise((r) => ws.on('close', (code) => r(code))),
    };
    ws.on('message', (d: Buffer) => {
      const raw: unknown = JSON.parse(d.toString());
      const r = schema.safeParse(raw);
      if (r.success) c.all.push(r.data as MsgOf<K>);
      else c.invalid.push(raw);
    });
    return new Promise((resolve, reject) => { ws.on('open', () => resolve(c)); ws.on('error', reject); });
  }

  /** Telefon: połączenie + hello z tokenem (+ profil, jeśli podany nick). */
  async function phone(token: string, profile?: { nick: string; color: 'red' | 'blue' | 'green' | 'yellow'; role?: 'elf' | 'lud' }) {
    const c = await connect('phone');
    c.send({ t: 'hello', role: 'player', token, ua: 'test' });
    await c.next('lobby');
    if (profile) {
      c.send({ t: 'profile', nick: profile.nick, color: profile.color, role: profile.role ?? 'elf' });
      await c.next('joined');
      await c.next('screen');
    }
    return c;
  }

  async function host(headers: Record<string, string> = {}, key?: string) {
    const c = await connect('host', headers);
    c.send({ t: 'hello', role: 'host', ua: 'test', ...(key ? { key } : {}) });
    return c;
  }

  /** n taktów serwera (po 50 ms gry), potem chwila na dostarczenie wiadomości. */
  async function tick(n = 1): Promise<void> {
    for (let i = 0; i < n; i++) { clock.t += config.tickMs; mock.timers.tick(config.tickMs); }
    await sleep(20);
  }

  async function close(): Promise<void> {
    for (const ws of clients) ws.terminate();
    await new Promise<void>((r) => srv.close(() => r()));
    // closeAllConnections: serwer HTTP nie czeka na zamknięte już gniazda WebSocket
    srv.closeAllConnections();
  }

  return { game, hub, clock, errors, connect, phone, host, tick, close };
}

type S = Awaited<ReturnType<typeof server>>;

/** Uruchom test na świeżym serwerze i zawsze go zamknij. */
const withServer = (fn: (s: S) => Promise<void>, opts?: Parameters<typeof server>[0]) => async () => {
  const s = await server(opts);
  try { await fn(s); } finally { await s.close(); }
  assert.deepEqual(s.errors, [], 'błędy silnika gry');
};

// ------------------------------------------------------------------ telefon: dołączenie

test('hub: telefon bez profilu dostaje lobby; po profilu – joined i ekran z krzyżakiem', withServer(async (s) => {
  const ph = await s.connect('phone');
  ph.send({ t: 'hello', role: 'player', token: 'tokenhub01', ua: 'test' });
  const lobby = await ph.next('lobby');
  assert.equal(lobby.canJoinAsElf, true);
  assert.deepEqual(lobby.taken, []);
  assert.equal(lobby.phase, 'lobby');

  ph.send({ t: 'profile', nick: 'Ola', color: 'red' });
  const joined = await ph.next('joined');
  assert.deepEqual(joined, { t: 'joined', nick: 'Ola', color: 'red', role: 'elf' });
  const screen = await ph.next('screen');
  assert.equal(screen.screen.header.nick, 'Ola');
  assert.equal(screen.screen.body.kind, 'dpad');
  assert.equal(s.game.get('tokenhub01')?.connected, true);
  assert.deepEqual(ph.invalid, [], 'wszystko zgodne ze schematem');
}));

test('hub: drugi telefon w lobby widzi zajęty kolor; ten sam kolor jest odrzucony', withServer(async (s) => {
  const waiting = await s.connect('phone');
  waiting.send({ t: 'hello', role: 'player', token: 'tokenhub02', ua: 'test' });
  await waiting.next('lobby');
  await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  const lobby = await waiting.next('lobby', (m) => m.taken.includes('red'));
  assert.equal(lobby.elves, 1);

  waiting.send({ t: 'profile', nick: 'Kola', color: 'red' });
  const err = await waiting.next('error');
  assert.equal(err.code, 'color_taken');
  await waiting.next('lobby');
  assert.equal(s.game.get('tokenhub02'), null, 'gracz nie powstał');
}));

test('hub: komplet elfów = wiadomość „full”, a Lud może dołączyć', withServer(async (s) => {
  await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  const third = await s.phone('tokenhub03');
  third.send({ t: 'profile', nick: 'C', color: 'green', role: 'elf' });
  const full = await third.next('full');
  assert.equal(full.maxElves, 2);
  third.send({ t: 'profile', nick: 'C', color: 'green', role: 'lud' });
  assert.equal((await third.next('joined')).role, 'lud');
}, { elvesMap: { ...MAP, spawns: MAP.spawns.slice(0, 2) } }));

// ------------------------------------------------------------------ telefon: ruch, AKCJA, informacje zwrotne

test('hub: ruch z telefonu przesuwa elfa na ekranie gry; ściana = „bump”', withServer(async (s) => {
  const ph = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  const tv = await s.host();
  await tv.next('world');
  const p = s.game.get('tokenhub01');
  assert.ok(p);
  p.x = 0; p.y = 0;
  ph.mark();
  ph.send({ t: 'move', dir: 'up' });
  assert.equal((await ph.next('bump')).reason, 'przeszkoda');
  s.clock.t += 1000;
  ph.send({ t: 'move', dir: 'right' });
  await waitFor(() => p.x === 1, 'elf przesunięty w grze');
  tv.mark();
  await s.tick();
  const st = await tv.next('state');
  assert.deepEqual(st.state.players.map((v) => [v.nick, v.x, v.y, v.facing]).find((v) => v[0] === 'Ola'), ['Ola', 1, 0, 'right']);
}));

test('hub: AKCJA bez skutku (pusty stos, puste ręce – nie ma czego ukraść) = „bump” z powodem na telefonie', withServer(async (s) => {
  const ph = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  await s.phone('tokenhub02', { nick: 'Kola', color: 'blue' });
  assert.equal(s.hub.command({ cmd: 'start' }).ok, true);
  const p = s.game.get('tokenhub01');
  const stos = s.game.objectsOfType('stos')[0];
  assert.ok(p && stos, 'na mapie zapasowej jest stos');
  standBy(s.game, p.token, stos.id);
  ph.mark();
  ph.send({ t: 'action' });
  assert.equal((await ph.next('bump')).reason, 'stos pusty – nie ma czego ukraść');
}));

test('hub: minigierka przez telefon – start, ukończenie, węgiel w rękach na kolejnym ekranie', withServer(async (s) => {
  const ph = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  await s.phone('tokenhub02', { nick: 'Kola', color: 'blue' });
  s.hub.command({ cmd: 'start' });
  const p = s.game.get('tokenhub01');
  const mine = s.game.objectsOfType('kopalnia')[0];
  assert.ok(p && mine, 'na mapie zapasowej jest kopalnia');
  standBy(s.game, p.token, mine.id);
  ph.mark();
  ph.send({ t: 'action' });
  const mg = await ph.next('screen', (m) => m.screen.body.kind === 'minigame');
  assert.equal(mg.screen.body.kind, 'minigame');
  const attempt = mg.screen.body.kind === 'minigame' ? mg.screen.body.attempt : '';
  s.clock.t += s.game.balance.minigameMinMs + 10;
  ph.send({ t: 'minigame_done', attempt });
  const after = await ph.next('screen', (m) => m.screen.body.kind !== 'minigame');
  assert.equal(p.carry, 'coal');
  assert.match(after.screen.header.info, /niesiesz|węgiel|coal/);
}));

test('hub: zdobyte punkty = krótka wibracja tylko u tego gracza', withServer(async (s) => {
  const a = await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  const b = await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  a.mark(); b.mark();
  const pa = s.game.get('tokenhub01');
  assert.ok(pa);
  s.game.addScore(pa, 1, 'test');
  assert.equal((await a.next('buzz')).ms, 60);
  await sleep(30);
  assert.equal(b.got('buzz'), false);
}));

// ------------------------------------------------------------------ połączenia: powrót, podwójne połączenie, rozłączenie

test('hub: rozłączenie widać w grze; powrót z tym samym tokenem = joined i aktualny ekran', withServer(async (s) => {
  const ph = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  ph.ws.close();
  await ph.closed;
  await waitFor(() => s.game.get('tokenhub01')?.connected === false, 'gracz rozłączony w grze');
  const back = await s.connect('phone');
  back.send({ t: 'hello', role: 'player', token: 'tokenhub01', ua: 'test' });
  assert.equal((await back.next('joined')).nick, 'Ola');
  assert.equal((await back.next('screen')).screen.header.nick, 'Ola');
  assert.equal(s.game.get('tokenhub01')?.connected, true);
}));

test('hub: ten sam gracz na drugim urządzeniu – stare połączenie zamknięte (4001), nowe dostaje ekran', withServer(async (s) => {
  const first = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  const second = await s.connect('phone');
  second.send({ t: 'hello', role: 'player', token: 'tokenhub01', ua: 'test' });
  await second.next('joined');
  assert.equal((await second.next('screen')).screen.header.nick, 'Ola', 'nowe urządzenie od razu ma ekran');
  assert.equal(await first.closed, 4001);
  second.mark();
  const p = s.game.get('tokenhub01');
  assert.ok(p);
  s.game.addScore(p, 1, 'test');
  await second.next('buzz');
  assert.equal(s.game.get('tokenhub01')?.connected, true, 'zamknięcie starego nie rozłącza gracza');
}));

// ------------------------------------------------------------------ ekran gry

test('hub: ekran gry dostaje mapę, problemy i stan; co takt nowy stan', withServer(async (s) => {
  const tv = await s.host();
  const world = await tv.next('world');
  assert.equal(world.map.w, MAP.w);
  await tv.next('problems');
  await tv.next('state');
  tv.mark();
  await s.tick(3);
  await tv.next('state');
  assert.deepEqual(tv.invalid, []);
}));

test('hub: ekran gry przez tunel (nie z localhost) wymaga klucza hosta', withServer(async (s) => {
  const bad = await s.host({ 'cf-ray': 'test' });
  const err = await bad.next('error');
  assert.equal(err.code, 'host_key');
  assert.equal(await bad.closed, 4003);
  const good = await s.host({ 'cf-ray': 'test' }, config.hostKey);
  await good.next('world');
}));

test('hub: telefon nie może wysyłać komend ekranu gry (host_cmd)', withServer(async (s) => {
  await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  const ph = await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  ph.mark();
  ph.send({ t: 'host_cmd', cmd: 'next' });
  assert.equal((await ph.next('error')).code, 'bad_msg');
  assert.equal(s.game.phase.id, 'lobby', 'partia nie wystartowała');
}));

test('hub: start partii z ekranu gry – TV dostaje mapę partii, telefony wibrację i nowy ekran', withServer(async (s) => {
  const a = await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  const tv = await s.host();
  await tv.next('state');
  tv.mark(); a.mark();
  tv.send({ t: 'host_cmd', cmd: 'next' });
  await tv.next('world');
  await a.next('buzz');
  const sc = await a.next('screen');
  assert.notEqual(s.game.phase.id, 'lobby');
  assert.equal(sc.screen.header.title, s.game.currentPhase().title);
  tv.mark();
  tv.send({ t: 'host_cmd', cmd: 'next' });
  assert.equal((await tv.next('error')).code, 'cmd', 'w trakcie partii „dalej” nie pomija fazy');
}));

test('hub: ekran gry w poczekalni zmienia długość dnia i dodaje bota; zła wartość = błąd na TV', withServer(async (s) => {
  const tv = await s.host();
  await tv.next('state');
  tv.send({ t: 'host_cmd', cmd: 'set', setting: 'daySec', value: 120 });
  tv.send({ t: 'host_cmd', cmd: 'add_bot' });
  await s.tick(5); // komendy dochodzą asynchronicznie, stan idzie z taktem
  await s.tick(5);
  await tv.next('state', (m) => m.state.lobby?.settings.find((x) => x.id === 'daySec')?.value === 120 && m.state.players.length === 1);
  assert.equal(s.game.balance.daySec, 120);
  assert.equal(s.game.playersList()[0]?.isBot, true, 'przycisk dodaje bota');
  tv.mark();
  tv.send({ t: 'host_cmd', cmd: 'set', setting: 'days', value: 9 });
  assert.equal((await tv.next('error')).msg, 'nie ma takiej wartości');
}));

test('hub: zaspa dodana w trakcie gry i powrót do lobby – TV dostaje aktualną mapę', withServer(async (s) => {
  await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  s.hub.command({ cmd: 'start' });
  const tv = await s.host();
  await tv.next('world');
  const [x, y] = freeTile(s.game);
  tv.mark();
  assert.ok(s.game.addObject({ id: 'zaspa_hub', type: 'zaspa', x, y, w: 1, h: 1, blocking: true }));
  const withZaspa = await tv.next('world');
  assert.ok(withZaspa.map.objects.some((o) => o.id === 'zaspa_hub'), 'TV widzi nową zaspę');
  tv.mark();
  assert.equal(s.hub.command({ cmd: 'lobby' }).ok, true);
  const lobbyWorld = await tv.next('world');
  assert.ok(!lobbyWorld.map.objects.some((o) => o.id === 'zaspa_hub'), 'po powrocie do lobby TV ma mapę bez zaspy');
}));

test('hub: nowa mapa (admin) tylko w lobby; TV dostaje ją od razu', withServer(async (s) => {
  const tv = await s.host();
  await tv.next('world');
  tv.mark();
  assert.equal(s.hub.command({ cmd: 'new_map', seed: 77 }).ok, true);
  const w = await tv.next('world');
  assert.notDeepEqual(w.map, MAP, 'nowa mapa');
  await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  s.hub.command({ cmd: 'start' });
  const r = s.hub.command({ cmd: 'new_map', seed: 78 });
  assert.equal(r.ok, false);
  assert.deepEqual(s.game.map.objects.map((o) => o.id).sort(), w.map.objects.map((o) => o.id).sort(), 'partia gra na mapie wybranej w lobby');
}));

// ------------------------------------------------------------------ wyrzucanie z lobby

test('hub: admin wyrzuca gracza z lobby – telefon wraca do profilu z komunikatem, kolor wolny, może wrócić', withServer(async (s) => {
  const kicked = await s.phone('tokenhub01', { nick: 'Ola', color: 'red' });
  await s.phone('tokenhub02', { nick: 'Kuba', color: 'blue' });
  const waiting = await s.phone('tokenhub03');
  const tv = await s.host();
  await tv.next('state');
  const pid = s.game.get('tokenhub01')?.id;
  assert.ok(pid);
  kicked.mark(); waiting.mark(); tv.mark();
  assert.deepEqual(s.hub.command({ cmd: 'kick', pid }), { ok: true });

  const err = await kicked.next('error');
  assert.deepEqual(err, { t: 'error', code: 'kicked', msg: 'Prowadzący usunął cię z gry.' });
  const lobby = await kicked.next('lobby');
  assert.deepEqual(lobby.taken, ['blue'], 'kolor wyrzuconego wolny');
  assert.equal(s.game.get('tokenhub01'), null);
  assert.equal(s.game.get('tokenhub02')?.nick, 'Kuba', 'inni zostają');
  assert.deepEqual((await waiting.next('lobby')).taken, ['blue'], 'czekający telefon widzi wolny kolor');
  await s.tick();
  const st = await tv.next('state', (m) => !m.state.players.some((p) => p.id === pid));
  assert.equal(st.state.players.length, 1, 'TV nie pokazuje wyrzuconego');

  // Ten sam telefon (to samo połączenie) dołącza ponownie.
  kicked.mark();
  kicked.send({ t: 'profile', nick: 'Ola', color: 'red' });
  assert.equal((await kicked.next('joined')).nick, 'Ola');
  assert.equal((await kicked.next('screen')).screen.body.kind, 'dpad');
  assert.equal(s.game.get('tokenhub01')?.connected, true);
  assert.deepEqual(kicked.invalid, []);
}));

test('hub: wyrzucenie z ekranu gry (host_cmd kick) działa też na boty; zły pid = błąd', withServer(async (s) => {
  const tv = await s.host();
  await tv.next('state');
  assert.equal(s.hub.command({ cmd: 'add_bot' }).ok, true);
  const bot = s.game.playersList().find((p) => p.isBot);
  assert.ok(bot);
  tv.send({ t: 'host_cmd', cmd: 'kick', pid: bot.id });
  await waitFor(() => s.game.byId(bot.id) === null, 'bot usunięty');
  tv.mark();
  tv.send({ t: 'host_cmd', cmd: 'kick', pid: 'nie-ma' });
  assert.equal((await tv.next('error')).code, 'cmd');
  tv.mark();
  tv.send({ t: 'host_cmd', cmd: 'kick' });
  assert.equal((await tv.next('error')).code, 'cmd', 'kick bez pid');
}));

test('hub: wyrzucanie tylko w lobby – w trakcie partii błąd z powodem, gracz zostaje', withServer(async (s) => {
  const a = await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  await s.phone('tokenhub02', { nick: 'B', color: 'blue' });
  assert.equal(s.hub.command({ cmd: 'start' }).ok, true);
  const pid = s.game.get('tokenhub01')?.id;
  assert.ok(pid);
  a.mark();
  const r = s.hub.command({ cmd: 'kick', pid });
  assert.equal(r.ok, false);
  assert.match(r.ok ? '' : r.error, /tylko w lobby/);
  assert.ok(s.game.get('tokenhub01'), 'gracz dalej w grze');
  await s.tick();
  assert.equal(a.got('lobby'), false, 'telefon nie wraca do profilu');
}));

// ------------------------------------------------------------------ złe wiadomości

test('hub: zły JSON, zła wiadomość, za duża i binarna – odrzucone, serwer działa dalej', withServer(async (s) => {
  const ph = await s.phone('tokenhub01', { nick: 'A', color: 'red' });
  const before = s.hub.netInfo().stats.badMsgs;
  ph.mark();
  ph.send('{nie json');
  ph.send({ t: 'move', dir: 'constructor' });
  assert.match((await ph.next('error')).msg, /dir/, 'opis błędu wskazuje pole');
  ph.send({ t: 'log', level: 'info', msg: 'x'.repeat(config.playerMaxBytes + 10) });
  ph.ws.send(Buffer.from([1, 2, 3]), { binary: true });
  await waitFor(() => s.hub.netInfo().stats.badMsgs >= before + 4, 'licznik złych wiadomości');
  // dalej działa
  const p = s.game.get('tokenhub01');
  assert.ok(p);
  p.x = 0; p.y = 0;
  s.clock.t += 1000;
  ph.send({ t: 'move', dir: 'right' });
  await waitFor(() => p.x === 1, 'ruch po złych wiadomościach');
}));

test('hub: wiadomość przed hello (profil bez tokenu) jest odrzucona', withServer(async (s) => {
  const ph = await s.connect('phone');
  ph.send({ t: 'profile', nick: 'X', color: 'red' });
  assert.equal((await ph.next('error')).code, 'bad_msg');
  assert.equal(s.game.players.size, 0);
}));

// ------------------------------------------------------------------ pomocnicy

function standBy(g: Game, token: string, objId: string): void {
  const p = g.get(token);
  const o = g.objectById(objId);
  if (!p || !o) throw new Error('brak gracza albo obiektu');
  for (let dx = -1; dx <= o.w; dx++) for (let dy = -1; dy <= o.h; dy++) {
    const x = o.x + dx, y = o.y + dy;
    const inside = dx >= 0 && dx < o.w && dy >= 0 && dy < o.h;
    const corner = (dx === -1 || dx === o.w) && (dy === -1 || dy === o.h);
    if (inside || corner || !g.isFree(x, y, token)) continue;
    p.x = x; p.y = y;
    p.facing = dx === -1 ? 'right' : dx === o.w ? 'left' : dy === -1 ? 'down' : 'up';
    return;
  }
  throw new Error(`nie da się stanąć przy ${objId}`);
}

function freeTile(g: Game): [number, number] {
  for (let y = 1; y < g.map.h - 1; y++) for (let x = 1; x < g.map.w - 1; x++) if (g.isFree(x, y) && !g.objectAt(x, y)) return [x, y];
  throw new Error('brak wolnego pola');
}
