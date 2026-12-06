// Joystick telefonu (src/client/phone/screens/stick.ts): 8 sektorów gałki → kierunki serwera tak, żeby elf szedł
// na ekranie gry (rzut izometryczny z render.ts) tam, gdzie gracz pchnął gałkę. Histereza na granicach sektorów.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRS } from '../src/shared/constants.ts';
import { DEAD, HYST_DEG, SECTOR_DIRS, firstStep, isoScreen, sectorAngle, sectorVector, stickSector } from '../src/client/phone/screens/stick.ts';

const unit = (deg: number): [number, number] => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];

test('sektory: skosy = jeden kierunek serwera, osie ekranu = dwa na zmianę', () => {
  assert.deepEqual(SECTOR_DIRS.map((s) => [...s]), [
    ['up', 'right'], // 0°: w prawo
    ['right'], // 45°: w dół-w prawo
    ['right', 'down'], // 90°: w dół
    ['down'], // 135°: w dół-w lewo
    ['down', 'left'], // 180°: w lewo
    ['left'], // 225°: w górę-w lewo
    ['left', 'up'], // 270°: w górę
    ['up'], // 315°: w górę-w prawo
  ]);
});

test('sektory: suma kroków na ekranie gry (rzut z render.ts) idzie w stronę wychylenia gałki', () => {
  SECTOR_DIRS.forEach((dirs, i) => {
    let sx = 0, sy = 0;
    for (const d of dirs) { const [x, y] = isoScreen(DIRS[d][0], DIRS[d][1]); sx += x; sy += y; }
    const want = unit(sectorAngle(i));
    if (i % 2 === 0) {
      // Oś: ruch dokładnie wzdłuż osi ekranu (druga współrzędna 0).
      assert.ok(Math.abs(sx * want[1] - sy * want[0]) < 1e-9, `sektor ${i}: ruch wzdłuż osi`);
    } else {
      // Skos: ta sama ćwiartka ekranu.
      assert.equal(Math.sign(sx), Math.sign(want[0]), `sektor ${i}: znak x`);
      assert.equal(Math.sign(sy), Math.sign(want[1]), `sektor ${i}: znak y`);
    }
    assert.ok(sx * want[0] + sy * want[1] > 0, `sektor ${i}: w stronę wychylenia`);
  });
});

test('stickSector: martwa strefa, środki sektorów, histereza na granicy', () => {
  assert.equal(stickSector(DEAD * 0.9, 0, null), null);
  assert.equal(stickSector(0, 0, 3), null);
  for (let i = 0; i < 8; i++) assert.equal(stickSector(...unit(sectorAngle(i)), null), i);
  // Granica 0°/45° na 22,5°: bez poprzedniego decyduje bliższy środek…
  assert.equal(stickSector(...unit(20), null), 0);
  assert.equal(stickSector(...unit(25), null), 1);
  // …a trzymany sektor nie przełącza się, dopóki palec nie wyjdzie o więcej niż HYST_DEG za granicę.
  assert.equal(stickSector(...unit(22.5 + HYST_DEG - 1), 0), 0);
  assert.equal(stickSector(...unit(22.5 - HYST_DEG + 1), 1), 1);
  assert.equal(stickSector(...unit(22.5 + HYST_DEG + 1), 0), 1);
  // Zawinięcie przez 0°/360°: sektor 0 trzymany przy 340°, sektor 7 trzymany przy 340° i puszczony przy 5°.
  assert.equal(stickSector(...unit(340), 0), 0);
  assert.equal(stickSector(...unit(340), 7), 7);
  assert.equal(stickSector(...unit(5), 7), 0);
  assert.equal(stickSector(...unit(-1), null), 0);
});

test('firstStep: wejście ze skosu w oś zaczyna od drugiego kierunku pary', () => {
  assert.equal(firstStep(['left', 'up'], 'left'), 1);
  assert.equal(firstStep(['left', 'up'], 'up'), 0);
  assert.equal(firstStep(['left', 'up'], null), 0);
  assert.equal(firstStep(['up'], 'up'), 0);
});

test('sectorVector: wektor `stick` sektora ma długość 1 i na ekranie gry idzie w stronę wychylenia gałki', () => {
  for (let i = 0; i < 8; i++) {
    const [x, y] = sectorVector(i);
    assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9, `sektor ${i}: |v| = 1`);
    const [sx, sy] = isoScreen(x, y);
    const want = unit(sectorAngle(i));
    const cos = (sx * want[0] + sy * want[1]) / Math.hypot(sx, sy);
    // Osie ekranu dokładnie, skosy w ćwiartce sektora (izometria 2:1: skos mapy to ~27° od poziomu, nie 45°).
    assert.ok(i % 2 === 0 ? cos > 1 - 1e-9 : cos > Math.cos(Math.PI / 8 + 0.01), `sektor ${i}: cos=${cos}`);
  }
});
