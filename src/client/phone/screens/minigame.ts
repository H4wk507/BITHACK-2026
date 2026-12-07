// Host minigierek: montuje minigierkę z rejestru, po sukcesie wysyła minigame_done, przycisk zamknij = minigame_cancel.
// Po sukcesie krótka animacja „GOTOWE!” z ikoną ok (#mgOk). W tym czasie main.ts wstrzymuje nowe ekrany od serwera
// (holdsScreens) i rysuje najnowszy dopiero po animacji – bez mignięcia krzyżaka ani minigierki pomiędzy.
import type { MinigameScreen } from '../../../shared/screens.ts';
import { t } from '../../../shared/teksty.ts';
import { $, type NetClient } from '../../common/net.ts';
import { MINIGAMES } from '../minigames/index.ts';

/** Długość animacji sukcesu (ms). Krótko: gracz ma zobaczyć „udało się”, a nie czekać. */
const SUCCESS_MS = 450;

let current: { attempt: string; cleanup: () => void; unsent: boolean } | null = null;
let successTimer: ReturnType<typeof setTimeout> | null = null;

function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Trwa animacja sukcesu: nowe ekrany od serwera czekają, aż się skończy. */
export function holdsScreens(): boolean {
  return successTimer !== null;
}

/**
 * @param afterSuccess wołane po animacji sukcesu – main.ts rysuje wtedy najnowszy wstrzymany ekran.
 * Jeśli żaden nie przyszedł, „GOTOWE!” z ikoną ok zostaje, aż serwer przyśle następny ekran (np. po zerwanym połączeniu).
 */
export function renderMinigame(s: MinigameScreen, client: NetClient, buzz: (ms: number | number[]) => void, afterSuccess: () => void): void {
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
    root.textContent = t('telefon.minigierka.brakMinigierki', { id: s.game });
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
      showSuccess(afterSuccess);
    },
  });
  current = { attempt: s.attempt, cleanup, unsent: false };
  $('mgCancel').onclick = () => client.send({ t: 'minigame_cancel', attempt: s.attempt });
}

function showSuccess(afterSuccess: () => void): void {
  $<HTMLButtonElement>('mgCancel').disabled = true; // po sukcesie nie ma czego przerywać
  $('mgOk').classList.add('on');
  if (successTimer !== null) clearTimeout(successTimer);
  successTimer = setTimeout(() => { successTimer = null; afterSuccess(); }, SUCCESS_MS);
}

export function unmountMinigame(): void {
  if (successTimer !== null) { clearTimeout(successTimer); successTimer = null; }
  $('mgOk').classList.remove('on');
  $<HTMLButtonElement>('mgCancel').disabled = false;
  if (!current) return;
  try { current.cleanup(); } catch { /* minigierka posprząta się z DOM-em */ }
  current = null;
  $('mgRoot').replaceChildren();
}
