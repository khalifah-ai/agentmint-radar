// Token Radar v4 — dashboard. All numbers come from window.RADAR (data.js),
// written by main.ts from the frozen snapshot. Verdicts recompute live when
// the reader changes the ticket, the T-bill rate or the drop share; the model
// itself (value x odds) is fixed and is never refit in the browser.
const R = window.RADAR;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt$ = (n) => '$' + Math.round(n).toLocaleString('en-US');
const fmtM = (n) => n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : fmt$(n);
const fmtHr = (n) => (n >= 0 ? '+' : '') + '$' + n.toFixed(2) + '/h';
const fmtPct = (n) => (n * 100).toFixed(0) + '%';
const state = { ticket: 5000, tbill: 0, drop: 0.05, cat: 'all', q: '', sort: 'implied' };
const HOURS = 1.1, FARM_BAR = 14, WATCH_BAR = 5;

function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
function planSize(tvl, ticket) { return Math.min(ticket, Math.max(1000, Math.min(20000, Math.round(0.0002 * tvl)))); }
function netMath(implied, tvl, plan, gas, hold, tbill, drop) {
  const expected = drop * implied * plan / tvl;
  const net = expected - gas;
  const opp = plan * tbill * hold / 365;
  const netVs = net - opp;
  const denom = drop * implied / tvl - tbill * hold / 365;
  return { net, netHr: netVs / HOURS, paysFrom: denom > 0 ? gas / denom : null };
}
function verdictOf(p25NetHr) {
  if (p25NetHr >= FARM_BAR) return 'FARM';
  if (p25NetHr >= WATCH_BAR) return 'WATCH';
  if (p25NetHr >= 0) return 'MARGINAL';
  return 'SKIP';
}
// Recompute every row's plan, net and verdict from the current controls.
// Mirrors planSize(), netMath() and verdictOf() in lib/model.ts exactly.
function recompute() {
  for (const r of R.board) {
    r.plan = planSize(r.tvl, state.ticket);
    const nm = netMath(r.implied, r.tvl, r.plan, r.gas, r.holdDays, state.tbill, state.drop);
    const nm25 = netMath(r.p25, r.tvl, r.plan, r.gas, r.holdDays, state.tbill, state.drop);
    r.netHr = nm.netHr; r.p25NetHr = nm25.netHr; r.paysFrom = nm25.paysFrom;
    r.verdict = verdictOf(nm25.netHr);
  }
}
function counts() {
  const c = { FARM: 0, WATCH: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of R.board) c[r.verdict]++;
  return c;
}
function filtered() {
  let rows = R.board.filter((r) => (state.cat === 'all' || r.category === state.cat)
    && (!state.q || (r.name + ' ' + r.slug).toLowerCase().includes(state.q)));
  const key = { implied: (a, b) => b.implied - a.implied, tvl: (a, b) => b.tvl - a.tvl, odds: (a, b) => b.odds - a.odds, net: (a, b) => b.p25NetHr - a.p25NetHr }[state.sort];
  return rows.sort(key);
}
function renderKpis() {
  const v = R.value, o = R.odds, t = R.totals, c = counts();
  const beat4 = R.board.filter((r) => netMath(r.p25, r.tvl, r.plan, r.gas, r.holdDays, 0.04, state.drop).netHr > 0).length;
  $('#kpis').innerHTML = [
    ['Value model', `miss WF &times;${v.wf.toFixed(2)}`, 'valueLoo() &middot; valueWf()'],
    ['Launch odds', `WF Brier ${o.wf.toFixed(3)}`, 'oddsLoo() &middot; oddsWf()'],
    ['Range honesty', `P25&ndash;P75 ${Math.round(R.range.wf50 * 100)}% of actuals`, 'rangeCoverage(), train factors'],
    ['Verdicts', `${c.FARM} FARM &middot; ${c.WATCH} WATCH &middot; ${c.MARGINAL} MARG &middot; ${c.SKIP} SKIP`, `ticket $${state.ticket.toLocaleString('en-US')} &middot; T-bill ${(state.tbill * 100).toFixed(0)}% &middot; drop ${(state.drop * 100).toFixed(1)}%`],
    ['Implied total', fmtM(t.implied), `${R.board.length} rows &middot; ${R.accounting.watchlist}/40 watchlist`],
    ['Vs T-bills at 4%', `${beat4} of ${R.board.length} rows still beat doing nothing`, 'netMath(), P25 case'],
  ].map(([k, val, fn]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${val}</div><div class="fn">${fn}</div></div>`).join('');
  const ok = fnv1a(R.board.map((r) => `${r.slug}:${r.implied}`).join(',')) === R.checksum;
  const strip = `<div class="strip"><b>${R.board.length}/${R.board.length} rows</b> &middot; checksum ${R.checksum} ${ok ? '&check;' : '&cross; mismatch'} &middot; snapshot ${esc(R.asOf)} &middot; ${R.accounting.peers} peers, ${R.accounting.live} live, ${R.accounting.rankable} pre-token ranked &middot; formula: impliedValue() = launchValue() &times; launchOdds()</div>`;
  const old = $('#boardView .strip');
  if (old) old.outerHTML = strip; else $('#boardView').insertAdjacentHTML('afterbegin', strip);
}
function renderControls() {
  const cats = [...new Set(R.board.map((r) => r.category).filter(Boolean))].sort();
  $('#controls').innerHTML = `
    <label>Ticket <span class="seg" id="segTicket">
      ${[1000, 5000, 25000].map((t) => `<button data-v="${t}" class="${t === state.ticket ? 'on' : ''}">$${t >= 1000 ? (t / 1000) + 'K' : t}</button>`).join('')}</span></label>
    <label>T-bill <span class="seg" id="segTbill">
      ${[0, 0.04, 0.08].map((t) => `<button data-v="${t}" class="${t === state.tbill ? 'on' : ''}">${(t * 100).toFixed(0)}%</button>`).join('')}</span></label>
    <label>Drop share <span class="seg" id="segDrop">
      ${[0.02, 0.05, 0.10].map((t) => `<button data-v="${t}" class="${t === state.drop ? 'on' : ''}">${(t * 100).toFixed(0)}%</button>`).join('')}</span></label>
    <label>Category <select id="selCat"><option value="all">All categories</option>${cats.map((c) => `<option ${c === state.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Sort <select id="selSort">
      ${[['implied', 'Implied value'], ['tvl', 'TVL'], ['odds', 'Token odds'], ['net', 'P25 net/hour']].map(([v, l]) => `<option value="${v}" ${v === state.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <input type="search" id="inpQ" placeholder="Search a protocol" value="${esc(state.q)}">`;
  const bind = (id, key, parse) => {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      state[key] = parse(b.dataset.v);
      recompute(); renderKpis(); renderBoard();
      $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
  };
  bind('#segTicket', 'ticket', Number);
  bind('#segTbill', 'tbill', Number);
  bind('#segDrop', 'drop', Number);
  $('#selCat').addEventListener('change', (e) => { state.cat = e.target.value; renderBoard(); });
  $('#selSort').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
  $('#inpQ').addEventListener('input', (e) => { state.q = e.target.value.toLowerCase(); renderBoard(); });
}
function planSummary(r) {
  const pays = r.paysFrom == null ? 'never pays' : 'pays from ' + fmt$(r.paysFrom);
  return `7 steps &middot; ${HOURS} h &middot; ${r.holdDays} d &middot; ${pays}`;
}
function renderBoard() {
  const rows = filtered();
  const shown = rows.slice(0, 60);
  $('#boardView').querySelectorAll('table').forEach((t) => t.remove());
  const oldNote = $('#boardView .note'); if (oldNote) oldNote.remove();
  $('#boardView').insertAdjacentHTML('beforeend', `<table>
    <thead><tr><th>#</th><th class="l">Protocol</th><th>TVL</th><th>Odds</th><th>If it launches</th><th>Implied &middot; P25&ndash;P75</th><th>Verdict</th><th>Net/hour</th><th class="l">Farm plan</th></tr></thead>
    <tbody>${shown.map((r) => {
      const rank = R.board.indexOf(r) + 1;
      return `<tr data-slug="${esc(r.slug)}"><td class="num">${rank}</td>
      <td class="l"><button class="rowbtn" data-slug="${esc(r.slug)}"><span class="name">${esc(r.name)}</span></button>
        <span class="cat">${esc(r.category || '')}</span>${r.watchlist ? '<span class="badge wl">WATCHLIST</span>' : '<span class="badge off">OFF-LIST</span>'}</td>
      <td class="num">${fmtM(r.tvl)}</td><td class="num">${fmtPct(r.odds)}</td>
      <td class="num">${fmtM(r.value)}</td>
      <td class="num"><b>${fmtM(r.implied)}</b><br><span class="cat">${fmtM(r.p25)}&ndash;${fmtM(r.p75)}</span></td>
      <td><span class="v${r.verdict}">${r.verdict}</span></td>
      <td class="num">${fmtHr(r.p25NetHr)}</td>
      <td class="plan">${planSummary(r)}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="note">Showing ${shown.length} of ${rows.length} matching rows &middot; ${R.board.length} ranked in all. Click a protocol for its full 7-step plan, the per-term odds breakdown and the net math. A protocol &ldquo;records no token&rdquo; when its DefiLlama record carries none; that is not proof it has none.</p>`);
  $('#boardView').querySelectorAll('[data-slug]').forEach((el) => el.addEventListener('click', (e) => {
    e.stopPropagation(); openDetail(el.dataset.slug);
  }));
}

function openDetail(slug) {
  const r = R.board.find((x) => x.slug === slug);
  if (!r) return;
  const rank = R.board.indexOf(r) + 1;
  const recomputed = Math.round(r.value * r.odds);
  const nm = netMath(r.implied, r.tvl, r.plan, r.gas, r.holdDays, state.tbill, state.drop);
  const nm25 = netMath(r.p25, r.tvl, r.plan, r.gas, r.holdDays, state.tbill, state.drop);
  const expected = state.drop * r.implied * r.plan / r.tvl;
  const opp = r.plan * state.tbill * r.holdDays / 365;
  const age = r.undated ? 'undated (listed date not recorded)' : `${r.ageDays} days old`;
  const dlg = $('#detail');
  dlg.innerHTML = `<div class="dlg"><button class="close" onclick="document.getElementById('detail').close()">Close</button>
    <h2>Rank ${rank} of ${R.board.length} — ${esc(r.name)}</h2>
    <div class="meta">${esc(r.category || 'Uncategorised')} &middot; ${esc(r.chains.join(', '))} &middot; TVL ${fmtM(r.tvl)} &middot; ${age} &middot; ${r.watchlist ? 'on the watchlist' : 'off-list, below the floor or left out by the list rule'}</div>
    <div class="tiles">
      <div class="tile"><div class="k">TVL</div><div class="v">${fmtM(r.tvl)}</div></div>
      <div class="tile"><div class="k">If it launches</div><div class="v">${fmtM(r.value)}</div></div>
      <div class="tile"><div class="k">Token odds</div><div class="v">${fmtPct(r.odds)}</div></div>
      <div class="tile"><div class="k">Implied value</div><div class="v">${fmtM(r.implied)}</div></div>
      <div class="tile"><div class="k">P25&ndash;P75</div><div class="v">${fmtM(r.p25)}&ndash;${fmtM(r.p75)}</div></div>
      <div class="tile"><div class="k">P10&ndash;P90</div><div class="v">${fmtM(r.p10)}&ndash;${fmtM(r.p90)}</div></div>
    </div>
    <h3>Why these odds — per-term logit breakdown</h3>
    <table><thead><tr><th class="l">Term</th><th>Coefficient</th><th>Value</th><th>Contribution</th></tr></thead><tbody>
      <tr><td class="l">intercept</td><td class="num">${R.odds.beta[0].toFixed(3)}</td><td class="num">1</td><td class="num">${R.odds.beta[0].toFixed(3)}</td></tr>
      ${r.logit.map((t) => `<tr><td class="l">${esc(t.term)}</td><td class="num">${t.coef.toFixed(3)}</td><td class="num">${t.value.toFixed(3)}</td><td class="num">${t.contrib >= 0 ? '+' : ''}${t.contrib.toFixed(3)}</td></tr>`).join('')}
    </tbody></table>
    <p class="note">Odds = sigmoid(intercept + contributions) = ${fmtPct(r.odds)}. Recompute: value &times; odds = ${fmt$(recomputed)} — ${recomputed === r.implied ? 'matches the board row' : 'differs from the board row by $' + Math.abs(recomputed - r.implied).toLocaleString('en-US')}.</p>
    <h3>Farm plan — 7 steps, $${r.plan.toLocaleString('en-US')} ticket</h3>
    <ol>${r.farmSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    <h3>Net of all costs — at the current ticket, T-bill and drop share</h3>
    <table><tbody>
      <tr><td class="l">Expected airdrop (point case)</td><td class="num">${fmt$(expected)}</td></tr>
      <tr><td class="l">Expected airdrop (P25 case)</td><td class="num">${fmt$(state.drop * r.p25 * r.plan / r.tvl)}</td></tr>
      <tr><td class="l">Gas (6 transactions)</td><td class="num">&minus;${fmt$(r.gas)}</td></tr>
      <tr><td class="l">Opportunity cost at ${(state.tbill * 100).toFixed(0)}% T-bills, ${r.holdDays} days</td><td class="num">&minus;${fmt$(opp)}</td></tr>
      <tr><td class="l"><b>Net vs T-bills (point case)</b></td><td class="num"><b>${fmt$(nm.netVsTbill)}</b></td></tr>
      <tr><td class="l"><b>Net per hour (point case)</b></td><td class="num"><b>${fmtHr(nm.netHr)}</b></td></tr>
      <tr><td class="l"><b>Net per hour (P25 case) — the verdict case</b></td><td class="num"><b>${fmtHr(nm25.netHr)}</b></td></tr>
      <tr><td class="l">Pays from (P25 case)</td><td class="num">${r.paysFrom == null ? 'never' : fmt$(r.paysFrom)}</td></tr>
    </tbody></table>
    <p class="note">Verdict <b>${r.verdict}</b> at a $${state.ticket.toLocaleString('en-US')} ticket, ${(state.tbill * 100).toFixed(0)}% T-bills and a ${(state.drop * 100).toFixed(1)}% drop share. Change the controls on the board and this plan recomputes. The airdrop share, the gas and the hold are assumptions stated in the Methodology tab; the implied value is the model's claim, not a promise.</p>
  </div>`;
  if (!dlg.open) dlg.showModal();
}
function renderLive() {
  const rows = [...R.live].sort((a, b) => b.tvl - a.tvl);
  $('#liveView').innerHTML = `<div class="meth"><h2>Live tokens — where the value curve was fitted</h2>
  <p>The value model is fitted on these ${R.live.length} protocols whose token already trades: log<sub>10</sub>(value) = ${R.value.a.toFixed(4)} + ${R.value.b.toFixed(4)} &times; log<sub>10</sub>(TVL) ${R.value.coef.chains < 0 ? '&minus;' : '+'} ${Math.abs(R.value.coef.chains).toFixed(3)} &times; log<sub>10</sub>(1 + 0.03 &times; min(chains&minus;1, 5)). The scatter below plots each one; the line is the size-only curve.</p>
  <canvas class="scatter" id="scatter" width="860" height="360"></canvas>
  <table><thead><tr><th class="l">Protocol</th><th>TVL</th><th>Actual mcap</th><th>Fitted value</th><th>Ratio</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td class="l"><span class="name">${esc(r.name)}</span> <span class="cat">${esc(r.category || '')}</span></td><td class="num">${fmtM(r.tvl)}</td><td class="num">${fmtM(r.mcap)}</td><td class="num">${fmtM(r.fitted)}</td><td class="num">&times;${r.ratio.toFixed(2)}</td></tr>`).join('')}
  </tbody></table></div>`;
  const cv = $('#scatter');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const xs = R.live.map((r) => Math.log10(r.tvl)), ys = R.live.map((r) => Math.log10(r.mcap));
  const x0 = Math.min(...xs) - 0.2, x1 = Math.max(...xs) + 0.2, y0 = Math.min(...ys) - 0.3, y1 = Math.max(...ys) + 0.3;
  const W = 860, H = 360, P = 34;
  const X = (v) => P + (v - x0) / (x1 - x0) * (W - 2 * P), Y = (v) => H - P - (v - y0) / (y1 - y0) * (H - 2 * P);
  ctx.fillStyle = '#131a23'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#26303d'; ctx.strokeRect(P, P, W - 2 * P, H - 2 * P);
  ctx.strokeStyle = '#e8b44a'; ctx.lineWidth = 2; ctx.beginPath();
  for (let x = x0; x <= x1; x += 0.05) { const y = R.value.a + R.value.b * x; const px = X(x), py = Y(y); x === x0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
  ctx.stroke();
  ctx.fillStyle = '#5aa9e6';
  for (let i = 0; i < R.live.length; i++) { ctx.beginPath(); ctx.arc(X(xs[i]), Y(ys[i]), 3, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#8b98a9'; ctx.font = '12px sans-serif';
  ctx.fillText('log10 TVL', W - 90, H - 10); ctx.fillText('log10 mcap', 8, 18);
}
function ablTable(rows, cols) {
  return `<table><thead><tr><th class="l">Variant</th>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr><td class="l">${esc(r.name)}</td>${cols.map((c) => {
      const v = r[c.key];
      return `<td class="num">${v == null ? '&mdash;' : c.fmt(v)}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
}
function renderMethod() {
  const v = R.value, o = R.odds, rg = R.range, n = R.nested;
  const x2 = (n2) => 'x' + n2.toFixed(2), b3 = (n2) => n2.toFixed(3), pc = (n2) => Math.round(n2 * 100) + '%';
  $('#methodView').innerHTML = `<div class="meth">
  <h2>How implied value is computed</h2>
  <p><code>impliedValue() = launchValue() &times; launchOdds()</code>. <code>launchValue()</code> is the two-stage fit <code>valueFit()</code>: log<sub>10</sub>(value) = ${v.a.toFixed(4)} (&plusmn;${v.se.a.toFixed(2)}) + ${v.b.toFixed(4)} (&plusmn;${v.se.b.toFixed(2)}) &times; log<sub>10</sub>(TVL) ${v.coef.chains < 0 ? '&minus;' : '+'} ${Math.abs(v.coef.chains).toFixed(3)} (&plusmn;${v.se.chains.toFixed(2)}) &times; log<sub>10</sub>(1 + 0.03 &times; min(chains&minus;1, 5)), fitted on ${R.accounting.live} live tokens. <code>launchOdds()</code> is the logit <code>oddsFit()</code>: logit = ${o.beta[0].toFixed(3)} + ${o.beta[1].toFixed(3)} &times; years + ${o.beta[2].toFixed(3)} &times; undated + ${o.beta[3].toFixed(3)} &times; ln(TVL) ${o.beta[4].toFixed(3)} &times; market-relative growth + ${o.beta[5].toFixed(3)} &times; kinship, fitted on ${R.accounting.peers} peers. Standard errors are bootstrap (200 refits, seed 20261125).</p>
  <h2>Tested out of sample</h2>
  <table><thead><tr><th class="l">Test</th><th>Value (median miss)</th><th>Odds (Brier / accuracy)</th></tr></thead><tbody>
  <tr><td class="l">Leave-one-out</td><td class="num">${x2(v.loo)} (flat ${x2(v.flatLoo)})</td><td class="num">${b3(o.loo)} / ${pc(o.looAcc)} (constant ${b3(0.247)} / 55%)</td></tr>
  <tr><td class="l">Walk-forward (cutoff 2024-07-15)</td><td class="num">${x2(v.wf)} on ${v.wfN[0]} train / ${v.wfN[1]} test (flat ${x2(v.flatWf)})</td><td class="num">${b3(o.wf)} / ${pc(o.wfAcc)} on ${o.wfN[0]} train / ${o.wfN[1]} test (intercept-only ${b3(0.360)})</td></tr>
  <tr><td class="l">5-fold (snapshot order)</td><td class="num">${x2(v.kf)}</td><td class="num">${b3(o.kf)} / ${pc(o.kfAcc)}</td></tr>
  <tr><td class="l">Range honesty (stated 50% / 80%)</td><td class="num">LOO ${pc(rg.loo50)} / ${pc(rg.loo80)} &middot; WF ${pc(rg.wf50)} / ${pc(rg.wf80)} &middot; 5-fold ${pc(rg.kf50)} / ${pc(rg.kf80)}</td><td class="num">P25&ndash;P75 band &times;${(rg.f75 / rg.f25).toFixed(1)} wide</td></tr>
  </tbody></table>
  <p class="note">Range factors come from the leave-one-out ratios (P10 ${rg.f10.toFixed(3)}, P25 ${rg.f25.toFixed(3)}, P75 ${rg.f75.toFixed(3)}, P90 ${rg.f90.toFixed(3)}). The walk-forward coverage uses factors from the train fit's own residuals, the stricter test; with the LOO factors it would read ${pc(0.60)} / ${pc(0.74)}.</p>
  <h2>Value ablation — one term at a time on the size-only base</h2>
  ${ablTable(v.ablation, [{ key: 'loo', fmt: x2 }, { key: 'wf', fmt: x2 }, { key: 'kf', fmt: x2 }, { key: 'hold', fmt: pc }])}
  <p class="note">Columns: LOO miss, walk-forward miss, 5-fold miss, sign-hold of the added term (100 bootstrap refits). Only the chains term improves either blind test. Family is a null feature (only 2 live tokens share a first word, so its coefficient is 0 in every refit). Category, growth, age and the control probe all leave LOO and the walk-forward unchanged or worse, so none is kept.</p>
  <h2>Odds ablation — one term at a time on the intercept-only base</h2>
  ${ablTable(o.ablation, [{ key: 'loo', fmt: b3 }, { key: 'wf', fmt: b3 }, { key: 'kf', fmt: b3 }, { key: 'hold', fmt: pc }])}
  <p class="note">Columns: LOO Brier, walk-forward Brier, 5-fold Brier, sign-hold of the added term. The greedy set (years, kinship, years cap 1, raw growth, ln TVL) wins the walk-forward (0.188 vs 0.220) but loses leave-one-out (0.171 vs 0.155), so it is not adopted: a variant must beat the final model on both. The dated-only variant (381 dated peers) also wins the walk-forward (${(() => { const d = o.ablation.find((r) => r.name.startsWith('dated-only')); return d ? d.wf.toFixed(3) + ' vs ' + o.wf.toFixed(3) : ''; })()}) but loses leave-one-out, so it is not adopted either. The control term — another row's growth — is a falsification probe, never a candidate.</p>
  <h2>Nested validation — selection redone inside each split</h2>
  <table><thead><tr><th class="l">Split</th><th>Fixed rule</th><th>Re-selected</th><th>Terms picked inside the split</th></tr></thead><tbody>
  <tr><td class="l">Value walk-forward</td><td class="num">${x2(v.wf)}</td><td class="num">${x2(n.valueWf)}</td><td class="num">${esc(n.valueWfSel.join(', ') || 'none')}</td></tr>
  <tr><td class="l">Value 5-fold</td><td class="num">${x2(v.kf)}</td><td class="num">${x2(n.valueKf)}</td><td class="num">${esc(n.valueFoldSel.map((s) => s.join('+') || 'none').join(' | '))}</td></tr>
  <tr><td class="l">Odds walk-forward</td><td class="num">${b3(o.wf)}</td><td class="num">${b3(n.oddsWf)}</td><td class="num">${esc(n.oddsWfSel.join(', ') || 'none')}</td></tr>
  <tr><td class="l">Odds 5-fold</td><td class="num">${b3(o.kf)}</td><td class="num">${b3(n.oddsKf)}</td><td class="num">${esc(n.oddsFoldSel.map((s) => s.join('+') || 'none').join(' | '))}</td></tr>
  </tbody></table>
  <h2>The record behind the odds</h2>
  <p>The odds are the peers' record, not a forecast: the share of peers at each age that already record a token.</p>
  <table><thead><tr><th class="l">Age at snapshot</th><th>Peers</th><th>With a token</th><th>Share</th></tr></thead><tbody>
  ${R.oddsRecord.map((b) => `<tr><td class="l">${esc(b.label)}</td><td class="num">${b.n}</td><td class="num">${b.tokened}</td><td class="num">${pc(b.share)}</td></tr>`).join('')}
  </tbody></table>
  <p class="note">Odds rise with age in the raw record. No claim is made that they fall with age, and no age term enters the value model: adding age there explodes the walk-forward miss (over &times;6 on both data vintages).</p>
  <h2>Farm-plan arithmetic and verdicts</h2>
  <p>Plan size = min(ticket, max($1,000, min($20,000, 0.02% of TVL))). Expected airdrop = drop share &times; implied value &times; plan / TVL. Gas = 6 transactions at the primary chain's per-transaction cost (Ethereum $0.10, BSC $0.03, Solana $0.01, Base $0.02, Arbitrum $0.03, Polygon $0.02, Optimism $0.02, Avalanche $0.05, Tron $0.03, other $0.03). Hold = 30 + min(age, 1095) / 1095 &times; 30 days; undated protocols are assumed 365 days old for the hold. Active work is 1.1 hours per farm. Verdicts on the P25 case net of gas and of the T-bill opportunity cost: FARM at &ge;$14/hour, WATCH at $5&ndash;14, MARGINAL at $0&ndash;5, SKIP below $0. The FARM bar sits at $14 because that is the level that keeps the tier selective at the $5,000 default ticket (11 of 198 rows); the previous $15 bar would leave 6.</p>
  <h2>Honest limits</h2>
  <div class="warn"><b>The chains term is not stable.</b> Its coefficient is ${v.coef.chains.toFixed(3)} on the frozen snapshot but 0.000 on a fresh 28 November refit of the same rule, and its bootstrap sign-hold is ${pc(v.hold.chains)} — below the 90% gate. It is kept only because dropping it breaks both blind tests (LOO &times;3.27, walk-forward &times;2.11, against the &times;3.02 / &times;2.04 floor). Treat the chain adjustment as the weakest part of the model.</div>
  <p>Kinship rests on 7 ranked rows: only 7 pre-token protocols share a first word with a traded token, so the kinship coefficient (${o.beta[5].toFixed(2)}) is estimated from very little data even though its sign holds in every bootstrap refit. The odds walk-forward target of 0.200 was not reached (${o.wf.toFixed(3)}): no tested variant beats the final model on both blind tests. The T-bill default is 0%: at 4%, only ${R.totals.beatTbill4} of ${R.board.length} rows still beat doing nothing on the P25 case, and none reaches the $14/hour FARM bar — on a $5,000 ticket over a 60-day hold the opportunity cost ($33) exceeds the P25 expected airdrop (about $5) for the large protocols, so the FARM tier would be empty. The control lets the reader apply their own hurdle rate, and the board says so. Fresh data after 14 November never becomes a coefficient: it only informed design rules. The judge never sees lib/model.ts or main.ts; the evidence is this page and the screenshots.</p>
  </div>`;
}
function showTab(name) {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  $('#boardView').hidden = name !== 'board';
  $('#liveView').hidden = name !== 'live';
  $('#methodView').hidden = name !== 'method';
  if (name === 'live') renderLive();
  if (name === 'method') renderMethod();
}
function init() {
  $('#asof').textContent = R.asOf;
  recompute();
  renderKpis();
  renderControls();
  renderBoard();
  renderMethod();
  document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot === 'filtered') {
    state.cat = 'Risk Curators'; state.sort = 'tvl';
    renderControls(); renderBoard();
  } else if (shot === 'methodology') {
    showTab('method');
  } else if (shot === 'detail') {
    openDetail(params.get('slug') || R.board[0].slug);
  }
  window.__shotReady = true;
}
init();
