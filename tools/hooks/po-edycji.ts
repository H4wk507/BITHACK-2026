// Hook Claude Code (PostToolUse na Edit/Write): po edycji pliku .ts sprawdza typy i od razu zwraca agentowi
// błędy TEGO pliku (exit 2 + stderr = informacja zwrotna dla agenta). Konfiguracja: .claude/settings.json.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const InputSchema = z.object({ tool_input: z.object({ file_path: z.string() }).loose() }).loose();

let raw: unknown;
try { raw = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { process.exit(0); }
const input = InputSchema.safeParse(raw);
if (!input.success) process.exit(0);

const file = path.relative(ROOT, path.resolve(input.data.tool_input.file_path)).split(path.sep).join('/');
if (!file.endsWith('.ts') || file.startsWith('..') || file.startsWith('node_modules/')) process.exit(0);

// Plik może należeć do kilku projektów TS (src/shared: serwer i klient) – sprawdzamy każdy, który go obejmuje.
const configs = file.startsWith('src/client/') ? ['tsconfig.client.json']
  : file.startsWith('src/shared/') ? ['tsconfig.server.json', 'tsconfig.client.json']
  : file.startsWith('e2e/') || file === 'playwright.config.ts' ? ['tsconfig.e2e.json']
  : ['tsconfig.server.json'];

const tsc = path.join(ROOT, 'node_modules/typescript/bin/tsc');
if (!fs.existsSync(tsc)) process.exit(0);
const mine: string[] = [];
let others = 0;
for (const cfg of configs) {
  const r = spawnSync(process.execPath, [tsc, '-p', cfg, '--pretty', 'false'], { cwd: ROOT, encoding: 'utf8' });
  for (const line of `${r.stdout}${r.stderr}`.split('\n')) {
    if (!/error TS\d+/.test(line)) continue;
    if (line.startsWith(`${file}(`)) { if (!mine.includes(line)) mine.push(line); } else others++;
  }
}
if (!mine.length) process.exit(0);
process.stderr.write(`Błędy typów w ${file} (${mine.length}):\n${mine.slice(0, 15).join('\n')}${mine.length > 15 ? '\n…' : ''}\n`
  + (others ? `(+${others} błędów w innych plikach – npm run typecheck)\n` : ''));
process.exit(2);
