// Tryb deweloperski: przebudowa klientów przy zmianie + serwer restartowany przy zmianie (bez tunelu).
// Po zmianie w kliencie odśwież stronę w przeglądarce.
import { spawn } from 'node:child_process';

const run = (args: string[]) => spawn(process.execPath, ['--import', 'tsx', ...args], { stdio: 'inherit', env: { ...process.env, TUNNEL: process.env.TUNNEL ?? '0' } });
const client = run(['tools/build-client.ts', '--watch']);
const server = spawn(process.execPath, ['--import', 'tsx', '--watch', 'src/server/main.ts'], { stdio: 'inherit', env: { ...process.env, TUNNEL: process.env.TUNNEL ?? '0' } });
const stop = (): void => { client.kill(); server.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
