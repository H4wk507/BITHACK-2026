// Rdzeń gry: gracze, mapa, ruch, AKCJA, minigierki, silnik faz, widoki dla TV/telefonu/admina.
// Bez sieci i plików: testy i symulator uruchamiają go z udawanym zegarem.
// Mechaniki gry NIE trafiają tutaj, tylko do stations/ i phases/ (obszary stacji i faz, AGENTS.md).
import { COLORS, DIRS, NICK_MAX, type ColorId, type Dir, type Role } from '../../shared/constants.ts';
import { icon } from '../../shared/icons.ts';
import { t } from '../../shared/teksty.ts';
import { BLOCKING_GROUND, type MapData, type MapObject } from '../../shared/map.ts';
import type { Hud, ObjectOverlay, Panel, PhoneScreen, ScreenBody, Toast } from '../../shared/screens.ts';
import type { HostState, PhaseView, PlayerView, SettingId } from '../../shared/protocol.ts';
import { BALANCE, type Balance } from './balance.ts';
import type { GameEvents } from './events.ts';
import { isStationType, type PhaseId } from './ids.ts';
import { PHASES } from './phases/index.ts';
import { STATIONS } from './stations/index.ts';
import type { ChooseResult, PhaseDef, Player, StationDef } from './types.ts';
import { Bus, createRng, moveCircle, tileKey, type Rng } from './util.ts';
import { defaultGameVars, defaultPlayerVars, type GameVars } from './vars.ts';
import { tickBot } from './bots.ts';

export interface GameOptions {
  map: MapData;
  balance?: Balance;
  now?: () => number;
  seed?: number | null;
  speed?: number;
  /** Generator mapy z seeda (B2). Brak = cały czas ta sama mapa (testy), przełącznik losowej mapy niedostępny. */
  mapForMatch?: (seed: number) => MapData;
  /**
   * Czy każda partia losuje mapę z generatora (przełącznik „losowa mapa (test)” w poczekalni). Wyłączony = mapa wzorcowa
   * `map`. Domyślnie włączony, gdy jest generator (serwer podaje go jawnie: domyślnie wyłączony, MAP=losowa włącza).
   */
  randomMap?: boolean;
  onError?: (err: unknown, where: string) => void;
}

/** Mnożniki zasad na czas dnia (ustawia pogoda na starcie dnia, weather.ts). Czyszczone na starcie partii i w lobby. */
export interface GameModifiers {
  /** Mnożnik odstępu między krokami elfa (zamieć: 1,4 = 40% wolniej). */
  moveCooldownMult: number;
  /** Mnożnik spadku ciepła w kotłowni (mróz: 1,5, odwilż: 0,6). Kotłownia mnoży przez niego swój spadek. */
  heatDecayMult: number;
  /** Efekt pogody na całym ekranie TV (HostState.weatherFx). */
  weatherFx: HostState['weatherFx'];
}

export const defaultModifiers = (): GameModifiers => ({ moveCooldownMult: 1, heatDecayMult: 1, weatherFx: 'none' });

export type MoveResult = 'moved' | 'bump' | 'too_fast' | 'not_joined' | 'locked';
export type StickResult = 'ok' | 'not_joined' | 'locked';

/** Stan ruchu ciągłego elfa (tylko rdzeń). */
interface Motion {
  /** Wychylenie joysticka w osiach mapy (|v| ≤ 1) i do kiedy obowiązuje (zegar gry). */
  stick: { x: number; y: number; until: number } | null;
  /** Pole, które takt ruchu ostatnio uznał za pole elfa; inne p.x/p.y = ktoś je ustawił (krok, poślizg, teleport, test). */
  tx: number;
  ty: number;
  /** Elf dojeżdża do środka pola (p.x, p.y) po prostej (krok `move`, poślizg) – joystick czeka. Pola na ms gry. */
  glide: number | null;
  lastBumpAt: number;
  /** Prędkość z rozpędem jako ułamek pełnej (|v| ≤ 1, osie mapy); dąży do wychylenia joysticka (stickAccelMs / stickDecelMs). */
  vx: number;
  vy: number;
  /** Od kiedy elf bez przerwy pcha joystickiem w ścianę (null = nie pcha). */
  pushSince: number | null;
}
export type ActionResult = 'station' | 'none' | 'locked' | 'not_joined' | 'busy';
export type ProfileResult = { player: Player; created: boolean } | { error: { code: string; msg: string } };

interface PhaseState {
  id: PhaseId;
  startedAt: number;
  endsAt: number | null;
}

export class Game {
  /** Liczby gry; `days` i `daySec` zmienia prowadzący w poczekalni (setSetting), reszta stała. Reset (R) wraca do startowych. */
  balance: Balance;
  private readonly initialBalance: Balance;
  readonly bus: Bus<GameEvents>;
  readonly now: () => number;
  speed: number;
  map: MapData;
  rng: Rng;
  seed: number;
  matchId: string | null = null;
  matchNo = 0;
  /** Numer rundy/dnia (0 w lobby). */
  round = 0;
  vars: GameVars = defaultGameVars();
  modifiers: GameModifiers = defaultModifiers();
  readonly players = new Map<string, Player>();
  phase: PhaseState;
  paused = false;
  /** Trwa poślizg (`slide`) – blokuje zagnieżdżone poślizgi z nasłuchiwaczy `moved`. */
  private sliding = false;

  private readonly fixedSeed: number | null;
  private readonly mapForMatch: ((seed: number) => MapData) | null;
  /** Admin wybrał mapę w lobby (new_map): najbliższa partia gra na niej zamiast losować nową. */
  private mapChosen = false;
  /** Każda partia na nowej losowej mapie (przełącznik w poczekalni); inaczej mapa wzorcowa. */
  randomMap: boolean;
  /** Mapa wzorcowa (opts.map): do niej wraca wyłączenie losowej mapy. */
  private readonly referenceMap: MapData;
  private readonly onError: (err: unknown, where: string) => void;
  private pausedAt = 0;
  private lastTick: number;
  /** Mapa partii bez obiektów dodanych w trakcie gry (zaspy): do niej wraca clearMatchState. */
  private baseMap: MapData;
  private blocked = new Set<string>();
  private tileObj = new Map<string, MapObject>();
  /** Pola zablokowane w trakcie gry (zaspy, pęknięty lód): klucz → sprite. */
  private readonly dynamic = new Map<string, string>();
  private toasts: (Toast & { until: number })[] = [];
  private toastSeq = 0;
  private posAcc = 0;
  private readonly motion = new WeakMap<Player, Motion>();

  constructor(opts: GameOptions) {
    this.balance = opts.balance ?? BALANCE;
    this.initialBalance = this.balance;
    this.now = opts.now ?? Date.now;
    this.speed = opts.speed ?? 1;
    this.fixedSeed = opts.seed ?? null;
    this.mapForMatch = opts.mapForMatch ?? null;
    this.randomMap = opts.randomMap ?? this.mapForMatch !== null;
    this.referenceMap = opts.map;
    this.seed = this.fixedSeed ?? 1;
    this.rng = createRng(this.seed);
    this.onError = opts.onError ?? (() => {});
    this.bus = new Bus<GameEvents>((err, type) => this.onError(err, `słuchacz zdarzenia ${type}`));
    this.map = opts.map;
    this.baseMap = opts.map;
    this.setMap(opts.map);
    this.lastTick = this.now();
    this.phase = { id: 'lobby', startedAt: this.now(), endsAt: null };
  }

  // ================================================================ zdarzenia i pomocnicy

  emit<K extends keyof GameEvents>(type: K, data: GameEvents[K]): void {
    this.bus.emit(type, data);
  }

  stat(p: Player, key: string, inc = 1): void {
    p.stats[key] = (p.stats[key] ?? 0) + inc;
  }

  addScore(p: Player, delta: number, reason: string): void {
    p.score = Math.max(0, p.score + delta);
    this.emit('score', { pid: p.id, delta, reason });
  }

  /** Komunikat na TV (radio). Znika po kilku sekundach. */
  toast(text: string, tone: Toast['tone'] = 'info'): void {
    this.toasts.push({ id: ++this.toastSeq, text, tone, until: this.now() + 6000 });
    if (this.toasts.length > 4) this.toasts.shift();
    this.emit('toast', { text });
  }

  currentPhase(): PhaseDef { return PHASES[this.phase.id]; }

  // ================================================================ mapa

  /** Mapa wybrana przez admina w lobby: zostaje na najbliższą partię (start nie losuje nowej). */
  chooseMap(map: MapData): void {
    this.setMap(map);
    this.mapChosen = true;
  }

  /** Czy serwer ma generator map (pole „losowa mapa (test)” w poczekalni). */
  canRandomMap(): boolean { return this.mapForMatch !== null; }

  /**
   * Pole „losowa mapa (test)” w poczekalni. Zaznaczone: od razu nowa losowa mapa z `previewSeed` (widać ją w poczekalni
   * i na niej gra najbliższa partia), a każda kolejna partia losuje własną. Odznaczone: z powrotem mapa wzorcowa.
   * Elfy z poczekalni stają na punktach startu nowej mapy. Zwraca błąd do pokazania albo null.
   */
  /** Ustawienie partii z poczekalni (długość dnia, liczba dni): tylko przed startem i tylko wartość z listy w balance. Zwraca błąd albo null. */
  setSetting(id: SettingId, value: number): string | null {
    if (this.phase.id !== 'lobby') return t('gra.ekran.ustawieniaTylkoWLobby');
    const choices: readonly number[] = id === 'days' ? this.balance.daysChoices : this.balance.daySecChoices;
    if (!choices.includes(value)) return t('gra.ekran.ustawienieZlaWartosc');
    this.balance = { ...this.balance, [id]: value };
    return null;
  }

  setRandomMap(on: boolean, previewSeed: number): string | null {
    if (this.phase.id !== 'lobby') return t('gra.ekran.mapaTylkoWLobby');
    if (!this.mapForMatch) return t('gra.ekran.mapaBezGeneratora');
    let map = this.referenceMap;
    if (on) {
      try { map = this.mapForMatch(previewSeed); } catch (err) { this.onError(err, 'generator mapy'); return t('gra.ekran.mapaGeneratorZawiodl'); }
      if (map.spawns.length < this.elves().length) return t('gra.ekran.mapaGeneratorZawiodl');
    }
    this.randomMap = on;
    this.setMap(map);
    this.mapChosen = on;
    const spawns = [...map.spawns];
    for (const p of this.elves()) { const sp = spawns.shift() ?? this.freeSpawn(); if (sp) this.place(p, sp[0], sp[1]); }
    return null;
  }

  setMap(map: MapData): void {
    this.baseMap = map;
    this.map = map;
    this.dynamic.clear();
    this.indexMap();
  }

  /** Przelicza zablokowane pola i obiekty na polach z this.map (bez ruszania pól z blockTile). */
  private indexMap(): void {
    const map = this.map;
    this.blocked = new Set();
    this.tileObj = new Map();
    map.ground.forEach((row, y) => [...row].forEach((ch, x) => { if (BLOCKING_GROUND.has(ch)) this.blocked.add(tileKey(x, y)); }));
    for (const o of map.objects) {
      for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
        const k = tileKey(o.x + dx, o.y + dy);
        this.tileObj.set(k, o);
        if (o.blocking) this.blocked.add(k);
      }
    }
  }

  /**
   * Dodaj obiekt w trakcie gry (np. zaspa jako stacja z AKCJĄ). TV dostaje nową mapę (zdarzenie object_added → world).
   * Odmowa (false): zajęte id, wyjście poza mapę, pole zajęte przez inny obiekt.
   * Elf stojący na polu obiektu nie jest przesuwany (może z niego zejść). Obiekty znikają na starcie partii i w lobby.
   */
  addObject(obj: MapObject): boolean {
    if (this.objectById(obj.id)) return false;
    if (obj.x < 0 || obj.y < 0 || obj.x + obj.w > this.map.w || obj.y + obj.h > this.map.h) return false;
    for (let dx = 0; dx < obj.w; dx++) for (let dy = 0; dy < obj.h; dy++) if (this.tileObj.has(tileKey(obj.x + dx, obj.y + dy))) return false;
    // Nowa tablica obiektów: mapa bazowa (np. wspólna mapa zapasowa) zostaje nietknięta.
    this.map = { ...this.map, objects: [...this.map.objects, obj] };
    this.indexMap();
    this.emit('object_added', { id: obj.id, type: obj.type, x: obj.x, y: obj.y, w: obj.w, h: obj.h });
    return true;
  }

  /** Usuń obiekt z mapy (np. odkopana zaspa). Przerywa minigierki przy nim. false = nie ma takiego obiektu. */
  removeObject(id: string): boolean {
    if (!this.objectById(id)) return false;
    this.map = { ...this.map, objects: this.map.objects.filter((o) => o.id !== id) };
    this.indexMap();
    for (const p of this.players.values()) if (p.minigame?.stationId === id) this.cancelMinigame(p, 'obiekt zniknął');
    this.emit('object_removed', { id });
    return true;
  }

  objectAt(x: number, y: number): MapObject | null { return this.tileObj.get(tileKey(x, y)) ?? null; }
  objectById(id: string): MapObject | null { return this.map.objects.find((o) => o.id === id) ?? null; }
  objectsOfType(type: string): MapObject[] { return this.map.objects.filter((o) => o.type === type); }

  /** Zablokuj pole w trakcie gry (np. zaspa). sprite = co narysować na TV. */
  blockTile(x: number, y: number, sprite: string): void { this.dynamic.set(tileKey(x, y), sprite); }
  unblockTile(x: number, y: number): void { this.dynamic.delete(tileKey(x, y)); }
  isDynamicBlocked(x: number, y: number): boolean { return this.dynamic.has(tileKey(x, y)); }

  isFree(x: number, y: number, exceptToken?: string): boolean {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) return false;
    const k = tileKey(x, y);
    if (this.blocked.has(k) || this.dynamic.has(k)) return false;
    for (const p of this.players.values()) if (p.role === 'elf' && p.token !== exceptToken && p.x === x && p.y === y) return false;
    return true;
  }

  /** Czy gracz stoi na polu sąsiadującym z obiektem. */
  isAdjacent(p: Player, o: MapObject): boolean {
    for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
      if (Math.abs(o.x + dx - p.x) + Math.abs(o.y + dy - p.y) === 1) return true;
    }
    return false;
  }

  /** Stacja obok gracza (pierwszeństwo: pole, w które patrzy). */
  stationFor(p: Player): { obj: MapObject; def: StationDef } | null {
    const order: Dir[] = [p.facing, ...(Object.keys(DIRS) as Dir[]).filter((d) => d !== p.facing)];
    for (const dir of order) {
      const [dx, dy] = DIRS[dir];
      const o = this.objectAt(p.x + dx, p.y + dy);
      if (o && isStationType(o.type)) return { obj: o, def: STATIONS[o.type] };
    }
    return null;
  }

  // ================================================================ gracze

  playersList(): Player[] { return [...this.players.values()]; }
  elves(): Player[] { return this.playersList().filter((p) => p.role === 'elf'); }
  spectators(): Player[] { return this.playersList().filter((p) => p.role === 'lud'); }
  get(token: string | null | undefined): Player | null { return token ? this.players.get(token) ?? null : null; }
  byId(id: string): Player | null { return this.playersList().find((p) => p.id === id) ?? null; }
  takenColors(exceptToken?: string): ColorId[] { return this.elves().filter((p) => p.token !== exceptToken).map((p) => p.color); }
  maxElves(): number { return Math.min(this.balance.maxElves, this.map.spawns.length); }

  private freeSlot(): number | null {
    const used = new Set(this.elves().map((p) => p.slot));
    for (let s = 0; s < this.maxElves(); s++) if (!used.has(s)) return s;
    return null;
  }

  private freeSpawn(): [number, number] | null {
    for (const [x, y] of this.map.spawns) if (this.isFree(x, y)) return [x, y];
    for (let y = 0; y < this.map.h; y++) for (let x = 0; x < this.map.w; x++) if (this.isFree(x, y)) return [x, y];
    return null;
  }

  /** Dołączenie albo zmiana profilu. Elf tylko w lobby; Lud zawsze. */
  setProfile(token: string, rawNick: string, color: ColorId, role: Role, isBot = false): ProfileResult {
    const nick = sanitizeNick(rawNick);
    if (!nick) return { error: { code: 'nick', msg: t('gra.dolaczanie.zlyNick', { max: NICK_MAX }) } };
    let p = this.players.get(token);
    const created = !p;
    if (role === 'elf' && this.takenColors(token).includes(color)) return { error: { code: 'color_taken', msg: t('gra.dolaczanie.kolorZajety') } };
    if (created || p?.role !== role) {
      if (role === 'elf') {
        if (this.phase.id !== 'lobby') return { error: { code: 'in_progress', msg: t('gra.dolaczanie.partiaTrwa') } };
        if (this.freeSlot() === null) return { error: { code: 'full', msg: t('gra.dolaczanie.brakMiejscElfow') } };
      }
    }
    if (!p) {
      const fresh = this.newPlayer(token, nick, color, role, isBot);
      if (!fresh) return { error: { code: 'no_space', msg: t('gra.dolaczanie.brakMiejscaNaPlanszy') } };
      this.players.set(token, fresh);
      p = fresh;
    } else {
      if (p.role !== role) this.changeRole(p, role);
    }
    p.nick = nick;
    p.color = color;
    if (created) this.emit('join', { pid: p.id, nick, color, role, isBot });
    else this.emit('profile', { pid: p.id, nick, color });
    return { player: p, created };
  }

  private newPlayer(token: string, nick: string, color: ColorId, role: Role, isBot: boolean): Player | null {
    let slot: number | null = null;
    let pos: [number, number] = [-1, -1];
    if (role === 'elf') {
      slot = this.freeSlot();
      const sp = this.freeSpawn();
      if (slot === null || !sp) return null;
      pos = sp;
    }
    const t = this.now();
    return {
      id: Math.random().toString(36).slice(2, 8), token, nick, color, role, slot, isBot, connected: true, disconnectedAt: null, rtt: null,
      x: pos[0], y: pos[1], px: pos[0] + 0.5, py: pos[1] + 0.5, facing: 'down', carry: null, progress: null, minigame: null,
      score: 0, stats: {}, vars: defaultPlayerVars(), lastMoveAt: 0, lastActionAt: 0, lastBumpAt: 0, lastActiveAt: t,
    };
  }

  private changeRole(p: Player, role: Role): void {
    p.role = role;
    if (role === 'lud') { p.slot = null; this.place(p, -1, -1); p.carry = null; p.minigame = null; return; }
    p.slot = this.freeSlot();
    const sp = this.freeSpawn();
    if (sp) this.place(p, sp[0], sp[1]);
  }

  setConnected(token: string, connected: boolean): void {
    const p = this.players.get(token);
    if (!p || p.connected === connected) return;
    p.connected = connected;
    p.disconnectedAt = connected ? null : this.now();
    this.emit(connected ? 'reconnect' : 'disconnect', { pid: p.id });
  }

  remove(token: string): Player | null {
    const p = this.players.get(token) ?? null;
    if (p) this.players.delete(token);
    return p;
  }

  /** Usuwa rozłączonych dłużej niż maxAgeMs (tylko w lobby, żeby nie psuć partii). */
  dropStale(maxAgeMs: number): Player[] {
    if (this.phase.id !== 'lobby') return [];
    const out: Player[] = [];
    for (const p of this.playersList()) {
      if (!p.isBot && !p.connected && p.disconnectedAt !== null && this.now() - p.disconnectedAt > maxAgeMs) { this.players.delete(p.token); out.push(p); }
    }
    return out;
  }

  // ================================================================ wejście graczy

  /**
   * Krok o jedno pole (boty, starsze telefony, testy): pole zmienia się od razu (jak dawniej: odstęp, `bump`, elf nie wchodzi
   * na elfa), a pozycja ciągła dojeżdża do środka nowego pola w takcie (`tick` → ruch). Ludzie z joystickiem: `stick`.
   */
  move(token: string, dir: Dir): MoveResult {
    const p = this.get(token);
    if (!p || p.role !== 'elf') return 'not_joined';
    if (this.paused || !this.currentPhase().allowMove) return 'locked';
    const t = this.now();
    if (t - p.lastMoveAt < (this.balance.moveCooldownMs * this.modifiers.moveCooldownMult) / this.speed) return 'too_fast';
    if (p.minigame) this.cancelMinigame(p, 'ruch');
    p.lastMoveAt = t;
    p.lastActiveAt = t;
    p.facing = dir;
    const [dx, dy] = DIRS[dir];
    if (!this.isFree(p.x + dx, p.y + dy, token)) { p.lastBumpAt = t; return 'bump'; }
    p.x += dx;
    p.y += dy;
    this.emit('moved', { pid: p.id, x: p.x, y: p.y });
    return 'moved';
  }

  /**
   * Poślizg (ślizgawica): elf jedzie do `tiles` pól w kierunku `dir` i staje przed przeszkodą / obiektem / innym elfem.
   * Po każdym polu `moved`. Zwraca liczbę przejechanych pól. Wywołanie w trakcie poślizgu (np. z nasłuchiwacza
   * `moved`) jest ignorowane (0) – stacja ślizgawicy nie zapętli się sama ze sobą.
   */
  slide(p: Player, dir: Dir, tiles: number): number {
    if (this.sliding || p.role !== 'elf' || this.paused || !this.currentPhase().allowMove) return 0;
    const [dx, dy] = DIRS[dir];
    let n = 0;
    this.sliding = true;
    try {
      for (let i = 0; i < tiles; i++) {
        if (!this.isFree(p.x + dx, p.y + dy, p.token)) break;
        if (p.minigame) this.cancelMinigame(p, 'poślizg');
        p.x += dx;
        p.y += dy;
        n++;
        this.emit('moved', { pid: p.id, x: p.x, y: p.y });
      }
    } finally {
      this.sliding = false;
    }
    return n;
  }

  /**
   * Joystick (ruch ciągły): wychylenie (x, y) w osiach mapy, |v| ≤ 1 (dłuższy wektor jest skracany), (0, 0) = stop.
   * Obowiązuje do następnej wiadomości, najdłużej `stickTimeoutMs`. Ruch liczy takt (`tick`): koło o promieniu
   * `elfRadius` ślizga się po ścianach, prędkość = 1 pole na `moveStepMs` × mnożnik pogody.
   */
  stick(token: string, x: number, y: number): StickResult {
    const p = this.get(token);
    if (!p || p.role !== 'elf') return 'not_joined';
    const m = this.motionOf(p);
    if (this.paused || !this.currentPhase().allowMove) { m.stick = null; return 'locked'; }
    const len = Math.hypot(x, y);
    if (!Number.isFinite(len) || len < 1e-3) { m.stick = null; return 'ok'; }
    const k = len > 1 ? 1 / len : 1;
    const t = this.now();
    m.stick = { x: x * k, y: y * k, until: t + this.balance.stickTimeoutMs / this.speed };
    p.lastActiveAt = t;
    if (p.minigame) this.cancelMinigame(p, 'ruch');
    return 'ok';
  }

  /** Postaw elfa na środku pola (start, teleport, Lud = -1, -1): bez dojeżdżania. */
  private place(p: Player, x: number, y: number): void {
    p.x = x; p.y = y; p.px = x + 0.5; p.py = y + 0.5;
    const m = this.motionOf(p);
    m.tx = x; m.ty = y; m.glide = null; m.stick = null; m.vx = 0; m.vy = 0; m.pushSince = null;
  }

  private motionOf(p: Player): Motion {
    let m = this.motion.get(p);
    if (!m) { m = { stick: null, tx: p.x, ty: p.y, glide: null, lastBumpAt: 0, vx: 0, vy: 0, pushSince: null }; this.motion.set(p, m); }
    return m;
  }

  private tileBlocked = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= this.map.w || ty >= this.map.h) return true;
    const k = tileKey(tx, ty);
    return this.blocked.has(k) || this.dynamic.has(k);
  };

  /** Takt ruchu jednego elfa: dojeżdżanie do pola ustawionego z zewnątrz albo joystick z kolizją. dt = ms gry. */
  private stepMotion(p: Player, dt: number, allowMove: boolean): void {
    const m = this.motionOf(p);
    const t = this.now();
    if (p.x !== m.tx || p.y !== m.ty) {
      // Ktoś przestawił pole elfa (krok `move`, poślizg, teleport w teście): pozycja ciągła dojeżdża do jego środka.
      m.tx = p.x; m.ty = p.y;
      const far = Math.abs(p.x + 0.5 - p.px) + Math.abs(p.y + 0.5 - p.py) > this.balance.slideTiles + 2;
      if (far) { p.px = p.x + 0.5; p.py = p.y + 0.5; m.glide = null; }
      else m.glide = 1 / ((p.isBot ? this.balance.botGlideMs : this.balance.moveStepMs) * this.modifiers.moveCooldownMult);
    }
    if (m.glide !== null) {
      m.vx = 0; m.vy = 0; m.pushSince = null;
      const ex = p.x + 0.5 - p.px, ey = p.y + 0.5 - p.py, d = Math.hypot(ex, ey), step = m.glide * dt;
      if (d <= step) { p.px = p.x + 0.5; p.py = p.y + 0.5; m.glide = null; }
      else { p.px += (ex / d) * step; p.py += (ey / d) * step; }
      return;
    }
    if (m.stick && t > m.stick.until) m.stick = null;
    if (!allowMove) { m.vx = 0; m.vy = 0; m.pushSince = null; return; }
    const s = m.stick;
    // Rozpęd: v dąży do wychylenia; szybciej przyspiesza (stickAccelMs), hamuje w stickDecelMs (puszczenie, zwrot).
    const sx = s ? s.x : 0, sy = s ? s.y : 0;
    const dvx = sx - m.vx, dvy = sy - m.vy, dv = Math.hypot(dvx, dvy);
    if (dv > 1e-9) {
      const speeding = Math.hypot(sx, sy) >= Math.hypot(m.vx, m.vy) && dvx * m.vx + dvy * m.vy >= 0;
      const rampMs = Math.max(1, speeding ? this.balance.stickAccelMs : this.balance.stickDecelMs);
      const maxDv = dt / rampMs;
      if (dv <= maxDv) { m.vx = sx; m.vy = sy; } else { m.vx += (dvx / dv) * maxDv; m.vy += (dvy / dv) * maxDv; }
    }
    if (!s && Math.hypot(m.vx, m.vy) < 1e-6) { m.vx = 0; m.vy = 0; m.pushSince = null; return; }
    const full = dt / (this.balance.moveStepMs * this.modifiers.moveCooldownMult);
    const wantX = m.vx * full, wantY = m.vy * full;
    const r = this.balance.elfRadius;
    let [nx, ny] = moveCircle(this.tileBlocked, this.map.w, this.map.h, p.px, p.py, wantX, wantY, r);
    const want = wantX * wantX + wantY * wantY;
    let got = (nx - p.px) * wantX + (ny - p.py) * wantY;
    if (got < want * 0.25 && wantX !== 0 && wantY !== 0) {
      // Skos prosto w róg budynku: wypchnięcie wprost do tyłu zatrzymałoby elfa na wierzchołku. Próbujemy samej osi x
      // albo samej y (pełna prędkość) i bierzemy tę, która posuwa dalej – elf ześlizguje się z rogu (przy remisie oś x).
      const len = Math.hypot(wantX, wantY);
      for (const [ax, ay] of [[Math.sign(wantX) * len, 0], [0, Math.sign(wantY) * len]] as const) {
        const [qx, qy] = moveCircle(this.tileBlocked, this.map.w, this.map.h, p.px, p.py, ax, ay, r);
        const g2 = (qx - p.px) * wantX + (qy - p.py) * wantY;
        if (g2 > got + 1e-9) { nx = qx; ny = qy; got = g2; }
      }
    }
    // Składowa w ścianę wygaszona: po puszczeniu rozpęd nie pcha w budynek, po zwrocie nie ma „przyklejenia”.
    if (Math.abs(wantX) > 1e-9 && Math.abs(nx - p.px) < Math.abs(wantX) * 0.5) m.vx = (nx - p.px) / full;
    if (Math.abs(wantY) > 1e-9 && Math.abs(ny - p.py) < Math.abs(wantY) * 0.5) m.vy = (ny - p.py) / full;
    const ox = p.px, oy = p.py;
    p.px = nx; p.py = ny;
    if (s) p.facing = Math.abs(s.x) >= Math.abs(s.y) ? (s.x > 0 ? 'right' : 'left') : (s.y > 0 ? 'down' : 'up');
    // Uderzenie (TV): joystick pcha, a elf prawie stoi – dopiero po stickBumpAfterMs ciągłego pchania, potem co stickBumpEveryMs.
    if (s) {
      const pushed = (ox - nx) * s.x + (oy - ny) * s.y; // < 0 = postęp wzdłuż wychylenia
      const stuck = -pushed < full * Math.hypot(s.x, s.y) * 0.25;
      if (!stuck) m.pushSince = null;
      else {
        if (m.pushSince === null) m.pushSince = t;
        if ((t - m.pushSince) * this.speed >= this.balance.stickBumpAfterMs && t - m.lastBumpAt >= this.balance.stickBumpEveryMs / this.speed) {
          m.lastBumpAt = t; p.lastBumpAt = t;
        }
      }
    } else m.pushSince = null;
    const tx = Math.floor(p.px), ty = Math.floor(p.py);
    if (tx !== p.x || ty !== p.y) {
      p.x = tx; p.y = ty; m.tx = tx; m.ty = ty;
      p.lastMoveAt = t;
      this.emit('moved', { pid: p.id, x: tx, y: ty });
    }
  }

  action(token: string): ActionResult {
    const p = this.get(token);
    if (!p || p.role !== 'elf') return 'not_joined';
    const t = this.now();
    p.lastActionAt = t;
    p.lastActiveAt = t;
    if (this.paused || !this.currentPhase().allowAction) return 'locked';
    if (p.minigame) return 'busy';
    const st = this.stationFor(p);
    this.emit('action', { pid: p.id, station: st?.obj.id ?? null });
    if (!st) return 'none';
    st.def.action(this, p, st.obj);
    return 'station';
  }

  choose(token: string, id: string): ChooseResult {
    const p = this.get(token);
    if (!p) return 'invalid';
    if (this.paused) return 'locked';
    const ph = this.currentPhase();
    return ph.choose ? ph.choose(this, p, id) : 'locked';
  }

  /** Podpis AKCJI dla elfa (telefon). */
  actionLabel(p: Player): string | null {
    if (!this.currentPhase().allowAction || p.role !== 'elf') return null;
    const st = this.stationFor(p);
    return st ? st.def.label(this, p, st.obj) : null;
  }

  // ================================================================ minigierki

  /** Uruchom minigierkę na telefonie gracza. Wynik: station.minigameDone po weryfikacji. */
  startMinigame(p: Player, obj: MapObject, game: string, level: number): void {
    if (p.minigame) return;
    const attempt = Math.random().toString(36).slice(2, 12);
    p.minigame = { attempt, game, level, seed: this.rng.int(1_000_000), stationId: obj.id, startedAt: this.now() };
    this.emit('minigame_start', { pid: p.id, game, level, attempt, station: obj.id });
  }

  minigameDone(token: string, attempt: string): 'ok' | 'rejected' | 'pending' {
    const p = this.get(token);
    const m = p?.minigame;
    if (!p || !m) return 'rejected';
    const reject = (reason: string): 'rejected' => { p.minigame = null; this.emit('minigame_rejected', { pid: p.id, reason }); return 'rejected'; };
    if (m.attempt !== attempt) return reject('inne podejście');
    // Pauza nie kasuje pracy gracza: wynik czeka i zostaje zaliczony po wznowieniu (setPaused).
    if (this.paused) { m.doneWhilePaused = true; return 'pending'; }
    if (!this.currentPhase().allowAction) return reject('faza bez akcji');
    const ms = (this.now() - m.startedAt) * this.speed;
    if (ms < this.balance.minigameMinMs) return reject(`za szybko (${Math.round(ms)} ms)`);
    const obj = this.objectById(m.stationId);
    if (!obj || !isStationType(obj.type) || !this.isAdjacent(p, obj)) return reject('za daleko od stacji');
    p.minigame = null;
    p.lastActiveAt = this.now();
    this.emit('minigame_done', { pid: p.id, game: m.game, ms: Math.round(ms), station: obj.id });
    STATIONS[obj.type].minigameDone?.(this, p, obj);
    return 'ok';
  }

  cancelMinigame(p: Player, reason: string): void {
    if (!p.minigame) return;
    p.minigame = null;
    this.emit('minigame_cancel', { pid: p.id, reason });
  }

  // ================================================================ silnik faz

  go(id: PhaseId): void {
    const prev = this.currentPhase();
    try { prev.exit?.(this); } catch (err) { this.onError(err, `exit fazy ${prev.id}`); }
    for (const p of this.players.values()) if (p.minigame) this.cancelMinigame(p, 'koniec fazy');
    const next = PHASES[id];
    const dur = next.durationMs(this);
    const t = this.now();
    // W pauzie nowa faza zaczyna liczyć czas od wznowienia (nie dostaje czasu pauzy gratis).
    if (this.paused) this.pausedAt = t;
    if (id === 'lobby') { this.clearMatchState(); this.matchId = null; }
    this.phase = { id, startedAt: t, endsAt: dur === null ? null : t + dur / this.speed };
    try { next.enter?.(this); } catch (err) { this.onError(err, `enter fazy ${id}`); }
    this.emit('phase', { id, round: this.round, durationMs: dur === null ? null : dur / this.speed });
  }

  tick(): void {
    const t = this.now();
    const dt = (t - this.lastTick) * this.speed;
    this.lastTick = t;
    if (this.paused) return;
    const ph = this.currentPhase();
    for (const p of this.players.values()) {
      if (p.role !== 'elf') continue;
      try { this.stepMotion(p, dt, ph.allowMove); } catch (err) { this.onError(err, `ruch ${p.nick}`); }
    }
    try { ph.tick?.(this, dt); } catch (err) { this.onError(err, `tick fazy ${ph.id}`); }
    if (ph.allowAction) {
      for (const o of this.map.objects) {
        if (!isStationType(o.type)) continue;
        try { STATIONS[o.type].tick?.(this, o, dt); } catch (err) { this.onError(err, `tick stacji ${o.id}`); }
      }
      this.posAcc += dt;
      if (this.posAcc >= this.balance.positionsEveryMs) {
        this.posAcc = 0;
        this.emit('positions', { p: this.elves().map((p) => [p.id, p.x, p.y]) });
      }
    }
    for (const p of this.players.values()) {
      if (p.isBot) { try { tickBot(this, p); } catch (err) { this.onError(err, `bot ${p.nick}`); } }
      else if (ph.allowAction && p.role === 'elf' && (t - p.lastActiveAt) * this.speed > this.balance.idleAfterMs) this.stat(p, 'idleMs', dt);
    }
    if (this.phase.endsAt !== null && t >= this.phase.endsAt) this.go(ph.next(this));
  }

  /** Start partii z lobby. Zwraca null albo komunikat błędu. */
  start(): string | null {
    if (this.phase.id !== 'lobby') return t('gra.ekran.startPartiaJuzTrwa');
    const elves = this.elves();
    if (elves.length < this.balance.lobbyMinElves) return t('gra.ekran.startZaMaloElfow', { min: this.balance.lobbyMinElves });
    this.matchNo++;
    this.seed = this.fixedSeed !== null ? this.fixedSeed + this.matchNo - 1 : Math.floor(Math.random() * 1e9);
    this.rng = createRng(this.seed);
    this.matchId = `${new Date(this.now()).toISOString().replace(/[-:]/g, '').slice(0, 15)}-s${this.seed}`;
    this.clearMatchState();
    this.newMatchMap();
    const spawns = [...this.map.spawns];
    for (const p of this.players.values()) {
      p.score = 0;
      p.stats = {};
      p.vars = defaultPlayerVars();
      p.carry = null;
      p.progress = null;
      p.minigame = null;
      p.lastActiveAt = this.now();
      if (p.role === 'elf') {
        const sp = spawns.shift() ?? this.freeSpawn();
        if (sp) this.place(p, sp[0], sp[1]);
      }
    }
    this.emit('match_start', {
      matchId: this.matchId, seed: this.seed, speed: this.speed,
      players: this.playersList().map((p) => ({ pid: p.id, nick: p.nick, color: p.color, role: p.role, isBot: p.isBot, slot: p.slot })),
    });
    this.go(this.currentPhase().next(this));
    return null;
  }

  /** Pomiń fazę. W lobby = start partii (z pełnym przygotowaniem). */
  skip(): string | null {
    if (this.phase.id === 'lobby') return this.start();
    this.go(this.currentPhase().next(this));
    return null;
  }

  setPaused(on: boolean): void {
    if (on === this.paused) return;
    const t = this.now();
    if (on) this.pausedAt = t;
    else {
      const pauseMs = t - this.pausedAt;
      if (this.phase.endsAt !== null) this.phase.endsAt += pauseMs;
      // Czas pauzy nie liczy się do minimalnego czasu minigierki.
      for (const p of this.players.values()) if (p.minigame) p.minigame.startedAt += pauseMs;
    }
    this.paused = on;
    this.lastTick = t;
    this.emit(on ? 'pause' : 'resume', {});
    if (!on) for (const p of this.players.values()) if (p.minigame?.doneWhilePaused) this.minigameDone(p.token, p.minigame.attempt);
  }

  toLobby(): void { this.go('lobby'); }

  /** Nowa mapa z seeda partii (przed rozstawieniem elfów na punktach startu). */
  private newMatchMap(): void {
    const chosen = this.mapChosen;
    this.mapChosen = false;
    if (!this.mapForMatch || !this.randomMap || chosen) return;
    let map: MapData;
    try { map = this.mapForMatch(this.seed); } catch (err) { this.onError(err, 'generator mapy'); return; }
    // Za mało punktów startu dla elfów z lobby: zostajemy na obecnej mapie (nikt nie wyląduje w ścianie).
    if (map.spawns.length < this.elves().length) { this.onError(new Error(`mapa z seeda ${this.seed} ma za mało startów`), 'generator mapy'); return; }
    this.setMap(map);
  }

  /** Stan jednej partii: czyszczony na starcie partii i po powrocie do lobby. */
  private clearMatchState(): void {
    this.round = 0;
    this.vars = defaultGameVars();
    this.modifiers = defaultModifiers();
    this.toasts = [];
    this.dynamic.clear();
    // Obiekty dodane w trakcie partii znikają (TV dostaje mapę przy zdarzeniu phase: lobby / dzień 1).
    if (this.map !== this.baseMap) { this.map = this.baseMap; this.indexMap(); }
  }

  /** Zmiana prędkości gry: pozostały czas fazy przeliczony na nową prędkość. */
  setSpeed(value: number): void {
    const t = this.paused ? this.pausedAt : this.now();
    if (this.phase.endsAt !== null) this.phase.endsAt = t + ((this.phase.endsAt - t) * this.speed) / value;
    this.speed = value;
  }

  reset(): void {
    this.players.clear();
    this.balance = this.initialBalance; // ustawienia partii z poczekalni wracają do domyślnych (nowa partia S je zachowuje)
    this.go('lobby');
    this.emit('reset', {});
  }

  teleport(pid: string, x: number, y: number): boolean {
    const p = this.byId(pid);
    if (!p || p.role !== 'elf' || !this.isFree(x, y, p.token)) return false;
    this.place(p, x, y);
    return true;
  }

  // ================================================================ widoki

  phaseView(): PhaseView {
    const ref = this.paused ? this.pausedAt : this.now();
    return { id: this.phase.id, title: this.currentPhase().title, remainingMs: this.phase.endsAt === null ? null : Math.max(0, this.phase.endsAt - ref), paused: this.paused };
  }

  /** Ekran telefonu: minigierka ma pierwszeństwo przed ekranem fazy. */
  phoneScreen(p: Player): PhoneScreen {
    const ph = this.currentPhase();
    let body: ScreenBody;
    if (p.role === 'lud') body = ph.ludPhone?.(this, p) ?? { kind: 'card', title: ph.title, text: t('gra.telefon.kartaLudu') };
    else if (p.minigame) body = { kind: 'minigame', game: p.minigame.game, level: p.minigame.level, seed: p.minigame.seed, attempt: p.minigame.attempt };
    else body = ph.phone(this, p);
    const info = ph.phoneInfo?.(this, p) ?? (p.role === 'lud' ? t('gra.telefon.naglowekLud') : p.carry ? t('gra.telefon.naglowekNiesiesz', { co: p.carry, punkty: p.score }) : t('gra.telefon.naglowekPusteRece', { punkty: p.score }));
    return { header: { title: ph.title, info, remainingMs: this.phaseView().remainingMs, paused: this.paused, nick: p.nick, color: p.color }, body };
  }

  defaultDpad(p: Player, hint: string): ScreenBody {
    const label = this.actionLabel(p);
    return { kind: 'dpad', label, actionEnabled: label !== null, hint };
  }

  hostState(stats: HostState['stats']): HostState {
    const ph = this.currentPhase();
    const hud: Hud = ph.hud?.(this) ?? (this.round
      ? { subtitle: '', progress: t('gra.ekran.postepDnia', { dzien: this.round, dni: this.balance.days }), meters: [] }
      : { subtitle: t('gra.ekran.podtytulCzekamy'), meters: [] });
    const panel: Panel | null = ph.panel?.(this) ?? null;
    const overlays: ObjectOverlay[] = [];
    for (const o of this.map.objects) {
      if (!isStationType(o.type)) continue;
      const ov = STATIONS[o.type].overlay?.(this, o);
      if (ov) overlays.push({ id: o.id, ...ov });
    }
    const players: PlayerView[] = this.elves().map((p) => ({
      id: p.id, nick: p.nick, color: p.color, role: p.role, slot: p.slot, x: p.x, y: p.y, fx: p.px - 0.5, fy: p.py - 0.5, facing: p.facing,
      connected: p.connected, isBot: p.isBot, rtt: p.rtt, carrySprite: p.carry ? `item.${p.carry}` : null,
      badge: p.minigame ? icon('kilof') : null, progress: p.progress, lastActionAt: p.lastActionAt, lastBumpAt: p.lastBumpAt,
    }));
    return {
      phase: this.phaseView(), hud, panel, players, spectators: this.spectators().length,
      lud: this.spectators().map((p) => ({ id: p.id, nick: p.nick, connected: p.connected })), lobby: ph.lobby?.(this) ?? null, overlays,
      dynamicTiles: [...this.dynamic].map(([k, sprite]) => { const [x, y] = k.split(',').map(Number) as [number, number]; return [x, y, sprite]; }),
      toasts: this.toasts.filter((t) => t.until > this.now()).map(({ id, text, tone }) => ({ id, text, tone })), weatherFx: this.modifiers.weatherFx, stats,
    };
  }

  /** Pełny stan dla /admin (z punktami i zmiennymi, których TV nie pokazuje). */
  adminState() {
    return {
      matchId: this.matchId, seed: this.seed, speed: this.speed, paused: this.paused, round: this.round, phase: this.phaseView(), vars: this.vars,
      players: this.playersList().map((p) => ({
        id: p.id, nick: p.nick, color: p.color, role: p.role, slot: p.slot, x: p.x, y: p.y, carry: p.carry, score: p.score,
        connected: p.connected, isBot: p.isBot, rtt: p.rtt, minigame: p.minigame?.game ?? null,
        idleS: Math.round((this.now() - p.lastActiveAt) / 1000), stats: p.stats, vars: p.vars,
      })),
    };
  }
}

/** Emoji z klawiatury telefonu (też serce, ptaszek, gwiazdka, flagi, odcienie skóry, łączniki ZWJ, keycapy) – TV i telefony rysują je kolorowo, a gra jest w pixel arcie. */
const NICK_EMOJI_RE = /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0e\ufe0f\u{e0020}-\u{e007f}]/gu;

export function sanitizeNick(raw: string): string {
  return raw.normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(NICK_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim().slice(0, NICK_MAX);
}

export const colorHex = (c: ColorId): string => COLORS[c].hex;
