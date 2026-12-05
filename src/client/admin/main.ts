// Panel admina (tylko z tego komputera): podgląd stanu na żywo i komendy debug (POST /admin/cmd, walidowane na serwerze).
import { COLORS } from '../../shared/constants.ts';
import { AdminStateSchema, CmdResultSchema, type AdminCmd, type AdminState } from '../../shared/protocol.ts';
import type { IconId } from '../../shared/icons.ts';
import { iconEl } from '../common/icons.ts';

const $ = (id: string): HTMLElement => { const el = document.getElementById(id); if (!el) throw new Error(`#${id}`); return el; };
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Komunikat w nagłówku: ikona pikselowa + tekst (bez innerHTML – tekst może mieć nick albo błąd serwera). */
function say(id: IconId, text: string): void { $('msg').replaceChildren(iconEl(id), document.createTextNode(` ${text}`)); }

async function cmd(body: AdminCmd): Promise<void> {
  try {
    const r = await fetch('/admin/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const parsed = CmdResultSchema.safeParse(await r.json());
    const j = parsed.success ? parsed.data : { ok: false as const, error: `zła odpowiedź serwera (HTTP ${r.status})` };
    $('msg').className = j.ok ? '' : 'bad';
    if (j.ok) say('ok', body.cmd); else say('zamknij', j.error);
  } catch (err) { $('msg').className = 'bad'; say('zamknij', String(err)); }
  void refresh();
}

const SIMPLE = ['start', 'skip', 'pause', 'resume', 'lobby', 'reset', 'kick_disconnected', 'add_bot', 'remove_bots', 'new_map'] as const;
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cmd]')) {
  b.addEventListener('click', () => {
    const c = b.dataset.cmd as (typeof SIMPLE)[number];
    if (c === 'reset' && !confirm('Reset wyrzuca wszystkich graczy. Na pewno?')) return;
    void cmd({ cmd: c });
  });
}
$('setSpeed').addEventListener('click', () => void cmd({ cmd: 'speed', value: Number(($('speed') as HTMLInputElement).value) || 1 }));
$('shot').addEventListener('click', () => { void fetch('/debug/snapshot').then(async (r) => { say(r.ok ? 'aparat' : 'zamknij', await r.text()); }); });
$('players').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!b?.dataset.pid) return;
  const pid = b.dataset.pid;
  if (b.dataset.act === 'kick' && confirm(`Wyrzucić ${b.dataset.nick ?? 'gracza'} z gry? Telefon wróci do ekranu profilu.`)) void cmd({ cmd: 'kick', pid });
  if (b.dataset.act === 'score') void cmd({ cmd: 'score', pid, delta: Number(b.dataset.delta) });
  if (b.dataset.act === 'tp') {
    const xy = prompt('Teleport na pole x,y', '7,5');
    const [x, y] = (xy ?? '').split(',').map(Number);
    if (Number.isInteger(x) && Number.isInteger(y)) void cmd({ cmd: 'teleport', pid, x: x!, y: y! });
  }
});

let failures = 0;
async function refresh(): Promise<void> {
  let s: AdminState;
  try {
    const parsed = AdminStateSchema.safeParse(await (await fetch('/admin/state', { cache: 'no-store' })).json());
    if (!parsed.success) { $('hdr').innerHTML = `<span class="bad">stan niezgodny ze schematem: ${esc(parsed.error.issues[0]?.path.join('.'))}</span>`; return; }
    s = parsed.data; failures = 0;
  } catch { $('hdr').innerHTML = `<span class="bad">serwer nie odpowiada (${++failures})</span>`; return; }
  const g = s.game;
  // Wyrzucanie tylko w lobby (w trakcie partii serwer i tak odmówi: zepsułoby głosowanie i worki).
  const kickAttr = g.phase.id === 'lobby' ? '' : ' disabled title="wyrzucać można tylko w lobby"';
  const rem = g.phase.remainingMs === null ? '∞' : `${Math.ceil(g.phase.remainingMs / 1000)} s`;
  $('hdr').innerHTML = `faza <b>${esc(g.phase.id)}</b> ${g.paused ? '<span class="bad">PAUZA</span>' : ''} · dzień ${g.round} · zostało ${rem} · mecz ${esc(g.matchId ?? '–')} · seed ${g.seed} · speed ${g.speed}`;
  $('players').innerHTML = `<tr><th>gracz</th><th>rola</th><th>pole</th><th>ręce</th><th>punkty</th><th>minigierka</th><th>rtt</th><th>bezcz.</th><th>statystyki</th><th></th></tr>`
    + g.players.map((p) => `<tr><td><span class="sw" style="background:${COLORS[p.color].hex}"></span>${esc(p.nick)}${p.isBot ? ' <i>(bot)</i>' : ''}${p.connected ? '' : ' <span class="bad">offline</span>'}</td>
      <td>${esc(p.role)}</td><td>${p.x},${p.y}</td><td>${esc(p.carry ?? '–')}</td><td><b>${p.score}</b></td><td>${esc(p.minigame ?? '–')}</td><td>${p.rtt ?? '–'}</td>
      <td>${p.isBot ? '–' : `${p.idleS}s`}</td><td>${esc(JSON.stringify(p.stats))}</td>
      <td><button class="px-btn px-btn--sm px-btn--good" data-act="score" data-pid="${p.id}" data-delta="1">+1</button> <button class="px-btn px-btn--sm px-btn--danger" data-act="score" data-pid="${p.id}" data-delta="-1">−1</button> <button class="px-btn px-btn--sm px-btn--alt" data-act="tp" data-pid="${p.id}">teleport</button> <button class="px-btn px-btn--sm px-btn--danger" data-act="kick" data-pid="${p.id}" data-nick="${esc(p.nick)}"${kickAttr}>wyrzuć</button></td></tr>`).join('');
  $('state').innerHTML = `<pre>${esc(JSON.stringify(g.vars, null, 1))}</pre>`;
  const n = s.net;
  $('net').innerHTML = `połączenia ${n.conns} (ekranów: ${n.hosts}) · wiad. ${n.stats.msgsIn}↓ ${n.stats.msgsOut}↑ · złe ${n.stats.badMsgs} · za szybkie ${n.stats.tooFast} · takt max ${n.stats.tickMsMax} ms<br>QR: ${esc(n.qr?.url)} (${esc(n.qr?.tunnel)})<br>LAN: ${esc(n.qr?.lanUrl)} · klucz hosta: ${esc(s.hostKey)}`;
  $('events').innerHTML = s.recent.slice().reverse().map((e) => { const { ms, type, round, phase, ...rest } = e; void phase; return `<div class="ev">${(ms / 1000).toFixed(1).padStart(6)}s r${round} <b>${esc(type)}</b> ${esc(JSON.stringify(rest)).slice(0, 160)}</div>`; }).join('') || '<i>brak (zdarzenia pojawiają się po starcie partii)</i>';
  $('problems').innerHTML = s.problems.slice().reverse().map((e) => `<div class="${e.level === 'error' ? 'err-t' : 'warn-t'}">${e.ts.slice(11, 19)} [${esc(e.src)}] ${esc(e.msg)}</div>`).join('') || '<i>brak</i>';
  $('files').innerHTML = `log serwera: ${esc(s.logFile)}<br>dziennik meczu: ${esc(s.matchFile ?? '–')}`;
}
void refresh();
setInterval(() => void refresh(), 700);
