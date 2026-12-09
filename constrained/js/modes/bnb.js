/* Field Ops: Branch & Bound for the 0/1 knapsack (a classic textbook instance, V = 37 k€).
   Relaxation = greedy by ratio q = u/w with the last item fractional (the textbook method). F = N + S.
   Teaching flow: brief → narrated root (I do) → guided first branch + first F (we do) → type F, then act (you do) → recap. */
G.modes.bnb = function (root, cfg, api) {
  var V = cfg.V, it = cfg.items, n = it.length, Gmax = cfg.start, inc = null;
  var order = it.map(function (_, i) { return i; }).sort(function (a, b) { return it[b][1] / it[b][0] - it[a][1] / it[a][0]; });
  var nodes = [], sel = 0, stage = 'narrate', nstep = 0, guided = 'branch', usedRound = null;
  var intU = it.every(function (p) { return Math.round(p[1]) === p[1]; });
  G._seen = G._seen || {};
  var first = !G._seen.bnb; G._seen.bnb = true;
  nodes.push(mk(null, 'P', {})); nodes[0].typed = true;

  function mk(parent, name, fix) { var nd = { parent: parent, name: name, fix: fix, status: 'open', typed: false }; relax(nd); if (nd.inf) nd.typed = true; return nd; }
  // Greedy relaxation with a step-by-step record for the "How to read" panel.
  function relax(nd) {
    var cap = V, x = new Array(n).fill(0), N = 0, ones = [], fill = [];
    Object.keys(nd.fix).forEach(function (k) { if (nd.fix[k]) { cap -= it[k][0]; x[k] = 1; N += it[k][1]; ones.push(+k); } });
    nd.N = N; nd.ones = ones; nd.left = cap;
    if (cap < 0) { nd.inf = true; nd.F = null; nd.x = x; nd.fill = []; return; }
    var S = 0;
    order.forEach(function (i) {
      if (nd.fix[i] !== undefined || cap <= 1e-9) return;
      var t = Math.min(1, cap / it[i][0]), before = cap; x[i] = t; cap -= t * it[i][0]; S += t * it[i][1];
      fill.push({ i: i, t: t, before: before, gain: t * it[i][1] });
    });
    nd.S = S; nd.F = N + S; nd.x = x; nd.fill = fill;
    nd.frac = x.findIndex(function (v) { return v > 1e-9 && v < 1 - 1e-9; });
  }
  function fr(v, i) { if (v < 1e-9) return '0'; if (v > 1 - 1e-9) return '1'; var num = Math.round(v * it[i][0]); return num + '/' + it[i][0]; }
  function f1(v) { return (Math.round(v * 100) / 100).toString(); }
  function q(i) { return (it[i][1] / it[i][0]).toFixed(2); }
  function P(i) { return 'project ' + (i + 1); }
  function fixText(nd) {
    var k = Object.keys(nd.fix);
    if (!k.length) return 'nothing fixed yet (root)';
    return k.map(function (j) { return 'x' + (+j + 1) + ' = ' + nd.fix[j] + ' (' + P(+j) + (nd.fix[j] ? ' funded' : ' not funded') + ')'; }).join(', ');
  }
  function expected(nd) {
    if (nd.inf) return 'inf';
    if (nd.F <= Gmax + 1e-9) return 'bound';
    if (nd.frac < 0) return 'inc';
    return 'branch';
  }
  function parseNum(s) {
    s = String(s || '').trim().replace(/[−–]/g, '-').replace(',', '.').replace(/\s+/g, '').replace(/k?€$/i, '');
    var m = /^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
    if (m) return +m[2] ? +m[1] / +m[2] : null;
    return /^-?\d+(\.\d+)?$/.test(s) ? +s : null;
  }
  function near(s, want) { var v = parseNum(s); return v !== null && Math.abs(v - want) <= 0.06; }

  // Spelled-out F = N + S for one node (reveal = show the numbers).
  function breakdown(nd, reveal) {
    if (nd.inf) return '<p>Fixed projects cost more than the ' + V + ' k€ budget: <b>no plan exists</b> in this branch.</p>';
    var Ns = nd.ones.length ? nd.ones.map(function (i) { return 'u' + (i + 1); }).join(' + ') + (nd.ones.length > 1 ? ' = ' + nd.ones.map(function (i) { return it[i][1]; }).join(' + ') : '') + ' = <b>' + nd.N + ' k€</b>' : 'nothing fixed to 1, so <b>N = 0</b>';
    var spent = nd.ones.reduce(function (s, i) { return s + it[i][0]; }, 0);
    var h = '<p class="mono bnb-small">Node <b>' + nd.name + '</b>: ' + fixText(nd) + '</p>';
    if (!reveal) {
      return h + '<p class="bnb-small"><b>N</b> = earnings of the projects fixed to 1. <b>S</b> = fill the budget that is left, in order of q (best first), skipping projects fixed to 0; the last project that does not fit is taken as a fraction. Order by q: ' +
        order.map(function (i) { return (i + 1); }).join(', ') + '.</p>';
    }
    h += '<p class="mono bnb-small">N = ' + Ns + '<br>budget left = ' + V + (spent ? ' − ' + spent : '') + ' = ' + nd.left + ' k€<br>S (greedy by q):';
    nd.fill.forEach(function (s) {
      h += '<br>&nbsp; ' + P(s.i) + ' (q ' + q(s.i) + ', costs ' + it[s.i][0] + '): ' +
        (s.t > 1 - 1e-9 ? 'fits → +' + it[s.i][1] : 'only ' + f1(s.before) + ' of ' + it[s.i][0] + ' k€ left → ' + fr(s.t, s.i) + ' of it → +' + it[s.i][1] + '·' + fr(s.t, s.i) + ' = +' + f1(s.gain));
    });
    if (!nd.fill.length) h += ' nothing left to fill → +0';
    h += '<br>S = ' + (nd.fill.length ? nd.fill.map(function (s) { return f1(s.gain); }).join(' + ') + ' = ' : '') + f1(nd.S) + ' k€<br><b>F = N + S = ' + f1(nd.N) + ' + ' + f1(nd.S) + ' = ' + f1(nd.F) + ' k€</b></p>';
    return h;
  }

  if (!document.getElementById('bnb-style')) {
    var st = document.createElement('style'); st.id = 'bnb-style';
    st.textContent = '.bnb details{margin:8px 0;border:2px solid #1b1b1e;border-radius:6px;background:#fff;padding:6px 10px}.bnb summary{cursor:pointer;font-family:Oswald,sans-serif;font-size:16px}' +
      '.bnb details p,.bnb details li{font-size:14px;margin:4px 0}.bnb ol{margin:4px 0 4px 20px;padding:0}.bnb-small{font-size:14px}.bnb-legend{padding:8px 10px;font-size:13px;line-height:1.45;border-top:3px solid #1b1b1e;background:#fff}' +
      '.bnb-legend .sw{display:inline-block;width:14px;height:12px;border:2px solid #1b1b1e;border-radius:3px;vertical-align:-2px;margin:0 3px 0 8px}.bnb-scaf input.num{width:5em}.bnb-scaf label{display:block;margin:4px 0;font-size:14px}' +
      '.bnb .tb td,.bnb .tb th{white-space:nowrap}@media(max-width:520px){.bnb .tb td,.bnb .tb th{padding:4px 5px;font-size:13px}}';
    document.head.appendChild(st);
  }

  root.innerHTML = '<div class="fig bnb" style="min-height:0;display:flex;flex-direction:column;align-self:start"><svg style="position:relative;display:block;width:100%;height:clamp(300px,62vw,400px);flex:none"></svg><div class="bnb-legend" id="legend"></div><div style="padding:0 10px 10px">' +
    '<details' + (first ? ' open' : '') + ' id="howto"><summary>How to read a node: F = N + S</summary>' +
    '<p><b>F</b> = the most this branch could earn if fractions were allowed (k€). It is an <b>upper bound</b>: no whole plan in the branch earns more.</p>' +
    '<p><b>N</b> = earnings of the projects fixed to 1. <b>S</b> = greedy relaxed fill of the remaining budget by ratio q = u/w (the last project may be a fraction).</p>' +
    '<p><b>G<sup>max</sup></b> = earnings of the best <b>whole</b> plan found so far (a lower bound). The optimum lies between G<sup>max</sup> and the root F.</p>' +
    '<div id="bd"></div></details>' +
    '</div></div>' +
    '<div class="panel bnb"><span class="tag">Field Ops · Branch &amp; Bound</span><h2>Fund the right projects</h2>' +
    '<details' + (first ? ' open' : '') + '><summary>What\'s going on</summary>' +
    '<p><b>The question:</b> Kranich has a budget of ' + V + ' k€. Which projects do we fund to earn the most? Each project is all or nothing (x<sub>i</sub> = 1 fund, 0 skip).</p>' +
    '<p><b>The idea:</b> allowing fractions of projects is easy and gives an <b>upper bound F</b>. Split on the fractional project (fund it / skip it). Cut every branch whose F cannot beat the best whole plan we already have, <b>G<sup>max</sup></b>.</p>' +
    '<p><b>What you\'ll do:</b></p><ol><li>Follow the root step (narrated).</li><li>Make the first branch with guidance and compute one F with help.</li><li>For each new node: type its F, then branch, prune or record a new best plan.</li></ol></details>' +
    '<div class="scroll"><table class="tb"><tr><th>project i</th>' + it.map(function (_, i) { return '<th>' + (i + 1) + '</th>'; }).join('') + '</tr>' +
    '<tr><td>invest w<sub>i</sub> (k€)</td>' + it.map(function (p) { return '<td>' + p[0] + '</td>'; }).join('') + '</tr><tr><td>earn u<sub>i</sub> (k€)</td>' + it.map(function (p) { return '<td>' + p[1] + '</td>'; }).join('') + '</tr>' +
    '<tr><td>q = u/w</td>' + it.map(function (_, i) { return '<td>' + q(i) + '</td>'; }).join('') + '</tr></table></div>' +
    '<p class="bnb-small muted" style="margin:4px 0">q = k€ earned per k€ invested. All amounts in k€.</p>' +
    '<p class="mono bnb-small" style="margin-top:6px">Budget V = ' + V + ' k€ · max Σ u<sub>i</sub>x<sub>i</sub>, Σ w<sub>i</sub>x<sub>i</sub> ≤ ' + V + ', x<sub>i</sub> ∈ {0,1}</p><p class="mono bnb-small" id="gm"></p>' +
    
    '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin-top:10px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div></div>';
  var svg = root.querySelector('svg'), task = root.querySelector('#task'), fb = root.querySelector('#fb'), legend = root.querySelector('#legend'), bd = root.querySelector('#bd');

  function draw() { if (!svg.clientWidth || !svg.isConnected) return;
    var W = svg.clientWidth, H = svg.clientHeight, kids = {}, depth = {}, xs = {}, leaf = 0, maxD = 0;
    nodes.forEach(function (nd, i) { kids[i] = []; if (nd.parent !== null) kids[nd.parent].push(i); });
    (function walk(i, d) { depth[i] = d; maxD = Math.max(maxD, d); if (!kids[i].length) { xs[i] = leaf++; return; } kids[i].forEach(function (k) { walk(k, d + 1); }); xs[i] = (xs[kids[i][0]] + xs[kids[i][kids[i].length - 1]]) / 2; })(0, 0);
    var bw = Math.min(116, (W - 20) / Math.max(leaf, 1) - 10), bh = 58, px = function (i) { return 10 + (xs[i] + 0.5) * (W - 20) / Math.max(leaf, 1); }, py = function (i) { return 24 + depth[i] * Math.min(150, (H - 90) / Math.max(maxD, 1)); };
    var o = '<rect width="' + W + '" height="' + H + '" fill="#efe8da"/>';
    nodes.forEach(function (nd, i) {
      if (nd.parent === null) return;
      var p = nd.parent, bi = nodes[p].branchVar;
      o += '<line x1="' + px(p) + '" y1="' + (py(p) + bh) + '" x2="' + px(i) + '" y2="' + py(i) + '" stroke="#1b1b1e" stroke-width="3"/>';
      o += '<text x="' + ((px(p) + px(i)) / 2 + (px(i) < px(p) ? -6 : 6)) + '" y="' + ((py(p) + bh + py(i)) / 2) + '" text-anchor="' + (px(i) < px(p) ? 'end' : 'start') + '" font-size="13" font-weight="600" fill="#143841" style="paint-order:stroke;stroke:#efe8da;stroke-width:4px">x' + (bi + 1) + '=' + nd.fix[bi] + '</text>';
    });
    nodes.forEach(function (nd, i) {
      var fill = { open: '#fff', branched: '#ddd3bf', pruned: '#f3c9bf', inf: '#f3c9bf', inc: '#e0a526' }[nd.status];
      var lab = nd.inf ? 'infeasible' : nd.typed ? 'F=' + f1(nd.F) : 'F = ?';
      o += '<g class="tn" data-i="' + i + '" style="cursor:pointer"><rect x="' + (px(i) - bw / 2) + '" y="' + py(i) + '" width="' + bw + '" height="' + bh + '" rx="6" fill="' + fill + '" stroke="' + (i === sel ? '#d2452f' : '#1b1b1e') + '" stroke-width="' + (i === sel ? 5 : 3) + '"/>' +
        '<text x="' + px(i) + '" y="' + (py(i) + 23) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="17" font-weight="700" fill="#1b1b1e">' + nd.name + '</text>' +
        '<text x="' + px(i) + '" y="' + (py(i) + 45) + '" text-anchor="middle" font-size="14" fill="#1b1b1e">' + lab + (nd.status === 'pruned' ? ' ✂' : '') + '</text></g>';
    });
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = o;
    svg.querySelectorAll('.tn').forEach(function (g) { g.onclick = function () { var i = +g.dataset.i; if (nodes[i].status === 'open' && stage === 'play' && guided === 'off') { sel = i; api.fb(fb, '', ''); render(); } }; });
    drawLegend();
  }
  function drawLegend() {
    var names = nodes.map(function (nd) {
      var k = Object.keys(nd.fix);
      return '<b>' + nd.name + '</b> = ' + (k.length ? k.map(function (j) { return 'x' + (+j + 1) + ' fixed to ' + nd.fix[j]; }).join(', ') : 'root, nothing fixed');
    }).join(' · ');
    legend.innerHTML = '<div>' + names + '</div><div>F = upper bound on earnings in k€ · edge label <span class="mono">x3=1</span> = project 3 funded on that side</div>' +
      '<div><span class="sw" style="background:#fff;margin-left:0"></span>open<span class="sw" style="background:#ddd3bf"></span>branched<span class="sw" style="background:#f3c9bf"></span>pruned ✂<span class="sw" style="background:#e0a526"></span>best whole plan (G<sup>max</sup>)<span class="sw" style="background:#fff;border-color:#d2452f"></span>selected</div>';
  }
  var ro = new ResizeObserver(draw); ro.observe(svg);

  function gmText() {
    return 'Best whole plan so far: G<sup>max</sup> = <b>' + Gmax + ' k€</b>' + (inc ? ' (projects ' + inc.join(' + ') + ')' : ' (projects 4 + 2: the whole part of the root fill)');
  }

  // ---- I do: narrated root ----
  var rootN = nodes[0];
  var NARR = [
    function () { return '<p><b>Step 1 · Sort by q.</b> Best value per k€ first: ' + order.map(function (i) { return P(i) + ' (q ' + q(i) + ')'; }).join(', ') + '.</p>'; },
    function () {
      var cap = V;
      return '<p><b>Step 2 · Fill the ' + V + ' k€ greedily (fractions allowed).</b></p><p class="mono bnb-small">' + rootN.fill.map(function (s) {
        var t = s.t > 1 - 1e-9 ? P(s.i) + ' costs ' + it[s.i][0] + ' → fits, ' + f1(cap - it[s.i][0]) + ' k€ left, +' + it[s.i][1] + ' k€' :
          P(s.i) + ' costs ' + it[s.i][0] + ', only ' + f1(cap) + ' left → take ' + fr(s.t, s.i) + ' of it: +' + it[s.i][1] + '·' + fr(s.t, s.i) + ' = +' + f1(s.gain) + ' k€. Budget used up.';
        cap -= s.t * it[s.i][0]; return t;
      }).join('<br>') + '</p>';
    },
    function () { return '<p><b>Step 3 · The bound.</b> At the root nothing is fixed, so N = 0. S = ' + rootN.fill.map(function (s) { return f1(s.gain); }).join(' + ') + ' = ' + f1(rootN.S) + '. <b>F = N + S = ' + f1(rootN.F) + ' k€.</b> No plan can earn more than ' + f1(rootN.F) + ' k€.</p>'; },
    function () { return '<p><b>Step 4 · A first real plan.</b> Drop the fraction: projects 4 + 2 cost 8 + 16 = 24 k€ and earn 22 k€. That is a whole plan, so <b>G<sup>max</sup> = 22 k€</b>. The optimum lies between 22 and ' + f1(rootN.F) + ' k€.</p>'; },
    function () { return '<p><b>Step 5 · Why branch?</b> x3 = ' + fr(rootN.x[rootN.frac], rootN.frac) + ': we cannot fund 62 % of a project. So we split on x3: one branch funds project 3 (x3 = 1), the other skips it (x3 = 0). Your turn.</p>'; }
  ];

  function render() {
    root.querySelector('#gm').innerHTML = gmText();
    var nd = nodes[sel];
    if (stage === 'narrate') {
      bd.innerHTML = breakdown(rootN, nstep >= 2);
      task.innerHTML = '<span class="tag teal">I do · watch the root</span>' + NARR[nstep]() + '<div class="row"><button class="btn" id="nx">' + (nstep < NARR.length - 1 ? 'Next ▸' : 'Start branching ▸') + '</button></div>';
      task.querySelector('#nx').onclick = function () { nstep++; if (nstep >= NARR.length) stage = 'play'; render(); };
      return draw();
    }
    if (stage === 'recap') return recap();
    var open = nodes.map(function (m, i) { return m.status === 'open' ? i : -1; }).filter(function (i) { return i >= 0; });
    if (!open.length) { stage = 'recap'; return render(); }
    if (nodes[sel].status !== 'open') sel = open[open.length - 1];
    nd = nodes[sel];
    bd.innerHTML = breakdown(nd, nd.typed);
    var head = '<p>Node <b>' + nd.name + '</b>: ' + fixText(nd) + '.' + (guided === 'off' ? ' Click another white box to work on a different node.' : '') + '</p>';
    if (!nd.typed) {
      if (guided === 'F') {
        var spent = nd.ones.reduce(function (s, i) { return s + it[i][0]; }, 0);
        task.innerHTML = '<span class="tag teal">We do · compute F together</span>' + head +
          '<div class="bnb-scaf"><label>N = earnings of projects fixed to 1 (k€) = <input class="num" id="gN" aria-label="N"></label>' +
          '<label>budget left = ' + V + ' − ' + spent + ' = <input class="num" id="gL" aria-label="budget left"> k€</label>' +
          '<label>S = fill that budget by q, skipping fixed projects (k€) = <input class="num" id="gS" aria-label="S"></label>' +
          '<label><b>F = N + S</b> = <input class="num" id="gF" aria-label="F"> k€</label></div><button class="btn" id="chk">Check</button>' +
          '<p class="bnb-small muted">Fill order by q: ' + order.filter(function (i) { return nd.fix[i] === undefined; }).map(function (i) { return P(i) + ' (' + it[i][0] + ' k€ → ' + it[i][1] + ' k€)'; }).join(', ') + '.</p>';
        task.querySelector('#chk').onclick = function () {
          var ok = { gN: nd.N, gL: nd.left, gS: nd.S, gF: nd.F }, bad = [];
          Object.keys(ok).forEach(function (k) { var inp = task.querySelector('#' + k), g = near(inp.value, ok[k]); inp.style.background = g ? '#e6f2e2' : '#fbe7e2'; if (!g) bad.push(k); });
          if (bad.length) {
            api.mistake();
            var m = { gN: 'N: only project 3 is fixed to 1, so N = u3 = ' + it[2][1] + ' k€.', gL: 'Budget left: 37 k€ minus what project 3 costs (21 k€).', gS: 'S: project 4 (8 k€) fits fully (+8). Then 8 k€ are left for project 2, which costs 16: take 8/16 of it, +14·8/16.', gF: 'F = N + S.' };
            return api.fb(fb, m[bad[0]], 'bad');
          }
          nd.typed = true; guided = 'act';
          api.fb(fb, 'Right: F(' + nd.name + ') = ' + f1(nd.N) + ' + ' + f1(nd.S) + ' = <b>' + f1(nd.F) + ' k€</b>. If we fund project 3, the best we could possibly earn is ' + f1(nd.F) + ' k€.', 'good');
          render();
        };
        return draw();
      }
      task.innerHTML = '<span class="tag teal">You do</span>' + head + '<p>Type this node\'s bound first. <b>F = N + S</b> in k€ (one decimal is enough):</p>' +
        '<div class="row"><label class="mono">F(' + nd.name + ') = <input class="num" id="fF" aria-label="F of node"> k€</label><button class="btn" id="chk">Check F</button></div>';
      var go = function () {
        if (!near(task.querySelector('#fF').value, nd.F)) {
          api.mistake();
          return api.fb(fb, 'Not quite. Here is the calculation for ' + nd.name + ':' + breakdown(nd, true), 'bad');
        }
        nd.typed = true; api.fb(fb, 'F(' + nd.name + ') = ' + f1(nd.N) + ' + ' + f1(nd.S) + ' = <b>' + f1(nd.F) + ' k€</b>. Now compare it with G<sup>max</sup> = ' + Gmax + ' k€ and decide.', 'good'); render();
      };
      task.querySelector('#chk').onclick = go;
      task.querySelector('#fF').onkeydown = function (e) { if (e.key === 'Enter') go(); };
      return draw();
    }
    var info = nd.inf ? '<p class="mono">The fixed projects already cost ' + nd.ones.reduce(function (s, i) { return s + it[i][0]; }, 0) + ' &gt; ' + V + ' k€.</p>' :
      '<p class="mono bnb-small">relaxed plan x = (' + nd.x.map(fr).join(', ') + ')<br>F = ' + f1(nd.F) + ' k€ vs G<sup>max</sup> = ' + Gmax + ' k€</p>';
    var prompt = '';
    if (guided === 'branch') prompt = '<span class="tag teal">We do · first branch</span><p>F = ' + f1(nd.F) + ' &gt; G<sup>max</sup> = ' + Gmax + ': a better plan may hide here. Branch on the project that is <b>fractional</b> in x above. Which one?</p>';
    else if (guided === 'act') prompt = '<span class="tag teal">We do · decide</span><p>Three questions, in order: (1) Is F ≤ G<sup>max</sup>? Then prune. (2) Is every x 0 or 1? Then it is a new best plan. (3) Otherwise branch on the fractional x.</p>';
    else prompt = '<span class="tag teal">You do</span>';
    task.innerHTML = prompt + head + info +
      '<div class="row">' + it.map(function (_, i) { return nd.fix[i] === undefined && !nd.inf ? '<button class="btn small" data-b="' + i + '">Branch x' + (i + 1) + '</button>' : ''; }).join('') + '</div>' +
      (guided === 'branch' ? '' : '<div class="row" style="margin-top:8px"><button class="btn small ghost" data-a="bound">Prune: F ≤ G<sup>max</sup></button><button class="btn small ghost" data-a="inf">Prune: infeasible</button><button class="btn small" data-a="inc" style="background:#5cc8c0">New best whole plan</button></div>');
    task.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { act('branch', +b.dataset.b); }; });
    task.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { act(b.dataset.a); }; });
    draw();
  }

  function act(a, v) {
    var nd = nodes[sel], want = expected(nd);
    var ok = a === want || (a === 'bound' && want === 'inc' && nd.F <= Gmax + 1e-9);
    // Valid shortcut: all earnings are whole k€, so no whole plan in the branch earns more than ⌊F⌋.
    var roundCut = a === 'bound' && want === 'branch' && intU && Math.floor(nd.F + 1e-9) <= Gmax;
    if (roundCut) ok = true;
    if (a === 'branch' && want === 'branch' && v !== nd.frac) ok = false;
    if (!ok) {
      api.mistake();
      var why = { inf: 'The fixed projects alone exceed the ' + V + ' k€ budget, so this node is <b>infeasible</b>.',
        bound: 'F = ' + f1(nd.F) + ' k€ cannot beat G<sup>max</sup> = ' + Gmax + ' k€. Even with fractions this branch earns no more than what we already have. Prune by bound.',
        inc: 'Every x is 0 or 1, so the relaxed plan is a real plan, and its ' + f1(nd.F) + ' k€ beats ' + Gmax + ' k€. Record it as the new best whole plan.',
        branch: 'F = ' + f1(nd.F) + ' k€ &gt; ' + Gmax + ' k€, so this branch could still hold a better plan. Branch on the <b>fractional</b> variable x' + (nd.frac + 1) + '.' }[want];
      return api.fb(fb, (a === 'branch' && want === 'branch' ? 'Branch on the variable that is actually fractional: x' + (nd.frac + 1) + ' = ' + fr(nd.x[nd.frac], nd.frac) + '. Branching on a variable that is already 0 or 1 does not cut off the fractional plan. ' : '') + why, 'bad');
    }
    if (a === 'branch') {
      nd.status = 'branched'; nd.branchVar = v;
      [1, 0].forEach(function (val) { var f = {}; Object.keys(nd.fix).forEach(function (k) { f[k] = nd.fix[k]; }); f[v] = val; nodes.push(mk(sel, nd.name + val, f)); });
      sel = nodes.length - 2;
      api.fb(fb, 'Two scenarios: <b>' + nd.name + '1</b> funds ' + P(v) + ' (x' + (v + 1) + ' = 1), <b>' + nd.name + '0</b> skips it (x' + (v + 1) + ' = 0). Every whole plan lies in exactly one of them.', 'good');
      if (guided === 'branch') guided = 'F'; else if (guided === 'act') guided = 'off';
    } else if (a === 'inc') {
      var old = Gmax;
      nd.status = 'inc'; Gmax = Math.round(nd.F * 1e6) / 1e6;
      inc = nd.x.map(function (x, i) { return x > 0.5 ? i + 1 : 0; }).filter(Boolean);
      var cost = inc.reduce(function (s, i) { return s + it[i - 1][0]; }, 0);
      nodes.forEach(function (m) { if (m.status === 'inc' && m !== nd) m.status = 'pruned'; });
      api.fb(fb, 'New best whole plan: projects ' + inc.join(' + ') + ' cost ' + cost + ' k€ (budget ' + V + ') and earn ' + Gmax + ' k€. G<sup>max</sup> rises from ' + old + ' to <b>' + Gmax + ' k€</b>. Every open node with F ≤ ' + Gmax + ' can now be cut.', 'good');
      if (guided === 'act') guided = 'off';
    } else if (roundCut) {
      nd.status = 'pruned'; usedRound = nd.name;
      api.fb(fb, 'Valid shortcut: every earning u is a whole number of k€, so F(' + nd.name + ') = ' + f1(nd.F) + ' means at most ⌊' + f1(nd.F) + '⌋ = ' + Math.floor(nd.F + 1e-9) + ' k€ for any whole plan here, and that does not beat G<sup>max</sup> = ' + Gmax + ' k€. Pruned. (The standard tree does not round: it branches ' + nd.name + ' further; both ways prove the same optimum.)', 'good');
      if (guided === 'act') guided = 'off';
    } else {
      nd.status = a === 'inf' ? 'inf' : 'pruned';
      api.fb(fb, a === 'inf' ? 'Pruned: no plan fits the budget here.' : 'Pruned ' + nd.name + ': even with fractions it earns at most ' + f1(nd.F) + ' k€ ≤ ' + Gmax + ' k€ we already have. Nothing inside can do better, so we stop here.', 'good');
      if (guided === 'act') guided = 'off';
    }
    render();
  }

  function recap() {
    var cost = inc.reduce(function (s, i) { return s + it[i - 1][0]; }, 0);
    bd.innerHTML = '';
    task.innerHTML = '<span class="tag">Recap</span><p><b>No open nodes left. The tree is closed.</b></p>' +
      '<p><b>Answer:</b> fund projects <b>' + inc.join(' + ') + '</b>: ' + cost + ' k€ invested (of ' + V + '), earning <b>' + Gmax + ' k€</b>. The root LP promised ' + f1(rootN.F) + ' k€, but no whole plan reaches that.</p>' +
      '<p><b>Why pruning is safe:</b> F is an upper bound on every whole plan in its branch. Each cut node had F ≤ ' + Gmax + ' k€' + (usedRound ? ' (or, for ' + usedRound + ', ⌊F⌋ ≤ ' + Gmax + ' k€, because earnings come in whole k€)' : '') + ', so none of them could beat the plan we kept.</p>' +
      '<p><b>Typical exercise:</b> knapsack B&amp;B by hand. Sort by q = u/w, compute F = N + S at every node, draw the tree with labels (P, P1, P0, …), state the node selection rule (FIFO, LIFO or best‑first) and the optimum.</p>' +
      '<p><b>Classic pitfall:</b> rounding the LP. Rounding x3 = 13/21 up costs 8 + 16 + 21 = 45 k€ &gt; 37. Rounding down gives projects 4 + 2 = 22 k€, which is 8 k€ short of the optimum. The LP gives a bound, not a plan.</p>' +
      '<button class="btn" id="nx">Report to Greta ▸</button>';
    task.querySelector('#nx').onclick = function () { ro.disconnect(); api.done(); };
    draw();
  }

  root.querySelector('#hint').onclick = function () {
    var nd = nodes[sel];
    if (stage === 'narrate' || stage === 'recap') return api.fb(fb, 'Nothing to guess here: press the button and follow the arithmetic.', '');
    api.hint();
    if (!nd.typed) return api.fb(fb, 'N = earnings of projects fixed to 1. Budget left = ' + V + ' − their cost = ' + nd.left + ' k€. Then add projects in q order (' + order.filter(function (i) { return nd.fix[i] === undefined; }).map(function (i) { return i + 1; }).join(', ') + '), the last one as a fraction.', '');
    var w = expected(nd);
    api.fb(fb, { inf: 'Add up the fixed investments and compare with V = ' + V + ' k€.', bound: 'Compare F with G<sup>max</sup>.', inc: 'Are all x values 0 or 1? And is F larger than G<sup>max</sup>?', branch: 'Which x is strictly between 0 and 1?' }[w] + ' Node order is your choice: LIFO, FIFO or best‑first all give the right answer, but best‑first usually needs the fewest nodes.', '');
  };
  render();
};
