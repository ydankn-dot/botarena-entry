// app-screens.js — the five BotArena screens, all driven by the real duel engine:
// Arena (live duel), Replay (step a finished duel), Leaderboard (round-robin),
// VersionCompare (X vs Y on identical seeds), Developer (bot interface + log export/import).
import { runDuel, flattenEvents, START_CAPACITY } from './duel-engine.js';
import { BUILT_IN_BOTS, botById, botLabel } from './bot-interface.js';
import { exportDuelLogJSON, importDuelLogJSON, downloadDuelLog } from './log-export-import.js';

const app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);

// Shared state: one current duel that Arena plays, Replay steps, Developer exports.
const state = {
  screen: params.get('shot') || 'arena',
  botA: params.get('a') || 'taktik-v2',
  botB: params.get('b') || 'sprint',
  seed: params.get('seed') || '20261225',
  log: null, step: 0, playing: false, timer: null,
  compareX: 'taktik-v1', compareY: 'taktik-v2',
};
function newDuel() {
  state.log = runDuel(state.seed, botById(state.botA), botById(state.botB));
  state.step = 0; stopPlay();
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }
newDuel();
if (params.get('step')) state.step = Math.min(59, Math.max(0, Number(params.get('step')) || 0));

// Running totals up to a flat step (0..59), credited to botA / botB across both legs.
function totalsUpTo(step) {
  const flat = flattenEvents(state.log);
  let a = 0, b = 0;
  for (let i = 0; i <= step && i < flat.length; i++) {
    const e = flat[i];
    if (e.winnerBotId === state.log.botA) a += e.profit;
    else if (e.winnerBotId === state.log.botB) b += e.profit;
  }
  return { a, b };
}
function botOptions(selected) {
  return BUILT_IN_BOTS.map(b =>
    `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(botLabel(b))}</option>`).join('');
}
function seedHashBanner(log) {
  return `<div class="seedhash">
    <div class="seedbox"><div class="k">Seed</div><div class="v">${esc(log.seed)}</div></div>
    <div class="hashbox"><div class="k">Duel-log hash</div><div class="v">${esc(log.hash)}</div></div>
    <div class="seedbox" style="border-color:#4da3ff"><div class="k">Tie priority</div>
      <div class="v" style="font-size:34px;padding-top:8px">Seat 1</div></div>
  </div>`;
}
function pips(capacityLeft) {
  let out = '';
  for (let i = 0; i < START_CAPACITY; i++) out += `<span class="pip${i < capacityLeft ? '' : ' spent'}"></span>`;
  return out;
}

// One order, rendered identically by Arena and Replay: both bids, winner, capacity, score, why.
function orderView(step) {
  const log = state.log, flat = flattenEvents(log), e = flat[step];
  const seatBots = e.leg === 1 ? [botById(log.botA), botById(log.botB)] : [botById(log.botB), botById(log.botA)];
  const totals = totalsUpTo(step);
  const scoreOf = bot => bot.id === log.botA ? totals.a : totals.b;
  const card = seat => {
    const bot = seatBots[seat], bid = e.bids[seat];
    const isWinner = e.winnerSeat === seat + 1;
    return `<div class="botcard${isWinner ? ' winner' : ''}">
      <div class="seat">Seat ${seat + 1}${seat === 0 ? ' · wins ties' : ''} · Leg ${e.leg} of 2</div>
      <div class="botname" style="color:${bot.color}">${esc(botLabel(bot))}</div>
      <div class="botblurb">${esc(bot.blurb)}</div>
      <div class="bigscore">${scoreOf(bot)}</div><div class="caplabel">total points (both legs)</div>
      <div class="bidline">${bid === null ? 'passed' : 'bid <b>' + bid + '</b>'}${bid === null || e.valid[seat] ? '' :
        ' <span class="bad">invalid: ' + esc(e.reasons[seat]) + '</span>'}
        ${isWinner ? ' <span class="ok">★ wins +' + e.profit + '</span>' : ''}</div>
      <div class="pips">${pips(e.capacityAfter[seat])}</div>
      <div class="caplabel">capacity left this leg: <b>${e.capacityAfter[seat]}</b> / ${START_CAPACITY}</div>
    </div>`;
  };
  const strip = leg => '<div class="strip">' + flat.filter(x => x.leg === leg).map(x => {
    const cls = x.winnerBotId === log.botA ? 'wA' : x.winnerBotId === log.botB ? 'wB' : 'none';
    const cur = flat.indexOf(x) === step ? ' cur' : '';
    return `<span class="chip ${cls}${cur}" title="Leg ${leg} order ${x.index + 1}">${x.index + 1}</span>`;
  }).join('') + '</div>';
  return `${seedHashBanner(log)}
  <div class="duelgrid">${card(0)}
    <div class="ordercard">
      <div class="orderno">Leg ${e.leg} · Order ${e.index + 1} of 30</div>
      <div class="blocks">${'<span class="block">▦</span>'.repeat(e.size)}</div>
      <div class="ordernums">
        <span>size<b>${e.size}</b></span><span>ceiling<b>${e.ceiling}</b></span><span>cost<b>${e.cost}</b></span>
      </div>
      <p class="small">Valid bid: integer above cost ${e.cost}, at most ceiling ${e.ceiling}, capacity ≥ ${e.size}.
      Lowest valid bid wins; Seat 1 wins equal bids.</p>
    </div>${card(1)}
  </div>
  <div class="explain${e.winnerSeat === null ? ' nobody' : ''}"><b>Why:</b> ${esc(e.explain)}</div>
  <p class="small" style="margin:14px 0 2px">Leg 1 — ${esc(botLabel(botById(log.botA)))} in Seat 1 (amber = A wins, green = B wins, dark = nobody)</p>${strip(1)}
  <p class="small" style="margin:8px 0 2px">Leg 2 — seats swapped, same 30 orders, capacity reset to 24</p>${strip(2)}`;
}
function transport() {
  return `<div class="transport">
    <button class="btn ghost" id="t-start">⏮ Start</button>
    <button class="btn ghost" id="t-back">◀ Step back</button>
    <button class="btn" id="t-play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn ghost" id="t-fwd">Step forward ▶</button>
    <button class="btn ghost" id="t-end">End ⏭</button>
    <span class="stepinfo">Step ${state.step + 1} / 60</span>
    <span class="small">Final: ${esc(botLabel(botById(state.log.botA)))} ${state.log.totals[state.log.botA]} —
      ${state.log.totals[state.log.botB]} ${esc(botLabel(botById(state.log.botB)))}
      ${state.log.winnerBotId ? '· winner <b>' + esc(botLabel(botById(state.log.winnerBotId))) + '</b>' : '· draw'}</span>
  </div><input type="range" id="t-range" min="0" max="59" value="${state.step}">`;
}
function wireTransport(rerender) {
  const go = s => { state.step = Math.min(59, Math.max(0, s)); rerender(); };
  document.getElementById('t-start').onclick = () => { stopPlay(); go(0); };
  document.getElementById('t-back').onclick = () => { stopPlay(); go(state.step - 1); };
  document.getElementById('t-fwd').onclick = () => { stopPlay(); go(state.step + 1); };
  document.getElementById('t-end').onclick = () => { stopPlay(); go(59); };
  document.getElementById('t-range').oninput = ev => { stopPlay(); go(Number(ev.target.value)); };
  document.getElementById('t-play').onclick = () => {
    if (state.playing) { stopPlay(); rerender(); return; }
    if (state.step >= 59) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= 59) { stopPlay(); rerender(); return; }
      state.step += 1; rerender();
    }, 900);
    rerender();
  };
}

// ---------- Screen 1: Arena / live duel ----------
function renderArena() {
  app.innerHTML = `<section class="panel"><h1>Arena — live duel</h1>
    <p class="sub">Pick two bots and a seed. Both bid sealed on each of 30 delivery orders; the same
    orders are then played again with seats swapped. Play it order by order — bids, winner, capacity
    and running score are all visible.</p>
    <div class="controls">
      <div><label>Bot A (Seat 1 in leg 1)</label><select id="a-bot">${botOptions(state.botA)}</select></div>
      <div><label>Bot B (Seat 2 in leg 1)</label><select id="b-bot">${botOptions(state.botB)}</select></div>
      <div><label>Seed</label><input type="text" id="a-seed" value="${esc(state.seed)}" size="14"></div>
      <button class="btn" id="a-new">New duel</button>
      <button class="btn ghost" id="a-swap">Swap bots</button>
    </div>${transport()}${orderView(state.step)}</section>`;
  document.getElementById('a-new').onclick = () => {
    state.botA = document.getElementById('a-bot').value;
    state.botB = document.getElementById('b-bot').value;
    state.seed = document.getElementById('a-seed').value.trim() || '1';
    newDuel(); renderArena();
  };
  document.getElementById('a-swap').onclick = () => {
    [state.botA, state.botB] = [state.botB, state.botA]; newDuel(); renderArena();
  };
  wireTransport(renderArena);
}

// ---------- Screen 2: Replay ----------
function renderReplay() {
  const log = state.log;
  const rerun = runDuel(log.seed, botById(log.botA), botById(log.botB));
  app.innerHTML = `<section class="panel"><h1>Replay — step through a finished duel</h1>
    <p class="sub">Open any duel from its seed and step through every order. The seed and the duel-log
    hash are shown large; re-running the seed must reproduce the identical hash.</p>
    <div class="controls">
      <div><label>Bot A</label><select id="r-a">${botOptions(state.botA)}</select></div>
      <div><label>Bot B</label><select id="r-b">${botOptions(state.botB)}</select></div>
      <div><label>Seed</label><input type="text" id="r-seed" value="${esc(state.seed)}" size="14"></div>
      <button class="btn" id="r-open">Open replay</button>
      <span class="${rerun.hash === log.hash ? 'ok' : 'bad'}" style="font-size:18px">
        ${rerun.hash === log.hash ? '✓ deterministic: re-run hash matches' : '✗ hash mismatch'}</span>
    </div>${transport()}${orderView(state.step)}
    <h2 style="margin-top:18px">Full order log</h2><div style="overflow:auto;max-height:340px">
    <table><tr><th>Leg</th><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>Seat 1 bid</th>
    <th>Seat 2 bid</th><th>Winner</th><th>Profit</th><th>Why</th></tr>
    ${flattenEvents(log).map((e, i) => `<tr class="${i === state.step ? 'hl' : ''}"><td>${e.leg}</td><td>${e.index + 1}</td>
      <td>${e.size}</td><td>${e.ceiling}</td><td>${e.cost}</td>
      <td>${e.bids[0] === null ? 'pass' : e.bids[0]}</td><td>${e.bids[1] === null ? 'pass' : e.bids[1]}</td>
      <td>${e.winnerBotId ? esc(botLabel(botById(e.winnerBotId))) : 'nobody'}</td><td>${e.profit ? '+' + e.profit : '—'}</td>
      <td class="small">${esc(e.explain)}</td></tr>`).join('')}</table></div></section>`;
  document.getElementById('r-open').onclick = () => {
    state.botA = document.getElementById('r-a').value;
    state.botB = document.getElementById('r-b').value;
    state.seed = document.getElementById('r-seed').value.trim() || '1';
    newDuel(); renderReplay();
  };
  wireTransport(renderReplay);
}

// ---------- Screen 3: Leaderboard (round-robin, both seat orders) ----------
export function runRoundRobin(seedsPerPair = 20) {
  const table = new Map(BUILT_IN_BOTS.map(b => [b.id,
    { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0 }]));
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
    const A = BUILT_IN_BOTS[i], B = BUILT_IN_BOTS[j];
    for (let s = 1; s <= seedsPerPair; s++) {
      // Each duel already plays both seat orders (leg 1 A in Seat 1, leg 2 swapped).
      const log = runDuel('league-' + s, A, B);
      const ra = table.get(A.id), rb = table.get(B.id);
      ra.played++; rb.played++;
      ra.scoreSum += log.totals[A.id]; rb.scoreSum += log.totals[B.id];
      if (log.winnerBotId === A.id) { ra.wins++; rb.losses++; ra.points += 3; }
      else if (log.winnerBotId === B.id) { rb.wins++; ra.losses++; rb.points += 3; }
      else { ra.draws++; rb.draws++; ra.points += 1; rb.points += 1; }
    }
  }
  return [...table.values()].sort((x, y) => y.points - x.points || y.scoreSum - x.scoreSum);
}
function renderLeaderboard() {
  const rows = runRoundRobin(20);
  app.innerHTML = `<section class="panel"><h1>Leaderboard — round-robin league</h1>
    <p class="sub">Every pair of built-in bots, 20 seeds per pair (<code>league-1</code> … <code>league-20</code>).
    Each duel plays both seat orders: leg 1 with the first bot in Seat 1, leg 2 swapped, same 30 orders,
    capacity reset to 24. League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th>
    <th>League points</th><th>Average score</th><th>Style</th></tr>
    ${rows.map((r, i) => `<tr><td class="${i === 0 ? 'medal' : ''}">${i + 1}${i === 0 ? ' ★' : ''}</td>
      <td><b style="color:${r.bot.color}">${esc(botLabel(r.bot))}</b></td><td>${r.played}</td><td>${r.wins}</td>
      <td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td>
      <td>${(r.scoreSum / r.played).toFixed(1)}</td><td class="small">${esc(r.bot.blurb)}</td></tr>`).join('')}
    </table>
    <p class="small">Deterministic: the same league seeds always produce this exact table.</p></section>`;
}

// ---------- Screen 4: Version comparison on identical tasks ----------
export function compareVersions(botX, botY, opponents, seeds) {
  const perOpponent = [], changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opp of opponents) {
    let sx = 0, sy = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, botX, opp), logY = runDuel(seed, botY, opp);
      sx += logX.totals[botX.id]; sy += logY.totals[botY.id];
      const fx = flattenEvents(logX), fy = flattenEvents(logY);
      for (let i = 0; i < 60; i++) {
        const ex = fx[i], ey = fy[i];
        const xWon = ex.winnerBotId === botX.id, yWon = ey.winnerBotId === botY.id;
        if (xWon !== yWon || (xWon && ex.profit !== ey.profit)) {
          changedOrders.push({ opponent: opp, seed, leg: ex.leg, index: ex.index, size: ex.size,
            ceiling: ex.ceiling, bidX: ex.leg === 1 ? ex.bids[0] : ex.bids[1],
            bidY: ey.leg === 1 ? ey.bids[0] : ey.bids[1],
            resultX: xWon ? 'won +' + ex.profit : 'did not win',
            resultY: yWon ? 'won +' + ey.profit : 'did not win' });
        }
      }
    }
    perOpponent.push({ opponent: opp, scoreX: sx, scoreY: sy, diff: sy - sx });
    totalX += sx; totalY += sy;
  }
  return { perOpponent, changedOrders, totalX, totalY, diff: totalY - totalX };
}
function renderCompare() {
  const botX = botById(state.compareX), botY = botById(state.compareY);
  const opponents = ['sprint', 'marge', 'zufall-fix'].map(botById)
    .filter(o => o.id !== botX.id && o.id !== botY.id);
  const seeds = Array.from({ length: 10 }, (_, i) => 'compare-' + (i + 1));
  const r = compareVersions(botX, botY, opponents, seeds);
  const maxAbs = Math.max(1, ...r.perOpponent.map(p => Math.abs(p.diff)));
  app.innerHTML = `<section class="panel"><h1>Version comparison — same tasks, two versions</h1>
    <p class="sub">Version X and version Y face the same three opponents on the same 10 seeds
    (<code>compare-1</code> … <code>compare-10</code>), so every point of difference is the version, not the draw.</p>
    <div class="controls">
      <div><label>Version X (old)</label><select id="c-x">${botOptions(state.compareX)}</select></div>
      <div><label>Version Y (new)</label><select id="c-y">${botOptions(state.compareY)}</select></div>
      <button class="btn" id="c-run">Compare</button>
      <span style="font-size:20px"><b>${esc(botLabel(botX))} ${r.totalX}</b> vs <b>${r.totalY} ${esc(botLabel(botY))}</b>
      · difference <b class="${r.diff >= 0 ? 'ok' : 'bad'}">${r.diff >= 0 ? '+' : ''}${r.diff} for ${esc(botLabel(botY))}</b></span>
    </div>
    <table><tr><th>Opponent (same seeds)</th><th>${esc(botLabel(botX))} total</th><th>${esc(botLabel(botY))} total</th>
    <th>Difference (Y − X)</th><th></th></tr>
    ${r.perOpponent.map(p => `<tr><td><b style="color:${p.opponent.color}">${esc(botLabel(p.opponent))}</b></td>
      <td>${p.scoreX}</td><td>${p.scoreY}</td><td><b>${p.diff >= 0 ? '+' : ''}${p.diff}</b></td>
      <td style="width:34%"><div class="bar${p.diff < 0 ? ' neg' : ''}" style="width:${Math.round(Math.abs(p.diff) / maxAbs * 100)}%"></div></td></tr>`).join('')}
    </table>
    <h2 style="margin-top:20px">Orders where the result changed (${r.changedOrders.length})</h2>
    <div style="overflow:auto;max-height:360px"><table>
    <tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th>
    <th>${esc(botLabel(botX))} bid → result</th><th>${esc(botLabel(botY))} bid → result</th></tr>
    ${r.changedOrders.slice(0, 80).map(c => `<tr><td>${esc(botLabel(c.opponent))}</td><td>${esc(c.seed)}</td>
      <td>${c.leg}</td><td>#${c.index + 1}</td><td>${c.size}</td><td>${c.ceiling}</td>
      <td>${c.bidX === null ? 'pass' : c.bidX} → ${c.resultX}</td>
      <td>${c.bidY === null ? 'pass' : c.bidY} → ${c.resultY}</td></tr>`).join('')}
    </table></div></section>`;
  document.getElementById('c-run').onclick = () => {
    state.compareX = document.getElementById('c-x').value;
    state.compareY = document.getElementById('c-y').value;
    renderCompare();
  };
}

// ---------- Screen 5: Developer page (interface + JSON export/import) ----------
function renderDeveloper() {
  app.innerHTML = `<section class="panel"><h1>Developer — bot interface &amp; duel-log JSON</h1>
    <p class="sub">A bot is a JavaScript object whose <code>bid(state)</code> receives the visible state and
    returns one hidden integer bid, or <code>null</code> to pass. Add it to <code>BUILT_IN_BOTS</code> in
    <code>game/src/bot-interface.js</code> and it appears in every screen. Keep it deterministic:
    use <code>state.random()</code>, never <code>Math.random()</code> or the clock.</p>
    <div class="grid2"><div>
    <h2>The interface</h2><pre>// state = {
//   seed, leg (1|2), seat (1|2),
//   orderIndex 0..29, ordersLeft,
//   order: { size 1..5, ceiling 8..28 },
//   cost,            // 3 * size
//   capacityLeft,    // your own, starts at 24
//   ownScore,
//   random(),        // seeded, replay-identical
// }
// return: integer bid &gt; cost and ≤ ceiling,
//         or null to pass.
export const MY_BOT = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  blurb: 'What this bot tries to do.',
  bid(state) {
    if (state.capacityLeft &lt; state.order.size)
      return null;
    return state.cost + 2 &lt;= state.order.ceiling
      ? state.cost + 2 : null;
  },
};</pre>
    <h2>Built-in bots</h2>
    <table><tr><th>Bot</th><th>Behaviour</th></tr>
    ${BUILT_IN_BOTS.map(b => `<tr><td><b style="color:${b.color}">${esc(botLabel(b))}</b></td>
      <td class="small">${esc(b.blurb)}</td></tr>`).join('')}</table>
    </div><div>
    <h2>Export duel log (JSON)</h2>
    <p class="small">Current duel: seed <b>${esc(state.log.seed)}</b>, hash <code>${esc(state.log.hash)}</code>.
    The export holds the seed, all 30 orders, both legs, every bid and the totals.</p>
    <div class="transport"><button class="btn" id="d-download">Download JSON</button>
    <button class="btn ghost" id="d-copy">Copy JSON</button><span id="d-msg" class="ok"></span></div>
    <textarea id="d-export" rows="12" readonly>${esc(exportDuelLogJSON(state.log))}</textarea>
    <h2 style="margin-top:18px">Import duel log (JSON)</h2>
    <p class="small">Paste an exported log. Import verifies the stored hash and re-runs the seed
    with the named bots; only a log that reproduces exactly is loaded into Replay.</p>
    <textarea id="d-import" rows="8" placeholder="Paste a botarena-duel-log/v1 JSON here"></textarea>
    <div class="transport"><button class="btn" id="d-doimport">Import &amp; verify</button>
    <span id="d-imsg"></span></div>
    </div></div></section>`;
  document.getElementById('d-download').onclick = () => downloadDuelLog(state.log);
  document.getElementById('d-copy').onclick = async () => {
    await navigator.clipboard.writeText(exportDuelLogJSON(state.log));
    document.getElementById('d-msg').textContent = 'copied ✓';
  };
  document.getElementById('d-doimport').onclick = () => {
    const msg = document.getElementById('d-imsg');
    try {
      const { log, hashOk, replayOk } = importDuelLogJSON(document.getElementById('d-import').value);
      if (!hashOk || !replayOk) {
        msg.innerHTML = `<span class="bad">✗ rejected: hash ${hashOk ? 'ok' : 'mismatch'}, replay ${replayOk ? 'ok' : 'mismatch'}</span>`;
        return;
      }
      state.log = log; state.botA = log.botA; state.botB = log.botB; state.seed = log.seed; state.step = 0;
      msg.innerHTML = '<span class="ok">✓ verified — loaded into Replay</span>';
      show('replay');
    } catch (err) { msg.innerHTML = '<span class="bad">✗ ' + esc(err.message) + '</span>'; }
  };
}

const RENDER = { arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
  compare: renderCompare, developer: renderDeveloper };
function show(screen) {
  stopPlay(); state.screen = screen;
  document.querySelectorAll('#tabs .tab').forEach(t =>
    t.classList.toggle('active', t.dataset.screen === screen));
  (RENDER[screen] || renderArena)();
}
document.getElementById('tabs').addEventListener('click', ev => {
  const btn = ev.target.closest('[data-screen]');
  if (btn) show(btn.dataset.screen);
});
show(state.screen);
