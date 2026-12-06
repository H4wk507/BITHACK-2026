// Testy e2e w prawdziwej przeglądarce (Playwright): ekran gry + telefony, minigierki z rejestru.
// Uruchom: npm run e2e   (pierwszy raz: npx playwright install chromium firefox webkit)
// Chromium uruchamia wszystkie testy; Firefox i WebKit (silnik Safari) – testy na kilku silnikach (e2e/przegladarki.spec.ts).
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
/** Testy uruchamiane na każdym silniku (Firefox, WebKit); porównanie obok siebie (przegladarki-porownanie) sam otwiera silniki. */
const CROSS_ENGINE = /przegladarki\.spec\.ts$/;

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
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    // Te same testy ścieżki gracza na innych silnikach (decyzja: docs/decisions/tech/2026-12-06-e2e-na-trzech-silnikach.md).
    { name: 'firefox', testMatch: CROSS_ENGINE, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 720 } } },
    { name: 'webkit', testMatch: CROSS_ENGINE, use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } } },
  ],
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
