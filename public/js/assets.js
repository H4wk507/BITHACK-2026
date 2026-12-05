// Wczytywanie grafik z public/assets/manifest.json. Brakujący plik nie wywraca gry:
// zostaje zgłoszony do logów, a renderer rysuje w jego miejscu prostokąt zastępczy.

const TINT = [255, 0, 255];       // #FF00FF -> kolor gracza
const TINT_SHADE = [180, 0, 180]; // #B400B4 -> ciemniejszy kolor gracza

export async function loadAssets(log) {
  const res = await fetch('assets/manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const manifest = await res.json();
  const sprites = {};
  await Promise.all(Object.entries(manifest.sprites).map(async ([name, def]) => {
    try {
      const img = await loadImage(`assets/${def.file}`);
      sprites[name] = { ...def, img, w: img.naturalWidth, h: img.naturalHeight };
    } catch (err) {
      log('error', `brak grafiki ${name} (${def.file}): ${err.message}`);
    }
  }));
  const tinted = new Map();
  return {
    tile: manifest.tile,
    get: (name) => sprites[name] ?? null,
    /** Sprite z podmienionym kolorem gracza (magenta -> kolor). Wynik jest zapamiętywany. */
    tinted(name, hex) {
      const key = `${name}|${hex}`;
      if (tinted.has(key)) return tinted.get(key);
      const s = sprites[name];
      if (!s) return null;
      const out = { ...s, img: recolor(s.img, hex) };
      tinted.set(key, out);
      return out;
    },
  };
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('nie wczytano'));
    img.src = src;
  });
}

function recolor(img, hex) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const n = parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const shade = base.map((v) => Math.round(v * 0.7));
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const rgb = [px[i], px[i + 1], px[i + 2]];
    const target = same(rgb, TINT) ? base : same(rgb, TINT_SHADE) ? shade : null;
    if (target) { px[i] = target[0]; px[i + 1] = target[1]; px[i + 2] = target[2]; }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
