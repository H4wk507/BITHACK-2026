// Panel admina (tylko z tego komputera): podgląd stanu na żywo i komendy debug.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COLORS = { red: '#e5484d', blue: '#3e8ed0', green: '#46a758', yellow: '#f5c518', purple: '#8e4ec6', orange: '#f76b15', pink: '#e93d82', cyan: '#12a594' };

async function cmd(body) {
  try {
    const r = await fetch('/admin/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json();
    $('msg').className = j.error ? 'bad' : '';
    $('msg').textContent = j.error ? `✖ ${j.error}` : `✔ ${body.cmd}`;
  } catch (err) { $('msg').className = 'bad'; $('msg').textContent = `✖ ${err.message}`; }
  refresh();
}

for (const b of document.querySelectorAll('[data-cmd]')) {
  b.addEventListener('click', () => {
    if (b.dataset.cmd === 'reset' && !confirm('Reset wyrzuca wszystkich graczy. Na pewno?')) return;
    cmd({ cmd: b.dataset.cmd });
  });
}
$('addBot').addEventListener('click', () => cmd({ cmd: 'add_bot', role: $('botRole').value || undefined }));
$('setHeat').addEventListener('click', () => cmd({ cmd: 'heat', value: Number($('heat').value) }));
$('setSpeed').addEventListener('click', () => cmd({ cmd: 'speed', value: Number($('speed').value) }));
$('shot').addEventListener('click', async () => {
  const r = await fetch('/debug/snapshot');
  $('msg').textContent = r.ok ? `📷 ${await r.text()}` : `✖ zrzut: ${await r.text()}`;
});

// Akcje per gracz (delegacja zdarzeń w tabeli).
$('players').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const pid = b.dataset.pid;
  if (b.dataset.act === 'give') cmd({ cmd: 'give', pid, item: b.dataset.item });
  if (b.dataset.act === 'sack') cmd({ cmd: 'sack', pid, delta: Number(b.dataset.delta) });
  if (b.dataset.act === 'tp') {
    const xy = prompt('Teleport na pole x,y', '7,5');
    if (xy) { const [x, y] = xy.split(',').map(Number); cmd({ cmd: 'teleport', pid, x, y }); }
  }
});

let failures = 0;
async function refresh() {
  let s;
  try {
    const r = await fetch('/admin/state', { cache: 'no-store' });
    s = await r.json();
    failures = 0;
  } catch (err) {
    $('hdr').innerHTML = `<span class="bad">serwer nie odpowiada (${++failures})</span>`;
    return;
  }
  const g = s.game;
  const rem = g.phase.remainingMs == null ? '∞' : `${Math.ceil(g.phase.remainingMs / 1000)} s`;
  $('hdr').innerHTML = `faza <b>${esc(g.phase.id)}</b> ${g.paused ? '<span class="bad">PAUZA</span>' : ''} · dzień ${g.day} · zostało ${rem} · mecz ${esc(g.matchId ?? '–')} · seed ${g.seed} · speed ${g.speed}`;

  $('players').innerHTML = `<tr><th>gracz</th><th>pole</th><th>ręce</th><th>worek</th><th>kop</th><th>rtt</th><th>bezcz.</th><th>głos</th><th>wydob/spak/mag/dacza/wpadki</th><th></th></tr>`
    + g.players.map((p) => `<tr>
      <td><span class="sw" style="background:${COLORS[p.color] ?? '#888'}"></span>${esc(p.nick)}${p.isBot ? ` <i>(${esc(p.role)})</i>` : ''}${p.connected ? '' : ' <span class="bad">offline</span>'}</td>
      <td>${p.x},${p.y}</td><td>${p.carry ?? '–'}</td><td><b>${p.sack}</b></td><td>${p.mineProgress}</td><td>${p.rtt ?? '–'}</td>
      <td>${p.isBot ? '–' : `${p.idleS}s`}</td><td>${esc(p.vote ?? '–')}</td>
      <td>${p.stats.mined}/${p.stats.packed}/${p.stats.stored}/${p.stats.stashed}/${p.stats.caught}</td>
      <td><button data-act="give" data-pid="${p.id}" data-item="coal">+węgiel</button> <button data-act="give" data-pid="${p.id}" data-item="gift">+prezent</button>
          <button data-act="give" data-pid="${p.id}" data-item="none">puste</button> <button data-act="sack" data-pid="${p.id}" data-delta="1">worek+1</button>
          <button data-act="tp" data-pid="${p.id}">teleport</button></td></tr>`).join('');

  $('state').innerHTML = `ciepło <b>${g.eco.heat.toFixed(1)}</b> · wyprodukowano ${g.eco.produced} · magazyn <b>${g.eco.stored}/${g.eco.planTarget}</b> · węgiel do kotłowni ${g.eco.coalDelivered}`
    + (g.view ? `<pre style="white-space:pre-wrap;color:#9aa4b5">${esc(JSON.stringify(g.view, null, 1)).slice(0, 1500)}</pre>` : '');
  const n = s.net;
  $('net').innerHTML = `połączenia ${n.conns} (ekranów TV: ${n.hosts}) · wiad. ${n.stats.msgsIn}↓ ${n.stats.msgsOut}↑ · złe ${n.stats.badMsgs} · za szybkie ${n.stats.tooFast} · takt max ${n.stats.tickMsMax} ms<br>
    QR: ${esc(n.qr.url)} (${esc(n.qr.tunnel)})<br>LAN: ${esc(n.qr.lanUrl)} · klucz hosta: ${esc(s.hostKey)}`;
  $('events').innerHTML = s.recent.slice().reverse().map((e) => {
    const { ms, type, day, phase, ...rest } = e;
    return `<div class="ev">${(ms / 1000).toFixed(1).padStart(6)}s d${day} <b>${esc(type)}</b> ${esc(JSON.stringify(rest)).slice(0, 160)}</div>`;
  }).join('') || '<i>brak (zdarzenia pojawiają się po starcie partii)</i>';
  $('problems').innerHTML = s.problems.slice().reverse().map((e) => `<div class="${e.level === 'error' ? 'err-t' : 'warn-t'}">${e.ts.slice(11, 19)} [${esc(e.src)}] ${esc(e.msg)}</div>`).join('') || '<i>brak</i>';
  $('files').innerHTML = `log serwera: ${esc(s.logFile)}<br>dziennik meczu: ${esc(s.matchFile ?? '–')}`;
}
refresh();
setInterval(refresh, 700);
