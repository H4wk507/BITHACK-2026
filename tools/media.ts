// Zrzuty ekranu i GIF-y do README i prezentacji (docs/media/), automatycznie: prawdziwy serwer, ekran gry 1920×1080,
// telefony w Playwright (iPhone 13 w pionie, iPhone 13 w poziomie, Pixel 7 jako Lud) + 2 boty, scenariusz jednej partii.
// Uruchom: npm run build && npx tsx tools/media.ts   [--seed 11] [--maps 3,7,11,19] [--only mapy|gif|zestawy|reencode]
// GIF-y: klatki to zrzuty ekranu, składane przez Pythona z Pillow (python3 -m pip install pillow); bez niego
// próbujemy ffmpeg (WebM → GIF nie jest potrzebny, bo nie nagrywamy wideo), a w ostateczności img2webp (animowany WebP).
// Gdy nic z tego nie ma, klatki zostają w logs/media-frames/<nazwa>/ i skrypt mówi, czego brakuje.
// Na koniec OBEJRZYJ pliki w docs/media/: skrypt gra jak człowiek, więc los (boty, minigierki) zmienia szczegóły.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import { chromium, devices, type Browser, type Page } from '@playwright/test';
import { AdminStateSchema, HostServerMessageSchema, PhoneServerMessageSchema, type AdminCmd, type AdminState } from '../src/shared/protocol.ts';
import { BLOCKING_GROUND, type MapData, type MapObject } from '../src/shared/map.ts';
import type { MinigameScreen } from '../src/shared/screens.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'media');
const FRAMES = path.join(ROOT, 'logs', 'media-frames');
const arg = (name: string): string | null => { const i = process.argv.indexOf(name); return i >= 0 ? (process.argv[i + 1] ?? null) : null; };
const SEED = Number(arg('--seed') ?? 11);
const MAP_SEEDS = (arg('--maps') ?? '3,7,11,19').split(',').map(Number);
const ONLY = arg('--only');
/** Limit rozmiaru animacji (README na GitHubie, slajdy). */
const MAX_ANIM_BYTES = 3 * 1024 * 1024;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]): void => console.log('[media]', ...a);

// ------------------------------------------------------------------ serwer
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const a = srv.address(); const port = typeof a === 'object' && a ? a.port : 0; srv.close(() => resolve(port)); });
  });
}

async function startServer(port: number): Promise<ChildProcess> {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts', '--lan'], {
    cwd: ROOT, env: { ...process.env, PORT: String(port), SEED: String(SEED), TUNNEL: '0', HOST_IP: '192.168.1.20' }, stdio: ['ignore', 'ignore', 'inherit'],
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return child; } catch { /* jeszcze wstaje */ }
    await sleep(200);
  }
  child.kill();
  throw new Error('serwer nie wstał w 20 s');
}

let BASE = '';
async function admin(cmd: AdminCmd, mustOk = true): Promise<boolean> {
  const r = await fetch(`${BASE}/admin/cmd`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
  const ok = r.ok && z.object({ ok: z.boolean() }).safeParse(await r.json()).data?.ok === true;
  if (!ok && mustOk) throw new Error(`admin ${cmd.cmd} odrzucone`);
  return ok;
}
async function state(): Promise<AdminState> {
  return AdminStateSchema.parse(await (await fetch(`${BASE}/admin/state`)).json());
}
async function phaseId(): Promise<string> { return (await state()).game.phase.id; }
async function stack(): Promise<number> { return z.object({ stack: z.number() }).safeParse((await state()).game.vars).data?.stack ?? 0; }
async function waitFor(what: string, fn: () => Promise<boolean>, ms = 30_000): Promise<void> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return; await sleep(150); }
  throw new Error(`nie doczekałem się: ${what}`);
}

// ------------------------------------------------------------------ mapa i chodzenie (teleport po jednym polu = krok elfa)
let MAP: MapData | null = null;
const map = (): MapData => { if (!MAP) throw new Error('brak mapy z ekranu gry'); return MAP; };
const occupied = (m: MapData, x: number, y: number): boolean =>
  x < 0 || y < 0 || x >= m.w || y >= m.h || BLOCKING_GROUND.has(m.ground[y]?.[x] ?? '#') ||
  m.objects.some((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);
const touches = (o: MapObject, x: number, y: number): boolean =>
  [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => { const ax = x + (dx ?? 0), ay = y + (dy ?? 0); return ax >= o.x && ax < o.x + o.w && ay >= o.y && ay < o.y + o.h; });

/** Najkrótsza droga (BFS) z (x, y) na wolne pole przy obiekcie, z pominięciem pól innych elfów. */
function route(from: [number, number], to: MapObject, avoid: Set<string>): [number, number][] {
  const m = map();
  const key = (x: number, y: number): string => `${x},${y}`;
  const prev = new Map<string, string | null>([[key(...from), null]]);
  const queue: [number, number][] = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (!cur) break;
    const [x, y] = cur;
    if (touches(to, x, y)) {
      const out: [number, number][] = [];
      for (let k: string | null | undefined = key(x, y); k; k = prev.get(k)) { const [a, b] = k.split(',').map(Number); out.unshift([a ?? 0, b ?? 0]); }
      return out.slice(1);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (prev.has(key(nx, ny)) || occupied(m, nx, ny) || avoid.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return [];
}

async function player(nick: string): Promise<AdminState['game']['players'][number]> {
  const p = (await state()).game.players.find((x) => x.nick === nick);
  if (!p) throw new Error(`brak gracza ${nick}`);
  return p;
}
function station(type: string, slot?: number | null): MapObject {
  const o = map().objects.find((x) => x.type === type && (slot === undefined || x.slot === slot));
  if (!o) throw new Error(`brak stacji ${type}`);
  return o;
}
/** Elf idzie do stacji krok po kroku (tempo człowieka), omijając innych elfów. */
async function walk(nick: string, to: MapObject, stepMs = 190): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const st = await state();
    const me = st.game.players.find((p) => p.nick === nick);
    if (!me) throw new Error(`brak gracza ${nick}`);
    if (touches(to, me.x, me.y)) return;
    const avoid = new Set(st.game.players.filter((p) => p.nick !== nick && p.role === 'elf').map((p) => `${p.x},${p.y}`));
    const steps = route([me.x, me.y], to, avoid);
    for (const [x, y] of steps) {
      if (!(await admin({ cmd: 'teleport', pid: me.id, x, y }, false))) break; // ktoś wszedł na drogę: nowa trasa
      await sleep(stepMs);
    }
  }
}

// ------------------------------------------------------------------ przeglądarki
interface Phone { page: Page; nick: string; mg: MinigameScreen | null }

async function openTv(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('websocket', (ws) => ws.on('framereceived', (f) => {
    if (typeof f.payload !== 'string') return;
    const msg = HostServerMessageSchema.safeParse(JSON.parse(f.payload));
    if (msg.success && msg.data.t === 'world') MAP = msg.data.map;
  }));
  await page.goto(`${BASE}/host`);
  await waitFor('mapa na ekranie gry', async () => MAP !== null);
  await page.mouse.move(1919, 1079); // kursor poza planszą
  await page.addStyleTag({ content: '#soundHint { display: none !important; }' }); // podpowiedź „kliknij, aby włączyć dźwięk” to nie gra
  return page;
}

async function openPhone(browser: Browser, device: string, nick: string, colorIdx: number, lud = false): Promise<Phone> {
  const desc = devices[device];
  if (!desc) throw new Error(`nieznane urządzenie ${device}`);
  const { defaultBrowserType: _ignored, ...opts } = desc;
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const ph: Phone = { page, nick, mg: null };
  page.on('websocket', (ws) => ws.on('framereceived', (f) => {
    if (typeof f.payload !== 'string') return;
    const msg = PhoneServerMessageSchema.safeParse(JSON.parse(f.payload));
    if (msg.success && msg.data.t === 'screen') ph.mg = msg.data.screen.body.kind === 'minigame' ? msg.data.screen.body : null;
  }));
  await page.goto(`${BASE}/join`);
  await page.locator('#nick').fill(nick);
  await page.locator('#colors button:not([disabled])').nth(colorIdx).click();
  await page.locator(lud ? '#goLud' : '#go').click();
  await page.locator('#s-game').waitFor({ state: 'visible' });
  return ph;
}

/** W trybie --only gif zrzuty PNG idą na bok (logs/media-frames), żeby nie podmieniać obejrzanych już plików w docs/media. */
const shotFile = (name: string): string => path.join(ONLY === 'gif' && !/\.(gif|webp)$/.test(name) ? FRAMES : OUT, name);
async function shot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(path.dirname(shotFile(name)), { recursive: true });
  await page.screenshot({ path: shotFile(name) });
  log('zrzut', name);
}

/** Złożenie kilku obrazów obok siebie (HTML w przeglądarce → PNG), z podpisami, na tle w kolorach gry. */
async function compose(browser: Browser, name: string, items: { file: string; label: string; h: number; crop?: boolean }[], opts: { cols?: number } = {}): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 });
  const img = (f: string): string => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  const cols = opts.cols ?? items.length;
  await page.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: px; src: url('${BASE}/assets/ui/fonts/Jersey10.woff2'); }
    body { margin:0; background:#140D06; display:inline-block; }
    .g { display:grid; grid-template-columns:repeat(${cols}, auto); gap:28px; padding:28px; align-items:end; justify-items:center; }
    figure { margin:0; display:flex; flex-direction:column; align-items:center; gap:12px; }
    img { display:block; border:4px solid #000; box-shadow:6px 6px 0 #000; image-rendering:pixelated; }
    figcaption { font:28px px, ui-monospace, Menlo, monospace; color:#F3E6C8; letter-spacing:1px; white-space:nowrap; }
  </style></head><body><div class="g">${items.map((it) => `<figure><img src="${img(it.file)}" style="height:${it.h}px"${it.crop ? ' data-crop' : ''}><figcaption>${it.label}</figcaption></figure>`).join('')}</div>
  <script>
    // data-crop: przytnij do jasnych pikseli (śnieg i budynki mapy na ciemnym niebie) z marginesem.
    window.cropped = Promise.all([...document.querySelectorAll('img[data-crop]')].map((im) => im.decode().then(() => {
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y += 2) for (let i = 0; i < c.width; i += 2) {
        const k = (y * c.width + i) * 4;
        if (d[k] + d[k + 1] + d[k + 2] > 600) { let n = 0; for (let j = 1; j <= 6; j++) { const kk = k + j * 8; if (d[kk] + d[kk + 1] + d[kk + 2] > 600) n++; } if (n >= 5) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      }
      const pad = 60; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad * 2); x1 = Math.min(c.width, x1 + pad); y1 = Math.min(c.height, y1 + pad);
      const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0;
      o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
      im.src = o.toDataURL(); return im.decode();
    })));
  </script></body></html>`);
  await page.waitForLoadState('networkidle');
  await page.evaluate('window.cropped');
  await page.locator('.g').screenshot({ path: shotFile(name) });
  await page.close();
  log('zestaw', name);
}

// ------------------------------------------------------------------ animacje (klatki = zrzuty ekranu)
class Recorder {
  private frames: string[] = [];
  private times: number[] = [];
  private on = false;
  private loop: Promise<void> | null = null;
  private readonly dir: string;
  constructor(private readonly page: Page, name: string, private readonly clip?: { x: number; y: number; width: number; height: number }, private readonly everyMs = 110, private readonly css = false) {
    this.dir = path.join(FRAMES, name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
  }
  start(): void {
    this.on = true;
    this.loop = (async () => {
      while (this.on) {
        const t0 = Date.now();
        const f = path.join(this.dir, `${String(this.frames.length).padStart(4, '0')}.png`);
        await this.page.screenshot({ path: f, ...(this.clip ? { clip: this.clip } : {}), ...(this.css ? { scale: 'css' as const } : {}) })
          .then(() => { this.frames.push(f); this.times.push(Date.now()); }, () => undefined);
        await sleep(Math.max(0, this.everyMs - (Date.now() - t0)));
      }
    })();
  }
  async stop(): Promise<string[]> { this.on = false; await this.loop; return this.frames; }
  /** Usuń klatki zrobione po chwili `t` (Date.now()). */
  trimAfter(t: number): void {
    while (this.frames.length > 1 && (this.times[this.times.length - 1] ?? 0) > t) { this.frames.pop(); this.times.pop(); }
  }
  /** Średni odstęp między klatkami (ms): zrzut 1080p trwa dłużej niż everyMs, a GIF ma iść w tempie gry. */
  msPerFrame(): number {
    const [t0, t1] = [this.times[0], this.times[this.times.length - 1]];
    return t0 !== undefined && t1 !== undefined && this.times.length > 1 ? Math.round((t1 - t0) / (this.times.length - 1)) : this.everyMs;
  }
  /** Dopisz ostatnią klatkę kilka razy (pauza na końcu pętli GIF-a). */
  hold(n: number): void { const last = this.frames[this.frames.length - 1]; if (last) for (let i = 0; i < n; i++) this.frames.push(last); }
}

const PY_GIF = `
import sys, json
from PIL import Image
a = json.loads(sys.argv[1])
frames = []
for f in a['frames']:
    im = Image.open(f).convert('RGB')
    if a['width'] and im.width != a['width']:
        im = im.resize((a['width'], round(im.height * a['width'] / im.width)), Image.NEAREST)
    frames.append(im)
# Klatki różnej wielkości (różne minigierki): wyśrodkuj na tle gry.
W = max(f.width for f in frames); H = max(f.height for f in frames)
def pad(f):
    if f.size == (W, H): return f
    o = Image.new('RGB', (W, H), (20, 13, 6)); o.paste(f, ((W - f.width) // 2, (H - f.height) // 2)); return o
frames = [pad(f) for f in frames]
# Paleta z kilku klatek naraz (każda minigierka ma inne kolory).
picks = [frames[int(i * (len(frames) - 1) / 5)] for i in range(6)]
sheet = Image.new('RGB', (W, H * len(picks)))
for i, f in enumerate(picks): sheet.paste(f, (0, H * i))
pal = sheet.quantize(colors=a['colors'], method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
q[0].save(a['out'], save_all=True, append_images=q[1:], duration=a['ms'], loop=0, optimize=True, disposal=1)
`;

/** Indeks ostatniej klatki z zielonym „GOTOWE!” (większość kadru zielona); -1 = brak. */
const PY_LAST_OK = `
import sys, json
from PIL import Image
last = -1
for i, f in enumerate(json.loads(sys.argv[1])):
    px = list(Image.open(f).convert('RGB').resize((40, 60)).getdata())
    if sum(1 for r, g, b in px if g > 140 and r < 120 and b < 130) > len(px) / 2: last = i
print(last)
`;
/** Minigierka do GIF-a: tniemy po ostatnim „GOTOWE!” (telefon wraca potem do joysticka) i trzymamy tę klatkę chwilę. */
function minigameSegment(frames: string[]): string[] {
  const r = spawnSync('python3', ['-c', PY_LAST_OK, JSON.stringify(frames)], { encoding: 'utf8' });
  const last = r.status === 0 ? Number(r.stdout.trim()) : -1;
  const seg = last >= 0 ? frames.slice(0, last + 1) : frames;
  const end = seg[seg.length - 1];
  return end ? [...seg, ...Array.from({ length: 8 }, () => end)] : seg;
}
const MINIGAME_ORDER = ['lampy', 'szyb', 'wagonik'];
function encodeMinigames(byGame: Map<string, string[]>, ms: number): void {
  const order = MINIGAME_ORDER.filter((id) => byGame.has(id));
  if (order.length < MINIGAME_ORDER.length) log('UWAGA: nie wszystkie minigierki nagrane:', order);
  encodeAnim('minigierki', order.flatMap((id) => minigameSegment(byGame.get(id) ?? [])), ms, 390);
}

/** Klatki → GIF (< 3 MB: zmniejszamy szerokość i paletę, aż się zmieści). Zwraca nazwę zapisanego pliku albo null. */
function encodeAnim(name: string, frames: string[], ms: number, width: number): string | null {
  if (!frames.length) { log('UWAGA: brak klatek', name); return null; }
  const hasPil = spawnSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }).status === 0;
  if (hasPil) {
    const out = shotFile(`${name}.gif`);
    for (const [w, colors, step] of [[width, 128, 1], [width, 64, 1], [Math.round(width * 0.8), 64, 1], [Math.round(width * 0.8), 64, 2], [Math.round(width * 0.6), 48, 2]] as const) {
      const fr = frames.filter((_, i) => i % step === 0);
      const r = spawnSync('python3', ['-c', PY_GIF, JSON.stringify({ frames: fr, out, ms: ms * step, width: w, colors })], { stdio: ['ignore', 'inherit', 'inherit'] });
      if (r.status !== 0) break;
      const size = fs.statSync(out).size;
      log(`${name}.gif`, `${fr.length} klatek, ${w} px, ${colors} kolorów: ${(size / 1024 / 1024).toFixed(2)} MB`);
      if (size <= MAX_ANIM_BYTES) return `${name}.gif`;
    }
  }
  if (spawnSync('img2webp', ['-version'], { stdio: 'ignore' }).status === 0) {
    const out = shotFile(`${name}.webp`);
    spawnSync('img2webp', ['-loop', '0', '-lossy', '-q', '60', '-d', String(ms), ...frames, '-o', out], { stdio: 'ignore' });
    if (fs.existsSync(out)) { log(`${name}.webp`, `${(fs.statSync(out).size / 1024 / 1024).toFixed(2)} MB (brak Pillow: animowany WebP)`); return `${name}.webp`; }
  }
  log(`UWAGA: nie ma czym złożyć animacji ${name} (python3 + Pillow albo img2webp). Klatki: ${path.dirname(frames[0] ?? '')}`);
  return null;
}

// ------------------------------------------------------------------ minigierki: rozwiązywanie jak człowiek
function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PuzzleSchema = z.object({ cols: z.number(), rows: z.number(), ends: z.array(z.tuple([z.number(), z.number()])), solution: z.array(z.array(z.number())) });
const LAMPY_LEVELS = [{ cols: 3, rows: 3, cables: 2 }, { cols: 3, rows: 4, cables: 2 }, { cols: 3, rows: 5, cables: 3 }] as const;

/** Płótno minigierki: prostokąt na ekranie + rozmiar w pikselach płótna. */
async function canvasGeo(page: Page): Promise<{ x: number; y: number; w: number; h: number; lw: number; lh: number }> {
  const c = page.locator('#mgRoot canvas').first();
  const box = await c.boundingBox();
  if (!box) throw new Error('brak płótna minigierki');
  const lw = Number(await page.evaluate(`document.querySelector('#mgRoot canvas').width`));
  const lh = Number(await page.evaluate(`document.querySelector('#mgRoot canvas').height`));
  return { x: box.x, y: box.y, w: box.width, h: box.height, lw, lh };
}

/** Lampy: ten sam generator co telefon (seed z ekranu od serwera) → gotowe ścieżki kabli, prowadzone palcem po kratce. */
async function solveLampy(page: Page, mg: { level: number; seed: number }): Promise<void> {
  // Import dynamiczny: lampy.ts to kod przeglądarki (typy DOM), a tools/ sprawdzamy bez DOM.
  const modPath: string = pathToFileURL(path.join(ROOT, 'src/client/phone/minigames/lampy.ts')).href;
  const mod: unknown = await import(modPath);
  const gen = typeof mod === 'object' && mod && 'generate' in mod && typeof mod.generate === 'function' ? mod.generate : null;
  if (!gen) throw new Error('lampy.ts bez generate()');
  const cfg = LAMPY_LEVELS[Math.min(3, Math.max(1, Math.round(mg.level))) - 1] ?? LAMPY_LEVELS[0];
  const puzzle = PuzzleSchema.parse(gen(cfg.cols, cfg.rows, cfg.cables, rngFrom(mg.seed)));
  const g = await canvasGeo(page);
  const px = g.w / g.lw;
  const fit = (w: number, h: number): number => Math.floor(Math.min((g.lw - 4) / w, (g.lh - 4) / h));
  const tr = fit(puzzle.rows, puzzle.cols) > fit(puzzle.cols, puzzle.rows);
  const dw = tr ? puzzle.rows : puzzle.cols, dh = tr ? puzzle.cols : puzzle.rows;
  const cell = fit(dw, dh);
  const x0 = Math.floor((g.lw - cell * dw) / 2), y0 = Math.floor((g.lh - cell * dh) / 2), half = Math.floor(cell / 2);
  const at = (c: number): [number, number] => {
    const cx = c % puzzle.cols, cy = Math.floor(c / puzzle.cols);
    const [dx, dy] = tr ? [cy, cx] : [cx, cy];
    return [g.x + (x0 + dx * cell + half + 0.5) * px, g.y + (y0 + dy * cell + half + 0.5) * px];
  };
  for (const p of puzzle.solution) {
    const [first, ...rest] = p;
    if (first === undefined) continue;
    await page.mouse.move(...at(first));
    await page.mouse.down();
    for (const c of rest) { await page.mouse.move(...at(c), { steps: 6 }); await sleep(90); }
    await page.mouse.up();
    await sleep(350);
  }
}

async function solveSzyb(page: Page): Promise<void> {
  const n = await page.locator('#mgRoot .szb-t').count();
  for (let v = 1; v <= n; v++) {
    const b = await page.locator(`#mgRoot .szb-t[data-v="${v}"]`).boundingBox();
    if (b) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await sleep(420);
  }
}

async function solveWagonik(page: Page): Promise<void> {
  for (let round = 0; round < 3; round++) {
    const frames = page.locator('#mgRoot .wg-tap.on');
    const n = await frames.count();
    for (let i = 0; i < n; i++) {
      const b = await frames.nth(i).boundingBox();
      if (b) { await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(450); }
    }
    const g = await canvasGeo(page);
    const px = g.w / g.lw;
    const cy = Math.round(g.lh / 2 + (18 - 7) / 2);
    const wx = g.x + (3 + 0.08 * (g.lw - 6)) * px, wy = g.y + (cy - 5) * px;
    await page.mouse.move(wx, wy);
    await page.mouse.down();
    await page.mouse.move(g.x + g.w * 0.99, wy, { steps: 24 });
    await page.mouse.up();
    await sleep(500);
    if (!(await page.locator('#mgRoot .wg-tap.on').count())) return;
  }
}

async function solveSkala(page: Page): Promise<void> {
  const b = await page.locator('#mgRoot .skl-stage').boundingBox();
  if (!b) return;
  for (let i = 0; i < 9; i++) {
    await page.touchscreen.tap(b.x + b.width / 2 + ((i % 3) - 1) * 12, b.y + b.height / 2 + ((i % 2) - 0.5) * 10);
    await sleep(260);
  }
}

async function solve(page: Page, mg: MinigameScreen): Promise<void> {
  if (mg.game === 'lampy') await solveLampy(page, mg);
  else if (mg.game === 'szyb') await solveSzyb(page);
  else if (mg.game === 'wagonik') await solveWagonik(page);
  else await solveSkala(page);
}

/** Box ekranu minigierki (tytuł + plansza), do kadru GIF-a. */
async function minigameClip(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await page.locator('#c-minigame').boundingBox();
  if (!b) throw new Error('brak ekranu minigierki');
  return { x: Math.floor(b.x), y: Math.floor(b.y), width: Math.floor(b.width), height: Math.floor(b.height) };
}

// ------------------------------------------------------------------ scenariusz
async function contactSheetOfMaps(browser: Browser, tv: Page): Promise<void> {
  const files: { file: string; label: string; h: number; crop?: boolean }[] = [];
  for (const seed of MAP_SEEDS) {
    const before = MAP;
    await admin({ cmd: 'new_map', seed });
    await waitFor('nowa mapa', async () => MAP !== before);
    await sleep(800);
    const f = path.join(FRAMES, `mapa-${seed}.png`);
    fs.mkdirSync(FRAMES, { recursive: true });
    const stage = await tv.locator('#stage').boundingBox();
    // Sama plansza: panele i HUD na chwilę schowane (styl z id, potem usunięty – reszta zrzutów ma HUD).
    await tv.evaluate(`(() => { const st = document.createElement('style'); st.id = 'mediaHide';
      st.textContent = '#center, #hud, #toasts, #banner { visibility: hidden !important; }'; document.head.append(st); })()`);
    await tv.screenshot({ path: f, ...(stage ? { clip: stage } : {}) });
    await tv.evaluate(`document.getElementById('mediaHide')?.remove()`);
    files.push({ file: f, label: `SEED ${seed}`, h: 400, crop: true });
  }
  await compose(browser, 'mapy.png', files, { cols: 2 });
}

let mgMs = 100;
async function minigameScreens(phone: Phone, seen: Set<string>, rec: Map<string, string[]>): Promise<void> {
  const page = phone.page;
  await page.locator('#c-minigame').waitFor({ state: 'visible' });
  await sleep(500);
  const mg = phone.mg;
  if (!mg) throw new Error('brak ekranu minigierki');
  const first = !seen.has(mg.game);
  if (first) { seen.add(mg.game); await shot(page, `minigierka-${mg.game}.png`); }
  let r: Recorder | null = null;
  if (first) { r = new Recorder(page, `mg-${mg.game}`, await minigameClip(page), 100, true); r.start(); await sleep(500); }
  // Koniec nagrania na „GOTOWE!” (zanim telefon wróci do joysticka): czekamy na nie RÓWNOLEGLE z rozwiązywaniem,
  // bo „GOTOWE!” świeci tylko 450 ms i rozwiązujący mógłby je przegapić.
  const ok = page.locator('#mgOk.on').waitFor({ state: 'visible', timeout: 25_000 }).then(() => Date.now(), () => null);
  await solve(page, mg);
  const okAt = await ok;
  if (r) {
    const fr = await r.stop();
    // Rozwiązujący mógł jeszcze czekać, a telefon wrócił już do joysticka: tniemy po „GOTOWE!”
    // i zawsze zrzucamy ostatnią klatkę (zrzut zaczęty przed powrotem kończy się już po nim).
    if (okAt !== null) r.trimAfter(okAt + 100);
    if (fr.length > 3) fr.pop();
    mgMs = r.msPerFrame();
    rec.set(mg.game, fr);
  }
  await page.locator('#c-minigame').waitFor({ state: 'hidden', timeout: 8000 }).catch(() => undefined);
  if (await page.locator('#c-minigame').isVisible()) await page.locator('#mgCancel').tap(); // nie wyszło: następnym razem
}

/** Telefon nosi prezenty z pakowalni na stos (węgiel do kotłowni), dopóki trwa dzień (najwyżej `maxS` s). */
async function courier(ph: Phone, maxS = 200): Promise<void> {
  const t0 = Date.now();
  while ((await phaseId()) === 'dzien' && Date.now() - t0 < maxS * 1000) {
    const me = await player(ph.nick);
    const to = me.carry === 'gift' ? station('stos') : me.carry === 'coal' ? station('kotlownia') : station('pakowalnia');
    await walk(ph.nick, to, 150);
    await ph.page.locator('#act').tap({ timeout: 1500 }).catch(() => undefined);
    await sleep(me.carry ? 250 : 700);
  }
}

/** Wybór na ekranie wyboru telefonu: przycisk z tekstem `label` (null = pierwszy). */
async function choose(ph: Phone, label: string | null): Promise<void> {
  const opts = ph.page.locator('#options button');
  const btn = label ? opts.filter({ hasText: label }).first() : opts.first();
  await btn.click({ timeout: 3000 }).catch(() => log(`(${ph.nick}: brak opcji ${label ?? 'pierwszej'})`));
}

/** telefon.png: telefon w poziomie (joystick + AKCJA) obok minigierki w kopalni. */
async function composePhone(browser: Browser): Promise<void> {
  const mg = ['lampy', 'szyb', 'wagonik'].map((id) => shotFile(`minigierka-${id}.png`)).find((f) => fs.existsSync(f));
  await compose(browser, 'telefon.png', [
    { file: shotFile('telefon-poziomo.png'), label: 'JOYSTICK + AKCJA (POZIOMO)', h: 330 },
    ...(mg ? [{ file: mg, label: 'MINIGIERKA W KOPALNI', h: 560 }] : []),
  ]);
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true });
  if (ONLY === 'reencode') { // minigierki.gif jeszcze raz z klatek ostatniego nagrania (logs/media-frames), bez partii
    const byGame = new Map(MINIGAME_ORDER.map((id): [string, string[]] => {
      const dir = path.join(FRAMES, `mg-${id}`);
      return [id, fs.existsSync(dir) ? fs.readdirSync(dir).sort().map((f) => path.join(dir, f)) : []];
    }).filter(([, f]) => f.length > 0));
    encodeMinigames(byGame, 100);
    return;
  }
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  const server = await startServer(port);
  const browser = await chromium.launch();
  try {
    const tv = await openTv(browser);
    if (!ONLY || ONLY === 'mapy') await contactSheetOfMaps(browser, tv);
    if (ONLY === 'mapy') return;
    if (ONLY === 'zestawy') { await composePhone(browser); return; } // tylko złożenie z gotowych zrzutów
    const before = MAP;
    await admin({ cmd: 'new_map', seed: SEED });
    await waitFor('mapa partii', async () => MAP !== before);

    // Poczekalnia: 2 boty + 2 telefony elfów + 1 telefon Ludu.
    await admin({ cmd: 'add_bot' });
    await admin({ cmd: 'add_bot' });
    const a = await openPhone(browser, 'iPhone 13', 'Kasia', 0);
    const b = await openPhone(browser, 'iPhone 13 landscape', 'Igor', 2);
    const lud = await openPhone(browser, 'Pixel 7', 'Babcia', 0, true);
    await sleep(1200);
    await shot(tv, 'lobby.png');

    await admin({ cmd: 'start' });
    await waitFor('dzień', async () => (await phaseId()) === 'dzien');
    await sleep(1500);
    await shot(b.page, 'telefon-poziomo.png');

    const seen = new Set<string>();
    const mgFrames = new Map<string, string[]>();
    // Kasia: do kopalni. Igor: po prezent.
    await Promise.all([walk('Kasia', station('kopalnia')), walk('Igor', station('pakowalnia'))]);
    await sleep(400);
    await shot(a.page, 'telefon-krzyzak.png'); // przy kopalni: AKCJA z podpisem stacji
    await waitFor('prezent na kupce', async () => (await state()).game.players.length > 0 && Number(z.object({ pile: z.number() }).safeParse((await state()).game.vars).data?.pile ?? 0) > 0, 20_000).catch(() => undefined);
    await b.page.locator('#act').tap();
    await sleep(300);

    // Kradzież: Kasia kopie (kilof nad głową), Igor z prezentem skręca do swojej daczy.
    const igor = await player('Igor');
    const stageBox = await tv.locator('#stage').boundingBox(); // plansza bez panelu bocznego z kodem QR
    const steal = new Recorder(tv, 'kradziez', stageBox ?? undefined, 120);
    steal.start();
    await a.page.locator('#act').tap();
    await sleep(900);
    await shot(tv, 'ekran-gry.png'); // zapas: niżej lepszy, z prezentami na stosie
    const walking = walk('Igor', station('dacza', igor.slot), 260);
    await minigameScreens(a, seen, mgFrames);
    await walking;
    await b.page.locator('#act').tap();
    await sleep(1500);
    steal.hold(8);
    const stealFrames = await steal.stop();

    // Węgiel do kotłowni i kolejne minigierki, aż zobaczymy wszystkie z kopalni (i stos urośnie do ładnego zrzutu TV).
    let tvShot = false;
    for (let i = 0; i < 8 && (seen.size < 3 || !tvShot) && (await phaseId()) === 'dzien'; i++) {
      if ((await player('Kasia')).carry === 'coal') {
        await walk('Kasia', station('kotlownia'), 120);
        await a.page.locator('#act').tap();
        await sleep(300);
      }
      await walk('Kasia', station('kopalnia'), 120);
      await a.page.locator('#act').tap();
      if (!tvShot && (await stack()) >= 4) {
        await sleep(900);
        await shot(tv, 'ekran-gry.png');
        tvShot = true;
      }
      await minigameScreens(a, seen, mgFrames);
    }
    // Reszta dnia: oboje noszą prezenty na stos (plan dnia, inaczej wieczór bez głosowania).
    await Promise.all([courier(a), courier(b)]);

    // Wieczory: elfy-ludzie głosują na tego samego bota (większość = 3 z 4, więc trzeci głos to los bota),
    // Lud wybiera pogodę. Werdykt z wydanym elfem jest ciekawszy – próbujemy co wieczór, aż się trafi.
    const bot = (await state()).game.players.find((p) => p.isBot)?.nick ?? 'NIKOGO';
    let firstEvening = true;
    let handed = false;
    for (let guard = 0; guard < 400 && (await phaseId()) !== 'wigilia'; guard++) {
      const ph = await phaseId();
      if (ph === 'dzien') {
        await admin({ cmd: 'speed', value: 2 });
        await Promise.all([courier(a, 120), courier(b, 120)]);
      } else if (ph === 'wieczor') {
        await admin({ cmd: 'speed', value: 1 });
        await sleep(1200);
        if (firstEvening) {
          await shot(a.page, 'telefon-glosowanie.png');
          if (await lud.page.locator('#c-choice').isVisible()) await shot(lud.page, 'telefon-pogoda.png');
        }
        await choose(a, bot);
        await sleep(800);
        if (firstEvening) await shot(tv, 'wieczor.png');
        await choose(lud, null);
        await choose(b, bot);
        firstEvening = false;
        await waitFor('koniec wieczoru', async () => (await phaseId()) !== 'wieczor', 30_000);
      } else if (ph === 'werdykt') {
        await sleep(900);
        const text = await tv.locator('#centerBox').innerText().catch(() => '');
        const someone = !/Nikt nie został wydany/i.test(text);
        if (!handed && (someone || !fs.existsSync(shotFile('werdykt-tv.png')))) {
          await shot(tv, 'werdykt-tv.png');
          await shot(a.page, 'werdykt-telefon.png');
          handed = someone;
        }
        await waitFor('koniec werdyktu', async () => (await phaseId()) !== 'werdykt', 30_000);
      } else {
        await sleep(300);
      }
    }
    if (!firstEvening) {
      await compose(browser, 'werdykt.png', [
        { file: shotFile('werdykt-tv.png'), label: 'EKRAN GRY', h: 560 },
        { file: shotFile('werdykt-telefon.png'), label: 'TELEFON KASI', h: 560 },
      ]);
      for (const f of ['werdykt-tv.png', 'werdykt-telefon.png']) fs.rmSync(shotFile(f)); // części zestawu
    } else {
      log('UWAGA: plan dnia niewykonany, wieczór bez głosowania – uruchom jeszcze raz (inny --seed)');
    }
    if (!handed) log('UWAGA: nikt nie został wydany w żadnym werdykcie (los botów) – werdykt.png pokazuje „nikt”');
    await sleep(2500);
    await shot(tv, 'wigilia.png');
    await shot(a.page, 'telefon-wigilia.png');

    await composePhone(browser);
    if (!ONLY || ONLY === 'gif') {
      encodeAnim('kradziez', stealFrames, steal.msPerFrame(), 800);
      // Minigierki po kolei (lampy, szyb, wagonik), każda od pierwszego dotknięcia do „GOTOWE!”.
      encodeMinigames(mgFrames, mgMs);
    }
  } finally {
    await browser.close();
    server.kill();
  }
}

await main();
