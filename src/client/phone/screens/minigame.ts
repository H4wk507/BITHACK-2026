// Host minigierek: montuje minigierkę z rejestru, po sukcesie wysyła minigame_done, ✕ = minigame_cancel.
import type { MinigameScreen } from '../../../shared/screens.ts';
import { $, type NetClient } from '../../common/net.ts';
import { MINIGAMES } from '../minigames/index.ts';

let current: { attempt: string; cleanup: () => void; unsent: boolean } | null = null;

function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function renderMinigame(s: MinigameScreen, client: NetClient, buzz: (ms: number | number[]) => void): void {
  if (current?.attempt === s.attempt) {
    // Ta sama minigierka już działa. Jeśli wynik nie doszedł (zerwane połączenie), serwer po powrocie
    // przysyła ten sam ekran: wysyłamy wynik ponownie.
    if (current.unsent) current.unsent = !client.send({ t: 'minigame_done', attempt: s.attempt });
    return;
  }
  unmountMinigame();
  const def = MINIGAMES[s.game];
  const root = $('mgRoot');
  $('mgTitle').textContent = def?.title ?? s.game;
  if (!def) {
    client.log('error', `nieznana minigierka: ${s.game}`);
    root.textContent = `Brak minigierki „${s.game}” w telefonie.`;
    return;
  }
  let finished = false;
  const cleanup = def.mount(root, {
    level: s.level,
    rng: rngFrom(s.seed),
    buzz,
    done: () => {
      if (finished) return;
      finished = true;
      buzz([20, 40, 60]);
      if (current) current.unsent = !client.send({ t: 'minigame_done', attempt: s.attempt });
    },
  });
  current = { attempt: s.attempt, cleanup, unsent: false };
  $('mgCancel').onclick = () => client.send({ t: 'minigame_cancel', attempt: s.attempt });
}

export function unmountMinigame(): void {
  if (!current) return;
  try { current.cleanup(); } catch { /* minigierka posprząta się z DOM-em */ }
  current = null;
  $('mgRoot').replaceChildren();
}
