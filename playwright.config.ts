// Testy e2e w prawdziwej przeglądarce (Playwright): ekran gry + telefony, minigierki z rejestru.
// Uruchom: npm run e2e   (pierwszy raz: npx playwright install chromium)
// Wyniki dla człowieka i agenta: test-results/zrzuty/*.png (zrzuty ekranów), playwright-report/ (raport HTML).
import net from 'node:net';
import { defineConfig, devices } from '@playwright/test';

// Wolny port od systemu (jak w test/smoke.ts): kilka uruchomień e2e naraz (np. równoległe worktree) nie kłóci się o port
// i nie rozmawia z cudzym serwerem. Port trafia do process.env, bo Playwright wczytuje ten plik też w procesach
// workerów (dziedziczą env) – wszyscy muszą widzieć ten sam port. Można go też podać z zewnątrz: E2E_PORT=…
if (!process.env.E2E_PORT) {
  process.env.E2E_PORT = String(await new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => { const a = srv.address(); const port = typeof a === 'object' && a ? a.port : 0; srv.close(() => resolve(port)); });
  }));
}
export const E2E_PORT = Number(process.env.E2E_PORT);

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1, // jeden serwer gry = jeden stan gry: testy po kolei
  forbidOnly: true,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['github']] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: {
    command: 'npm run build --silent && node --import tsx src/server/main.ts --lan',
    url: `http://127.0.0.1:${E2E_PORT}/health`,
    env: { PORT: String(E2E_PORT), SEED: '1', TUNNEL: '0', MAP: 'fallback' },
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'ignore', // log serwera: logs/game-*.log; tu tylko błędy startu
    stderr: 'pipe',
  },
});
