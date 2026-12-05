// Logi: konsola (kolory) + plik JSON Lines (logs/game-RRRR-MM-DD.log).
// Ostrzeżenia i błędy trafiają też do bufora „problemów” (panel debug na TV i /admin).
import fs from 'node:fs';
import path from 'node:path';
import type { LogLevel } from '../shared/constants.ts';
import type { Problem } from '../shared/protocol.ts';
import { config } from './config.ts';

fs.mkdirSync(config.logDir, { recursive: true });
export const LOG_FILE = path.join(config.logDir, `game-${new Date().toISOString().slice(0, 10)}.log`);
const stream = fs.createWriteStream(LOG_FILE, { flags: 'a' });
const COLOR: Record<LogLevel, number> = { debug: 90, info: 36, warn: 33, error: 31 };

export const problems: Problem[] = [];
let problemListener: ((p: Problem) => void) | null = null;
export const onProblem = (fn: (p: Problem) => void): void => { problemListener = fn; };

export function log(level: LogLevel, src: string, msg: string, data?: unknown): void {
  const entry: Record<string, unknown> = { ts: new Date().toISOString(), level, src, msg };
  if (data !== undefined) entry.data = data;
  let line: string;
  try { line = JSON.stringify(entry); } catch { line = JSON.stringify({ ...entry, data: '[nieserializowalne]' }); }
  stream.write(line + '\n');
  if (level !== 'debug' || config.debug) {
    const extra = data === undefined ? '' : ' ' + (typeof data === 'string' ? data : safeJson(data));
    console.log(`\x1b[${COLOR[level]}m${String(entry.ts).slice(11, 23)} ${level.toUpperCase().padEnd(5)} [${src}]\x1b[0m ${msg}${extra}`);
  }
  if (level === 'warn' || level === 'error') {
    const p: Problem = { ts: String(entry.ts), level, src, msg };
    problems.push(p);
    if (problems.length > 30) problems.shift();
    problemListener?.(p);
  }
}

export const errInfo = (err: unknown): { message: string; stack?: string } =>
  err instanceof Error ? { message: err.message, ...(err.stack ? { stack: err.stack } : {}) } : { message: String(err) };

function safeJson(v: unknown): string { try { return JSON.stringify(v); } catch { return '[?]'; } }

process.on('uncaughtException', (err) => log('error', 'server', 'uncaughtException', errInfo(err)));
process.on('unhandledRejection', (err) => log('error', 'server', 'unhandledRejection', errInfo(err)));
