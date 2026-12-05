// Ustawienia serwera. Liczby do balansu gry są w server/game/balance.js (BALANCE).
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  root: ROOT,
  publicDir: path.join(ROOT, 'public'),
  logDir: path.join(ROOT, 'logs'),

  port: Number(process.env.PORT) || 8788,
  maxPlayers: Number(process.env.MAX_PLAYERS) || 4,
  hostIp: process.env.HOST_IP || null,          // ręczny wybór adresu w sieci lokalnej
  tunnel: process.env.TUNNEL !== '0',           // tunel Cloudflare: dostęp z dowolnej sieci
  cloudflared: process.env.CLOUDFLARED || null, // ścieżka do cloudflared, jeśli nie w typowym miejscu
  // Klucz hosta: przez tunel strona jest publiczna, więc obcy nie może zostać ekranem gry bez klucza.
  hostKey: process.env.HOST_KEY || crypto.randomBytes(4).toString('hex'),

  // SPEED=10 przyspiesza czas gry 10× (smoke testy, szybkie sprawdzanie faz). SEED=123 wymusza losowanie.
  speed: Number(process.env.SPEED) || 1,
  seed: process.env.SEED ? Number(process.env.SEED) : null,
  tickMs: 50,                    // takt symulacji gry i rozsyłania stanu do TV (20 Hz)
  pingEveryMs: 2000,
  dropDisconnectedAfterMs: 120_000,
  playerMaxBytes: 8 * 1024,      // limit wiadomości od telefonu
  hostMaxBytes: 4 * 1024 * 1024, // limit od hosta (zrzuty ekranu)
};
