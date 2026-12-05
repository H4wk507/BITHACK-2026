// Hook Claude Code (Stop): zanim agent skończy turę ze zmianami w kodzie, uruchamia `tools/verify.sh --quick`
// (reguły AGENTS.md, typy, testy logiki). Gdy coś nie przechodzi, zatrzymuje koniec tury (exit 2) i podaje powód.
// Drugi raz z rzędu nie blokuje (stop_hook_active), żeby agent mógł zgłosić człowiekowi problem, którego nie umie naprawić.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const InputSchema = z.object({ stop_hook_active: z.boolean().optional() }).loose();

let raw: unknown = {};
try { raw = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { /* brak danych: sprawdzamy normalnie */ }
const input = InputSchema.safeParse(raw);
if (input.success && input.data.stop_hook_active) process.exit(0);

// Tylko gdy w roboczej kopii są zmiany w kodzie (agent mógł tylko odpowiadać na pytanie).
let status = '';
try { status = execFileSync('git', ['status', '--porcelain', '--', 'src', 'test', 'e2e', 'tools', 'content', 'public'], { cwd: ROOT, encoding: 'utf8' }); } catch { process.exit(0); }
if (!status.trim()) process.exit(0);

const r = spawnSync('bash', ['tools/verify.sh', '--quick'], { cwd: ROOT, encoding: 'utf8' });
if (r.status === 0) process.exit(0);
const out = `${r.stdout}${r.stderr}`.split('\n');
const summary = out.slice(Math.max(0, out.findIndex((l) => l.startsWith('== Podsumowanie')))).join('\n');
const details = out.filter((l) => /BŁĄD|✖|error TS|AssertionError|→/.test(l)).slice(0, 25).join('\n');
process.stderr.write(`tools/verify.sh --quick nie przechodzi po Twoich zmianach. Napraw przyczynę (nie wyłączaj testów ani reguł)\n`
  + `albo – jeśli to nie Twoja zmiana / nie umiesz – powiedz człowiekowi wprost, co nie przechodzi.\n\n${details}\n\n${summary}\n`);
process.exit(2);
