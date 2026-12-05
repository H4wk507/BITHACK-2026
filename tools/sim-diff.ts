// Porównanie balansu: wyniki `npm run sim -- N B --json` z main i z PR → tabela Markdown (komentarz w PR, CI).
// Użycie: tsx tools/sim-diff.ts base.jsonl head.jsonl   (jedna linia JSON na liczbę botów)
import fs from 'node:fs';
import { z } from 'zod';

const SimSummarySchema = z.object({
  games: z.number(), bots: z.number(), winnerScore: z.number(), totalScore: z.number(),
  scoreSpread: z.number(), durationS: z.number(), events: z.number(), errors: z.number(),
});
type SimSummary = z.infer<typeof SimSummarySchema>;

function read(file: string): SimSummary[] {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim().startsWith('{')).flatMap((l) => {
    const r = SimSummarySchema.safeParse(JSON.parse(l));
    return r.success ? [r.data] : [];
  });
}

const [baseFile, headFile] = process.argv.slice(2);
if (!baseFile || !headFile) { console.error('użycie: tsx tools/sim-diff.ts base.jsonl head.jsonl'); process.exit(2); }
const base = read(baseFile);
const head = read(headFile);

const ROWS: [keyof SimSummary, string][] = [
  ['winnerScore', 'śr. punkty zwycięzcy'], ['totalScore', 'śr. suma punktów'], ['scoreSpread', 'śr. różnica 1. – ostatni'],
  ['durationS', 'śr. długość partii (s)'], ['events', 'śr. liczba zdarzeń'], ['errors', 'błędy'],
];
const fmt = (n: number | undefined): string => (n === undefined ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));
const delta = (a: number | undefined, b: number | undefined): string => {
  if (a === undefined || b === undefined) return '';
  if (a === b) return '=';
  const pct = a === 0 ? '' : ` (${b > a ? '+' : ''}${(((b - a) / Math.abs(a)) * 100).toFixed(0)}%)`;
  return `${b > a ? '+' : ''}${fmt(b - a)}${pct}`;
};

const out = ['### Balans: symulacja botów (main → PR)', ''];
for (const h of head) {
  const b = base.find((x) => x.bots === h.bots);
  out.push(`**${h.bots} boty, ${h.games} partii**`, '', '| | main | PR | zmiana |', '|---|---:|---:|---:|');
  for (const [k, label] of ROWS) out.push(`| ${label} | ${fmt(b?.[k])} | ${fmt(h[k])} | ${delta(b?.[k], h[k])} |`);
  out.push('');
}
if (!base.length) out.push('_Brak wyniku dla main (stara wersja sim bez --json?) – porównaj ręcznie._');
console.log(out.join('\n'));
