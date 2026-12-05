// Buduje klientów (TV, telefon, admin) z src/client do public/build. Flaga --watch: przebudowa przy zmianie.
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const options: esbuild.BuildOptions = {
  entryPoints: { host: 'src/client/host/main.ts', phone: 'src/client/phone/main.ts', admin: 'src/client/admin/main.ts' },
  outdir: 'public/build',
  bundle: true,
  format: 'esm',
  target: ['es2020', 'safari15', 'chrome90', 'firefox90'], // telefony z ostatnich ~4 lat
  sourcemap: true,
  minify: false,
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  console.log('esbuild: obserwuję src/client…');
} else {
  await esbuild.build(options);
}
