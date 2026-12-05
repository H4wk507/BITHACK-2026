// Logowanie: konsola (kolory) + plik JSON Lines w logs/. Ostrzeżenia i błędy trafiają też
// do bufora „problemów”, który ekran hosta pokazuje w panelu debug (klawisz D).
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(config.logDir, { recursive: true });
export const LOG_FILE = path.join(config.logDir, `game-${new Date().toISOString().slice(0, 10)}.log`);
const stream = fs.createWriteStream(LOG_FILE, { flags: 'a' });

const COLORS = { debug: 90, info: 36, warn: 33, error: 31 };
export const LEVELS = Object.keys(COLORS);
export const problems = [];
let problemListener = null;

export function onProblem(fn) { problemListener = fn; }

export function log(level, src, msg, data) {
  const entry = { ts: new Date().toISOString(), level, src, msg };
  if (data !== undefined) entry.data = data;
  let line;
  try { line = JSON.stringify(entry); } catch { line = JSON.stringify({ ...entry, data: '[nieserializowalne]' }); }
  stream.write(line + '\n');
  if (level !== 'debug' || process.env.DEBUG) {
    const extra = data === undefined ? '' : ' ' + (typeof data === 'string' ? data : JSON.stringify(data));
    console.log(`\x1b[${COLORS[level] ?? 0}m${entry.ts.slice(11, 23)} ${level.toUpperCase().padEnd(5)} [${src}]\x1b[0m ${msg}${extra}`);
  }
  if (level === 'warn' || level === 'error') {
    problems.push(entry);
    if (problems.length > 30) problems.shift();
    problemListener?.(entry);
  }
}

process.on('uncaughtException', (err) => log('error', 'server', 'uncaughtException', { message: err.message, stack: err.stack }));
process.on('unhandledRejection', (err) => log('error', 'server', 'unhandledRejection', { message: String(err?.message ?? err), stack: err?.stack }));
