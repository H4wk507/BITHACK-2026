// Buduje klientów (TV, telefon, admin, podgląd grafik) z src/client do public/build. Flaga --watch: przebudowa przy zmianie.
import fs from 'node:fs';
import * as esbuild from 'esbuild';

// public/build/version.json = id tej budowy. Otwarta strona (TV, telefon) po powrocie połączenia sprawdza id i przeładowuje się,
// gdy jest nowsze (src/client/common/net.ts) – inaczej po restarcie serwera zostaje w niej stary kod (np. emoji sprzed poprawki).
const writeVersion: esbuild.Plugin = {
  name: 'build-version',
  setup(b) {
    b.onEnd((r) => {
      if (r.errors.length) return;
      fs.mkdirSync('public/build', { recursive: true });
      fs.writeFileSync('public/build/version.json', JSON.stringify({ id: `${Date.now()}` }));
    });
  },
};

const watch = process.argv.includes('--watch');
const options: esbuild.BuildOptions = {
  entryPoints: { host: 'src/client/host/main.ts', phone: 'src/client/phone/main.ts', admin: 'src/client/admin/main.ts', podglad: 'src/client/admin/podglad.ts' },
  outdir: 'public/build',
  bundle: true,
  format: 'esm',
  target: ['es2020', 'safari15', 'chrome90', 'firefox90'], // telefony z ostatnich ~4 lat
  sourcemap: true,
  minify: false,
  logLevel: 'info',
  plugins: [writeVersion],
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('esbuild: obserwuję src/client…');
} else {
  await esbuild.build(options);
}
