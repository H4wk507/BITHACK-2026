// Poszlaki na inspekcję, liczone z dziennika dnia (g.dayLog) i statystyk dnia.
// Każda poszlaka: { text, suspects: [id] }. Boty głosują na podstawie `suspects`.

// Odmiana: 1 prezent, 2-4 prezenty, 5+ prezentów (i 12-14 prezentów).
export function prezenty(n) {
  const m10 = n % 10, m100 = n % 100;
  if (n === 1) return `${n} prezent`;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return `${n} prezenty`;
  return `${n} prezentów`;
}

export function makeClues(g) {
  const B = g.balance;
  const clues = [];
  const players = g.playersList();
  const inHands = players.filter((p) => p.carry === 'gift').length;
  const packed = g.dayLog.filter((e) => e.type === 'packed').length;
  const stored = g.dayLog.filter((e) => e.type === 'stored').length;
  if (packed > 0) {
    const missing = packed - stored - inHands;
    clues.push({ text: `Spakowano ${prezenty(packed)}, do magazynu trafiło ${stored}` + (inHands ? `, ${inHands} wciąż w rękach.` : '.')
      + (missing > 0 ? ` Brakuje ${missing}!` : ' Wszystko się zgadza.'), suspects: [] });
  } else {
    clues.push({ text: 'Dziś nie spakowano ani jednego prezentu. Komisarz jest wściekły.', suspects: [] });
  }

  const thieves = players.filter((p) => (p.dayStats.stashed ?? 0) > 0);
  for (const t of thieves) {
    const stashes = g.dayLog.filter((e) => e.type === 'stashed' && e.pid === t.id);
    const witnessed = stashes.some((e) => e.witnesses?.length);
    if (witnessed) {
      const w = g.byId(g.rng.pick(stashes.find((e) => e.witnesses?.length).witnesses));
      clues.push({ text: `${w?.nick ?? 'Ktoś'} widział, jak ${t.nick} kręcił się przy swojej daczy z paczką.`, suspects: [t.id] });
    } else if (g.rng.chance(B.stealClueChance)) {
      clues.push({ text: `Przy daczy ${t.nick} są świeże ślady na śniegu (${stashes.length > 1 ? 'dużo śladów' : 'jedne ślady'}).`, suspects: [t.id] });
    }
  }

  const innocents = players.filter((p) => !(p.dayStats.stashed > 0));
  if (innocents.length && g.rng.chance(B.falseClueChance)) {
    const v = g.rng.pick(innocents);
    clues.push({ text: `Przy daczy ${v.nick} są świeże ślady na śniegu (jedne ślady).`, suspects: [v.id], false: true });
  }

  const work = (p) => (p.dayStats.mined ?? 0) + (p.dayStats.packed ?? 0) + (p.dayStats.coalDelivered ?? 0) + (p.dayStats.stored ?? 0);
  if (players.length > 1) {
    const lazy = [...players].sort((a, b) => work(a) - work(b))[0];
    clues.push({ text: `Najmniej roboty widać dziś u: ${lazy.nick}.`, suspects: [] });
  }
  return [clues[0], ...g.rng.shuffle(clues.slice(1))];
}
