// Rdzeń gry: gracze, plansza, silnik faz, stacje. Bez sieci i bez plików, więc testy i symulator
// mogą uruchamiać go z „udawanym” zegarem. Sieć (hub.js) tylko woła metody i rozsyła widoki.
import { BALANCE } from './balance.js';
import { STATIONS } from './stations/index.js';
import { PHASES } from './phases/index.js';
import { createRng, createBus, key, DIRS } from './util.js';
export { DIRS };
import { addBot, tickBot } from './bots.js';

export const COLORS = [
  { id: 'red', name: 'czerwony', hex: '#e5484d' },
  { id: 'blue', name: 'niebieski', hex: '#3e8ed0' },
  { id: 'green', name: 'zielony', hex: '#46a758' },
  { id: 'yellow', name: 'żółty', hex: '#f5c518' },
  { id: 'purple', name: 'fioletowy', hex: '#8e4ec6' },
  { id: 'orange', name: 'pomarańczowy', hex: '#f76b15' },
  { id: 'pink', name: 'różowy', hex: '#e93d82' },
  { id: 'cyan', name: 'turkusowy', hex: '#12a594' },
];

const freshStats = () => ({ mined: 0, coalDelivered: 0, packed: 0, packMiss: 0, stored: 0, stashed: 0, caught: 0, idleMs: 0, actions: 0 });

export class Game {
  constructor({ map, balance = BALANCE, maxPlayers = 4, now = Date.now, seed = null, speed = 1, onError = () => {} }) {
    this.balance = balance;
    this.maxPlayers = Math.min(maxPlayers, map.objects.filter((o) => o.type === 'dacza').length || maxPlayers);
    this.now = now;
    this.speed = speed;
    this.fixedSeed = seed;
    this.onError = onError;
    this.bus = createBus((err, type) => onError(err, `słuchacz zdarzenia ${type}`));
    this.map = map;
    this.blocked = new Set();
    this.tileObj = new Map(); // "x,y" -> obiekt zajmujący pole
    for (const o of map.objects) {
      for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
        this.blocked.add(key(o.x + dx, o.y + dy));
        this.tileObj.set(key(o.x + dx, o.y + dy), o);
      }
    }
    this.players = new Map(); // token -> gracz (ludzie i boty)
    this.paused = false;
    this.matchNo = 0;
    this.matchId = null;
    this.day = 0;
    this.dayLog = [];
    this.lastTick = now();
    this.packEpoch = now();
    this.rng = createRng(seed ?? 1);
    this.seed = seed ?? 1;
    this.eco = this.freshEco();
    this.phase = { id: 'lobby', startedAt: now(), endsAt: null, data: {} };
  }

  freshEco() {
    return { heat: this.balance.heatStart, stored: 0, produced: 0, coalDelivered: 0, planTarget: this.balance.planPerPlayer * Math.max(1, this.players?.size ?? 0) };
  }

  // ------------------------------------------------------------ zdarzenia i statystyki
  /** Zdarzenie gry: trafia do szyny (dziennik meczu, poszlaki) i do dziennika dnia. */
  emit(type, data = {}) {
    const e = { type, day: this.day, phase: this.phase.id, at: this.now(), ...data };
    if ((this.phase.id === 'praca' || this.phase.id === 'inspekcja') && type !== 'positions') this.dayLog.push(e);
    this.bus.emit(type, e);
    return e;
  }
  stat(p, k, inc = 1) { p.stats[k] = (p.stats[k] ?? 0) + inc; p.dayStats[k] = (p.dayStats[k] ?? 0) + inc; }

  // ------------------------------------------------------------ gracze
  playersList() { return [...this.players.values()]; }
  byId(id) { return this.playersList().find((p) => p.id === id) ?? null; }
  get(token) { return this.players.get(token) ?? null; }
  takenColors(exceptToken) { return this.playersList().filter((p) => p.token !== exceptToken).map((p) => p.color); }

  isFree(x, y, exceptToken) {
    if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) return false;
    if (this.blocked.has(key(x, y))) return false;
    for (const p of this.players.values()) if (p.token !== exceptToken && p.x === x && p.y === y) return false;
    return true;
  }

  freeSpawn() {
    for (const [x, y] of this.map.spawns) if (this.isFree(x, y)) return [x, y];
    for (let y = 0; y < this.map.h; y++) for (let x = 0; x < this.map.w; x++) if (this.isFree(x, y)) return [x, y];
    return null;
  }

  freeSlot() {
    const used = new Set(this.playersList().map((p) => p.slot));
    for (let s = 0; s < this.maxPlayers; s++) if (!used.has(s)) return s;
    return null;
  }

  /** Dołączenie albo zmiana profilu. Zwraca { player, created } albo { error: { code, msg } }. */
  setProfile(token, rawNick, colorId, { isBot = false } = {}) {
    const nick = sanitizeNick(rawNick);
    const color = COLORS.find((c) => c.id === colorId)?.id;
    if (!nick) return { error: { code: 'nick', msg: 'Wpisz nick (1–12 znaków).' } };
    if (!color) return { error: { code: 'color', msg: 'Wybierz kolor.' } };
    if (this.takenColors(token).includes(color)) return { error: { code: 'color_taken', msg: 'Ten kolor jest już zajęty.' } };
    let p = this.players.get(token);
    const created = !p;
    if (created) {
      if (this.phase.id !== 'lobby') return { error: { code: 'in_progress', msg: 'Partia trwa. Dołączysz w następnej.' } };
      const slot = this.freeSlot();
      if (slot === null) return { error: { code: 'full', msg: 'Gra jest pełna.' } };
      const spawn = this.freeSpawn();
      if (!spawn) return { error: { code: 'no_space', msg: 'Brak miejsca na planszy.' } };
      p = { id: Math.random().toString(36).slice(2, 8), token, slot, x: spawn[0], y: spawn[1], facing: 'down', carry: null, sack: 0,
            mineProgress: 0, packBlockedUntil: 0, connected: true, disconnectedAt: null, isBot, rtt: null,
            lastMoveAt: 0, lastActAt: this.now(), lastTapAt: 0, lastBumpAt: 0, stats: freshStats(), dayStats: freshStats(),
            vote: null, survey: null };
      this.players.set(token, p);
    }
    p.nick = nick;
    p.color = color;
    this.emit(created ? 'join' : 'profile', { pid: p.id, nick, color, isBot });
    return { player: p, created };
  }

  setConnected(token, connected) {
    const p = this.players.get(token);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    p.disconnectedAt = connected ? null : this.now();
    this.emit(connected ? 'reconnect' : 'disconnect', { pid: p.id });
  }

  dropStale(maxAgeMs) {
    const removed = [];
    for (const [tok, p] of this.players) {
      if (!p.isBot && !p.connected && p.disconnectedAt && this.now() - p.disconnectedAt > maxAgeMs && this.phase.id === 'lobby') {
        this.players.delete(tok); removed.push(p);
      }
    }
    return removed;
  }

  // ------------------------------------------------------------ wejście gracza
  /** Krok. Zwraca 'moved' | 'bump' | 'too_fast' | 'not_joined' | 'locked'. Rzuca przy złym kierunku. */
  move(token, dir) {
    const d = DIRS[dir];
    if (!d) throw new Error(`nieznany kierunek: ${dir}`);
    const p = this.players.get(token);
    if (!p) return 'not_joined';
    if (!this.currentPhase().allowMove) return 'locked';
    const t = this.now();
    if (t - p.lastMoveAt < this.balance.moveCooldownMs / this.speed) return 'too_fast';
    p.lastMoveAt = t;
    p.lastActAt = t;
    p.facing = dir;
    if (!this.isFree(p.x + d[0], p.y + d[1], token)) { p.lastBumpAt = t; return 'bump'; }
    p.x += d[0]; p.y += d[1];
    return 'moved';
  }

  /** Stacja, przy której stoi gracz (pierwszeństwo: pole, w które patrzy). */
  stationFor(p) {
    const order = [p.facing, ...Object.keys(DIRS).filter((d) => d !== p.facing)];
    for (const dir of order) {
      const [dx, dy] = DIRS[dir];
      const o = this.tileObj.get(key(p.x + dx, p.y + dy));
      if (o && STATIONS[o.type]) return o;
    }
    return null;
  }

  /** AKCJA. Zwraca nazwę stacji albo 'none' | 'locked' | 'not_joined'. */
  action(token) {
    const p = this.players.get(token);
    if (!p) return 'not_joined';
    p.lastTapAt = this.now();
    p.lastActAt = this.now();
    p.stats.actions++;
    const phase = this.currentPhase();
    if (!phase.allowAction) return 'locked';
    const obj = this.stationFor(p);
    if (!obj) return 'none';
    STATIONS[obj.type].action(this, p, obj);
    return obj.type;
  }

  /** Podpis przycisku AKCJA dla gracza (telefon). */
  actionLabel(p) {
    if (!this.currentPhase().allowAction) return null;
    const obj = this.stationFor(p);
    if (!obj) return p.carry === 'coal' ? 'NIEŚ DO KOTŁOWNI' : p.carry === 'gift' ? 'NIEŚ DO MAGAZYNU' : null;
    return STATIONS[obj.type].label(this, p, obj);
  }

  choose(token, id) {
    const p = this.players.get(token);
    if (!p) return 'not_joined';
    const phase = this.currentPhase();
    if (!phase.choose) return 'locked';
    return phase.choose(this, p, String(id));
  }

  // ------------------------------------------------------------ pakowalnia (wskaźnik wspólny dla wszystkich)
  packT() { return ((this.now() - this.packEpoch) % this.balance.packPeriodMs) / this.balance.packPeriodMs; }
  packPos() { const t = this.packT(); return t < 0.5 ? t * 2 : 2 - t * 2; }
  packInZone() { return Math.abs(this.packPos() - 0.5) <= this.balance.packZone / 2; }

  // ------------------------------------------------------------ silnik faz
  currentPhase() { return PHASES[this.phase.id]; }

  go(id) {
    const prev = this.currentPhase();
    try { prev.exit?.(this); } catch (err) { this.onError(err, `exit fazy ${prev.id}`); }
    const next = PHASES[id];
    if (!next) throw new Error(`nieznana faza: ${id}`);
    const dur = next.durationMs?.(this) ?? null;
    this.phase = { id, startedAt: this.now(), endsAt: dur === null ? null : this.now() + dur / this.speed, data: {} };
    try { next.enter?.(this); } catch (err) { this.onError(err, `enter fazy ${id}`); }
    this.emit('phase', { id, day: this.day, durationMs: dur === null ? null : dur / this.speed });
  }

  tick() {
    const t = this.now();
    const dt = (t - this.lastTick) * this.speed;
    this.lastTick = t;
    if (this.paused) return;
    const phase = this.currentPhase();
    try { phase.tick?.(this, dt); } catch (err) { this.onError(err, `tick fazy ${phase.id}`); }
    for (const p of this.players.values()) {
      if (p.isBot) { try { tickBot(this, p); } catch (err) { this.onError(err, `bot ${p.nick}`); } }
    }
    if (this.phase.endsAt !== null && t >= this.phase.endsAt) this.go(phase.next(this));
  }

  /** Start partii z lobby. Zwraca null albo komunikat błędu. */
  start() {
    if (this.phase.id !== 'lobby') return 'partia już trwa';
    if (this.players.size < this.balance.lobbyMinPlayers) return `potrzeba co najmniej ${this.balance.lobbyMinPlayers} graczy`;
    this.matchNo++;
    this.seed = this.fixedSeed !== null ? this.fixedSeed + this.matchNo - 1 : Math.floor(Math.random() * 1e9);
    this.rng = createRng(this.seed);
    this.matchId = `${new Date(this.now()).toISOString().replace(/[-:]/g, '').slice(0, 15)}-s${this.seed}`;
    this.eco = this.freshEco();
    this.day = 0;
    this.packEpoch = this.now();
    const spawns = [...this.map.spawns];
    for (const p of this.players.values()) {
      const [x, y] = spawns.shift() ?? this.freeSpawn();
      Object.assign(p, { x, y, carry: null, sack: 0, mineProgress: 0, packBlockedUntil: 0, stats: freshStats(), dayStats: freshStats(),
                         vote: null, survey: null, lastActAt: this.now() });
    }
    this.emit('match_start', { matchId: this.matchId, seed: this.seed, speed: this.speed,
                               players: this.playersList().map((p) => ({ pid: p.id, nick: p.nick, color: p.color, isBot: p.isBot, slot: p.slot })) });
    this.go('praca');
    return null;
  }

  skip() { this.go(this.currentPhase().next(this)); }
  setPaused(on) {
    if (on === this.paused) return;
    if (on) this.pausedAt = this.now();
    else if (this.phase.endsAt !== null) this.phase.endsAt += this.now() - this.pausedAt;
    this.paused = on;
    this.lastTick = this.now();
    this.emit(on ? 'pause' : 'resume', {});
  }
  toLobby() { this.go('lobby'); }
  reset() { this.players.clear(); this.go('lobby'); this.emit('reset', {}); }

  // ------------------------------------------------------------ narzędzia debug (panel /admin)
  addBot(role) { return addBot(this, role); }
  removeBots() { for (const [tok, p] of this.players) if (p.isBot) this.players.delete(tok); }
  give(pid, item) { const p = this.byId(pid); if (p) { p.carry = item === 'none' ? null : item; this.emit('admin_give', { pid, item }); } }
  teleport(pid, x, y) {
    const p = this.byId(pid);
    if (p && this.isFree(x, y, p.token)) { p.x = x; p.y = y; this.emit('admin_teleport', { pid, x, y }); return true; }
    return false;
  }

  // ------------------------------------------------------------ widoki
  world() {
    return { w: this.map.w, h: this.map.h, ground: this.map.ground, objects: this.map.objects, colors: COLORS, maxPlayers: this.maxPlayers };
  }

  phaseView() {
    const ref = this.paused ? this.pausedAt : this.now();
    const remainingMs = this.phase.endsAt === null ? null : Math.max(0, this.phase.endsAt - ref);
    return { id: this.phase.id, title: this.currentPhase().title, remainingMs, paused: this.paused };
  }

  /** Stan dla ekranu TV. Bez worków (są prywatne) – te pokazuje dopiero ekran końca. */
  hostState() {
    return {
      phase: this.phaseView(), day: this.day, days: this.balance.days, eco: { ...this.eco, heatMax: this.balance.heatMax },
      pack: { t: this.packT(), periodMs: this.balance.packPeriodMs, zone: this.balance.packZone, frozen: this.eco.heat <= 0 },
      players: this.playersList().map((p) => ({ id: p.id, nick: p.nick, color: p.color, slot: p.slot, x: p.x, y: p.y, facing: p.facing,
        carry: p.carry, mineProgress: p.mineProgress, minePerCoal: this.balance.minePerCoal, connected: p.connected, isBot: p.isBot,
        rtt: p.rtt, lastTapAt: p.lastTapAt, lastBumpAt: p.lastBumpAt })),
      view: this.currentPhase().hostView?.(this) ?? null,
    };
  }

  /** Ekran telefonu danego gracza: komponent + dane + nagłówek. */
  phoneScreen(p) {
    const ph = this.currentPhase();
    const screen = ph.phone(this, p);
    return { ...screen, header: { title: ph.title, day: this.day, days: this.balance.days, remainingMs: this.phaseView().remainingMs,
                                  carry: p.carry, sack: p.sack, nick: p.nick, color: p.color } };
  }

  adminState() {
    return {
      matchId: this.matchId, seed: this.seed, speed: this.speed, paused: this.paused, phase: this.phaseView(), day: this.day, eco: this.eco,
      players: this.playersList().map((p) => ({ id: p.id, nick: p.nick, color: p.color, slot: p.slot, x: p.x, y: p.y, carry: p.carry, sack: p.sack,
        mineProgress: p.mineProgress, connected: p.connected, isBot: p.isBot, role: p.bot?.role ?? null, rtt: p.rtt, vote: p.vote,
        idleS: Math.round((this.now() - p.lastActAt) / 1000), stats: p.stats, dayStats: p.dayStats })),
      view: this.currentPhase().hostView?.(this) ?? null,
    };
  }
}

export function sanitizeNick(raw) {
  if (typeof raw !== 'string') return '';
  return raw.normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12);
}
