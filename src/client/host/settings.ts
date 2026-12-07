// USTAWIENIA na dole paska bocznego TV (decyzja: docs/decisions/design/2026-12-07-ustawienia-na-tv.md).
//  - PARTIA (tylko poczekalnia): losowa mapa (main.ts), długość dnia i liczba dni – wartości i wybory przysyła serwer
//    (`lobby.settings`), klik = host_cmd `set`; „dodaj bota” = host_cmd `add_bot`. Ekran nie zna zasad ani dozwolonych liczb.
//  - EKRAN: głośność muzyki i efektów, animacje planszy, legenda klawiszy, pełny ekran – zapamiętane w localStorage tej przeglądarki.
import type { HostState, MatchSetting, SettingId } from '../../shared/protocol.ts';
import { $ } from '../common/net.ts';
import * as sound from './sound.ts';
import { boardAnimOn, setBoardAnim } from './motion.ts';

const KEYS = { music: 'norma.muzyka', sfx: 'norma.efekty', legend: 'norma.legenda', open: 'norma.ustawienia' } as const;

function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* prywatne okno – trudno */ }
}
function loadPercent(key: string, fallback: number): number {
  const v = Number(load(key));
  return load(key) !== null && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : fallback;
}

export interface SettingsDeps {
  setMatch(id: SettingId, value: number): void;
  addBot(): void;
  toggleFullscreen(): void;
}

/** Suwak głośności: wartość z localStorage, zmiana = dźwięk + zapis + procent obok. */
function slider(inputId: string, valId: string, key: string, fallback: number, apply: (v: number) => void): void {
  const input = $<HTMLInputElement>(inputId);
  const val = $(valId);
  const set = (pct: number): void => { input.value = String(pct); val.textContent = `${pct}%`; apply(pct / 100); };
  set(loadPercent(key, fallback));
  input.addEventListener('input', () => { set(input.valueAsNumber); save(key, input.value); });
  input.addEventListener('change', () => input.blur()); // strzałki / spacja zostają dla klawiszy prowadzącego
}

/** Pole wyboru z ptaszkiem: stan początkowy + zmiana. */
function checkbox(id: string, initial: boolean, apply: (on: boolean) => void): void {
  const input = $<HTMLInputElement>(id);
  input.checked = initial;
  apply(initial);
  input.addEventListener('change', () => { apply(input.checked); input.blur(); });
}

export function initSettings(deps: SettingsDeps): { sync(s: HostState): void } {
  const details = $<HTMLDetailsElement>('settings');
  details.open = load(KEYS.open) === '1';
  details.addEventListener('toggle', () => save(KEYS.open, details.open ? '1' : '0'));

  slider('musicVolume', 'musicVolumeVal', KEYS.music, 50, (v) => sound.setFileMusicVolume(v));
  slider('sfxVolume', 'sfxVolumeVal', KEYS.sfx, 100, (v) => sound.setSfxVolume(v));
  checkbox('setAnim', boardAnimOn(), setBoardAnim);
  checkbox('setKeys', load(KEYS.legend) !== '0', (on) => { $('keys').classList.toggle('off', !on); save(KEYS.legend, on ? '1' : '0'); });
  $('setFull').addEventListener('click', (e) => { deps.toggleFullscreen(); (e.currentTarget as HTMLElement).blur(); });
  $('addBot').addEventListener('click', (e) => { deps.addBot(); (e.currentTarget as HTMLElement).blur(); });

  const box = $('matchSettings');
  let sig = '';
  const row = (m: MatchSetting): HTMLElement => {
    const r = document.createElement('div');
    r.className = 'set-row';
    r.dataset['setting'] = m.id;
    const name = document.createElement('span');
    name.textContent = m.label;
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const c of m.choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c.label;
      b.className = c.value === m.value ? 'sel' : '';
      b.setAttribute('aria-pressed', String(c.value === m.value));
      b.addEventListener('click', () => { deps.setMatch(m.id, c.value); b.blur(); });
      seg.append(b);
    }
    r.append(name, seg);
    return r;
  };

  return {
    /** Co stan: część PARTIA widoczna tylko w poczekalni; przyciski przebudowane tylko przy zmianie (stan przychodzi 20×/s). */
    sync(s) {
      const settings = s.lobby?.settings ?? [];
      $('setMatch').classList.toggle('on', s.lobby !== null && s.lobby !== undefined);
      const next = JSON.stringify(settings);
      if (next === sig) return;
      sig = next;
      box.replaceChildren(...settings.map(row));
    },
  };
}
