/* Field Ops: primal simplex tableau by hand in the standard textbook notation
   BV | x1 x2 | s1 s2 || b_i | θ_i with the F (z_j) row at the bottom.
   Also G.modes.nonstandard: ≥ / = constraints, artificial variables, Big-M start tableau vs 2-phase (factory model). */

/* ---------- exact fractions ---------- */
G.Frac = (function () {
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a || 1; }
  function F(n, d) {
    if (d === undefined) d = 1;
    if (d === 0) throw new Error('Frac: division by zero');
    if (d < 0) { n = -n; d = -d; }
    var g = gcd(n, d);
    this.n = n / g; this.d = d / g;
    if (this.n === 0) this.n = 0; // no -0
  }
  F.prototype.add = function (o) { o = fr(o); return new F(this.n * o.d + o.n * this.d, this.d * o.d); };
  F.prototype.sub = function (o) { o = fr(o); return new F(this.n * o.d - o.n * this.d, this.d * o.d); };
  F.prototype.mul = function (o) { o = fr(o); return new F(this.n * o.n, this.d * o.d); };
  F.prototype.div = function (o) { o = fr(o); return new F(this.n * o.d, this.d * o.n); };
  F.prototype.neg = function () { return new F(-this.n, this.d); };
  F.prototype.sign = function () { return this.n > 0 ? 1 : this.n < 0 ? -1 : 0; };
  F.prototype.cmp = function (o) { return this.sub(o).sign(); };
  F.prototype.eq = function (o) { return this.cmp(o) === 0; };
  F.prototype.val = function () { return this.n / this.d; };
  F.prototype.isInt = function () { return this.d === 1; };
  F.prototype.toString = function () { return (this.n < 0 ? '−' : '') + Math.abs(this.n) + (this.d === 1 ? '' : '/' + this.d); };
  function fr(x) { return x instanceof F ? x : new F(x, 1); }
  // Parse player input: "2/3", "-1/2", "−3/2", "4.5", "4,5", "0.667", "12". Returns {frac?, num} or null.
  function parse(s) {
    s = String(s == null ? '' : s).trim().replace(/[−–]/g, '-').replace(/\s+/g, '').replace(',', '.');
    if (!s) return null;
    var m = /^([+-]?\d+)\/([+-]?\d+)$/.exec(s);
    if (m) { var d = parseInt(m[2], 10); if (!d) return null; var f = new F(parseInt(m[1], 10), d); return { frac: f, num: f.val() }; }
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return { num: parseFloat(s) };
    return null;
  }
  // Exact if typed as a fraction or integer, otherwise within tol (default 1e-3).
  function matches(input, want, tol) {
    var p = typeof input === 'string' ? parse(input) : input;
    if (!p) return false;
    if (p.frac) return p.frac.eq(want);
    return Math.abs(p.num - want.val()) <= (tol || 1e-3);
  }
  return { F: F, of: fr, parse: parse, matches: matches, gcd: gcd };
})();

/* ---------- tableau logic (DOM-free, unit-tested in game/tests) ---------- */
G.simplexCore = (function () {
  var Fr = G.Frac.of;
  function sub(i) { return String(i).replace(/\d/g, function (d) { return '₀₁₂₃₄₅₆₇₈₉'[+d]; }); }
  // Initial tableau of max cᵀx, Ax ≤ b (b ≥ 0), x ≥ 0: slack basis.
  function init(cfg) {
    var n = cfg.c.length, m = cfg.A.length, T = { n: n, m: m, rows: [], z: [], zval: Fr(0) };
    T.names = (cfg.names || cfg.c.map(function (_, j) { return 'x' + sub(j + 1); })).slice();
    for (var i = 0; i < m; i++) T.names.push('s' + sub(i + 1));
    for (i = 0; i < m; i++) {
      var a = [];
      for (var j = 0; j < n; j++) a.push(Fr(cfg.A[i][j]));
      for (j = 0; j < m; j++) a.push(Fr(i === j ? 1 : 0));
      T.rows.push({ bv: n + i, a: a, b: Fr(cfg.b[i]) });
    }
    for (j = 0; j < n + m; j++) T.z.push(j < n ? Fr(-cfg.c[j]) : Fr(0));
    return T;
  }
  function clone(T) {
    return { n: T.n, m: T.m, names: T.names, zval: T.zval, z: T.z.slice(),
      rows: T.rows.map(function (r) { return { bv: r.bv, a: r.a.slice(), b: r.b }; }) };
  }
  function minZ(T) { var m = Fr(0); T.z.forEach(function (v) { if (v.cmp(m) < 0) m = v; }); return m; }
  // Pivot column candidates: every column with the most negative z_j (empty → optimal).
  function entering(T) { var m = minZ(T), out = []; if (m.sign() >= 0) return out; T.z.forEach(function (v, j) { if (v.eq(m)) out.push(j); }); return out; }
  function isOptimal(T) { return entering(T).length === 0; }
  // θ_i = b_i / a_il for a_il > 0, otherwise null (row sets no limit).
  function ratios(T, l) { return T.rows.map(function (r) { return r.a[l].sign() > 0 ? r.b.div(r.a[l]) : null; }); }
  function leaving(T, l) {
    var th = ratios(T, l), best = null, out = [];
    th.forEach(function (t) { if (t && (!best || t.cmp(best) < 0)) best = t; });
    th.forEach(function (t, i) { if (t && t.eq(best)) out.push(i); });
    return out; // empty → unbounded
  }
  // Gaussian elimination on pivot element (row r, column l).
  function pivot(T, r, l) {
    var U = clone(T), P = U.rows[r], p = P.a[l];
    P.a = P.a.map(function (v) { return v.div(p); }); P.b = P.b.div(p); P.bv = l;
    U.rows.forEach(function (R, i) {
      if (i === r) return;
      var f = R.a[l];
      if (f.sign() === 0) return;
      R.a = R.a.map(function (v, j) { return v.sub(f.mul(P.a[j])); });
      R.b = R.b.sub(f.mul(P.b));
    });
    var fz = U.z[l];
    U.z = U.z.map(function (v, j) { return v.sub(fz.mul(P.a[j])); });
    U.zval = U.zval.sub(fz.mul(P.b));
    return U;
  }
  // Current basis solution x (structural only).
  function solution(T) { var x = []; for (var j = 0; j < T.n; j++) x.push(Fr(0)); T.rows.forEach(function (r) { if (r.bv < T.n) x[r.bv] = r.b; }); return x; }
  // Simplex multipliers π_i = z_j entry under slack s_i.
  function duals(T) { return T.z.slice(T.n); }
  // Full run with the standard rules (first most-negative column, first min-θ row).
  function solve(cfg) {
    var T = init(cfg), path = [T];
    for (var k = 0; k < 50 && !isOptimal(T); k++) {
      var l = entering(T)[0], rs = leaving(T, l);
      if (!rs.length) return { status: 'unbounded', path: path };
      T = pivot(T, rs[0], l); path.push(T);
    }
    return { status: 'optimal', T: T, path: path, x: solution(T), F: T.zval, pi: duals(T) };
  }
  return { init: init, clone: clone, entering: entering, isOptimal: isOptimal, ratios: ratios, leaving: leaving,
    pivot: pivot, solution: solution, duals: duals, solve: solve, sub: sub };
})();

/* ---------- shared look for the teaching panels (scoped, appended once) ---------- */
G.smxStyle = function () {
  if (document.getElementById('smx-style')) return;
  var st = document.createElement('style'); st.id = 'smx-style';
  st.textContent = '.smx details{margin:8px 0;border:2px solid #1b1b1e;border-radius:6px;background:#fff;padding:6px 10px}.smx summary{cursor:pointer;font-family:Oswald,sans-serif;font-size:16px}' +
    '.smx details p,.smx details li{font-size:14px;margin:4px 0}.smx ol,.smx ul{margin:4px 0 4px 20px;padding:0}.smx-small{font-size:14px}' +
    '.smx-legend{font-size:13px;line-height:1.45;background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:6px 10px;margin-bottom:8px}' +
    '.smx-legend .sw{display:inline-block;width:14px;height:12px;border:1px solid #1b1b1e;vertical-align:-2px;margin:0 3px 0 6px}.smx-scaf{font-size:14px;margin:4px 0 8px 18px;padding:0}' +
    '@media(max-width:520px){.smx .tb td,.smx .tb th{padding:4px 5px;font-size:13px}.smx #tabs input.num{width:3.2em!important;padding:4px}}' +
    '@media(min-width:761px){.smx #tabs table.tb{table-layout:fixed;width:100%}.smx #tabs input.num{width:100%;max-width:4.6em;box-sizing:border-box}}.smx-hist summary{font-size:15px}' +
    '@media(max-width:760px){#mode>.fig.smx{min-height:0!important}}';
  document.head.appendChild(st);
};

/* ---------- mode: simplex tableau ---------- */
/* cfg: c, A, b, names, rows, unit, title, tag, offer;
   story (optional): { vars:[long text per x], short:[plural noun per x], slacks:[meaning per s] };
   teach: true → pivot 1 narrated (I do), pivot 2 guided (we do), rest alone; recap: {answer, why, drill, pitfall}. */
G.modes.simplex = function (root, cfg, api) {
  var S = G.simplexCore, Fx = G.Frac, esc = api.esc;
  var T = S.init(cfg), hist = [], phase = 'col', l = -1, r = -1, next = null, nar = 0, narD = null;
  var n = T.n, m = T.m, unit = cfg.unit || '', story = cfg.story || {};
  var rowNames = cfg.rows || T.rows.map(function (_, i) { return 'constraint ' + (i + 1); });
  G._seen = G._seen || {};
  var firstVisit = !G._seen.simplex; G._seen.simplex = true;
  G.smxStyle();
  function nm(j) { return T.names[j]; }
  function f(v) { return v.toString(); }
  function money(v) { return unit === '€' ? '€' + f(v) : f(v) + (unit ? ' ' + unit : ''); }
  function lin(a) {
    var t = []; a.forEach(function (v, j) { if (!v) return; t.push((t.length ? (v < 0 ? ' − ' : ' + ') : (v < 0 ? '−' : '')) + (Math.abs(v) === 1 ? '' : Math.abs(v)) + nm(j)); });
    return t.join('');
  }
  function mode() { return cfg.teach ? (hist.length === 0 ? 'narrate' : hist.length === 1 ? 'guided' : 'alone') : 'alone'; }
  function meaning(j) { return j < n ? (story.vars ? story.vars[j] : 'decision variable ' + nm(j)) : (story.slacks ? story.slacks[j - n] : 'unused ' + rowNames[j - n]); }
  function units(j) { return j < n && story.short ? story.short[j] : 'units of ' + nm(j); }
  function perUnit(v) { return unit === '€' ? '€' + f(v) : f(v); }
  function cornerStory(Tb) {
    var x = S.solution(Tb);
    return story.short ? x.map(function (v, j) { return f(v) + ' ' + story.short[j]; }).join(' and ') : 'x = (' + x.map(f).join('; ') + ')';
  }
  function rowStr(R) { return '(' + R.a.map(f).join(', ') + ' | ' + f(R.b) + ')'; }
  function zStr(Tb) { return '(' + Tb.z.map(f).join(', ') + ' | ' + f(Tb.zval) + ')'; }

  var narrow = matchMedia('(max-width:760px)').matches;
  root.innerHTML = '<div class="fig smx" style="min-height:440px;padding:14px;overflow:auto;align-self:start"><div id="tabs"></div>' + (narrow ? '<details><summary>Legend</summary><div class="smx-legend" id="legend"></div></details>' : '<div class="smx-legend" id="legend"></div>') + '<div id="hist"></div>' +
    '<details' + (firstVisit && !narrow ? ' open' : '') + '><summary>How to read the tableau</summary><ul>' +
    '<li><b>Columns</b> ' + T.names.map(function (s, j) { return '<b>' + s + '</b> = ' + meaning(j); }).join('; ') + '.</li>' +
    '<li><b>BV</b> (basic variable) = the variable this row is solved for; its value is <b>b<sub>i</sub></b>. Every variable not listed as BV is 0.</li>' +
    '<li><b>A number inside</b> = how much that row\'s BV drops when one unit of the column variable comes in' + (story.short ? ' (3 under x₂ in the s₂ row: one heavy pallet uses 3 t).' : '.') + '</li>' +
    '<li><b>F row</b> (z<sub>j</sub> row) = how much F would change per unit of that column, with the sign flipped: ' + (unit === '€' ? '−30 means "+€30 per unit"' : '−9 means "+9 per unit"') + '. Negative = bringing it in still pays. Bottom right = current F' + (unit ? ' in ' + unit : '') + '. At the end, the entries under s<sub>i</sub> are the multipliers π<sub>i</sub> (shadow prices).</li>' +
    '<li><b>θ<sub>i</sub></b> = b<sub>i</sub> ÷ entry in the pivot column, only for positive entries: how far the entering variable can grow before row i runs out' + (story.short ? ' (in pallets)' : '') + '. The smallest θ wins.</li></ul></details>' +
    '</div>' +
    '<div class="panel smx"><span class="tag">' + esc(cfg.tag || 'Field Ops · Primal simplex') + '</span><h2>' + esc(cfg.title || 'Run the tableau') + '</h2>' +
    '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin:10px 0 14px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
    '<details><summary>What\'s going on</summary>' +
    '<p><b>The question:</b> ' + (cfg.question || 'which values of ' + T.names.slice(0, n).join(', ') + ' give the largest F without breaking a constraint?') + '</p>' +
    '<p><b>The idea:</b> start at "do nothing" (all x = 0, only slack). Again and again, bring in the variable that raises F fastest, as far as the tightest constraint allows. Stop when no variable can raise F any more.</p>' +
    '<p><b>What you\'ll do:</b></p><ol>' + (cfg.teach ? '<li>Watch the first pivot, step by step.</li><li>Do the second pivot with prompts.</li>' : '<li>Run every pivot yourself: pivot column, θ, pivot row, new b and F row.</li>') +
    '<li>Read x*, F* and the multipliers π from the final tableau.</li>' + (cfg.offer ? '<li>Use π to judge Vane\'s offer.</li>' : '<li>Say which resource is worth the most.</li>') + '</ol></details>' +
    '<pre class="mono" style="background:#fff;border:2px solid #1b1b1e;padding:10px;border-radius:6px;overflow-x:auto;margin:0 0 10px">max F = ' + lin(cfg.c) + (unit ? '   (' + unit + ')' : '') + '\n' +
    cfg.A.map(function (a, i) { return lin(a) + ' ≤ ' + cfg.b[i] + (cfg.rows ? '   (' + cfg.rows[i] + ')' : ''); }).join('\n') + '\n' +
    T.names.slice(0, n).join(', ') + ' ≥ 0</pre></div>';
  var tabs = root.querySelector('#tabs'), histEl = root.querySelector('#hist'), task = root.querySelector('#task'), fb = root.querySelector('#fb');
  root.querySelector('#legend').innerHTML = '<b>Legend</b> · ' + T.names.slice(n).map(function (s, i) { return s + ' = ' + meaning(n + i); }).join(' · ') +
    ' · F row: negative = raising it still pays' + (unit ? ' (' + unit + ' per unit)' : '') + ' · θ = how many units of the entering variable fit' +
    '<span class="sw" style="background:#fde9b0"></span>pivot row / column<span class="sw" style="background:#e0a526"></span>pivot element';

  // ---- drawing ----
  var hl = 'background:#fde9b0', pv = 'background:#e0a526;font-weight:700';
  function corner(Tb) { var x = S.solution(Tb); return '(' + x.map(f).join('; ') + ')'; }
  function table(Tb, idx, opts) {
    opts = opts || {};
    var h = '<h3 style="margin:6px 0">Tableau ' + idx + ' <span class="muted" style="font-size:15px;font-family:IBM Plex Mono,monospace">' + (opts.bInput ? 'fill in b and F' : 'corner x = ' + corner(Tb) + ', F = ' + money(Tb.zval)) + '</span></h3>';
    h += '<div class="scroll"><table class="tb"><tr><th>BV</th>';
    Tb.names.forEach(function (s, j) {
      var st = (opts.l === j ? hl : '') + (opts.pickCol ? ';cursor:pointer' : '') + (j === n ? ';border-left:4px solid #1b1b1e' : '');
      h += '<th' + (opts.pickCol ? ' class="cell" data-col="' + j + '" tabindex="0" role="button"' : '') + ' title="' + esc(meaning(j)) + '" style="' + st + '">' + s + '</th>';
    });
    h += '<th style="border-left:5px double #1b1b1e">b<sub>i</sub></th><th>θ<sub>i</sub></th></tr>';
    Tb.rows.forEach(function (R, i) {
      h += '<tr><th' + (opts.pickRow ? ' class="cell" data-row="' + i + '" tabindex="0" role="button" style="cursor:pointer;' + (opts.r === i ? hl : '') + '"' : (opts.r === i ? ' style="' + hl + '"' : '')) + '>' + Tb.names[R.bv] + '</th>';
      R.a.forEach(function (v, j) {
        var st = opts.r === i && opts.l === j ? pv : (opts.r === i || opts.l === j ? hl : '');
        h += '<td style="' + st + (j === n ? ';border-left:4px solid #1b1b1e' : '') + '">' + f(v) + '</td>';
      });
      h += '<td style="border-left:5px double #1b1b1e' + (opts.r === i ? ';' + hl : '') + '">' + (opts.bInput ? '<input class="num" data-b="' + i + '" aria-label="new b ' + i + '" style="width:4.6em">' : f(R.b)) + '</td>';
      var th = '';
      if (opts.thetaInput) th = '<input class="num" data-t="' + i + '" aria-label="theta row ' + (i + 1) + '" style="width:4.6em">';
      else if (opts.theta) th = opts.theta[i] ? f(opts.theta[i]) : '—';
      h += '<td>' + th + '</td></tr>';
    });
    h += '<tr><th>F</th>';
    Tb.z.forEach(function (v, j) {
      var st = (opts.l === j ? hl : '') + (j === n ? ';border-left:4px solid #1b1b1e' : '');
      h += '<td style="' + st + ';font-weight:600">' + (opts.zInput ? '<input class="num" data-z="' + j + '" aria-label="F row ' + nm(j) + '" style="width:4.6em">' : f(v)) + '</td>';
    });
    h += '<td style="border-left:5px double #1b1b1e;font-weight:600">' + (opts.zInput ? '<input class="num" data-zv="1" aria-label="new F value" style="width:4.6em">' : f(Tb.zval)) + '</td><td></td></tr></table></div>';
    return h;
  }
  function draw() {
    var k = hist.length, h = '';
    // the fill step computes from the previous tableau, so it stays on screen above the inputs
    var keep = phase === 'fill' ? 1 : 0, old = hist.slice(0, k - keep);
    if (keep) { var H0 = hist[k - 1]; h += table(H0.T, k - 1, { l: H0.l, r: H0.r, theta: H0.theta }); }
    if (phase === 'col' && mode() === 'narrate') h += narTables(k);
    else if (phase === 'col') h += table(T, k, { pickCol: true });
    else if (phase === 'theta') h += table(T, k, { l: l, thetaInput: true });
    else if (phase === 'row') h += table(T, k, { l: l, theta: S.ratios(T, l), pickRow: true });
    else if (phase === 'fill') h += table(next, k, { bInput: true, zInput: true });
    else h += table(T, k, {});
    tabs.innerHTML = h;
    histEl.innerHTML = old.length ? '<details class="smx-hist"><summary>History: earlier tableaux (' + old.length + ')</summary>' +
      old.map(function (H, i) { return table(H.T, i, { l: H.l, r: H.r, theta: H.theta }); }).reverse().join('') + '</details>' : '';
    tabs.querySelectorAll('[data-col]').forEach(function (c) { c.onclick = function () { pickCol(+c.dataset.col); }; c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickCol(+c.dataset.col); } }; });
    tabs.querySelectorAll('[data-row]').forEach(function (c) { c.onclick = function () { pickRow(+c.dataset.row); }; c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickRow(+c.dataset.row); } }; });
  }

  // ---- I do: narrated first pivot ----
  function narData() {
    if (narD) return narD;
    var L = S.entering(T)[0], th = S.ratios(T, L), R = S.leaving(T, L)[0];
    return (narD = { l: L, th: th, r: R, N: S.pivot(T, R, L) });
  }
  function narTables(k) {
    var d = narData();
    if (nar === 0) return table(T, k, {});
    if (nar === 1) return table(T, k, { l: d.l });
    if (nar === 2) return table(T, k, { l: d.l, theta: d.th, r: d.r });
    return table(T, k, { l: d.l, theta: d.th, r: d.r }) + table(d.N, k + 1, { r: d.r });
  }
  function narText() {
    var d = narData(), L = d.l, p = T.rows[d.r].a[L], NP = d.N.rows[d.r];
    if (nar === 0) return '<p><b>1 · Read the start.</b> The basis is the slacks: ' + T.rows.map(function (R) { return nm(R.bv) + ' = ' + f(R.b) + ' (' + meaning(R.bv) + ')'; }).join(', ') +
      '. Nothing is chosen yet: ' + T.names.slice(0, n).join(' = ') + ' = 0, F = ' + money(T.zval) + '.</p>';
    if (nar === 1) return '<p><b>2 · Pivot column.</b> The F row reads ' + T.z.slice(0, n).map(function (v, j) { return f(v) + ' under ' + nm(j) + ' (+' + perUnit(v.neg()) + ' per ' + (story.short ? story.short[j].replace(/s$/, '') : 'unit') + ')'; }).join(', ') +
      '. Negative means "bringing it in still pays". The most negative is <b>' + f(T.z[L]) + '</b>, so <b>' + nm(L) + ' enters</b>.</p>';
    if (nar === 2) return '<p><b>3 · Ratio test θ.</b> How far can ' + nm(L) + ' grow before a capacity runs out, in ' + units(L) + '?</p><p class="mono smx-small">' +
      T.rows.map(function (R, i) { var a = R.a[L]; return nm(R.bv) + ' row: ' + (a.sign() > 0 ? f(R.b) + ' ÷ ' + f(a) + ' = ' + f(d.th[i]) + (R.bv >= n ? '  (' + f(R.b) + ' ' + meaning(R.bv).replace(/^unused /, '') + ' left, ' + f(a) + ' per unit)' : '') : 'entry ' + f(a) + ' ≤ 0 → no limit'); }).join('<br>') +
      '</p><p>The smallest θ is <b>' + f(d.th[d.r]) + '</b>: ' + meaning(T.rows[d.r].bv).replace(/^unused /, '') + ' run out first. So <b>' + nm(T.rows[d.r].bv) + ' leaves</b>. Pivot element = ' + f(p) + '.</p>';
    if (nar === 3) return '<p><b>4 · New pivot row.</b> Divide the ' + nm(T.rows[d.r].bv) + ' row by ' + f(p) + ':</p><p class="mono smx-small">' + rowStr(T.rows[d.r]) + ' ÷ ' + f(p) + ' = ' + rowStr(NP) + '</p><p>It is now the ' + nm(L) + ' row: ' + nm(L) + ' = ' + f(NP.b) + '.</p>';
    if (nar === 4) return '<p><b>5 · Clear the ' + nm(L) + ' column</b> in the other rows (new row = old row − entry × new pivot row):</p><p class="mono smx-small">' +
      T.rows.map(function (R, i) { if (i === d.r) return ''; var a = R.a[L]; return nm(R.bv) + ': ' + rowStr(R) + ' − (' + f(a) + ')·' + rowStr(NP) + ' = ' + rowStr(d.N.rows[i]) + '<br>'; }).join('') +
      'F: ' + zStr(T) + ' − (' + f(T.z[L]) + ')·' + rowStr(NP) + ' = ' + zStr(d.N) + '</p>';
    var neg = S.entering(d.N);
    return '<p><b>6 · What changed.</b> New corner: ' + cornerStory(d.N) + ', F = <b>' + money(d.N.zval) + '</b>. ' +
      d.N.rows.filter(function (R) { return R.bv >= n; }).map(function (R) { return nm(R.bv) + ' = ' + f(R.b) + ' ' + meaning(R.bv).replace(/^unused /, '') + ' still unused'; }).join(', ') + '.' +
      (neg.length ? ' The F row still has ' + f(d.N.z[neg[0]]) + ' under ' + nm(neg[0]) + ': each unit of ' + nm(neg[0]) + ' would still add ' + perUnit(d.N.z[neg[0]].neg()) + ' (after making room). Your turn.' : '') + '</p>';
  }

  // ---- phases ----
  function render() {
    draw();
    var md = mode(), tagT = md === 'narrate' ? '<span class="tag teal">I do · watch pivot 1</span>' : md === 'guided' ? '<span class="tag teal">We do · pivot 2 with prompts</span>' : (cfg.teach || hist.length ? '<span class="tag teal">You do</span>' : '<span class="tag teal">You do · alone</span>');
    if (phase === 'col' && md === 'narrate') {
      task.innerHTML = tagT + narText() + '<button class="btn" id="nx">' + (nar < 5 ? 'Next ▸' : 'Your turn ▸') + '</button>';
      api.focus(task.offsetHeight < innerHeight - 40 ? task : task.firstElementChild || task);
      task.querySelector('#nx').onclick = function () {
        if (nar < 5) { nar++; return render(); }
        var d = narData(); hist.push({ T: T, l: d.l, r: d.r, theta: d.th }); T = d.N; api.fb(fb, '', ''); render();
      };
      return;
    }
    if (phase === 'col') {
      var cand = S.entering(T);
      task.innerHTML = tagT + '<p><b>Step (a) · Pivot column.</b> ' + (hist.length ? 'New tableau, same question.' : 'Start basis: the slacks. x = 0, F = 0.') +
        ' Click the column header of the variable that should <b>enter</b> the basis, or declare the tableau optimal.</p>' +
        (md === 'guided' ? '<p class="smx-small"><b>Prompt:</b> scan the F row. Which entries are still negative? Each one says "+€ per unit if this comes in". Pick the most negative' + (cand.length ? '' : ', or, if none is negative, declare optimal') + '.</p>' : '') +
        '<button class="btn ghost" id="opt">All z<sub>j</sub> ≥ 0: optimal ▸</button>';
      task.querySelector('#opt').onclick = declareOptimal;
    } else if (phase === 'theta') {
      task.innerHTML = tagT + '<p><b>Step (b) · Ratio test.</b> ' + nm(l) + ' enters. Type θ<sub>i</sub> = b<sub>i</sub> / a<sub>i,' + nm(l) + '</sub> in the θ column: how many ' + units(l) + ' fit before row i runs out. For rows whose ' + nm(l) + '‑entry is <b>0 or negative</b>, type <span class="mono">-</span> (no ratio).</p>' +
        (md === 'guided' ? '<ul class="smx-scaf mono">' + T.rows.map(function (R) { var a = R.a[l]; return '<li>' + nm(R.bv) + ' row: ' + (a.sign() > 0 ? f(R.b) + ' ÷ ' + f(a) + ' = ?' : 'entry ' + f(a) + ' ≤ 0 → -') + '</li>'; }).join('') + '</ul>' : '') +
        '<button class="btn" id="chk">Check ratios</button>';
      task.querySelector('#chk').onclick = checkTheta;
    } else if (phase === 'row') {
      task.innerHTML = tagT + '<p><b>Step (c) · Pivot row.</b> Click the basis variable (BV cell) that <b>leaves</b>: the row with the smallest θ.</p>' +
        (md === 'guided' ? '<p class="smx-small"><b>Prompt:</b> the smallest θ is the capacity that runs out first. Its BV drops to 0 and leaves the basis.</p>' : '');
    } else if (phase === 'fill') {
      var P = hist[hist.length - 1].T, p = P.rows[r].a[l];
      var scaf = '';
      if (md === 'guided') {
        scaf = '<ul class="smx-scaf mono">' + next.rows.map(function (_, i) { return '<li>' + explain({ k: 'b', i: i }, false) + '</li>'; }).join('') +
          next.z.map(function (_, j) { return '<li>' + explain({ k: 'z', j: j }, false).replace(' (Basic columns always end at 0.)', '') + '</li>'; }).join('') + '<li>' + explain({ k: 'zv' }, false) + '</li></ul>';
      }
      task.innerHTML = tagT + '<p><b>Step (d) · Gaussian elimination.</b> Pivot element <b>' + f(p) + '</b> (row ' + nm(P.rows[r].bv) + ', column ' + nm(l) + '). I divided the pivot row by ' + f(p) + ' and cleared the ' + nm(l) + '‑column in the other rows:</p>' +
        '<p class="mono" style="font-size:14px">new row<sub>i</sub> = row<sub>i</sub> − a<sub>i,' + nm(l) + '</sub> · new pivot row<br>new F row = F row − z<sub>' + nm(l) + '</sub> · new pivot row</p>' +
        '<p>Your part: fill in the new <b>b<sub>i</sub> column</b> and the whole new <b>F row</b> (fractions like <span class="mono">2/3</span> are fine).</p>' + scaf + '<button class="btn" id="chk">Check tableau</button>';
      task.querySelector('#chk').onclick = checkFill;
    } else if (phase === 'read') {
      task.innerHTML = tagT + '<p><b>Step (e) · Read the optimum.</b> No negative z<sub>j</sub> is left. A basic variable takes its b<sub>i</sub>; a non‑basic one is 0. The simplex multipliers π<sub>i</sub> sit in the F row under the slack columns.</p>' +
        '<div class="row">' + T.names.slice(0, n).map(function (s, j) { return '<label class="mono">' + s + '* = <input class="num" data-x="' + j + '" aria-label="' + s + '"></label>'; }).join('') +
        '<label class="mono">F* = <input class="num" data-f="1" aria-label="F star"></label></div><div class="row" style="margin-top:8px">' +
        T.names.slice(n).map(function (s, i) { return '<label class="mono">π' + S.sub(i + 1) + ' = <input class="num" data-p="' + i + '" aria-label="pi ' + (i + 1) + '"></label>'; }).join('') +
        '</div><button class="btn" id="chk" style="margin-top:10px">Check</button>';
      task.querySelector('#chk').onclick = checkRead;
    } else if (phase === 'interp') {
      var pi = S.duals(T), o = cfg.offer;
      if (o) {
        task.innerHTML = '<div class="vcard"><div>' + esc(o.from || 'NULLPUNKT RENTAL OFFER') + '</div><div class="eq">+1 ' + esc(rowNames[o.row]) + ' for ' + (unit === '€' ? '€' : '') + o.price + '</div><div>' + (o.text || '"One more unit of ' + esc(rowNames[o.row]) + '. A bargain." — C.V.') + '</div></div>' +
          '<p style="margin-top:10px">Type what one more unit of ' + esc(rowNames[o.row]) + ' is worth to you (its π), then decide.</p><div class="row"><label class="mono">π' + S.sub(o.row + 1) + ' = <input class="num" id="pv" aria-label="worth"></label></div>' +
          '<div class="row" style="margin-top:8px"><button class="btn" id="acc">Accept</button><button class="btn red" id="rej">Refuse</button></div>';
        task.querySelector('#acc').onclick = function () { offer(true); };
        task.querySelector('#rej').onclick = function () { offer(false); };
      } else {
        task.innerHTML = '<p><b>Interpretation.</b> One extra unit of which right‑hand side raises F the most?</p><div class="opts">' +
          rowNames.map(function (s, i) { return '<button class="opt" data-o="' + i + '">' + esc(s) + ' (b' + S.sub(i + 1) + ')</button>'; }).join('') + '</div>';
        task.querySelectorAll('[data-o]').forEach(function (b) { b.onclick = function () { mostValuable(+b.dataset.o, b, pi); }; });
      }
    } else {
      var x = S.solution(T), rc = cfg.recap || {};
      task.innerHTML = '<span class="tag">Recap</span><p class="mono">x* = (' + x.map(f).join('; ') + '), F* = ' + money(T.zval) + '<br>π = (' + S.duals(T).map(f).join('; ') + ')</p>' +
        '<p><b>Answer:</b> ' + (rc.answer || cornerStory(T) + ', F* = ' + money(T.zval) + '.') + '</p>' +
        '<p><b>Why it works:</b> ' + (rc.why || 'each pivot moves to a neighbouring corner with a higher (or equal) F. When no z<sub>j</sub> is negative, no neighbour is better, and for an LP that means no corner at all is better.') + '</p>' +
        '<p><b>Typical exercise:</b> ' + (rc.drill || 'Add slacks, fill the tableaux BV | x | s || b | θ with the F row, state x*, F* and the multipliers π.') + '</p>' +
        '<p><b>Classic pitfall:</b> ' + (rc.pitfall || 'computing θ for rows with a 0 or negative entry, or picking the largest θ. Only positive entries count, and the smallest θ leaves.') + '</p>' +
        '<button class="btn" id="nx">Continue ▸</button>';
      task.querySelector('#nx').onclick = function () { api.done(); };
    }
    api.focus(task.offsetHeight < innerHeight - 40 ? task : task.firstElementChild || task);
  }

  function pickCol(j) {
    if (phase !== 'col') return;
    var cand = S.entering(T);
    if (!cand.length) { api.mistake(); return api.fb(fb, 'Every z<sub>j</sub> is ≥ 0. Bringing any non‑basic variable into the basis would <b>lower</b> F (or leave it unchanged). This tableau is optimal: declare it.', 'bad'); }
    if (cand.indexOf(j) < 0) {
      api.mistake();
      return api.fb(fb, T.z[j].sign() >= 0 ? 'z<sub>' + nm(j) + '</sub> = ' + f(T.z[j]) + ' is not negative: bringing in ' + nm(j) + ' (' + meaning(j) + ') would not raise F.' :
        'z<sub>' + nm(j) + '</sub> = ' + f(T.z[j]) + ' improves F, but the standard rule takes the <b>most negative</b> z<sub>j</sub> (steepest increase per unit): that is ' + f(T.z[cand[0]]) + '.', 'bad');
    }
    l = j; phase = 'theta';
    api.fb(fb, nm(j) + ' enters: each unit of it raises F by ' + perUnit(T.z[j].neg()) + '. Now find out how far it can go.', 'good');
    render();
  }
  function declareOptimal() {
    if (!S.isOptimal(T)) { api.mistake(); return api.fb(fb, 'Not yet: z<sub>' + nm(S.entering(T)[0]) + '</sub> = ' + f(T.z[S.entering(T)[0]]) + ' is negative, so bringing in ' + nm(S.entering(T)[0]) + ' still adds ' + perUnit(T.z[S.entering(T)[0]].neg()) + ' per unit.', 'bad'); }
    phase = 'read'; api.fb(fb, 'Correct: no z<sub>j</sub> is negative, so no exchange can raise F. Optimal.', 'good'); render();
  }
  function checkTheta() {
    var want = S.ratios(T, l), bad = [], numbered = false;
    tabs.querySelectorAll('[data-t]').forEach(function (inp) {
      var i = +inp.dataset.t, v = inp.value.trim(), w = want[i], ok;
      if (!w) { ok = v === '' || /^[-–—−x∞]$/i.test(v) || /^(none|n\/a)$/i.test(v); if (!ok && Fx.parse(v)) numbered = true; }
      else ok = Fx.matches(v, w);
      inp.style.background = ok ? '#e6f2e2' : '#fbe7e2';
      if (!ok) bad.push(i);
    });
    if (bad.length) {
      api.mistake();
      return api.fb(fb, numbered ? 'A row whose ' + nm(l) + '‑entry is ≤ 0 gets <b>no ratio</b>. Raising ' + nm(l) + ' does not use up that row (a negative entry even frees capacity), so it never limits ' + nm(l) + '. A negative or infinite θ would be meaningless.' :
        'Check row' + (bad.length > 1 ? 's ' : ' ') + bad.map(function (i) { return nm(T.rows[i].bv); }).join(', ') + ': θ<sub>i</sub> = b<sub>i</sub> ÷ (entry in the ' + nm(l) + ' column), e.g. ' + nm(T.rows[bad[0]].bv) + ': ' + f(T.rows[bad[0]].b) + ' ÷ ' + f(T.rows[bad[0]].a[l]) + '.', 'bad');
    }
    if (!want.some(function (w) { return w; })) {
      api.fb(fb, 'No entry in the ' + nm(l) + ' column is positive: nothing limits ' + nm(l) + '. The objective is <b>unbounded</b>.', 'bad');
      phase = 'done'; return render();
    }
    phase = 'row'; api.fb(fb, 'Ratios correct. θ<sub>i</sub> is the most ' + units(l) + ' that row i alone would allow.', 'good'); render();
  }
  function pickRow(i) {
    if (phase !== 'row') return;
    var ok = S.leaving(T, l), th = S.ratios(T, l);
    if (ok.indexOf(i) < 0) {
      api.mistake();
      return api.fb(fb, !th[i] ? 'Row ' + nm(T.rows[i].bv) + ' has no ratio: it does not limit ' + nm(l) + '.' :
        'θ = ' + f(th[i]) + ' is not the smallest. If ' + nm(l) + ' rose to ' + f(th[i]) + ', row ' + nm(T.rows[ok[0]].bv) + ' would already be violated (' + meaning(T.rows[ok[0]].bv) + ' would go negative). Take the <b>minimum</b> θ: ' + f(th[ok[0]]) + '.', 'bad');
    }
    r = i;
    next = S.pivot(T, r, l);
    hist.push({ T: T, l: l, r: r, theta: th });
    phase = 'fill';
    api.fb(fb, nm(T.rows[i].bv) + ' leaves (' + meaning(T.rows[i].bv) + ' hits 0), ' + nm(l) + ' enters at ' + f(th[i]) + '.', 'good');
    render();
  }
  function checkFill() {
    var bad = 0, first = null;
    function mark(inp, want, label) { var ok = Fx.matches(inp.value, want); inp.style.background = ok ? '#e6f2e2' : '#fbe7e2'; if (!ok) { bad++; if (!first) first = label; } }
    tabs.querySelectorAll('[data-b]').forEach(function (inp) { var i = +inp.dataset.b; mark(inp, next.rows[i].b, { k: 'b', i: i }); });
    tabs.querySelectorAll('[data-z]').forEach(function (inp) { var j = +inp.dataset.z; mark(inp, next.z[j], { k: 'z', j: j }); });
    tabs.querySelectorAll('[data-zv]').forEach(function (inp) { mark(inp, next.zval, { k: 'zv' }); });
    if (bad) { api.mistake(); return api.fb(fb, bad + ' cell' + (bad > 1 ? 's are' : ' is') + ' off (marked red). ' + explain(first, false), 'bad'); }
    var old = T.zval;
    T = next; next = null; phase = 'col';
    api.fb(fb, 'Tableau correct. New corner: ' + cornerStory(T) + ', F = ' + money(T.zval) + ' (was ' + money(old) + ').', 'good');
    render();
  }
  // Worked arithmetic for one cell of the new tableau.
  function explain(c, full) {
    var P = hist[hist.length - 1].T, p = P.rows[r].a[l], NP = next.rows[r];
    if (!c) return '';
    if (c.k === 'b') {
      if (c.i === r) return 'Pivot row: new b = ' + f(P.rows[r].b) + ' ÷ ' + f(p) + (full ? ' = ' + f(NP.b) : '') + '.';
      var a = P.rows[c.i].a[l];
      return 'Row ' + nm(P.rows[c.i].bv) + ': new b = ' + f(P.rows[c.i].b) + ' − (' + f(a) + ') · ' + f(NP.b) + (full ? ' = ' + f(next.rows[c.i].b) : '') + '.';
    }
    var zl = P.z[l];
    if (c.k === 'zv') return 'F value: ' + f(P.zval) + ' − (' + f(zl) + ') · ' + f(NP.b) + (full ? ' = ' + f(next.zval) : '') + '.';
    return 'F row, column ' + nm(c.j) + ': ' + f(P.z[c.j]) + ' − (' + f(zl) + ') · ' + f(NP.a[c.j]) + (full ? ' = ' + f(next.z[c.j]) : '') + '. (Basic columns always end at 0.)';
  }
  function checkRead() {
    var x = S.solution(T), pi = S.duals(T), bad = [];
    task.querySelectorAll('[data-x]').forEach(function (inp) { var ok = Fx.matches(inp.value, x[+inp.dataset.x]); inp.style.background = ok ? '#e6f2e2' : '#fbe7e2'; if (!ok) bad.push(nm(+inp.dataset.x)); });
    task.querySelectorAll('[data-f]').forEach(function (inp) { var ok = Fx.matches(inp.value, T.zval); inp.style.background = ok ? '#e6f2e2' : '#fbe7e2'; if (!ok) bad.push('F*'); });
    task.querySelectorAll('[data-p]').forEach(function (inp) { var ok = Fx.matches(inp.value, pi[+inp.dataset.p]); inp.style.background = ok ? '#e6f2e2' : '#fbe7e2'; if (!ok) bad.push('π' + S.sub(+inp.dataset.p + 1)); });
    if (bad.length) { api.mistake(); return api.fb(fb, 'Check ' + bad.join(', ') + '. Basic variable → its b<sub>i</sub>; not in the basis → 0. F* is the bottom‑right value. π<sub>i</sub> is the F‑row entry under s' + S.sub(1) + '…s' + S.sub(m) + '.', 'bad'); }
    api.fb(fb, 'x* = (' + x.map(f).join('; ') + '): ' + cornerStory(T) + ', F* = ' + money(T.zval) + ', π = (' + pi.map(f).join('; ') + '). Each π<sub>i</sub> is the <b>shadow price</b>: what one more unit of ' + rowNames.map(function (s, i) { return s + ' (' + perUnit(pi[i]) + ')'; }).join(' or ') + ' adds to F' +
      (pi.some(function (v) { return v.sign() === 0; }) ? '. A π of 0 means that constraint still has slack: it is no bottleneck.' : '.'), 'good');
    phase = 'interp'; render();
  }
  function offer(acc) {
    var o = cfg.offer, pi = S.duals(T)[o.row], good = pi.val() > o.price;
    var pv = task.querySelector('#pv');
    if (pv && !Fx.matches(pv.value, pi)) { api.mistake(); pv.style.background = '#fbe7e2'; return api.fb(fb, 'First the worth: π' + S.sub(o.row + 1) + ' is the F‑row entry under s' + S.sub(o.row + 1) + ' in the final tableau.', 'bad'); }
    if (acc !== good) {
      api.mistake();
      return api.fb(fb, 'One more unit of ' + esc(rowNames[o.row]) + ' is worth exactly π' + S.sub(o.row + 1) + ' = ' + money(pi) + ' of F. Paying ' + o.price + ' would ' + (good ? 'still gain ' + money(pi.sub(o.price)) + '. Accept!' : 'lose ' + money(Fx.of(o.price).sub(pi)) + '. Refuse!'), 'bad');
    }
    api.fb(fb, (acc ? 'Accepted' : 'Refused') + '. Shadow price ' + money(pi) + ' ' + (good ? '&gt;' : '&lt;') + ' price ' + (unit === '€' ? '€' : '') + o.price + '. ' + (o.after || ''), 'good');
    phase = 'done'; render();
  }
  function mostValuable(i, btn, pi) {
    var best = 0; pi.forEach(function (v, k) { if (v.cmp(pi[best]) > 0) best = k; });
    if (!pi[i].eq(pi[best])) { api.mistake(); btn.classList.add('no'); return api.fb(fb, 'π' + S.sub(i + 1) + ' = ' + f(pi[i]) + ', but π' + S.sub(best + 1) + ' = ' + f(pi[best]) + ' is larger. The multiplier is the gain per extra unit.', 'bad'); }
    btn.classList.add('ok'); api.fb(fb, 'Yes: π' + S.sub(i + 1) + ' = ' + f(pi[i]) + ' per extra unit, the scarcest resource.', 'good');
    phase = 'done'; render();
  }
  root.querySelector('#hint').onclick = function () {
    var msg = '';
    if (phase === 'col' && mode() === 'narrate') return api.fb(fb, 'Nothing to guess yet: press Next and follow the arithmetic.', '');
    if (phase === 'done') return;
    api.hint();
    if (phase === 'col') { var c = S.entering(T); msg = c.length ? 'Scan the F row: the most negative z<sub>j</sub> is ' + f(T.z[c[0]]) + ' under ' + nm(c[0]) + '.' : 'Look at the F row: is anything still negative? If not, the tableau is optimal.'; }
    else if (phase === 'theta') { msg = T.rows.map(function (R) { var a = R.a[l]; return nm(R.bv) + ': ' + (a.sign() > 0 ? f(R.b) + ' ÷ ' + f(a) : 'entry ' + f(a) + ' ≤ 0 → -'); }).join(' · '); }
    else if (phase === 'row') { var lv = S.leaving(T, l); msg = 'Smallest θ: ' + f(S.ratios(T, l)[lv[0]]) + ' in row ' + nm(T.rows[lv[0]].bv) + '. That basis variable hits 0 first.'; }
    else if (phase === 'fill') {
      var firstBad = null;
      tabs.querySelectorAll('input').forEach(function (inp) {
        if (firstBad) return;
        var c = inp.dataset.b !== undefined ? { k: 'b', i: +inp.dataset.b, w: next.rows[+inp.dataset.b].b } : inp.dataset.z !== undefined ? { k: 'z', j: +inp.dataset.z, w: next.z[+inp.dataset.z] } : { k: 'zv', w: next.zval };
        if (!Fx.matches(inp.value, c.w)) firstBad = c;
      });
      msg = firstBad ? explain(firstBad, true) : 'Everything looks right. Press Check.';
    }
    else if (phase === 'read') msg = 'Basis: ' + T.rows.map(function (R) { return nm(R.bv) + ' = ' + f(R.b); }).join(', ') + '. Under the slacks the F row reads ' + S.duals(T).map(f).join(', ') + '.';
    else if (phase === 'interp') msg = cfg.offer ? 'Compare Vane\'s price with π' + S.sub(cfg.offer.row + 1) + '. Pay only if the shadow price is higher.' : 'Pick the constraint with the largest π.';
    api.fb(fb, msg, '');
  };
  render();
};

/* ---------- mode: non-standard constraints (factory model: ≥ / = rows, Big-M start tableau, 2-phase row) ---------- */
G.nonstdData = {
  c: [12, 8],
  A: [[4, 2], [2, 3], [5, 1], [1, 1], [-3, 1]],
  ops: ['<=', '<=', '<=', '>=', '='],
  b: [80, 100, 75, 10, 0],
  labels: ['NB1  4x₁ + 2x₂ ≤ 80   (parts manufacturing, h)', 'NB2  2x₁ + 3x₂ ≤ 100  (pre-assembly, h)', 'NB3  5x₁ +  x₂ ≤ 75   (final assembly, h)', 'NB4   x₁ +  x₂ ≥ 10   (Vane: minimum lot, items)', 'NB5        x₂ = 3x₁  (Vane: 3 B per A)'],
  kinds: ['slack', 'slack', 'slack', 'surplus', 'split'],
  baseOpt: 300
};
G.modes.nonstandard = function (root, cfg, api) {
  var D = G.nonstdData, esc = api.esc, phase = 'alarm', k = 0, done = {}, picked = {}, tstep = 0;
  G._seen = G._seen || {};
  var firstVisit = !G._seen.nonstandard; G._seen.nonstandard = true;
  G.smxStyle();
  var KIND = { slack: '+ s  (slack only)', surplus: '− s + k  (surplus + artificial)', art: '+ k  (artificial only)', split: '2 × (+ s)  (split into two ≤ rows, + s each)' };
  var FORM = { slack: ['4x₁ + 2x₂ + s₁ = 80', '2x₁ + 3x₂ + s₂ = 100', '5x₁ + x₂ + s₃ = 75'], surplus: 'x₁ + x₂ − s₄ + k₁ = 10', split: '3x₁ − x₂ + s₅ = 0<br>−3x₁ + x₂ + s₆ = 0' };
  var STORY = ['s₁ = unused parts‑manufacturing hours (80 at the start)', 's₂ = unused pre‑assembly hours (100 at the start)', 's₃ = unused final‑assembly hours (75 at the start)',
    's₄ = items made <b>above</b> the minimum lot of 10 (a surplus). k₁ = 10 "paper items" that pretend the lot is already met', 'x₂ = 3x₁ is the same as x₂ ≤ 3x₁ <i>and</i> x₂ ≥ 3x₁, i.e. 3x₁ − x₂ ≤ 0 and −3x₁ + x₂ ≤ 0. Both have b = 0, so plain slacks s₅ = s₆ = 0 are a legal start: no artificial needed'];
  var res = (typeof ORSolver !== 'undefined') ? ORSolver.solveLP({ sense: 'max', c: D.c, A: D.A, ops: D.ops, b: D.b }) : { status: 'optimal', x: [8, 24], obj: 288 };
  // Big-M start tableau of the taught formulation (NB5 split, only NB4 needs k₁). Columns x1 x2 s1 s2 s3 s4 k1 s5 s6 | b
  var COLS = ['x₁', 'x₂', 's₁', 's₂', 's₃', 's₄', 'k₁', 's₅', 's₆'];
  var T0 = [['s₁', [4, 2, 1, 0, 0, 0, 0, 0, 0], 80], ['s₂', [2, 3, 0, 1, 0, 0, 0, 0, 0], 100], ['s₃', [5, 1, 0, 0, 1, 0, 0, 0, 0], 75],
    ['k₁', [1, 1, 0, 0, 0, -1, 1, 0, 0], 10], ['s₅', [3, -1, 0, 0, 0, 0, 0, 1, 0], 0], ['s₆', [-3, 1, 0, 0, 0, 0, 0, 0, 1], 0]];
  var RAW = ['−12', '−8', '0', '0', '0', '0', 'M', '0', '0', '0'], CLEAN = ['−12 − M', '−8 − M', '0', '0', '0', 'M', '0', '0', '0', '−10M'];
  var P1 = ['−1', '−1', '0', '0', '0', '1', '0', '0', '0', '−10'];
  var THETA = [20, 50, 15, 10, 0, null];
  var stmts = [
    ['Adds the penalty −M·k₁ to the objective, M "very large".', 'bigm'],
    ['First minimises k₁ + … + k_N; reaching 0 means a feasible start was found.', 'two'],
    ['Before the first pivot the z_j row must be "cleaned" in the k‑columns.', 'both'],
    ['If an artificial variable is still positive at the end, the original model is infeasible.', 'both'],
    ['Restarts the regular simplex on the original objective from the solution found.', 'two'],
    ['On the factory model its start row reads z_j(x₁) = −12 − M.', 'bigm']
  ];
  var WHO = { bigm: 'Big‑M', two: '2‑phase', both: 'both' };

  root.innerHTML = '<div class="fig smx" style="min-height:440px;padding:14px;overflow:auto;align-self:start"><div id="model"></div>' +
    '<details' + (firstVisit && !matchMedia('(max-width:760px)').matches ? ' open' : '') + '><summary>How to read: slack, surplus, artificial, M</summary><ul>' +
    '<li><b>Slack s</b> (≤ rows): capacity left over, e.g. unused machine hours. At "produce nothing" it equals the full capacity, so it is a legal start.</li>' +
    '<li><b>Surplus s</b> (≥ rows): how far we are <b>above</b> the minimum, e.g. items beyond the 10‑item lot. It is subtracted (x₁ + x₂ − s₄ = 10). At "produce nothing" it would be −10: impossible, since s ≥ 0.</li>' +
    '<li><b>Artificial k</b>: a bookkeeping helper with no meaning in the factory. k₁ = 10 pretends 10 items already exist so the start is legal. Because they do not exist, k must reach 0 before the plan is real.</li>' +
    '<li><b>Big‑M</b>: fine each paper item €M (huge) in the objective, so the simplex throws k out first. An entry like <span class="mono">−12 − M</span> is compared on the M part first: −12 − M is more negative than −8 − M only because the M parts tie. <b>2‑phase</b>: phase 1 only minimises the paper items to 0; phase 2 then maximises revenue from there.</li>' +
    '<li><b>z<sub>j</sub> row</b>: as in the pallet tableau, a negative entry means "raising this variable still pays"; the most negative enters. The last cell is the objective value.</li></ul></details>' +
    '</div>' +
    '<div class="panel smx"><span class="tag red">Threat level T2 · Contract clauses</span><h2>Read the fine print</h2>' +
    '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin:10px 0 14px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
    '<details><summary>What\'s going on</summary>' +
    '<p><b>The question:</b> the factory makes x₁ items of product A (€12 each) and x₂ items of B (€8 each) within three machine‑hour limits. Vane adds "at least 10 items" and "3 B per A". How do we even start the tableau, and what do the clauses cost in €?</p>' +
    '<p><b>The idea:</b> the simplex needs a start where every basic variable is ≥ 0. A ≥ row has no such start, so we borrow an <b>artificial variable</b> k ("paper items") and then force it back to 0 with Big‑M or 2‑phase.</p>' +
    '<p><b>What you\'ll do:</b></p><ol><li>Type the slack of the ≥ row at "produce nothing".</li><li>Choose slack / surplus + artificial / split for each row.</li><li>Big‑M start tableau: watch the z<sub>j</sub> row being cleaned, then clean the rest yourself, write the phase‑1 row, and do the first ratio test.</li><li>Follow the pivots to the new optimum; sort statements: Big‑M or 2‑phase.</li><li>Check the optimum by substitution and price the clauses in €.</li></ol></details></div>';
  var model = root.querySelector('#model'), task = root.querySelector('#task'), fb = root.querySelector('#fb');

  function tableau(zrow, zlabel, extra) {
    if (!document.getElementById('ns-style')) { var st = document.createElement('style'); st.id = 'ns-style'; st.textContent = '.smx table.tb.ns td,.smx table.tb.ns th{padding:3px 6px;font-size:14px;min-width:0}.smx table.tb.ns input.num{width:3.2em;padding:2px 4px}'; document.head.appendChild(st); }
    var h = '<div class="scroll"><table class="tb ns"><tr><th>BV</th>' + COLS.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '<th>b<sub>i</sub></th>' + (extra ? '<th>θ<sub>i</sub></th>' : '') + '</tr>';
    T0.forEach(function (r, i) { h += '<tr><td>' + r[0] + '</td>' + r[1].map(function (v) { return '<td>' + String(v).replace('-', '−') + '</td>'; }).join('') + '<td>' + r[2] + '</td>' + (extra ? '<td>' + extra(i) + '</td>' : '') + '</tr>'; });
    if (zrow) h += '<tr style="border-top:3px solid #1b1b1e"><td>' + zlabel + '</td>' + zrow.map(function (v) { return '<td style="white-space:nowrap">' + v + '</td>'; }).join('') + (extra ? '<td></td>' : '') + '</tr>';
    return h + '</table></div>';
  }
  function drawModel() {
    var h = '<h3>Factory plan + Vane\'s clauses</h3><pre class="mono" style="background:#fff;border:2px solid #1b1b1e;padding:10px;border-radius:6px;overflow-x:auto;margin:0 0 8px">max z = 12x₁ + 8x₂   (€)\n' + D.labels.join('\n') + '\nx₁, x₂ ≥ 0</pre>' +
      (matchMedia('(max-width:760px)').matches ? '<details><summary>Legend</summary>' : '') + '<div class="smx-legend"><b>Legend</b> · x₁ = items of A (€12) · x₂ = items of B (€8) · NB = constraint (Nebenbedingung) · s = slack (≤) or surplus (≥) · k = artificial, must end at 0 · z in €</div>' + (matchMedia('(max-width:760px)').matches ? '</details>' : '');
    h += '<h3>Start tableau rows</h3><div class="scroll"><table class="tb"><tr><th>NB</th><th>add</th><th>equation</th><th>start BV</th></tr>';
    D.labels.forEach(function (_, i) {
      var kd = done[i] ? D.kinds[i] : null;
      h += '<tr><td>' + (i + 1) + '</td><td>' + (kd ? KIND[kd].split('  ')[0] : '?') + '</td><td style="text-align:left">' + (kd ? (kd === 'slack' ? FORM.slack[i] : FORM[kd]) : '…') + '</td><td>' +
        (kd ? (kd === 'slack' ? 's' + '₁₂₃'[i] + ' = ' + D.b[i] + ' h' : kd === 'surplus' ? 'k₁ = 10' : 's₅ = 0<br>s₆ = 0') : '') + '</td></tr>';
    });
    h += '</table></div>';
    if (phase === 'path' || phase === 'method' || phase === 'bind' || phase === 'z' || phase === 'result') {
      h += '<h3 style="margin-top:14px">Big‑M path on the factory model</h3><p class="mono" style="font-size:14px">(0;0) z = −10M → x₁ in, s₅ out (θ = 0, degenerate): still (0;0) → x₂ in, k₁ out: (2.5;7.5) z = 90 → s₄ in, s₁ out: (8;24) z = 288 → one more degenerate pivot (s₅ in, s₆ out), then every z<sub>j</sub> ≥ 0: optimal.</p>';
    }
    model.innerHTML = h;
  }
  // a + b·M parser for the typed z-row entries ("-8-M", "−M − 8", "M", "-10M", "0")
  function parseM(s) {
    s = String(s || '').replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/·|\*/g, '').toLowerCase();
    if (!s) return null;
    var terms = s.match(/[+-]?[^+-]+/g), a = 0, b = 0;
    if (!terms || terms.join('') !== s.replace(/^\+/, '') && terms.join('') !== s) return null;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (/m$/.test(t)) { var q = t.slice(0, -1); if (q === '' || q === '+') b += 1; else if (q === '-') b -= 1; else if (isFinite(+q)) b += +q; else return null; }
      else if (isFinite(+t)) a += +t; else return null;
    }
    return [a, b];
  }
  function eqM(s, a, b) { var p = parseM(s); return p && Math.abs(p[0] - a) < 1e-9 && Math.abs(p[1] - b) < 1e-9; }
  function inp(id, label) { return '<label style="display:inline-block;margin:4px 10px 4px 0">' + label + ' = <input class="num" id="' + id + '" aria-label="' + label.replace(/<[^>]+>/g, '') + '" style="width:6em"></label>'; }
  function val(id) { return task.querySelector('#' + id).value; }
  function mark(id, good) { task.querySelector('#' + id).style.background = good ? '#e6f2e2' : '#fbe7e2'; }

  function render() {
    drawModel();
    if (phase === 'alarm') {
      task.innerHTML = '<p><b>Step 1 · The alarm.</b> NB4 in base form is <span class="mono">−x₁ − x₂ ≤ −10</span>, so its slack is <span class="mono">s₄ = −10 + x₁ + x₂</span>. Start from the usual slack basis: produce nothing, x = (0; 0). What is s₄?</p>' +
        '<div class="row"><input class="num" id="s4" aria-label="s4 at start"><button class="btn" id="ok">Check</button></div>';
      task.querySelector('#ok').onclick = function () {
        var v = G.Frac.parse(task.querySelector('#s4').value);
        if (!v || Math.abs(v.num + 10) > 1e-9) { api.mistake(); return api.fb(fb, 'Plug in x₁ = x₂ = 0: s₄ = −10 + 0 + 0.', 'bad'); }
        api.fb(fb, 's₄ = −10 &lt; 0: producing nothing is 10 items short of Vane\'s minimum lot. The slack start basis is <b>infeasible</b>. We need a helper: an <b>artificial variable</b> k.', 'good');
        phase = 'kind'; render();
      };
    } else if (phase === 'kind') {
      task.innerHTML = '<p><b>Step 2 · Base form.</b> For <b>NB' + (k + 1) + '</b> (<span class="mono">' + esc(D.labels[k].slice(5)) + '</span>): what do you add to turn it into equation(s) with a feasible start value?</p><div class="opts">' +
        Object.keys(KIND).map(function (q) { return '<button class="opt" data-k="' + q + '">' + KIND[q] + '</button>'; }).join('') + '</div>';
      task.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { kind(b.dataset.k, b); }; });
    } else if (phase === 'tab') {
      var steps = [
        '<p><b>Step 3 · I do: the Big‑M start tableau.</b> The basis is s₁, s₂, s₃, k₁, s₅, s₆: produce nothing, k₁ = 10 paper items. Big‑M maximises 12x₁ + 8x₂ − M·k₁, so the raw z<sub>j</sub> row is −c: −12, −8, and <b>+M</b> under k₁.</p>' + tableau(RAW, 'z<sub>j</sub> raw'),
        '<p><b>Cleaning.</b> k₁ is basic, so its z<sub>j</sub> entry must be 0. Subtract <b>M × the k₁ row</b> (1, 1, 0, 0, 0, −1, 1, 0, 0 | 10) from the raw row. Column x₁: −12 − M·1 = <b>−12 − M</b>.</p>' + tableau(['<b>−12 − M</b>', '?', '0', '0', '0', '?', '0', '0', '0', '?'], 'z<sub>j</sub>')
      ];
      task.innerHTML = '<span class="tag teal">I do</span>' + steps[tstep] + '<div class="row"><button class="btn" id="nx">Next ▸</button></div>';
      task.querySelector('#nx').onclick = function () { tstep++; if (tstep >= steps.length) phase = 'clean'; api.fb(fb, '', ''); render(); };
    } else if (phase === 'clean') {
      task.innerHTML = '<span class="tag teal">We do · clean the rest</span><p>Same rule, entry minus M × the k₁ row entry: x₂ has 1 in the k₁ row, s₄ has −1, the right‑hand side is 10. Write M as the letter M, e.g. <span class="mono">−5 − 2M</span>.</p>' +
        tableau(['−12 − M', '?', '0', '0', '0', '?', '0', '0', '0', '?'], 'z<sub>j</sub>') +
        '<div>' + inp('zx2', 'z(x₂)') + inp('zs4', 'z(s₄)') + inp('zb', 'value') + '</div><button class="btn" id="ok">Check</button>';
      task.querySelector('#ok').onclick = function () {
        var g1 = eqM(val('zx2'), -8, -1), g2 = eqM(val('zs4'), 0, 1), g3 = eqM(val('zb'), 0, -10);
        mark('zx2', g1); mark('zs4', g2); mark('zb', g3);
        if (!(g1 && g2 && g3)) { api.mistake(); return api.fb(fb, !g1 ? 'z(x₂) = −8 − M·1.' : !g2 ? 'z(s₄) = 0 − M·(−1) = +M: the surplus column gets a plus.' : 'value = 0 − M·10 = −10M: the 10 paper items are fined M each.', 'bad'); }
        api.fb(fb, 'Cleaned row: −12 − M, −8 − M, 0, 0, 0, M, 0, 0, 0 | −10M. The M parts tie under x₁ and x₂, so the € parts decide: <b>x₁ enters</b> (−12 − M is the most negative).', 'good');
        phase = 'p1'; render();
      };
    } else if (phase === 'p1') {
      task.innerHTML = '<span class="tag teal">We do · the same start in 2‑phase</span><p>Phase 1 ignores the € and only minimises the paper items: min k₁, i.e. max −k₁. Its raw row has +1 under k₁ and 0 elsewhere; cleaning subtracts <b>1 × the k₁ row</b>. Type the phase‑1 row.</p>' +
        '<div>' + inp('px1', 'x₁') + inp('px2', 'x₂') + inp('ps4', 's₄') + inp('pb', 'value') + '</div><button class="btn" id="ok">Check</button>';
      task.querySelector('#ok').onclick = function () {
        var w = [['px1', -1], ['px2', -1], ['ps4', 1], ['pb', -10]], bad = 0;
        w.forEach(function (p) { var g = eqM(val(p[0]), p[1], 0); mark(p[0], g); if (!g) bad++; });
        if (bad) { api.mistake(); return api.fb(fb, 'Entry = 0 − 1 × (k₁ row entry): x₁ → 0 − 1, x₂ → 0 − 1, s₄ → 0 − (−1), value → 0 − 10.', 'bad'); }
        api.fb(fb, 'Phase‑1 row: −1, −1, 0, 0, 0, 1, 0, 0, 0 | −10. It is exactly the <b>M part</b> of the Big‑M row. Phase 1 pivots until this row reaches value 0 (k₁ = 0), then phase 2 restarts with the € objective.', 'good');
        phase = 'theta'; render();
      };
    } else if (phase === 'theta') {
      task.innerHTML = '<span class="tag teal">You do · first ratio test</span><p>x₁ enters. θ<sub>i</sub> = b<sub>i</sub> ÷ (x₁ entry), <b>only for positive entries</b>; type <span class="mono">-</span> where there is no ratio.</p>' +
        tableau(CLEAN, 'z<sub>j</sub>', function (i) { return '<input class="num" id="t' + i + '" aria-label="theta row ' + (i + 1) + '" style="width:3.4em">'; }) +
        '<p>Which variable leaves?</p><div class="opts">' + ['s₃', 'k₁', 's₅', 's₆'].map(function (s) { return '<button class="opt" data-l="' + s + '">' + s + ' leaves</button>'; }).join('') + '</div>';
      task.querySelectorAll('[data-l]').forEach(function (b) {
        b.onclick = function () {
          var bad = [];
          THETA.forEach(function (t, i) {
            var s = String(task.querySelector('#t' + i).value).trim().replace(/[−–]/g, '-'), g = t === null ? (s === '-' || s === '' || s === '—') : (s !== '' && Math.abs(+s - t) < 1e-9);
            task.querySelector('#t' + i).style.background = g ? '#e6f2e2' : '#fbe7e2'; if (!g) bad.push(i);
          });
          if (bad.length) { api.mistake(); var i0 = bad[0], r = T0[i0]; return api.fb(fb, 'Row ' + r[0] + ': ' + (THETA[i0] === null ? 'the x₁ entry is ' + String(r[1][0]).replace('-', '−') + ' ≤ 0, so no ratio (type -).' : r[2] + ' ÷ ' + r[1][0] + ' = ' + THETA[i0] + '.'), 'bad'); }
          if (b.dataset.l !== 's₅') { api.mistake(); b.classList.add('no'); return api.fb(fb, 'The smallest θ leaves: θ = 0 in row s₅ (0 ÷ 3), smaller than 10 (k₁) and 15 (s₃). Row s₆ has no ratio.', 'bad'); }
          api.fb(fb, 'θ = 20, 50, 15, 10, 0, –. <b>s₅ leaves with θ = 0</b>: a degenerate step. x₁ enters at value 0, so the point stays (0; 0) and z stays −10M. Only the basis changes, which unlocks the next pivot.', 'good');
          phase = 'path'; render();
        };
      });
    } else if (phase === 'path') {
      task.innerHTML = '<span class="tag teal">The rest of the path</span><p>After the degenerate step the cleaned row reads z(x₂) = −12 − (4/3)M, so <b>x₂ enters</b>. Ratio test: 24, 27.27, 28.13, <b>7.5</b> (k₁ row): <b>k₁ leaves</b>. x₁ + x₂ = 10 with x₂ = 3x₁ gives <b>(2.5; 7.5), z = 12·2.5 + 8·7.5 = 90</b>. The paper items are gone, the plan is real, and M drops out of every basic value.</p>' +
        '<p>Then s₄ enters (z = −9), s₁ leaves (machine hours of NB1 used up): <b>(8; 24), z = 288</b>. One more degenerate pivot swaps s₅ and s₆; after it every z<sub>j</sub> ≥ 0. The full path is now shown with the model.</p><div class="row"><button class="btn" id="nx">Next ▸ Big‑M or 2‑phase?</button></div>';
      task.querySelector('#nx').onclick = function () { phase = 'method'; api.fb(fb, '', ''); render(); };
    } else if (phase === 'method') {
      var order = stmts.map(function (_, i) { return i; }).filter(function (i) { return !picked[i]; }).concat(stmts.map(function (_, i) { return i; }).filter(function (i) { return picked[i]; }));
      task.innerHTML = '<p><b>Step 4 · Big‑M or 2‑phase?</b> Both push the paper items k out of the basis. Sort each statement (' + Object.keys(picked).length + ' of ' + stmts.length + ' sorted).</p>' +
        order.map(function (i) { var s = stmts[i];
          return '<div class="slot" style="margin:8px 0;padding:8px"><div style="margin-bottom:6px">' + s[0] + '</div><div class="row">' +
            Object.keys(WHO).map(function (w) { return '<button class="opt" style="padding:6px 10px;min-height:36px" data-s="' + i + '" data-w="' + w + '"' + (picked[i] ? ' disabled' : '') + '>' + WHO[w] + '</button>'; }).join('') + '</div></div>';
        }).join('');
      task.querySelectorAll('[data-s]').forEach(function (b) {
        var i = +b.dataset.s; if (picked[i] && b.dataset.w === stmts[i][1]) b.classList.add('ok');
        b.onclick = function () { method(i, b.dataset.w, b); };
      });
    } else if (phase === 'bind') {
      task.innerHTML = '<p><b>Step 5 · Check the optimum by substitution.</b> NB5 fixes x₂ = 3x₁: every A comes with three B. Substitute it into NB1–NB3 (machine hours). Which constraint stops x₁ first?</p><div class="opts">' +
        ['NB1: 4x₁ + 6x₁ ≤ 80 h', 'NB2: 2x₁ + 9x₁ ≤ 100 h', 'NB3: 5x₁ + 3x₁ ≤ 75 h'].map(function (s, i) { return '<button class="opt" data-b="' + i + '">' + s + '</button>'; }).join('') + '</div>';
      task.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { bind(+b.dataset.b, b); }; });
    } else if (phase === 'z') {
      task.innerHTML = '<p>So x₁ = 80/10 = 8 items of A and x₂ = 24 items of B (NB4: 8 + 24 ≥ 10 holds). <b>What is z in €?</b></p><div class="row"><input class="num" id="z" aria-label="z"><button class="btn" id="ok">Check</button></div>';
      task.querySelector('#ok').onclick = function () {
        var v = G.Frac.parse(task.querySelector('#z').value);
        if (!v || Math.abs(v.num - res.obj) > 1e-3) { api.mistake(); return api.fb(fb, 'z = €12 · 8 items + €8 · 24 items.', 'bad'); }
        phase = 'result'; render();
        api.fb(fb, 'z = 96 + 192 = <b>€' + res.obj + '</b>, the same corner the Big‑M path reached. AURA\'s solver agrees: x = (' + res.x.join('; ') + '), z = ' + res.obj + '. Without the clauses it was €' + D.baseOpt + ': Vane\'s fine print costs <b>€' + (D.baseOpt - res.obj) + '</b>.', 'good');
      };
    } else if (phase === 'result') {
      task.innerHTML = '<span class="tag">Recap</span><p><b>Answer:</b> the old optimum (5; 30) has x₂ = 6x₁, so it breaks NB5. With k₁ as scaffolding the simplex walks (0;0) → (0;0) → (2.5; 7.5) → <b>(8; 24): 8 A + 24 B, z = €' + res.obj + '</b>, €' + (D.baseOpt - res.obj) + ' less than before. Once k₁ leaves the basis it never comes back.</p>' +
        '<p><b>Why it works:</b> k only makes the start legal. Big‑M\'s huge fine (or phase 1) drives every k to 0, and from then on the simplex walks real corners only.</p>' +
        '<p><b>Typical exercise:</b> bring ≥ / = constraints into base form (− s + k; for = either + k or two ≤ rows), write the start tableau, clean the z<sub>j</sub> row in the k‑columns, then run Big‑M or phase 1 for a pivot or two. Also: "what does a positive k at the end mean?" (the model is infeasible).</p>' +
        '<p><b>Classic pitfall:</b> treating a surplus like a slack and starting with s₄ = −10, or forgetting to clean the z<sub>j</sub> row (subtract M × the k‑row, or the k‑rows in phase 1) before the first pivot. And a θ of 0 is legal: a degenerate step, not an error.</p>' +
        '<button class="btn" id="nx">Continue ▸</button>';
      task.querySelector('#nx').onclick = function () { api.done(); };
    }
    api.focus(task.offsetHeight < innerHeight - 40 ? task : task.firstElementChild || task);
  }
  function kind(q, btn) {
    var want = D.kinds[k];
    if (want === 'split' && q === 'art') {
      api.fb(fb, 'Also legal: one artificial k₂ = 0 would hold the start too. Here we take the cheaper route that needs no second artificial: <b>split</b> the = row into two ≤ rows with b = 0. ' + STORY[k] + '.', 'good');
      done[k] = true; k++; phase = 'tab'; tstep = 0; return render();
    }
    if (q !== want) {
      api.mistake(); btn.classList.add('no');
      var why = want === 'slack' ? 'A ≤ row with b ≥ 0: the slack (unused hours) starts at ' + D.b[k] + ' h, already feasible. No helper needed.' :
        want === 'surplus' ? 'A ≥ row: subtract a surplus s₄ (items above 10). At "produce nothing" that gives s₄ = −10, so an artificial k₁ must carry the start value: k₁ = 10 paper items.' :
        'One slack alone would loosen the 3 : 1 rule (it would allow x₂ &lt; 3x₁). But x₂ = 3x₁ is two ≤ rows at once: 3x₁ − x₂ ≤ 0 and −3x₁ + x₂ ≤ 0, each with its own slack.';
      return api.fb(fb, why, 'bad');
    }
    done[k] = true;
    api.fb(fb, 'NB' + (k + 1) + ': ' + KIND[want] + '. ' + STORY[k] + '.' + (want === 'split' ? ' So only NB4 needs an artificial: k₁.' : ''), 'good');
    k++;
    if (k >= D.labels.length) { phase = 'tab'; tstep = 0; }
    render();
  }
  function method(i, w, btn) {
    if (picked[i]) return;
    var want = stmts[i][1];
    if (w !== want) {
      api.mistake(); btn.classList.add('no');
      return api.fb(fb, want === 'both' ? 'This one holds for <b>both</b> methods.' : 'That is the <b>' + WHO[want] + '</b> method. ' + (want === 'bigm' ? 'Big‑M fines the paper items inside one objective.' : '2‑phase first minimises the paper items, then optimises revenue.'), 'bad');
    }
    picked[i] = true;
    if (Object.keys(picked).length === stmts.length) { phase = 'bind'; api.fb(fb, 'Big‑M = <i>fine</i> the paper items. 2‑phase = <i>remove</i> them first. Same destination.', 'good'); }
    else api.fb(fb, 'Right: ' + WHO[want] + '.', 'good');
    render();
  }
  function bind(i, btn) {
    if (i !== 0) { api.mistake(); btn.classList.add('no'); return api.fb(fb, i === 1 ? 'NB2 allows x₁ ≤ 100/11 ≈ 9.09 items. Is there a tighter one?' : 'NB3 allows x₁ ≤ 75/8 ≈ 9.38 items. Is there a tighter one?', 'bad'); }
    api.fb(fb, 'NB1: 10 h per A‑plus‑three‑B set, 80 h available → x₁ ≤ 8, the tightest of 8, 9.09 and 9.38. That is why s₁ left the basis in the last real pivot.', 'good');
    phase = 'z'; render();
  }
  root.querySelector('#hint').onclick = function () {
    if (phase === 'result' || phase === 'tab' || phase === 'path') return api.fb(fb, 'Nothing to guess here: press the button and follow the arithmetic.', '');
    api.hint();
    var msg = phase === 'alarm' ? 's₄ = −10 + x₁ + x₂ with x₁ = x₂ = 0.' :
      phase === 'kind' ? '≤ with b ≥ 0 → slack. ≥ → surplus plus artificial. = → two ≤ rows (here both have b = 0, so plain slacks work), or one artificial.' :
      phase === 'clean' ? 'New entry = raw entry − M × (k₁ row entry). Raw: x₂ −8, s₄ 0, value 0. k₁ row: x₂ 1, s₄ −1, b 10.' :
      phase === 'p1' ? 'Raw phase‑1 row: 0 everywhere, 1 under k₁. Subtract the k₁ row (1, 1, 0, 0, 0, −1, 1, 0, 0 | 10).' :
      phase === 'theta' ? 'x₁ column: 4, 2, 5, 1, 3, −3. b: 80, 100, 75, 10, 0, 0. Divide where the entry is positive; the smallest ratio leaves.' :
      phase === 'method' ? 'Big‑M: one objective with −M·k. 2‑phase: phase 1 minimises Σk, phase 2 uses the real objective. Both clean the z_j row and both detect infeasibility via a leftover k.' :
      phase === 'bind' ? 'Divide: 80/10, 100/11, 75/8. The smallest bound binds.' : phase === 'z' ? 'z = 12x₁ + 8x₂.' : '';
    api.fb(fb, msg, '');
  };
  render();
};
