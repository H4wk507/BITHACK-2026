// Ustawienia serwera (zmienne środowiskowe i flagi). Liczby gry: server/game/balance.ts.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const env = process.env;
const num = (v: string | undefined): number | null => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Losowa mapa na każdą partię od startu serwera tylko przy MAP=losowa. Domyślnie mapa wzorcowa; w poczekalni na TV
 * przełącza to pole „losowa mapa (test)” (decyzja docs/decisions/design/2026-12-07-mapa-wzorcowa-domyslnie.md).
 * SEED nie włącza losowania: ten sam SEED = te same losowe mapy kolejnych partii.
 */
export function randomMapFromEnv(e: NodeJS.ProcessEnv): boolean {
  return e.MAP === 'losowa';
}

/** Mapa wzorcowa: domyślnie mapa pokazowa content/pokaz.json; MAP=fallback = mapa zapasowa content/map.json (smoke, e2e, CI). */
export function mapFileFromEnv(e: NodeJS.ProcessEnv): string {
  return path.join(ROOT, 'content', e.MAP === 'fallback' ? 'map.json' : 'pokaz.json');
}

export const config = {
  root: ROOT,
  publicDir: path.join(ROOT, 'public'),
  logDir: path.join(ROOT, 'logs'),
  mapFile: mapFileFromEnv(env),
  /** Mapa zapasowa: generator zwraca ją, gdy nie wylosuje grywalnej mapy. */
  fallbackMapFile: path.join(ROOT, 'content', 'map.json'),

  port: num(env.PORT) ?? 8788,
  hostIp: env.HOST_IP || null,
  /** Tunel Cloudflare: dostęp z dowolnej sieci. Wyłączenie: --lan albo TUNNEL=0. */
  tunnel: env.TUNNEL !== '0' && !process.argv.includes('--lan'),
  cloudflared: env.CLOUDFLARED || null,
  /** Klucz hosta: przez tunel strona jest publiczna, więc ekran gry z innego komputera wymaga klucza. */
  hostKey: env.HOST_KEY || crypto.randomBytes(4).toString('hex'),
  /** SPEED=10 przyspiesza czas gry (smoke testy), SEED=123 wymusza losowanie. */
  speed: num(env.SPEED) ?? 1,
  seed: num(env.SEED),
  /** Czy na starcie serwera każda partia losuje mapę (MAP=losowa); w poczekalni przełącza to pole „losowa mapa (test)”. */
  randomMap: randomMapFromEnv(env),
  debug: Boolean(env.DEBUG),

  tickMs: 50,
  pingEveryMs: 2000,
  dropDisconnectedAfterMs: 120_000,
  /** Maks. wiadomości `log` od jednego klienta na 10 s. */
  clientLogsPer10s: 30,
  playerMaxBytes: 8 * 1024,
  hostMaxBytes: 6 * 1024 * 1024,
  beaconsPerMinute: 120,
} as const;
