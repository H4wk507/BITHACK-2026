// Ustawienia serwera (zmienne środowiskowe i flagi). Liczby gry: server/game/balance.ts.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const env = process.env;
const num = (v: string | undefined): number | null => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/** Losowa mapa na partię, chyba że MAP=fallback albo MAP=pokaz. SEED jej nie wyłącza: ten sam SEED = te same mapy kolejnych partii. */
export function randomMapFromEnv(e: NodeJS.ProcessEnv): boolean {
  return e.MAP !== 'fallback' && e.MAP !== 'pokaz';
}

/** Plik stałej mapy: MAP=pokaz = mapa pokazowa content/pokaz.json (prezentacja na TV), inaczej mapa zapasowa content/map.json. */
export function mapFileFromEnv(e: NodeJS.ProcessEnv): string {
  return path.join(ROOT, 'content', e.MAP === 'pokaz' ? 'pokaz.json' : 'map.json');
}

export const config = {
  root: ROOT,
  publicDir: path.join(ROOT, 'public'),
  logDir: path.join(ROOT, 'logs'),
  mapFile: mapFileFromEnv(env),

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
  /** Każda partia na nowej mapie z seeda partii (B2). MAP=fallback = zawsze content/map.json (smoke, e2e, CI), MAP=pokaz = zawsze content/pokaz.json. */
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
