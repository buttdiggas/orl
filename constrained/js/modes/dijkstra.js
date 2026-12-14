/* Field Ops: Dijkstra by hand, using the standard table notation value(pred), *, !, |.
   Teaching flow: iteration 1 narrated (I do), iteration 2 guided (we do), the rest alone (you do).
   Every scan asks for the candidate distance L(i) + c first, then update (!) or keep (|). */
G.modes.dijkstra = function (root, cfg, api) {
  var net = cfg.net, ids = Object.keys(net.nodes).sort(), INF = Infinity, UI = Content.ui;
  var KM = (net.units && net.units.c) || 'km', NM = net.names || {};
  var L = {}, P = {}, perm = {}, mark = {}, rows = [], phase = 'choose', solo = false, cur = null, queue = [], trace = [], hl = null;
  var sub = 'cand', narr = [], ni = 0;
  ids.forEach(function (v) { L[v] = INF; P[v] = '-'; });
  L[cfg.start] = 0;
  var adj = {}; ids.forEach(function (v) { adj[v] = []; });
  net.edges.forEach(function (e) { adj[e[0]].push([e[1], e[2]]); adj[e[1]].push([e[0], e[2]]); });
  Object.keys(adj).forEach(function (v) { adj[v].sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }); });
  function cost(a, b) { var r = adj[a].filter(function (n) { return n[0] === b; })[0]; return r ? r[1] : INF; }
  function nm(v) { return NM[v] ? v + ' (' + NM[v] + ')' : v; }
  function km(x) { return x === INF ? '∞' : x + ' ' + KM; }
  function lab(v) { return L[v] === INF ? '∞' : L[v] + '(' + P[v] + ')'; }
  function minTemp() { var m = INF; ids.forEach(function (v) { if (!perm[v] && L[v] < m) m = L[v]; }); return m; }
  function level() { return solo ? 'youdo' : rows.length === 0 ? 'ido' : rows.length === 1 ? 'wedo' : 'youdo'; }

  var S = cfg.start, T = cfg.target, SN = NM[S] || S, TN = NM[T] || T;
  var legend = '<div class="cx-legend">' +
    '<span><span class="cx-box">4</span>= road length in ' + KM + '</span>' +
    '<span><b>' + S + '</b> = ' + (NM[S] || 'start') + ' (start)</span><span><b>' + T + '</b> = ' + (NM[T] || 'target') + ' (target)</span>' +
    '<span><b style="color:#d2452f">4(G)</b> = best so far: 4 ' + KM + ', coming from G</span>' +
    '<span><span class="cx-sw" style="background:#5cc8c0"></span>permanent (*)</span><span><span class="cx-sw" style="background:#e0a526"></span>being scanned</span>' +
    '<span><span class="cx-sw" style="background:#d2452f;border-radius:2px;height:6px"></span>road being checked</span>' +
    '<span style="white-space:normal">' + ids.filter(function (v) { return v !== S && v !== T; }).map(function (v) { return '<b>' + v + '</b> ' + NM[v]; }).join(' · ') + '</span></div>';

  root.innerHTML = '<div class="fig" id="dg" style="display:flex;flex-direction:column;min-height:clamp(480px,66vw,700px)"><svg style="position:relative;inset:auto;flex:1 1 auto;width:100%;min-height:380px"></svg>' + legend + '</div>' +
    '<div class="panel"><span class="tag">Field Ops · Dijkstra</span>' +
    '<h2>Route the insulin: ' + nm(S) + ' → ' + nm(T) + '</h2>' +
    '<div id="task"></div><div class="fb" id="fb"></div>' +
    UI.brief('dijkstra', {
      q: 'What is the shortest road route, in ' + KM + ', from ' + SN + ' (' + S + ') to ' + TN + ' (' + T + ')?',
      idea: 'Grow certainty outwards from ' + SN + '. The crossing with the smallest temporary distance can never be reached more cheaply (no road has negative length), so its distance is final. Then use it to improve its neighbours.',
      steps: ['Fix the crossing with the smallest temporary label (it becomes permanent, *).',
        'For each open neighbour, type the candidate: L(fixed) + road length.',
        'Shorter than its label? Update and write <b>!</b>. Not shorter? Keep and write <b>|</b>.',
        'When all crossings are permanent, follow the brackets back from ' + T + ' to read the route.']
    }, true) +
    '<h3 style="margin-top:14px">Label table</h3>' +
    UI.howto('dijkstra-table', 'How to read the label table', '<ul>' +
      '<li><b>Each row = one iteration</b>: fix one crossing (column "fixed"), check its neighbours, then write down every label.</li>' +
      '<li><b>Each column</b> = one crossing; the entry is its label at the end of that row.</li>' +
      '<li><span class="mono">4(G)</span> = best distance found so far is <b>4 ' + KM + '</b>, reached coming from <b>G</b>.</li>' +
      '<li><span class="mono">∞</span> = no route known yet. <span class="mono">0(-)</span> = the start, no predecessor.</li>' +
      '<li><span class="mono">*</span> = permanent: the final shortest distance. It never changes again.</li>' +
      '<li><span class="mono">!</span> = improved in this row: a shorter route was found and the label updated.</li>' +
      '<li><span class="mono">|</span> = a new route was found in this row, but it was <b>not</b> shorter; the old label stays.</li>' +
      '<li>Row 1 (the start) is written without marks, as in the standard method.</li></ul>', true) +
    '<div class="scroll"><table class="tb tight" id="tbl"></table></div>' +
    '<div class="row" style="margin-top:12px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div></div>';
  if (!document.getElementById('cx-dij-style')) { var st = document.createElement('style'); st.id = 'cx-dij-style'; st.textContent = '.cx-term{all:unset;cursor:help;border-bottom:2px dotted #1d4e5a;padding:0 2px;font-family:inherit}.cx-term:hover,.cx-term:focus-visible{background:#fff2cc;outline:2px solid #5cc8c0}.cx-term.shown{border-bottom-style:solid;cursor:default;background:#e6f2e2}' + '@media(min-width:761px){#dg{position:sticky;top:12px;align-self:start;height:calc(100vh - 100px);min-height:480px!important}}'; document.head.appendChild(st); }
  var svg = root.querySelector('svg'), fb = root.querySelector('#fb'), task = root.querySelector('#task');
  UI.wirePaid(root, api);

  function draw() { if (!svg.clientWidth || !svg.isConnected) return;
    var W = svg.clientWidth, H = svg.clientHeight, R = W < 500 ? 19 : 25, pad = R + 22, pos = {}, wide = W > 560;
    ids.forEach(function (v) { pos[v] = [pad + net.nodes[v][0] * (W - 2 * pad), pad + net.nodes[v][1] * (H - 2 * pad)]; });
    var o = '<rect width="' + W + '" height="' + H + '" fill="#efe8da"/>';
    net.edges.forEach(function (e) {
      var a = pos[e[0]], b = pos[e[1]], tree = (P[e[1]] === e[0] && perm[e[1]]) || (P[e[0]] === e[1] && perm[e[0]]);
      var isHl = hl && ((hl[0] === e[0] && hl[1] === e[1]) || (hl[0] === e[1] && hl[1] === e[0]));
      var onTrace = trace.indexOf(e[0]) >= 0 && trace.indexOf(e[1]) >= 0 && Math.abs(trace.indexOf(e[0]) - trace.indexOf(e[1])) === 1;
      o += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (isHl || onTrace ? '#d2452f' : tree ? '#e0a526' : '#1b1b1e') + '" stroke-width="' + (isHl || onTrace ? 9 : tree ? 8 : 4) + '" stroke-linecap="round"/>';
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, bw = wide ? 46 : 26, txt = wide ? e[2] + ' ' + KM : e[2];
      o += '<rect x="' + (mx - bw / 2) + '" y="' + (my - 13) + '" width="' + bw + '" height="26" rx="4" fill="' + (isHl ? '#fde9b0' : '#fff') + '" stroke="#1b1b1e" stroke-width="2"/><text x="' + mx + '" y="' + (my + 5) + '" text-anchor="middle" font-size="' + (wide ? 14 : 15) + '" font-weight="600" fill="#1b1b1e">' + txt + '</text>';
    });
    ids.forEach(function (v) {
      var p = pos[v], fill = perm[v] && v !== cur ? '#5cc8c0' : v === cur ? '#e0a526' : '#fff';
      o += '<g class="nd" data-v="' + v + '" style="cursor:pointer"><circle cx="' + p[0] + '" cy="' + (p[1] + 4) + '" r="' + R + '" fill="#1b1b1e"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + R + '" fill="' + fill + '" stroke="#1b1b1e" stroke-width="4"/>' +
        '<text x="' + p[0] + '" y="' + (p[1] + 7) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="22" font-weight="700" fill="#1b1b1e">' + v + '</text>';
      var left = net.nodes[v][0] > 0.6 || (net.labelLeft && net.labelLeft[v]), lx = p[0] + (left ? -(R + 7) : R + 7), anchor = left ? 'end' : 'start';
      o += '<text x="' + lx + '" y="' + (p[1] - R + 2) + '" text-anchor="' + anchor + '" font-size="15" font-weight="600" fill="' + (perm[v] ? '#143841' : '#d2452f') + '" style="paint-order:stroke;stroke:#efe8da;stroke-width:5px">' + lab(v) + (perm[v] ? '*' : '') + '</text>';
      if (W > 520) o += '<text x="' + lx + '" y="' + (p[1] + 34) + '" text-anchor="' + anchor + '" font-size="13" fill="#6b7a80" style="paint-order:stroke;stroke:#efe8da;stroke-width:4px">' + NM[v] + (v === S ? ' · start' : v === T ? ' · target' : '') + '</text>';
      o += '</g>';
    });
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = o;
    svg.querySelectorAll('.nd').forEach(function (g) { g.onclick = function () { click(g.dataset.v); }; });
  }
  var ro = new ResizeObserver(draw); ro.observe(svg);

  function table() {
    var h = '<tr><th>It</th><th title="crossing made permanent in this iteration">fixed</th>' + ids.map(function (v) { return '<th title="' + (NM[v] || v) + '">' + v + '</th>'; }).join('') + '</tr>';
    rows.forEach(function (r) { h += '<tr><td>' + r.it + '</td><td>' + r.p + '</td>' + ids.map(function (v) { return '<td class="' + (r.perm[v] ? 'perm' : '') + (r.mark[v] === '!' ? ' upd' : '') + '">' + r.lab[v] + (r.perm[v] ? '*' : '') + (r.mark[v] || '') + '</td>'; }).join('') + '</tr>'; });
    if (!rows.length) h += '<tr><td colspan="' + (ids.length + 2) + '" style="color:#6b7a80">Row 1 appears when the first iteration is complete.</td></tr>';
    root.querySelector('#tbl').innerHTML = h;
  }
  function snapshot() {
    var r = { it: rows.length + 1, p: cur, lab: {}, perm: {}, mark: rows.length ? mark : {} };
    ids.forEach(function (v) { r.lab[v] = lab(v); r.perm[v] = !!perm[v]; });
    rows.push(r); mark = {};
  }
  function tempList() {
    return ids.filter(function (v) { return !perm[v] && L[v] < INF; }).sort(function (a, b) { return L[a] - L[b]; })
      .map(function (v) { return '<b>' + v + '</b> ' + lab(v) + ' = ' + km(L[v]); }).join(', ');
  }

  // ---------- I do: iteration 1 narrated ----------
  function buildNarration() {
    narr = [{ t: 'Start. ' + SN + ' (' + S + ') is 0 ' + KM + ' from itself, so L(' + S + ') = 0. Every other crossing gets ∞: <b>no route known yet</b>.' }];
    narr.push({ t: 'Fix the smallest temporary label. Only ' + S + ' has a number (0 ' + KM + '), so ' + S + ' becomes <b>permanent</b>: <span class="mono">0*(-)</span>. The "-" says it has no predecessor; it is where we start.', act: function () { perm[S] = true; cur = S; } });
    adj[S].forEach(function (n) {
      var v = n[0], c = n[1];
      narr.push({ hl: [S, v], t: 'Road ' + S + ' → ' + nm(v) + ' is ' + c + ' ' + KM + '.<div class="cx-calc">candidate = L(' + S + ') + c(' + S + ',' + v + ') = 0 + ' + c + ' = <b>' + c + ' ' + KM + '</b></div>' +
        v + '\'s label was ∞. ' + c + ' &lt; ∞, so the route is shorter: ' + v + ' gets <span class="mono">' + c + '(' + S + ')</span> = "best known ' + c + ' ' + KM + ', coming from ' + S + '".',
        act: function () { L[v] = c; P[v] = S; mark[v] = '!'; } });
    });
    narr.push({ t: 'All neighbours of ' + S + ' are checked, so <b>row 1</b> of the table is written. Temporary labels now: ' + '%TEMP%' + '. Next round, the smallest of these becomes permanent.', act: function () { snapshot(); cur = null; } });
  }
  function showNarr() {
    var st = narr[ni];
    hl = st.hl || null;
    task.innerHTML = '<div class="cx-step"><div class="k">I do · iteration 1 · step ' + (ni + 1) + ' of ' + narr.length + '</div><div>' + st.t.replace('%TEMP%', tempList()) + '</div></div>' +
      '<div class="row"><button class="btn" id="nx">' + (ni < narr.length - 1 ? 'Next ▸' : 'Your turn, with help ▸') + '</button></div>';
    task.querySelector('#nx').onclick = function () {
      if (ni < narr.length - 1) { ni++; if (narr[ni].act) narr[ni].act(); showNarr(); draw(); table(); }
      else { phase = 'pick'; api.fb(fb, '', ''); var bd = root.querySelector('details.cx-brief'); if (bd) bd.open = false; render(); }
    };
  }

  // ---------- main renderer ----------
  function render() {
    hl = null;
    var lv = level();
    if (phase === 'choose') {
      task.innerHTML = '<div class="cx-step"><div class="k">Your move</div>Find the shortest route from <b>' + SN + ' (' + S + ')</b> to <b>' + TN + ' (' + T + ')</b>. Road lengths in ' + KM + ' are on the map; the label table fills in as you go.</div>' +
        '<div class="row"><button class="btn" id="solo">Start on my own ▸</button><button class="btn ghost" id="walk">Walk me through round 1 (−€' + UI.PRICE + ')</button></div>';
      task.querySelector('#solo').onclick = function () { solo = true; phase = 'pick'; api.fb(fb, 'On your own: click the crossing with the smallest temporary label. ' + S + ' starts at 0 ' + KM + '; every other crossing is ∞.', ''); render(); };
      task.querySelector('#walk').onclick = function () { api.hint(); if (api.toast) api.toast('−€' + UI.PRICE + ' · walkthrough'); phase = 'ido'; render(); };
      draw(); table(); return;
    }
    if (phase === 'ido') { showNarr(); }
    else if (phase === 'pick') {
      if (lv === 'wedo') task.innerHTML = '<div class="cx-step"><div class="k">We do · iteration 2 · fix a crossing</div>Temporary labels: ' + tempList() + '. The others are still ∞.<br><b>Click the crossing with the smallest temporary label</b> on the map.</div>';
      else task.innerHTML = '<div class="cx-step"><div class="k">You do · iteration ' + (rows.length + 1) + '</div><b>Click the crossing with the smallest temporary (red) label.</b> It becomes permanent.</div>';
    } else if (phase === 'scan') {
      var q = queue[0], v = q[0], c = q[1], cand = L[cur] + c;
      hl = [cur, v];
      var head = '<div class="k">' + (lv === 'wedo' ? 'We do · iteration 2' : 'You do · iteration ' + (rows.length + 1)) + ' · scanning ' + nm(cur) + ', fixed at ' + km(L[cur]) + '</div>';
      if (sub === 'cand') {
        var term = function (id, txt, tip) { return '<button type="button" class="cx-term" data-t="' + id + '" title="' + tip + ' Click to reveal the number (counts as a hint).">' + txt + '</button>'; };
        var calc = 'candidate = ' + term('L', 'L(' + cur + ')', 'L(' + cur + ') = the permanent distance of ' + cur + ' from ' + SN + ': read it in the label table (or next to ' + cur + ' on the map).') +
          ' + ' + term('c', 'c(' + cur + ',' + v + ')', 'c(' + cur + ',' + v + ') = the length of the road ' + cur + '–' + v + ': read the km box on that road on the map.') + ' = ';
        task.innerHTML = '<div class="cx-step">' + head + 'Neighbour <b>' + nm(v) + '</b>, road ' + cur + '–' + v + ' (its length is on the map).<br>How far is ' + v + ' from ' + SN + ' if we drive via ' + cur + '?' +
          '<div class="cx-calc"><label for="cand">' + calc + '</label><input class="num" id="cand" inputmode="decimal" autocomplete="off" aria-label="candidate distance in ' + KM + '"> ' + KM + '</div>' +
          '<button class="btn" id="ck">Check</button></div>';
        task.querySelectorAll('.cx-term').forEach(function (b) {
          b.onclick = function () {
            if (b.classList.contains('shown')) return;
            api.hint(); b.classList.add('shown');
            b.textContent += ' [' + (b.dataset.t === 'L' ? L[cur] : c) + ' ' + KM + ']';
            if (api.toast) api.toast('Hint used: ' + (b.dataset.t === 'L' ? 'distance' : 'road length') + ' revealed');
          };
        });
        var inp = task.querySelector('#cand'), go = function () { checkCand(inp.value); };
        task.querySelector('#ck').onclick = go;
        inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
        setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 0);
      } else {
        task.innerHTML = '<div class="cx-step">' + head + '<div class="cx-calc">via ' + cur + ': <b>' + km(cand) + '</b> &nbsp;vs&nbsp; ' + v + ' now: <b>' + lab(v) + '</b>' + (L[v] < INF ? ' = ' + km(L[v]) : ' (no route yet)') + '</div>' +
          (lv === 'wedo' ? 'Is ' + km(cand) + ' <b>strictly shorter</b> than ' + km(L[v]) + '? Shorter means update.' : 'Update or keep?') + '</div>' +
          '<div class="row"><button class="btn" id="upd">Shorter: update to ' + cand + '(' + cur + ') !</button><button class="btn ghost" id="keep">Not shorter: keep ' + lab(v) + ' |</button></div>';
        task.querySelector('#upd').onclick = function () { decide(true); };
        task.querySelector('#keep').onclick = function () { decide(false); };
      }
    } else if (phase === 'trace') {
      task.innerHTML = '<div class="cx-step"><div class="k">Read the route</div><b>All labels are permanent.</b> The bracket of each label names the crossing we came from. Click ' + T + ', then its predecessor, and so on back to ' + S + '.<div class="cx-calc">Route so far: ' + (trace.slice().reverse().join(' → ') || '…') + '</div></div>';
    } else {
      var path = trace.slice().reverse(), parts = [];
      for (var i = 0; i + 1 < path.length; i++) parts.push(cost(path[i], path[i + 1]));
      task.innerHTML = '<p class="mono" style="font-size:18px;margin-bottom:4px">' + path.join(' → ') + ' = ' + parts.join(' + ') + ' = ' + km(L[T]) + '</p><button class="btn" id="fin">Dispatch the courier ▸</button>' +
        UI.recap({
          title: 'Recap: Dijkstra',
          computed: 'The shortest route from ' + nm(S) + ' to ' + nm(T) + ' is <b>' + km(L[T]) + '</b>, via ' + path.slice(1, -1).map(nm).join(', ') + '. ' + (cfg.note || '') +
            ' The table also gives every other crossing\'s shortest distance: ' + ids.map(function (v) { return v + ' ' + L[v]; }).join(', ') + ' ' + KM + '.',
          why: 'When a crossing has the smallest temporary label, every other way to it passes through a crossing that is already at least that far, and roads never have negative length. So nothing can undercut it: the label is final.',
          drill: '<b>Practice task</b>: Dijkstra by hand on a one‑way digraph (nodes 1–6, start 1). Fill the table "Iteration | *Node | 1 … 6" with value(pred), then give the distances and the shortest paths.',
          pit: 'Negative arcs break Dijkstra: a "permanent" label could later be undercut. Also: on one‑way arcs only scan in the arrow\'s direction, and an equally long route is <b>not</b> an update (|).'
        });
      task.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
    }
    draw(); table();
    if (api.focus) api.focus(task.querySelector('input,button') || task);
  }

  function click(v) {
    if (phase === 'pick') {
      var m = minTemp();
      if (perm[v]) return api.fb(fb, nm(v) + ' is already permanent. Its label can never change again.', 'bad');
      if (L[v] === INF) { api.mistake(); return api.fb(fb, nm(v) + ' has no label yet (∞): no route to it is known so far, so it cannot be fixed.', 'bad'); }
      if (L[v] > m) { api.mistake(); return api.fb(fb, 'Not yet. ' + nm(v) + ' is at ' + km(L[v]) + ', but a smaller temporary label exists (' + km(m) + '). Dijkstra always fixes the <b>smallest</b>: a detour through a crossing that is already ' + km(m) + ' away can still turn out shorter than ' + km(L[v]) + '.', 'bad'); }
      perm[v] = true; cur = v; sub = 'cand';
      queue = adj[v].filter(function (n) { return !perm[n[0]]; });
      var why = level() === 'wedo' ? ' Why final: every other open route already costs at least ' + km(m) + ', and no road is negative, so no detour can reach ' + v + ' in under ' + km(L[v]) + '.' : '';
      api.fb(fb, nm(v) + ' is permanent: <b>' + km(L[v]) + '</b> from ' + SN + '.' + why + ' ' + (queue.length ? 'Now check its open neighbours: ' + queue.map(function (n) { return n[0]; }).join(', ') + '.' : 'It has no open neighbours, so this row is done.'), 'good');
      if (!queue.length) endScan(); else phase = 'scan';
      render();
    } else if (phase === 'trace') {
      var expect = trace.length === 0 ? T : P[trace[trace.length - 1]];
      if (v !== expect) { api.mistake(); return api.fb(fb, 'Follow the predecessor in brackets: ' + (trace.length ? trace[trace.length - 1] + '\'s label is ' + lab(trace[trace.length - 1]) + ', so it was reached from ' + expect + '.' : 'start at the destination ' + nm(T) + '.'), 'bad'); }
      trace.push(v);
      api.fb(fb, v === S ? 'Back at ' + SN + '. Route complete.' : nm(v) + ': ' + lab(v) + '* means ' + km(L[v]) + ' from ' + SN + ', arriving from ' + P[v] + '.', 'good');
      if (v === S) phase = 'done';
      render();
    }
  }
  function checkCand(raw) {
    var q = queue[0], cand = L[cur] + q[1], val = parseFloat(String(raw).replace(',', '.'));
    if (isNaN(val)) return api.fb(fb, 'Type a number of ' + KM + ': L(' + cur + ') + the road length ' + cur + '–' + q[0] + '.', 'bad');
    if (Math.abs(val - cand) > 1e-9) {
      api.mistake();
      return api.fb(fb, 'Not quite. L(' + cur + ') is ' + cur + '\'s permanent label = ' + km(L[cur]) + '; the road ' + cur + '–' + q[0] + ' is ' + km(q[1]) + '. Driving via ' + cur + ' gives ' + L[cur] + ' + ' + q[1] + ' = <b>' + km(cand) + '</b>.' +
        (val === q[1] ? ' (You typed only the road length: the distance must start at ' + SN + '.)' : ''), 'bad');
    }
    api.fb(fb, 'Right: via ' + cur + ', ' + q[0] + ' would be ' + km(cand) + ' from ' + SN + '. Now compare it with ' + q[0] + '\'s current label.', 'good');
    sub = 'cmp'; render();
  }
  function decide(update) {
    var q = queue[0], v = q[0], cand = L[cur] + q[1], old = L[v], oldP = P[v], should = cand < old;
    if (update !== should) {
      api.mistake();
      return api.fb(fb, should ? km(cand) + ' &lt; ' + km(old) + ', so the route via ' + cur + ' is shorter. Update to ' + cand + '(' + cur + ') and write <b>!</b>.'
        : km(cand) + ' is not shorter than ' + km(old) + (cand === old ? ' (a tie is not an improvement)' : '') + '. Keep ' + lab(v) + '; the new route gets a <b>|</b>.', 'bad');
    }
    if (should) {
      L[v] = cand; P[v] = cur; mark[v] = '!';
      api.fb(fb, '<b>' + nm(v) + ' is now ' + km(cand) + ' from ' + SN + ', via ' + nm(cur) + '.</b> ' + (old === INF ? 'Before, no route to it was known (∞).' : 'The old route via ' + nm(oldP) + ' was ' + km(old) + ', so we save ' + km(old - cand) + '.') + ' Label: ' + cand + '(' + cur + ') !', 'good');
    } else {
      mark[v] = '|';
      api.fb(fb, 'Via ' + nm(cur) + ', ' + v + ' would be ' + km(cand) + '. The known route via ' + nm(P[v]) + ' is ' + km(L[v]) + (cand === old ? ', just as short' : ', shorter') + '. Keep ' + lab(v) + '; the new route is written |.', 'good');
    }
    queue.shift(); sub = 'cand';
    if (!queue.length) {
      var was = level(); endScan();
      if (was === 'wedo') fb.innerHTML += '<br><b>Row 2 written.</b> From now on you work alone: the same moves every round.';
    }
    render();
  }
  function endScan() {
    snapshot();
    var left = ids.filter(function (v) { return !perm[v]; });
    phase = left.length ? 'pick' : 'trace';
    cur = null;
  }
  root.querySelector('#hint').onclick = function () {
    if (phase === 'ido' || phase === 'choose') return api.fb(fb, phase === 'ido' ? 'Just follow along and press Next (already paid for).' : 'Pick how to start: on your own, or with the paid walkthrough of round 1.', '');
    api.hint();
    var msg = phase === 'pick' ? 'Smallest temporary label: ' + ids.filter(function (v) { return !perm[v] && L[v] === minTemp(); }).join(' or ') + ' (' + km(minTemp()) + '). Ties: any of them.' :
      phase === 'scan' ? (sub === 'cand' ? 'Add ' + cur + '\'s permanent label (' + km(L[cur]) + ') and the road ' + cur + '–' + queue[0][0] + ' (' + km(queue[0][1]) + ').' : 'Compare ' + km(L[cur] + queue[0][1]) + ' with ' + queue[0][0] + '\'s label ' + lab(queue[0][0]) + '. Strictly smaller means update.') :
      phase === 'trace' ? 'Read the bracket: ' + (trace.length ? trace[trace.length - 1] + '(' + P[trace[trace.length - 1]] + ')' : T + '(' + P[T] + ')') : '';
    api.fb(fb, msg, '');
  };
  buildNarration();
  render();
};
