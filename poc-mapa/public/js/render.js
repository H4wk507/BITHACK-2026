// Renderer ekranu TV: plansza izometryczna z grafik PNG w całkowitej skali (pixel art).
// Podłoże rysowane raz do bufora; obiekty i gracze w kolejności głębokości (algorytm malarza).

const NATIVE_TILE_W = 32;
const HEADROOM = 70;      // miejsce nad planszą na wysokie budynki i nicki (piksele natywne)
const HUD_CSS_PX = 96;    // wysokość paska HUD nad planszą (piksele CSS)
const LABELS = { kopalnia: 'KOPALNIA', kotlownia: 'KOTŁOWNIA', pakowalnia: 'PAKOWALNIA', magazyn: 'MAGAZYN' };

export function createRenderer(canvas, assets, log) {
  const ctx = canvas.getContext('2d');
  const ground = document.createElement('canvas');
  const gctx = ground.getContext('2d');
  const anim = new Map();
  let world = null;
  let groundKey = '';
  let flakes = [];
  let smoke = [];
  let L = null;
  let dpr = 1;
  let debug = false;
  const missing = new Set();

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ground.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = ground.height = Math.max(1, Math.round(r.height * dpr));
    flakes = Array.from({ length: 120 }, () => ({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, s: 1 + Math.random() * 2.5, v: 20 + Math.random() * 40 }));
    groundKey = '';
  }

  function layout() {
    const { w: W, h: H } = world;
    const cw = canvas.width, top = HUD_CSS_PX * dpr, ch = canvas.height - top;
    const k = Math.max(1, Math.floor(Math.min((cw * 0.96) / ((W + H) * NATIVE_TILE_W / 2), (ch * 0.96) / ((W + H) * NATIVE_TILE_W / 4 + HEADROOM))));
    const tw = NATIVE_TILE_W * k, th = tw / 2;
    const ox = Math.round(cw / 2 - ((W - H) * tw) / 4);
    const oy = Math.round(top + (ch - ((W + H) * th) / 2 - HEADROOM * k) / 2 + HEADROOM * k + th / 2);
    return { k, tw, th, at: (x, y) => [ox + ((x - y) * tw) / 2, oy + ((x + y) * th) / 2], key: `${cw}|${canvas.height}|${k}` };
  }

  const sprite = (name, tintHex) => {
    const s = tintHex ? assets.tinted(name, tintHex) : assets.get(name);
    if (!s && !missing.has(name)) { missing.add(name); log('warn', `renderer: brak sprite'a ${name}`); }
    return s;
  };
  function blit(c, s, x, y) {
    if (!s) { c.fillStyle = '#ff00ff'; c.fillRect(x - 8 * L.k, y - 16 * L.k, 16 * L.k, 16 * L.k); return; }
    c.drawImage(s.img, Math.round(x - s.anchor[0] * L.k), Math.round(y - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
  }
  const center = (o) => L.at(o.x + (o.w - 1) / 2, o.y + (o.h - 1) / 2);
  const topOf = (o, s) => center(o)[1] - (s ? s.anchor[1] : 32) * L.k;

  function text(str, x, y, { size = 7, color = '#F3E6C8', bg = 'rgba(20,13,6,.82)', align = 'center' } = {}) {
    const fs = Math.max(11, Math.round(size * Math.max(L.k, 1.6)));
    ctx.font = `bold ${fs}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    const w = ctx.measureText(str).width;
    const x0 = align === 'center' ? x - w / 2 : x;
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(x0 - 5, y - fs, w + 10, fs + 6); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
    return fs;
  }
  function bar(x, y, w, h, frac, fill, back = '#2a1c0e') {
    ctx.fillStyle = '#140D06'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = back; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, frac))), h);
  }

  function drawGround() {
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.imageSmoothingEnabled = false;
    gctx.clearRect(0, 0, ground.width, ground.height);
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const road = world.ground[y][x] === '=';
      const [cx, cy] = L.at(x, y);
      const s = sprite(road ? 'ground.road' : (x + y) % 2 ? 'ground.snow_a' : 'ground.snow_b');
      if (s) gctx.drawImage(s.img, Math.round(cx - s.anchor[0] * L.k), Math.round(cy - s.anchor[1] * L.k), s.w * L.k, s.h * L.k);
    }
  }

  function drawObject(o, state, now) {
    const owner = o.type === 'dacza' ? state.players.find((p) => p.slot === o.slot) : null;
    const s = o.type === 'dacza' ? sprite('dacza', owner ? hexOf(owner.color) : '#6b6b6b') : sprite(o.type);
    const [cx, cy] = center(o);
    const frozen = o.type === 'pakowalnia' && state.pack.frozen;
    if (frozen) ctx.filter = 'grayscale(0.8) brightness(1.1)';
    blit(ctx, s, cx, cy);
    ctx.filter = 'none';
    const top = topOf(o, s);
    const k = L.k;
    if (o.type === 'pakowalnia') {
      // wskaźnik: jeździ tam i z powrotem; zielone pole na środku
      // pod podpisem stacji, żeby nie zasłaniać budynków za pakowalnią
      const [bx2, by2] = L.at(o.x + o.w - 1, o.y + o.h - 1);
      const w = 44 * k, h = 6 * k, x = (cx + bx2) / 2 - w / 2, y = by2 + L.th * 0.9 + 6 * k;
      const t = (state.pack.t + (now - stateAtRef.v) / state.pack.periodMs) % 1;
      const pos = t < 0.5 ? t * 2 : 2 - t * 2;
      bar(x, y, w, h, 0, '#000', frozen ? '#3e5d7a' : '#5a1f1a');
      if (!frozen) {
        ctx.fillStyle = '#46a758'; ctx.fillRect(x + w * (0.5 - state.pack.zone / 2), y, w * state.pack.zone, h);
        ctx.fillStyle = '#FFF6E5'; ctx.fillRect(Math.round(x + w * pos - k), y - 2 * k, 2 * k, h + 4 * k);
      } else {
        text('ZAMARZNIĘTA', x + w / 2, y + h + 9 * k, { color: '#9fd3ff' });
      }
    }
    if (o.type === 'kotlownia') {
      const w = 40 * k, x = cx - w / 2, y = top - 8 * k;
      bar(x, y, w, 5 * k, state.eco.heat / state.eco.heatMax, state.eco.heat > 0 ? '#ffb347' : '#3e8ed0');
      if (state.eco.heat > 0 && Math.random() < 0.15 + state.eco.heat / 400) smoke.push({ x: cx + 8 * k, y: top + 6 * k, r: 2 * k, a: 0.6, vy: 12 * k });
    }
    if (LABELS[o.type]) {
      const [bx, by] = L.at(o.x + o.w - 1, o.y + o.h - 1);
      text(LABELS[o.type], (cx + bx) / 2, by + L.th * 0.9, { size: 5.5, color: '#FFD89B' });
    }
    if (o.type === 'dacza' && owner) {
      const [bx, by] = L.at(o.x, o.y);
      text(`dacza ${owner.nick}`, bx, by + L.th * 0.95, { size: 5, color: hexOf(owner.color) });
    }
  }

  function drawPlayer(p, a, now) {
    const [cx, cy0] = L.at(a.rx, a.ry);
    const k = L.k;
    const color = hexOf(p.color);
    const tapAge = now - (a.tapSeenAt ?? -1e9);
    const bumpAge = now - (a.bumpSeenAt ?? -1e9);
    const hop = tapAge < 300 ? Math.sin((tapAge / 300) * Math.PI) * 4 * k : 0;
    const shake = bumpAge < 200 ? Math.sin(bumpAge / 18) * 2 * k : 0;
    ctx.globalAlpha = p.connected ? 1 : 0.4;
    ctx.fillStyle = 'rgba(20,30,50,.28)';
    ctx.beginPath(); ctx.ellipse(cx, cy0, 6 * k, 2.5 * k, 0, 0, Math.PI * 2); ctx.fill();
    const s = sprite('elf', color);
    blit(ctx, s, cx + shake, cy0 - hop);
    let top = cy0 - hop - (s ? s.anchor[1] : 24) * k;
    if (p.carry) {
      const item = sprite(`item.${p.carry}`);
      blit(ctx, item, cx, top - 1 * k);
      top -= (item ? item.h : 8) * k + 2 * k;
    }
    if (p.mineProgress > 0) {
      bar(cx - 10 * k, top - 4 * k, 20 * k, 3 * k, p.mineProgress / p.minePerCoal, '#c9b18f');
      top -= 6 * k;
    }
    const fs = text(p.nick, cx, Math.max(20, top - 4), { size: 6.5 });
    ctx.fillStyle = color; ctx.fillRect(cx - 12 * k, Math.max(20, top - 4) + 3, 24 * k, 2);
    void fs;
    ctx.globalAlpha = 1;
  }

  function drawDebug(state) {
    ctx.font = `${Math.max(9, 5 * L.k)}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    const blockedFill = 'rgba(229,72,77,.25)';
    for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
      const [cx, cy] = L.at(x, y);
      if (world.blockedSet.has(`${x},${y}`)) {
        ctx.fillStyle = blockedFill;
        ctx.beginPath(); ctx.moveTo(cx, cy - L.th / 2); ctx.lineTo(cx + L.tw / 2, cy); ctx.lineTo(cx, cy + L.th / 2); ctx.lineTo(cx - L.tw / 2, cy); ctx.fill();
      } else if (world.zoneSet.has(`${x},${y}`)) {
        ctx.strokeStyle = 'rgba(18,165,148,.9)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy - L.th / 2); ctx.lineTo(cx + L.tw / 2, cy); ctx.lineTo(cx, cy + L.th / 2); ctx.lineTo(cx - L.tw / 2, cy); ctx.closePath(); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,13,6,.55)'; ctx.fillText(`${x},${y}`, cx, cy + 3);
    }
    for (const p of state.players) {
      const a = anim.get(p.id);
      const [cx, cy] = L.at(a.rx, a.ry);
      text(`${p.facing} ${p.carry ?? ''}`, cx, cy + 14 * L.k, { size: 4.5, color: '#9fe870' });
    }
  }

  const hexOf = (id) => world.colorHex[id] ?? '#888';
  const stateAtRef = { v: 0 };
  let last = performance.now();

  function draw(now, state, stateAt) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stateAtRef.v = stateAt;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#121C30'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!world || !state) return;

    L = layout();
    if (L.key !== groundKey) { drawGround(); groundKey = L.key; }
    ctx.drawImage(ground, 0, 0);

    const seen = new Set();
    const ease = 1 - Math.pow(0.0001, dt);
    for (const p of state.players) {
      seen.add(p.id);
      let a = anim.get(p.id);
      if (!a) { a = { rx: p.x, ry: p.y, tapSrc: p.lastTapAt, bumpSrc: p.lastBumpAt }; anim.set(p.id, a); }
      a.rx += (p.x - a.rx) * ease; a.ry += (p.y - a.ry) * ease;
      if (Math.abs(p.x - a.rx) < 0.01) a.rx = p.x;
      if (Math.abs(p.y - a.ry) < 0.01) a.ry = p.y;
      if (p.lastTapAt !== a.tapSrc) { a.tapSrc = p.lastTapAt; a.tapSeenAt = now; }
      if (p.lastBumpAt !== a.bumpSrc) { a.bumpSrc = p.lastBumpAt; a.bumpSeenAt = now; }
    }
    for (const id of anim.keys()) if (!seen.has(id)) anim.delete(id);

    const items = world.objects.map((o) => ({ d: o.x + o.w - 1 + o.y + o.h - 1, f: () => drawObject(o, state, now) }));
    for (const p of state.players) { const a = anim.get(p.id); items.push({ d: a.rx + a.ry + 0.01, f: () => drawPlayer(p, a, now) }); }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();

    // dym z kotłowni
    smoke = smoke.filter((s) => s.a > 0.02);
    for (const s of smoke) {
      s.y -= s.vy * dt; s.x += 4 * L.k * dt; s.r += 3 * L.k * dt; s.a *= 0.985;
      ctx.fillStyle = `rgba(220,225,235,${s.a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const f of flakes) {
      f.y += f.v * dt * (canvas.height / 600); f.x += Math.sin(now / 1000 + f.v) * 0.3;
      if (f.y > canvas.height) { f.y = -4; f.x = Math.random() * canvas.width; }
      ctx.fillRect(f.x, f.y, f.s, f.s);
    }
    if (debug) drawDebug(state);
  }

  window.addEventListener('resize', resize);
  resize();
  return {
    setWorld(w) {
      const blockedSet = new Set();
      const zoneSet = new Set();
      for (const o of w.objects) for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) blockedSet.add(`${o.x + dx},${o.y + dy}`);
      for (const o of w.objects) {
        if (o.type === 'tree') continue;
        for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) zoneSet.add(`${o.x + dx + ax},${o.y + dy + ay}`);
      }
      world = { ...w, colorHex: Object.fromEntries(w.colors.map((c) => [c.id, c.hex])), blockedSet, zoneSet };
      groundKey = '';
    },
    setDebug(on) { debug = on; },
    draw,
  };
}
