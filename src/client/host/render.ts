// Renderer planszy na TV: izometria, pixel art w całkowitej skali.
// Wszystko z danych serwera: mapa (world), gracze, nakładki obiektów, zablokowane pola, efekt pogody.
import { COLORS, type ColorId } from '../../shared/constants.ts';
import { BLOCKING_GROUND, type MapData, type MapObject } from '../../shared/map.ts';
import type { HostState, PlayerView } from '../../shared/protocol.ts';
import type { ObjectOverlay } from '../../shared/screens.ts';
import type { Assets, Sprite } from './assets.ts';

const TILE_W = 32;
const HEADROOM = 70;     // miejsce nad planszą (piksele natywne) na wysokie budynki i nicki
const HUD_CSS_PX = 96;   // wysokość paska HUD (piksele CSS)
const BADGE_SWING_MS = 450; // jeden zamach kilofa nad kopiącym elfem
const GROUND_SPRITE: Record<string, string> = { '=': 'ground.road', '_': 'ground.ice', '~': 'ground.przerebel', '#': 'ground.rock' };
const GROUND_FALLBACK: Record<string, string> = { '.': '#E8F0F7', '=': '#B7A894', '_': '#A9D3F0', '~': '#3E7DB8', '#': '#6B6F78' };

interface Layout { k: number; tw: number; th: number; at(x: number, y: number): [number, number]; key: string }
interface Anim { rx: number; ry: number; actSrc: number; bumpSrc: number; actAt: number; bumpAt: number }
interface Flake { x: number; y: number; s: number; v: number }
interface Badge { badge: string; cx: number; bottom: number; alpha: number }

export interface Renderer {
  setWorld(map: MapData): void;
  setDebug(on: boolean): void;
  draw(now: number, state: HostState | null): void;
}

export function createRenderer(canvas: HTMLCanvasElement, assets: Assets, log: (level: 'warn' | 'error', msg: string) => void): Renderer {
  const ctx = canvas.getContext('2d')!;
  const ground = document.createElement('canvas');
  const gctx = ground.getContext('2d')!;
  const anim = new Map<string, Anim>();
  const missing = new Set<string>();
  const badges: Badge[] = []; // plakietki nad głowami z bieżącej klatki – rysowane na końcu, nad obiektami
  let map: MapData | null = null;
  let blocked = new Set<string>();
  let groundKey = '';
  let flakes: Flake[] = [];
  let L: Layout | null = null;
  let dpr = 1;
  let debug = false;
  let last = performance.now();

  function resize(): void {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ground.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = ground.height = Math.max(1, Math.round(r.height * dpr));
    flakes = Array.from({ length: 260 }, () => ({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, s: 1 + Math.random() * 2.5, v: 20 + Math.random() * 40 }));
    groundKey = '';
  }

  function layout(m: MapData): Layout {
    const cw = canvas.width, top = HUD_CSS_PX * dpr, ch = canvas.height - top;
    const k = Math.max(1, Math.floor(Math.min((cw * 0.96) / (((m.w + m.h) * TILE_W) / 2), (ch * 0.96) / (((m.w + m.h) * TILE_W) / 4 + HEADROOM))));
    const tw = TILE_W * k, th = tw / 2;
    const ox = Math.round(cw / 2 - ((m.w - m.h) * tw) / 4);
    const oy = Math.round(top + (ch - ((m.w + m.h) * th) / 2 - HEADROOM * k) / 2 + HEADROOM * k + th / 2);
    return { k, tw, th, at: (x, y) => [ox + ((x - y) * tw) / 2, oy + ((x + y) * th) / 2], key: `${cw}|${canvas.height}|${k}` };
  }

  const sprite = (name: string, tint?: string): Sprite | null => {
    const s = tint && assets.def(name)?.tint ? assets.tinted(name, tint) : assets.get(name);
    if (!s && !missing.has(name)) { missing.add(name); log('warn', `renderer: brak sprite'a ${name} (dopisz w public/assets/manifest.json)`); }
    return s;
  };

  function diamond(c: CanvasRenderingContext2D, cx: number, cy: number, fill: string): void {
    if (!L) return;
    c.fillStyle = fill;
    c.beginPath(); c.moveTo(cx, cy - L.th / 2); c.lineTo(cx + L.tw / 2, cy); c.lineTo(cx, cy + L.th / 2); c.lineTo(cx - L.tw / 2, cy); c.closePath(); c.fill();
  }

  function blit(c: CanvasRenderingContext2D, s: Sprite | null, x: number, y: number, fallback = '#ff00ff'): void {
    if (!L) return;
    if (!s) { c.fillStyle = fallback; c.fillRect(x - 8 * L.k, y - 16 * L.k, 16 * L.k, 16 * L.k); return; }
    c.drawImage(s.img, Math.round(x - s.anchor[0] * L.k), Math.round(y - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
  }

  function text(str: string, x: number, y: number, o: { size?: number; color?: string; bg?: string | null } = {}): void {
    if (!L) return;
    const fs = Math.max(11, Math.round((o.size ?? 7) * Math.max(L.k, 1.6)));
    ctx.font = `bold ${fs}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const w = ctx.measureText(str).width;
    if (o.bg !== null) { ctx.fillStyle = o.bg ?? 'rgba(20,13,6,.82)'; ctx.fillRect(x - w / 2 - 5, y - fs, w + 10, fs + 6); }
    ctx.fillStyle = o.color ?? '#F3E6C8';
    ctx.fillText(str, x, y);
  }

  function bar(x: number, y: number, w: number, h: number, frac: number, fill: string): void {
    ctx.fillStyle = '#140D06'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a1c0e'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, frac))), h);
  }

  function drawGround(m: MapData): void {
    if (!L) return;
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.imageSmoothingEnabled = false;
    gctx.clearRect(0, 0, ground.width, ground.height);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const ch = m.ground[y]?.[x] ?? '.';
      const [cx, cy] = L.at(x, y);
      const name = GROUND_SPRITE[ch] ?? ((x + y) % 2 ? 'ground.snow_a' : 'ground.snow_b');
      const s = assets.get(name);
      if (s) gctx.drawImage(s.img, Math.round(cx - s.anchor[0] * L.k), Math.round(cy - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
      else diamond(gctx, cx, cy, GROUND_FALLBACK[ch] ?? '#ccc');
    }
  }

  const centerOf = (o: MapObject): [number, number] => L!.at(o.x + (o.w - 1) / 2, o.y + (o.h - 1) / 2);

  function drawObject(o: MapObject, ov: ObjectOverlay | undefined, owner: PlayerView | undefined): void {
    if (!L || ov?.hidden) return;
    const name = ov?.sprite ?? o.type;
    const s = sprite(name, owner ? COLORS[owner.color].hex : undefined);
    const [cx, cy] = centerOf(o);
    blit(ctx, s, cx, cy);
    const k = L.k;
    const top = cy - (s ? s.anchor[1] : 32) * k;
    const [bx, by] = L.at(o.x + o.w - 1, o.y + o.h - 1);
    const label = assets.def(name)?.label ?? assets.def(o.type)?.label;
    let below = by + L.th * 0.9;
    if (label) { text(label, (cx + bx) / 2, below, { size: 5.5, color: '#FFD89B' }); below += 9 * k; }
    if (owner) { text(owner.nick, (cx + bx) / 2, below, { size: 5, color: COLORS[owner.color].hex }); below += 9 * k; }
    if (ov?.bar) bar(cx - 20 * k, top - 8 * k, 40 * k, 5 * k, ov.bar.value / ov.bar.max, ov.bar.color);
    if (ov?.badge) text(ov.badge, cx, top - 12 * k, { size: 5, color: '#9fd3ff' });
    if (ov?.pile && ov.pile.count > 0) {
      const ps = sprite(ov.pile.sprite);
      for (let i = 0; i < Math.min(ov.pile.count, 8); i++) blit(ctx, ps, bx + L.tw * 0.45 + (i % 4) * 5 * k, by + L.th * 0.2 - Math.floor(i / 4) * 5 * k, '#d7263d');
    }
  }

  function drawPlayer(p: PlayerView, a: Anim, now: number): void {
    if (!L) return;
    const [cx, cy0] = L.at(a.rx, a.ry);
    const k = L.k;
    const hex = COLORS[p.color as ColorId].hex;
    const hopAge = now - a.actAt;
    const bumpAge = now - a.bumpAt;
    const hop = hopAge < 260 ? Math.sin((hopAge / 260) * Math.PI) * 3 * k : 0;
    const shake = bumpAge < 200 ? Math.sin(bumpAge / 18) * 2 * k : 0;
    ctx.globalAlpha = p.connected ? 1 : 0.4;
    ctx.fillStyle = 'rgba(20,30,50,.28)';
    ctx.beginPath(); ctx.ellipse(cx, cy0, 6 * k, 2.5 * k, 0, 0, Math.PI * 2); ctx.fill();
    const s = sprite('elf', hex);
    blit(ctx, s, cx + shake, cy0 - hop, hex);
    let top = cy0 - hop - (s ? s.anchor[1] : 24) * k;
    if (p.carrySprite) { const it = sprite(p.carrySprite); blit(ctx, it, cx, top - k); top -= (it ? it.h : 8) * k + 2 * k; }
    if (p.progress !== null) { bar(cx - 10 * k, top - 4 * k, 20 * k, 3 * k, p.progress, '#c9b18f'); top -= 6 * k; }
    const ly = Math.max(20, top - 4);
    text(p.nick, cx, ly, { size: 6.5 });
    ctx.fillStyle = hex; ctx.fillRect(cx - 12 * k, ly + 3, 24 * k, 2);
    if (p.badge) badges.push({ badge: p.badge, cx, bottom: ly - 6.5 * Math.max(k, 1.6) - 4, alpha: ctx.globalAlpha });
    ctx.globalAlpha = 1;
  }

  // Plakietka nad głową (⛏️ = elf gra w minigierkę na telefonie, czyli NIE patrzy na TV): duża, na pulsującym
  // bursztynowym kółku, z kilofem machającym jak przy kopaniu – ma być widać z drugiego końca pokoju.
  // Nad nickiem (nie zasłania rzeczy w rękach), rysowana po wszystkich obiektach (budynek z przodu jej nie zakryje).
  // Tylko arytmetyka, jedno kółko i jeden fillText na elfa – tanie na klatkę.
  function drawBusyBadge(b: Badge, now: number): void {
    if (!L) return;
    const k = L.k;
    const fs = Math.max(34, Math.round(17 * k));          // emoji wyższe od elfa w skali planszy
    const ph = (now % BADGE_SWING_MS) / BADGE_SWING_MS;    // faza zamachu 0..1
    const hit = Math.sin(ph * Math.PI * 2);
    const cy = b.bottom - fs * 0.62 - Math.max(0, hit) * 2 * k; // przy zamachu kółko lekko podskakuje
    const r = fs * 0.62 * (1 + 0.08 * Math.sin(ph * Math.PI * 4));
    ctx.globalAlpha = b.alpha;
    ctx.fillStyle = '#FFB000';
    ctx.strokeStyle = '#140D06';
    ctx.lineWidth = Math.max(2, k);
    ctx.beginPath(); ctx.arc(b.cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.translate(b.cx, cy + fs * 0.33);                  // oś obrotu przy dole kilofa – „uderzenie” w dół
    ctx.rotate(hit * 0.5);
    ctx.font = `${fs}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ui-monospace, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#140D06';
    ctx.fillText(b.badge, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawWeather(fx: HostState['weatherFx'], dt: number, now: number): void {
    const count = fx === 'blizzard' ? flakes.length : fx === 'thaw' ? 0 : 110;
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < count; i++) {
      const f = flakes[i]!;
      const wind = fx === 'blizzard' ? 120 : 0;
      f.y += f.v * dt * (canvas.height / 600) * (fx === 'blizzard' ? 2 : 1);
      f.x += (Math.sin(now / 1000 + f.v) * 0.3) + wind * dt;
      if (f.y > canvas.height) { f.y = -4; f.x = Math.random() * canvas.width; }
      if (f.x > canvas.width) f.x = 0;
      ctx.fillRect(f.x, f.y, f.s, f.s);
    }
    if (fx === 'blizzard') { ctx.fillStyle = 'rgba(230,240,250,.18)'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  }

  function drawDebug(state: HostState): void {
    if (!L || !map) return;
    ctx.font = `${Math.max(9, 5 * L.k)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const [cx, cy] = L.at(x, y);
      if (blocked.has(`${x},${y}`)) diamond(ctx, cx, cy, 'rgba(229,72,77,.25)');
      ctx.fillStyle = 'rgba(20,13,6,.55)';
      ctx.fillText(`${x},${y}`, cx, cy + 3);
    }
    for (const p of state.players) {
      const a = anim.get(p.id);
      if (!a) continue;
      const [cx, cy] = L.at(a.rx, a.ry);
      text(`${p.facing}${p.badge ? ' ' + p.badge : ''}`, cx, cy + 14 * L.k, { size: 4.5, color: '#9fe870' });
    }
  }

  function draw(now: number, state: HostState | null): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#121C30';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!map || !state) return;
    L = layout(map);
    if (L.key !== groundKey) { drawGround(map); groundKey = L.key; }
    ctx.drawImage(ground, 0, 0);

    const ease = 1 - Math.pow(0.0001, dt);
    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      let a = anim.get(p.id);
      if (!a) { a = { rx: p.x, ry: p.y, actSrc: p.lastActionAt, bumpSrc: p.lastBumpAt, actAt: -1e9, bumpAt: -1e9 }; anim.set(p.id, a); }
      a.rx += (p.x - a.rx) * ease; a.ry += (p.y - a.ry) * ease;
      if (Math.abs(p.x - a.rx) < 0.01) a.rx = p.x;
      if (Math.abs(p.y - a.ry) < 0.01) a.ry = p.y;
      if (p.lastActionAt !== a.actSrc) { a.actSrc = p.lastActionAt; a.actAt = now; }
      if (p.lastBumpAt !== a.bumpSrc) { a.bumpSrc = p.lastBumpAt; a.bumpAt = now; }
    }
    for (const id of anim.keys()) if (!seen.has(id)) anim.delete(id);

    const overlays = new Map(state.overlays.map((o) => [o.id, o]));
    const items: { d: number; f: () => void }[] = map.objects.map((o) => {
      const owner = o.slot !== undefined ? state.players.find((p) => p.slot === o.slot) : undefined;
      return { d: o.x + o.w - 1 + o.y + o.h - 1, f: () => drawObject(o, overlays.get(o.id), owner) };
    });
    for (const [x, y, name] of state.dynamicTiles) {
      items.push({ d: x + y - 0.01, f: () => { const [cx, cy] = L!.at(x, y); blit(ctx, sprite(name), cx, cy, '#ffffff'); } });
    }
    for (const p of state.players) { const a = anim.get(p.id)!; items.push({ d: a.rx + a.ry + 0.01, f: () => drawPlayer(p, a, now) }); }
    items.sort((a, b) => a.d - b.d);
    badges.length = 0;
    for (const it of items) it.f();
    for (const b of badges) drawBusyBadge(b, now);

    drawWeather(state.weatherFx, dt, now);
    if (debug) drawDebug(state);
  }

  window.addEventListener('resize', resize);
  resize();
  return {
    setWorld(m) {
      map = m;
      blocked = new Set();
      m.ground.forEach((row, y) => [...row].forEach((ch, x) => { if (BLOCKING_GROUND.has(ch)) blocked.add(`${x},${y}`); }));
      for (const o of m.objects) if (o.blocking) for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) blocked.add(`${o.x + dx},${o.y + dy}`);
      groundKey = '';
    },
    setDebug(on) { debug = on; },
    draw,
  };
}
