// Test stacji kotłownia
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import { STATIONS } from '../src/server/game/stations/index.ts';

// Test dodawania ciepła i dorzucania węgla
test('Stacja kotłownia - dodaje ciepło i odbiera węgiel', () => {
  const s = scenario();
  s.at(0, 'kotlownia1');
  const p = s.p(0);
  p.carry = 'coal';
  const initialHeat = s.g.vars.heat;
  assert.equal(s.act(0), 'station');
  
  assert.ok(s.g.vars.heat > initialHeat, 'Ciepło powinno wzrosnąć');
  assert.equal(p.carry, null, 'Gracz powinien odłożyć węgiel');
  assert.ok(s.g.vars.heat <= s.g.balance.maxHeat, 'Ciepło nie powinno przekroczyć maksimum');
});

// Test braku akcji bez węgla
test('Stacja kotłownia - blokada bez węgla', () => {
  const s = scenario();
  s.at(0, 'kotlownia1');
  const p = s.p(0);
  p.carry = null;
  
  const emitted: string[] = [];
  s.g.bus.on('blocked', (e) => emitted.push(e.reason));
  s.act(0);
  
  assert.ok(emitted.includes('nie masz węgla'), 'Powinna pojawić się blokada');
});

// Test spadku ciepła w czasie
test('Stacja kotłownia - spadek ciepła w czasie', () => {
  const s = scenario();
  s.at(0, 'kotlownia1');
  const p = s.p(0);
  p.carry = 'coal';
  s.g.vars.heat = 80;
  
  // Symulacja kilku ticków
  for (let i = 0; i < 10; i++) {
    s.advance(1000);
  }
  
  assert.ok(s.g.vars.heat < 80, 'Ciepło powinno spaść w czasie');
});

// Test overlay
test('Stacja kotłownia - overlay ciepła', () => {
  const s = scenario();
  s.at(0, 'kotlownia1');
  const p = s.p(0);
  s.g.vars.heat = 30;
  const obj = s.g.objectById('kotlownia1')!;
  
  const overlay = STATIONS.kotlownia.overlay!(s.g, obj);
  assert.equal(overlay.bar.value, 30, 'Overlay powinien pokazywać aktualne ciepło');
  assert.equal(overlay.bar.max, s.g.balance.maxHeat, 'Overlay powinien pokazywać maksymalne ciepło');
});