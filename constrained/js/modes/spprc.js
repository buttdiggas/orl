/* Episode 9 modes.
   G.modes.spprc  cfg.kind 'label'  : SPPRC labelling with U/P sets
                  cfg.kind 'pareto' : Pareto chart of all elementary s–t paths + draggable R^max line
   G.modes.spplp                    : shortest path as a binary LP with flow balance, solved by ORSolver.solveLP
   The pure core (G.modes.spprc.core, G.modes.spplp.core) is reused by game/tests/ep9.test.js. */
(function () {
  var INK = '#1b1b1e', PAPER = '#efe8da', MUST = '#e0a526', TOM = '#d2452f', TEAL = '#5cc8c0', SLATE = '#6b7a80', DPET = '#143841';

  // ======================= teaching kit (shared with modes/tsp.js) =======================
  // brief = "What's going on" (question / idea / steps), howto = "How to read", recap = end card.
  // Both <details> start folded: the current step sits on top, reference material below.
  var Edu = (typeof window !== 'undefined' && window.EduKit9) || (function () {
    var seen = {};
    var CSS = 'details.e9{background:#fffdf7;color:#1b1b1e;border:2px solid #1b1b1e;border-radius:6px;padding:6px 12px;margin:10px 0;font-size:15px;line-height:1.45}' +
      'details.e9>summary{cursor:pointer;font-family:Oswald,sans-serif;font-size:17px;font-weight:600}details.e9[open]>summary{margin-bottom:6px}' +
      'details.e9 p{margin:0 0 .5em}details.e9 ol,details.e9 ul{margin:0 0 .5em;padding-left:1.3em}details.e9 li{margin:2px 0}' +
      '.e9-recap{background:#fff3cf;color:#1b1b1e;border:3px solid #1b1b1e;border-radius:6px;padding:10px 14px;margin:10px 0;box-shadow:4px 4px 0 #1b1b1e;font-size:15px;line-height:1.45}.e9-recap h3{margin:0 0 6px}.e9-recap p{margin:0 0 .45em}' +
      '.e9-step{display:inline-block;font-family:Oswald,sans-serif;font-size:13px;letter-spacing:.04em;padding:1px 8px;border-radius:3px;background:#1d4e5a;color:#efe8da;margin:0 0 6px}' +
      '.e9-box{background:#fff;color:#1b1b1e;border:2px solid #1b1b1e;border-radius:6px;padding:8px 12px;margin:8px 0;font-size:15px;line-height:1.5}' +
      '.e9-box .big{font-family:"IBM Plex Mono",monospace;font-size:17px}' +
      'input.num.e9n{width:4.4em;font-size:16px;min-height:36px;padding:2px 6px}' +
      '.e9-scaf{border-left:4px solid #e0a526;padding:2px 0 2px 10px;margin:6px 0}.e9-scaf li{margin:2px 0}' +
      '.e9-fig{align-self:start;position:sticky;top:12px;height:min(82vh,660px)}@media(max-width:760px){.e9-fig{position:relative;top:0;height:auto;min-height:340px!important}}' + // !important beats the inline desktop min-height, so the step prompt sits close under the map
      '.e9-key{font-family:"IBM Plex Mono",monospace;background:#efe8da;border:1px solid #c9bfa9;border-radius:3px;padding:0 4px;white-space:nowrap}';
    function css() {
      if (typeof document === 'undefined' || document.getElementById('e9-css')) return;
      var s = document.createElement('style'); s.id = 'e9-css'; s.textContent = CSS; document.head.appendChild(s);
    }
    function open(key) { seen[key] = true; return ''; }
    function li(a) { return a.map(function (s) { return '<li>' + s + '</li>'; }).join(''); }
    var kit = {
      css: css, open: open,
      brief: function (key, q, idea, steps) {
        css();
        return '<details class="e9"' + open('b:' + key) + '><summary>What\'s going on</summary><p><b>The question:</b> ' + q + '</p><p><b>The idea:</b> ' + idea +
          '</p><p style="margin-bottom:2px"><b>What you\'ll do:</b></p><ol>' + li(steps) + '</ol></details>';
      },
      howto: function (key, title, body) { css(); return '<details class="e9"' + open('h:' + key) + '><summary>How to read ' + title + '</summary>' + body + '</details>'; },
      recap: function (o) {
        css();
        return '<div class="e9-recap"><h3>Recap</h3><p><b>What we computed:</b> ' + o.what + '</p><p><b>Why it works:</b> ' + o.why + '</p><p><b>Typical exercise:</b> ' + o.drill + '</p><p><b>Classic pitfall:</b> ' + o.pit + '</p></div>';
      },
      stage: function (k) { return '<span class="e9-step">' + ['1 · I SHOW YOU (click Next)', '2 · WE DO IT TOGETHER', '3 · YOUR TURN'][k] + '</span>'; },
      list: li
    };
    if (typeof window !== 'undefined') window.EduKit9 = kit;
    return kit;
  })();

  // ======================= pure core =======================
  function adjOf(net) {
    var adj = {};
    Object.keys(net.nodes).forEach(function (v) { adj[v] = []; });
    net.edges.forEach(function (e) {
      adj[e[0]].push({ to: e[1], c: e[2], t: e[3] || 0 });
      if (!net.directed) adj[e[1]].push({ to: e[0], c: e[2], t: e[3] || 0 });
    });
    Object.keys(adj).forEach(function (v) { adj[v].sort(function (a, b) { return a.to < b.to ? -1 : a.to > b.to ? 1 : 0; }); });
    return adj;
  }
  function key(path) { return '(' + path.join(';') + ')'; }
  function pname(path) { return path.join('‑'); }
  function lab(l) { return key(l.path) + ' = (' + l.c + ',' + l.t + ')'; }
  // all elementary s–t paths with (cost c, time t)
  function enumPaths(net, s, t) {
    var adj = adjOf(net), out = [];
    (function rec(path, c, tm) {
      var v = path[path.length - 1];
      if (v === t) { out.push({ path: path.slice(), c: c, t: tm }); return; }
      adj[v].forEach(function (a) { if (path.indexOf(a.to) < 0) { path.push(a.to); rec(path, c + a.c, tm + a.t); path.pop(); } });
    })([s], 0, 0);
    return out;
  }
  // standard definition (min-task): T dominates S iff T^i <= S^i for all resources i
  function dominates(a, b) { return a.c <= b.c && a.t <= b.t; }
  function pareto(list) {
    return list.filter(function (p) { return !list.some(function (q) { return q !== p && dominates(q, p) && (q.c < p.c || q.t < p.t); }); });
  }
  function byCost(a, b) { return a.c - b.c || a.t - b.t; }
  function bestFeasible(list, rmax) { return list.filter(function (p) { return p.t <= rmax; }).sort(byCost)[0] || null; }
  // standard selection rule: lowest cost first, ties lexicographic
  function cmpSel(a, b) { var ka = key(a.path), kb = key(b.path); return a.c - b.c || (ka < kb ? -1 : ka > kb ? 1 : 0); }

  function Labeller(net, s, rmax) {
    this.adj = adjOf(net); this.rmax = rmax;
    this.U = [{ path: [s], c: 0, t: 0 }]; this.P = [];
  }
  Labeller.prototype.node = function (l) { return l.path[l.path.length - 1]; };
  Labeller.prototype.next = function () { return this.U.slice().sort(cmpSel)[0] || null; };
  Labeller.prototype.take = function (q) { // a) move q from U to P; b) its forward star (candidates)
    this.U.splice(this.U.indexOf(q), 1); this.P.push(q);
    return this.adj[this.node(q)].map(function (a) { return { from: q, path: q.path.concat(a.to), c: q.c + a.c, t: q.t + a.t, arc: a }; });
  };
  Labeller.prototype.alive = function (v) { var self = this; return this.P.concat(this.U).filter(function (l) { return self.node(l) === v; }); };
  Labeller.prototype.reasons = function (x) { // every valid reason to strike x; {} means keep
    var v = this.node(x), r = {};
    if (x.from.path.indexOf(v) >= 0) r.cycle = true;
    if (x.t > this.rmax) r.infeasible = true;
    var d = this.alive(v).filter(function (l) { return dominates(l, x); });
    if (d.length) r.dominated = d;
    return r;
  };
  Labeller.prototype.keep = function (x) { // insert into U, drop U-labels at the same node that the new one dominates
    var self = this, v = this.node(x), l = { path: x.path, c: x.c, t: x.t };
    var gone = this.U.filter(function (o) { return self.node(o) === v && dominates(l, o); });
    this.U = this.U.filter(function (o) { return gone.indexOf(o) < 0; }).concat([l]);
    return { label: l, gone: gone };
  };
  function primary(r) { return r.cycle ? 'cycle' : r.infeasible ? 'infeasible' : r.dominated ? 'dominated' : 'keep'; }
  // automatic run (reference for tests and hints): returns step log + target labels
  function runLabelling(net, s, t, rmax) {
    var L = new Labeller(net, s, rmax), log = [], q;
    while ((q = L.next())) {
      var row = { sel: key(q.path), ext: [] };
      L.take(q).forEach(function (x) {
        var r = L.reasons(x), k = primary(r);
        row.ext.push({ path: key(x.path), c: x.c, t: x.t, verdict: k, by: r.dominated ? r.dominated.map(function (d) { return key(d.path); }) : [] });
        if (k === 'keep') L.keep(x);
      });
      row.U = L.U.map(function (l) { return key(l.path); });
      row.P = L.P.map(function (l) { return key(l.path); });
      log.push(row);
    }
    var tl = L.alive(t).sort(byCost);
    return { log: log, P: L.P, targets: tl, best: tl[0] || null };
  }
  var core = { adjOf: adjOf, key: key, enumPaths: enumPaths, dominates: dominates, pareto: pareto, bestFeasible: bestFeasible, Labeller: Labeller, runLabelling: runLabelling };

  // ======================= shared drawing =======================
  function fit(svg) { var W = svg.clientWidth, H = svg.clientHeight; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); return [W, H]; }
  function positions(net, W, H, pad) { var p = {}; Object.keys(net.nodes).forEach(function (v) { p[v] = [pad + net.nodes[v][0] * (W - 2 * pad), pad + net.nodes[v][1] * (H - 2 * pad)]; }); return p; }
  function nodeSVG(v, p, fill) {
    return '<g class="nd" data-v="' + v + '" style="cursor:pointer"><circle cx="' + p[0] + '" cy="' + (p[1] + 4) + '" r="23" fill="' + INK + '"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="23" fill="' + fill + '" stroke="' + INK + '" stroke-width="4"/>' +
      '<text x="' + p[0] + '" y="' + (p[1] + 7) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="21" font-weight="700" fill="' + INK + '">' + v + '</text></g>';
  }
  function tagSVG(x, y, txt, color, w) {
    return '<rect x="' + (x - w / 2) + '" y="' + (y - 12) + '" width="' + w + '" height="24" rx="4" fill="#fff" stroke="' + INK + '" stroke-width="2"/><text x="' + x + '" y="' + (y + 5) + '" text-anchor="middle" font-size="14" font-weight="600" fill="' + color + '">' + txt + '</text>';
  }
  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + (o.a || 'start') + '" font-size="' + (o.fs || 13) + '" font-weight="' + (o.fw || 600) + '" fill="' + (o.fill || INK) + '" style="paint-order:stroke;stroke:' + PAPER + ';stroke-width:4px">' + s + '</text>';
  }
  function choiceHTML(opts, wrong) {
    return '<div class="opts">' + opts.map(function (o, k) { return '<button class="opt' + (wrong[k] ? ' no' : '') + '" data-k="' + k + '">' + o[0] + '</button>'; }).join('') + '</div>';
  }

  // ======================= mode: SPPRC labelling =======================
  function labelMode(root, cfg, api) {
    var net = cfg.net, ids = Object.keys(net.nodes).sort(), L = new Labeller(net, cfg.start, cfg.rmax), NM = net.names || {};
    var phase = 'select', cur = null, queue = [], row = null, rows = [], domPick = false, answer = null, typed = { c: '', t: '' };
    function nm(v) { return NM[v] ? NM[v] + ' (' + v + ')' : v; }
    function kmh(l) { return l.c + ' km, ' + l.t + ' min'; }
    function route(p) { return p.map(function (v) { return NM[v] || v; }).join(' → '); }
    function stg() { return Math.min(rows.length, 2); } // step 1: I show you · step 2: together · step 3+: alone
    var R = cfg.rmax;
    root.innerHTML = '<div class="fig e9-fig" style="min-height:420px"><svg></svg></div><div class="panel"><span class="tag">Field Ops · SPPRC labelling</span>' +
      '<h2>' + (cfg.title || 'Shortest ' + cfg.start + ' → ' + cfg.target + ' path, R<sup>max</sup> = ' + R) + '</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div>' +
      '<div class="row" style="align-items:flex-start;margin-top:12px;gap:16px"><div style="flex:1;min-width:170px"><h3>U · unprocessed</h3><div class="opts" id="U"></div></div>' +
      '<div style="flex:1;min-width:170px"><h3>P · useful</h3><div class="opts" id="P"></div></div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      Edu.brief('spprc-label',
        'What is the shortest route from ' + nm(cfg.start) + ' to ' + nm(cfg.target) + ' (in km) that Mila can drive within the R<sup>max</sup> = ' + R + ' driving minutes she has left before her mandatory break?',
        'Like Dijkstra, we grow partial routes one road at a time. But each partial route carries <b>two</b> numbers, km and minutes, so we may only throw a route away if another one to the same crossing is no worse in <b>both</b>.',
        ['Take the cheapest partial route out of the list U and move it to P (step a).', 'Extend it along every road leaving its end crossing (its "forward star"). Work out the new label: km + road km, minutes + road minutes.',
          'Strike the extension if it is a <b>cycle</b>, goes <b>over ' + R + ' min</b>, or is <b>dominated</b>. Otherwise it goes into U.', 'When U is empty, pick the shortest label that reached ' + nm(cfg.target) + '.']) +
      Edu.howto('spprc-label', 'labels, dominance and U / P',
        '<p><b>Label</b> <span class="e9-key">(9, 10)</span> = this partial route is <b>9 km</b> long and has put <b>10 min</b> on Mila\'s time sheet so far. A road tag <span class="e9-key">(2,2)</span> on the map means the road is 2 km long and takes 2 min to drive.</p>' +
        '<p><b>Path name</b> <span class="e9-key">(B;E;C)</span> = the crossings in driving order: ' + route(['B', 'E', 'C']) + '.</p>' +
        '<p><b>Dominance</b> (min‑task): label T dominates S at the same crossing if T has <b>≤ km and ≤ minutes</b>. Then S can go: whatever Mila drives after that crossing adds the same km and minutes to both, so S can never overtake T.</p>' +
        '<p><b>Why keep both when neither wins?</b> On the real map two routes reach Bridge St (B) from Crane Yard: C→E→B = <span class="e9-key">(6,11)</span> and C→E→G→B = <span class="e9-key">(9,10)</span>. The first is 3 km shorter, the second 1 min faster: neither is ≤ in both, so both must stay. ' +
        'Drop (9,10) because it is "longer" and you lose Fernwood Clinic: the last road B–F adds 3 km, 2 min, so (6,11) becomes 13 min, over the limit, while (9,10) becomes (12,12), the only legal route.</p>' +
        '<p><b>U</b> = unprocessed: partial routes found but not yet extended (<span style="color:' + TOM + ';font-weight:700">red</span> labels on the map). <b>P</b> = useful: routes already extended (<span style="color:' + DPET + ';font-weight:700">dark</span> labels). Standard selection rule: fewest km first; on a tie, the alphabetically first path.</p>' +
        '<p><b>Struck</b> extensions: ✗ cycle (a crossing twice; only elementary paths count), ✗ infeasible (minutes &gt; R<sup>max</sup> = ' + R + '), ✗ dominated.</p>') +
      '<h3 style="margin-top:14px">Step log</h3>' +
      Edu.howto('spprc-log', 'the step log', '<p>One row per step a)+b). <b>selected</b> = the path moved from U to P. <b>forward star</b> = every one‑road extension with its label (km, min): ✓ = kept in U, <s>struck</s> = discarded with the reason. <b>U after / P after</b> = the two lists at the end of the step. This is exactly the table a typical exercise asks for.</p>') +
      '<div class="scroll"><table class="tb" id="log"></table></div></div>';
    var svg = root.querySelector('svg'), fb = root.querySelector('#fb'), task = root.querySelector('#task');

    function onPath(path, u, v) { for (var i = 0; i + 1 < path.length; i++) if ((path[i] === u && path[i + 1] === v) || (path[i] === v && path[i + 1] === u)) return true; return false; }
    function draw() {
      var d = fit(svg), W = d[0], H = d[1]; if (!W || !H) return;
      var pos = positions(net, W, H, 60), o = '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>';
      var x = phase === 'ext' ? queue[0] : null;
      net.edges.forEach(function (e) {
        var a = pos[e[0]], b = pos[e[1]], isX = x && onPath(x.path.slice(-2), e[0], e[1]), isQ = cur && phase === 'ext' && onPath(cur.path, e[0], e[1]);
        o += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (isX ? TOM : isQ ? MUST : INK) + '" stroke-width="' + (isX || isQ ? 9 : 4) + '" stroke-linecap="round"/>';
        o += tagSVG((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, '(' + e[2] + ',' + e[3] + ')', INK, 54);
      });
      ids.forEach(function (v) {
        var p = pos[v], top = net.nodes[v][1] < 0.35, ls = L.alive(v);
        o += nodeSVG(v, p, v === cfg.start ? MUST : v === cfg.target ? TEAL : '#fff');
        if (NM[v]) o += txt(p[0], top ? p[1] - 30 : p[1] + 42, NM[v], { a: 'middle', fs: 12, fill: SLATE });
        ls.forEach(function (l, k) {
          var y = top ? p[1] + 44 + k * 17 : p[1] - 32 - (ls.length - 1 - k) * 17;
          o += txt(p[0], y, '(' + l.c + ',' + l.t + ')', { a: 'middle', fill: L.U.indexOf(l) >= 0 ? TOM : DPET });
        });
      });
      // legend (bottom right)
      var lw = 222, lx = W - lw - 8, ly = H - 86;
      o += '<g font-size="11.5"><rect x="' + lx + '" y="' + ly + '" width="' + lw + '" height="78" rx="4" fill="#fff" stroke="' + INK + '" stroke-width="1.5" opacity=".94"/>' +
        txt(lx + 8, ly + 16, 'road (2,2) = 2 km, 2 min', { fs: 11.5, fw: 400 }) +
        txt(lx + 8, ly + 33, '(6,5) red = label in U', { fs: 11.5, fill: TOM }) +
        txt(lx + 8, ly + 50, '(6,5) dark = label in P', { fs: 11.5, fill: DPET }) +
        txt(lx + 8, ly + 67, 'yellow = start · teal = goal', { fs: 11.5, fw: 400 }) + '</g>';
      svg.innerHTML = o;
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);

    function lists() {
      root.querySelector('#U').innerHTML = L.U.length ? L.U.map(function (l, k) { return '<button class="opt" data-u="' + k + '"' + (phase === 'select' && stg() > 0 ? '' : ' disabled') + '>' + lab(l) + '</button>'; }).join('') : '<span class="muted">{ }</span>';
      root.querySelector('#P').innerHTML = L.P.length ? L.P.map(function (l) { return '<div class="opt" style="cursor:default;background:#d9efe9">' + lab(l) + '</div>'; }).join('') : '<span class="muted">{ }</span>';
      root.querySelectorAll('[data-u]').forEach(function (b) { b.onclick = function () { select(L.U[+b.dataset.u]); }; });
      var h = '<tr><th>Step</th><th>selected</th><th>forward star (km, min)</th><th>U after</th><th>P after</th></tr>';
      rows.concat(row && phase === 'ext' ? [row] : []).forEach(function (r) {
        h += '<tr><td>' + r.step + '</td><td>' + r.sel + '</td><td style="text-align:left">' + (r.ext.join('<br>') || '–') + '</td><td>' + (r.U ? '{' + r.U.join(', ') + '}' : '…') + '</td><td>' + (r.P ? '{' + r.P.join(', ') + '}' : '…') + '</td></tr>';
      });
      root.querySelector('#log').innerHTML = h;
    }
    // the three checks, worded for the current extension
    function checks(x) {
      var v = L.node(x), r = L.reasons(x), al = L.alive(v);
      return [
        '<b>Cycle?</b> ' + (r.cycle ? v + ' is already on ' + key(cur.path) + ': yes, a cycle.' : v + ' is not on ' + key(cur.path) + ' yet: no.'),
        '<b>Legal?</b> ' + x.t + ' min ' + (x.t > R ? '&gt; ' + R + ' min: no, over the limit.' : '≤ ' + R + ' min: yes.'),
        '<b>Dominated?</b> ' + (!al.length ? 'no label at ' + v + ' yet: nothing to compare with.' : al.map(function (l) {
          var dom = dominates(l, x);
          return lab(l) + (dom ? ' has ≤ km (' + l.c + ' ≤ ' + x.c + ') and ≤ minutes (' + l.t + ' ≤ ' + x.t + '): it dominates.' : ' is ' + (l.c > x.c ? 'longer (' + l.c + ' &gt; ' + x.c + ' km)' : 'slower (' + l.t + ' &gt; ' + x.t + ' min)') + ': no dominance.');
        }).join(' '))
      ];
    }
    function render() {
      var s = stg();
      if (phase === 'select') {
        var nx = L.next();
        if (s === 0) {
          task.innerHTML = Edu.stage(0) + '<p><b>Step a)</b> U holds ' + L.U.map(lab).join(', ') + ': Mila standing at ' + nm(cfg.start) + ', 0 km driven, 0 min on the sheet. ' +
            'It is the only (and so the cheapest) label, so it is selected and moves from U to P.</p><button class="btn" id="nx">Next ▸ move ' + key(nx.path) + ' to P</button>';
          task.querySelector('#nx').onclick = function () { select(nx); };
        } else if (s === 1) {
          task.innerHTML = Edu.stage(1) + '<p><b>Step a)</b> Which label in U is extended next?</p><ul class="e9-scaf">' +
            L.U.map(function (l) { return '<li>' + lab(l) + ' = ' + kmh(l) + '</li>'; }).join('') + '</ul><p class="e9-scaf">Rule: the fewest <b>km</b> wins. If two labels tie on km, take the alphabetically first path (compare letter by letter). Click its card in U below.</p>';
        } else task.innerHTML = Edu.stage(2) + '<p><b>Step a)</b> Click the next path in <b>U</b> (fewest km; tie → alphabetical). It moves into P.</p>';
      } else if (phase === 'ext') {
        var x = queue[0], v = L.node(x), al = L.alive(v), r = L.reasons(x), k = primary(r);
        var head = '<p><b>Step b)</b> Forward star of ' + lab(cur) + ': extension ' + (queue.length > 1 ? '(' + queue.length + ' left)' : '(last one)') + '</p>' +
          '<div class="e9-box">Road ' + nm(L.node(cur)) + ' → ' + nm(v) + ': <b>' + x.arc.c + ' km, ' + x.arc.t + ' min</b><br>Labels already at ' + v + ': ' + (al.map(function (l) { return lab(l); }).join(' · ') || 'none') + '</div>';
        if (s === 0) {
          var cs = checks(x);
          task.innerHTML = Edu.stage(0) + head + '<div class="e9-box"><div class="big">' + key(x.path) + ' = (' + cur.c + ' + ' + x.arc.c + ', ' + cur.t + ' + ' + x.arc.t + ') = (' + x.c + ',' + x.t + ')</div>' +
            '<div class="muted">= ' + kmh(x) + ' from ' + nm(cfg.start) + ' to ' + nm(v) + '</div><ol class="e9-scaf">' + Edu.list(cs) + '</ol><b>Verdict: ' + (k === 'keep' ? 'keep it, into U.' : 'strike it (' + k + ').') + '</b></div>' +
            '<button class="btn" id="nx">Next ▸ ' + (k === 'keep' ? 'put ' + key(x.path) + ' into U' : 'strike ' + key(x.path)) + '</button>';
          task.querySelector('#nx').onclick = function () { decide(k, r.dominated ? r.dominated[0] : undefined, true); };
        } else {
          var inp = '( <input class="num e9n" id="ic" inputmode="numeric" aria-label="km" value="' + typed.c + '"> km , <input class="num e9n" id="it" inputmode="numeric" aria-label="minutes" value="' + typed.t + '"> min )';
          task.innerHTML = Edu.stage(s) + head +
            '<div class="e9-box"><div class="big">' + key(x.path) + ' = ' + (s === 1 ? '(' + cur.c + ' + ' + x.arc.c + ', ' + cur.t + ' + ' + x.arc.t + ') = ' : '') + inp + '</div>' +
            (s === 1 ? '<ol class="e9-scaf"><li><b>Cycle?</b> Is ' + v + ' already on ' + key(cur.path) + '?</li><li><b>Legal?</b> Are the new minutes ≤ ' + R + '?</li><li><b>Dominated?</b> Is a label at ' + v + ' ≤ in km <i>and</i> ≤ in minutes?</li></ol>' : '<div class="muted" style="font-size:13px">Type the new label, then judge it. A cycle needs no arithmetic.</div>') + '</div>' +
            (domPick ? '<p style="margin-top:10px"><b>Dominated by which label at ' + v + '?</b></p><div class="row">' + al.map(function (l, q) { return '<button class="btn small ghost" data-d="' + q + '">' + lab(l) + '</button>'; }).join('') + '<button class="btn small ghost" data-d="x">← back</button></div>'
              : '<div class="row" style="margin-top:10px"><button class="btn" data-k="keep">Keep → U</button><button class="btn ghost" data-k="cycle">✗ Cycle</button><button class="btn ghost" data-k="infeasible">✗ Infeasible (minutes &gt; ' + R + ')</button><button class="btn ghost" data-k="dominated">✗ Dominated by…</button></div>');
          ['ic', 'it'].forEach(function (id) { var e = task.querySelector('#' + id); e.oninput = function () { typed[id === 'ic' ? 'c' : 't'] = e.value.trim(); }; });
          task.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { decide(b.dataset.k); }; });
          task.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { if (b.dataset.d === 'x') { domPick = false; return render(); } decide('dominated', al[+b.dataset.d]); }; });
        }
      } else if (phase === 'filter') {
        var tl = L.alive(cfg.target);
        task.innerHTML = '<p><b>U is empty: stop.</b> Filtering: P now holds every useful partial route. Among the labels that end at <b>' + nm(cfg.target) + '</b>, click the shortest one (all of them are legal, the illegal ones were struck).</p>' +
          (tl.length ? '<div class="opts">' + tl.map(function (l, q) { return '<button class="opt" data-f="' + q + '">' + lab(l) + ' = ' + kmh(l) + '</button>'; }).join('') + '</div>' : '<p>No label reached ' + cfg.target + ': no feasible path exists.</p><button class="btn" id="none">Report: infeasible</button>');
        task.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { filter(tl[+b.dataset.f]); }; });
        var nb = task.querySelector('#none'); if (nb) nb.onclick = function () { phase = 'done'; render(); };
      } else {
        task.innerHTML = '<p class="mono" style="font-size:18px">' + (answer ? 'Best feasible path: ' + lab(answer) : 'No feasible path.') + '</p>' +
          Edu.recap({
            what: answer ? 'the shortest legal route ' + route(answer.path) + ' = <b>' + answer.c + ' km</b> using <b>' + answer.t + ' min</b> of Mila\'s ' + R + ' min, found in ' + rows.length + ' steps.' : 'no route stays within ' + R + ' min.',
            why: 'a label is struck only if another label at the same crossing is ≤ in km and in minutes; every continuation adds the same to both, so the optimum is never thrown away, and cycles and overtime can never become legal again.',
            drill: 'the labelling table: list each step\'s selected path, its forward star with (length, consumption), mark cycle / infeasible / dominated, keep U and P up to date, then filter the best s–t path.',
            pit: 'striking a longer but faster label, e.g. (9,10) against (6,11). Dominance needs ≤ in <b>every</b> resource; "shorter" alone is not enough. The other classic: extending a label that is already over R<sup>max</sup>.'
          }) + '<button class="btn" id="fin">Continue ▸</button>';
        task.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
      }
      lists(); draw(); api.focus(task);
    }
    function select(q) {
      if (phase !== 'select') return;
      var exp = L.next();
      if (q !== exp) {
        api.mistake();
        return api.fb(fb, q.c > exp.c ? 'Fewest km first: ' + lab(exp) + ' is ' + exp.c + ' km, ' + lab(q) + ' is ' + q.c + ' km. (Any order finds the answer eventually, but we follow the textbook order.)' : 'Tie on ' + q.c + ' km: the textbook goes alphabetically, so ' + key(exp.path) + ' comes first.', 'bad');
      }
      cur = q; queue = L.take(q); domPick = false; typed = { c: '', t: '' };
      row = { step: rows.length + 1, sel: key(q.path), ext: [] };
      api.fb(fb, key(q.path) + ' moves from U to P: Mila\'s partial route ' + route(q.path) + ' (' + kmh(q) + ') is now being extended. ' + (queue.length ? 'There ' + (queue.length > 1 ? 'are ' + queue.length + ' roads' : 'is 1 road') + ' out of ' + nm(L.node(q)) + ', so ' + queue.length + ' extension' + (queue.length > 1 ? 's' : '') + ' to judge.' : 'Dead end: no extensions.'), 'good');
      phase = 'ext';
      if (!queue.length) endStep();
      render();
    }
    function why(r, x) {
      var v = L.node(x);
      if (r.cycle) return key(x.path) + ' visits ' + nm(v) + ' twice: a <b>cycle</b>. Driving in a circle only adds km and minutes; only elementary paths count.';
      if (r.infeasible) return key(x.path) + ' needs ' + x.t + ' min &gt; R<sup>max</sup> = ' + R + ' min: <b>infeasible</b>. Mila would be driving illegally, and more roads only add minutes.';
      var d = r.dominated[0];
      return lab(d) + ' reaches ' + nm(v) + ' with ≤ km (' + d.c + ' ≤ ' + x.c + ') <i>and</i> ≤ min (' + d.t + ' ≤ ' + x.t + '): <b>dominated</b>. Anything Mila drives after ' + v + ' adds the same to both, so ' + key(x.path) + ' can never win.';
    }
    function decide(kind, d, shown) {
      var x = queue[0], v = L.node(x), r = L.reasons(x), ok, msg;
      if (!shown && kind !== 'cycle' && !domPick) { // the label must be typed first
        var tc = Number(typed.c), tt = Number(typed.t);
        if (typed.c === '' || typed.t === '') return api.fb(fb, 'First type the new label: km and minutes of ' + key(x.path) + '.', 'bad');
        if (tc !== x.c || tt !== x.t) {
          api.mistake();
          return api.fb(fb, 'Label check: ' + key(cur.path) + ' has ' + kmh(cur) + '; the road ' + L.node(cur) + '→' + v + ' adds ' + x.arc.c + ' km and ' + x.arc.t + ' min. ' +
            (tc !== x.c ? 'km: ' + cur.c + ' + ' + x.arc.c + ' = ?' : 'minutes: ' + cur.t + ' + ' + x.arc.t + ' = ?') + ' Add km to km and minutes to minutes.', 'bad');
        }
      }
      if (kind === 'dominated' && !d) {
        if (!L.alive(v).length) { api.mistake(); return api.fb(fb, 'There is no label at ' + nm(v) + ' yet, so nothing can dominate ' + key(x.path) + '.', 'bad'); }
        domPick = true; api.fb(fb, '', ''); return render();
      }
      if (kind === 'keep') ok = !r.cycle && !r.infeasible && !r.dominated;
      else if (kind === 'dominated') ok = !!r.dominated && r.dominated.indexOf(d) >= 0;
      else ok = !!r[kind];
      if (!ok) {
        api.mistake(); domPick = false;
        if (kind === 'keep') msg = 'Strike it. ' + why(r, x);
        else if (kind === 'cycle') msg = nm(v) + ' is not on ' + key(cur.path) + ' yet: no cycle.';
        else if (kind === 'infeasible') msg = x.t + ' min ≤ ' + R + ' min: still legal for Mila.';
        else msg = lab(d) + ' vs (' + x.c + ',' + x.t + '): ' + (d.c > x.c ? 'it is longer (' + d.c + ' &gt; ' + x.c + ' km)' : 'it takes longer (' + d.t + ' &gt; ' + x.t + ' min)') + '. Dominance needs ≤ in <b>both</b> km and minutes, otherwise both labels stay.';
        render();
        return api.fb(fb, msg, 'bad');
      }
      domPick = false;
      if (kind === 'keep') {
        var res = L.keep(x), others = L.alive(v).filter(function (l) { return l !== res.label; });
        row.ext.push(key(x.path) + ' (' + x.c + ',' + x.t + ') ✓');
        msg = 'Kept: Mila can reach ' + nm(v) + ' via ' + route(x.path) + ' in ' + kmh(x) + '. It goes into U to be extended later.' +
          (others.length ? ' ' + others.map(lab).join(', ') + ' is also at ' + v + ': ' + (others[0].c < x.c ? 'shorter' : 'no longer') + ' but ' + (others[0].t > x.t ? 'slower' : 'not slower') + '. Neither is ≤ in both, so both stay, just like (6,11) and (9,10) at Bridge St on the real map.' : '') +
          (res.gone.length ? ' It dominates ' + res.gone.map(lab).join(', ') + ', which leaves U.' : '');
      } else {
        row.ext.push('<s>' + key(x.path) + '</s> (' + x.c + ',' + x.t + ') ' + (kind === 'dominated' ? 'dominated by ' + key(d.path) : kind === 'cycle' ? 'cycle' : 'infeasible'));
        msg = 'Struck. ' + why(kind === 'cycle' ? { cycle: 1 } : kind === 'infeasible' ? { infeasible: 1 } : { dominated: [d] }, x);
      }
      queue.shift(); typed = { c: '', t: '' };
      var before = stg();
      if (!queue.length) endStep();
      if (stg() !== before) msg += stg() === 1 ? '<br><b>Step 1 done, shown in full.</b> Step 2 is yours, with the checklist beside you.' : '<br><b>Step 2 done.</b> From step 3 on you work alone.';
      api.fb(fb, msg, 'good');
      render();
    }
    function endStep() {
      row.U = L.U.map(function (l) { return key(l.path); });
      row.P = L.P.map(function (l) { return key(l.path); });
      rows.push(row); row = null; cur = null;
      phase = L.U.length ? 'select' : 'filter';
    }
    function filter(l) {
      var best = L.alive(cfg.target).sort(byCost)[0];
      if (l.c > best.c) { api.mistake(); return api.fb(fb, lab(best) + ' is ' + best.c + ' km, shorter than ' + l.c + ' km, and also legal.', 'bad'); }
      answer = l; phase = 'done';
      api.fb(fb, 'Filtered: ' + lab(l) + ', i.e. ' + route(l.path) + ' in ' + kmh(l) + '. Every other extension towards ' + cfg.target + ' was a cycle, over ' + R + ' min or dominated.', 'good');
      render();
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      var m = '';
      if (phase === 'select') m = 'Next by the rule: ' + lab(L.next()) + '.';
      else if (phase === 'ext') { var x = queue[0], r = L.reasons(x), k = primary(r); m = 'New label = (' + cur.c + ' + ' + x.arc.c + ', ' + cur.t + ' + ' + x.arc.t + ') = (' + x.c + ',' + x.t + '). ' + (k === 'keep' ? 'No cycle, within ' + R + ' min, and no label at ' + L.node(x) + ' is ≤ in both: keep it.' : why(r, x)); }
      else if (phase === 'filter') m = 'Fewest km among the labels at ' + cfg.target + '.';
      api.fb(fb, m, '');
    };
    render();
  }

  // ======================= mode: Pareto chart =======================
  function paretoMode(root, cfg, api) {
    var paths = enumPaths(cfg.net, cfg.start, cfg.target), dots = [], idx = {}, NM = cfg.net.names || {};
    paths.forEach(function (p) { var k = p.c + ',' + p.t; if (idx[k] === undefined) { idx[k] = dots.length; dots.push({ c: p.c, t: p.t, paths: [] }); } dots[idx[k]].paths.push(p.path); });
    var front = pareto(dots), limits = cfg.limits.slice(), li = 0, sel = [], answers = [], drag = false, moved = false;
    var line = cfg.lineStart !== undefined ? cfg.lineStart : 29, phase = cfg.frontier ? 'f1' : 'line', showFront = !cfg.frontier;
    var cs = dots.map(function (d) { return d.c; }), ts = dots.map(function (d) { return d.t; });
    var x0 = Math.max(0, Math.min.apply(null, cs) - 2), x1 = Math.max.apply(null, cs) + 1, y0 = Math.max(0, Math.min.apply(null, ts) - 3), y1 = Math.max.apply(null, ts) + 3;
    var M = { l: 54, r: 18, t: 18, b: 44 }, W = 0, H = 0;
    var shortest = dots.slice().sort(byCost)[0], sevens = dots.filter(function (d) { return d.c === shortest.c + 1; }).sort(byCost);
    function nm(v) { return NM[v] ? NM[v] + ' (' + v + ')' : v; }
    var legend = Object.keys(NM).sort().map(function (v) { return v + ' = ' + NM[v]; }).join(' · ');

    root.innerHTML = '<div class="fig e9-fig" style="min-height:460px"><svg style="touch-action:none"></svg></div><div class="panel"><span class="tag">Field Ops · Pareto chart</span>' +
      '<h2>Mila\'s clock: ' + cfg.start + ' → ' + cfg.target + '</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div>' +
      '<div class="row" style="margin-top:10px" id="ctl"><span class="stat" style="border-color:' + INK + '">R<sup>max</sup> line: <b id="lv"></b> min</span><button class="btn small ghost" id="up" aria-label="Raise line">▲</button><button class="btn small ghost" id="dn" aria-label="Lower line">▼</button></div>' +
      Edu.brief('spprc-pareto',
        'Which route from ' + nm(cfg.start) + ' to ' + nm(cfg.target) + ' is the shortest (in km) that Mila can drive within tonight\'s limit (the driving minutes she has left before her mandatory break)?',
        'Draw every route as a dot (km, minutes). A route that another route beats on <b>both</b> km and minutes can never be the answer. The rest form the <b>Pareto frontier</b>, and for any limit the answer is the leftmost frontier dot on or below the limit line.',
        (cfg.frontier ? ['Mark the frontier: I show you the first dot, we do the second, you mark the rest.'] : []).concat(['Drag the red R<sup>max</sup> line (or use ▲ ▼) to the limit in minutes.', 'Click the shortest route on or below the line.'])) +
      Edu.howto('spprc-pareto', 'the chart and the register',
        '<p><b>Each dot</b> = one elementary route ' + cfg.start + '→' + cfg.target + ' (no crossing twice), labelled <span class="e9-key">(km, min)</span>: <span class="e9-key">(7,14)</span> = 7 km long, 14 min on Mila\'s time sheet. Routes with the same pair share a dot.</p>' +
        '<p><b>x‑axis</b> = length in km (the cost we minimise). <b>y‑axis</b> = driving time in minutes (the resource; must stay ≤ R<sup>max</sup>).</p>' +
        '<p><b>Frontier</b> (thick ring, teal staircase) = dots that no other dot beats in both: no other dot is ≤ in km <i>and</i> ≤ in minutes. <b>Red line</b> = R<sup>max</sup>; the shaded area above it and the grey dots are illegal tonight.</p>' +
        '<p><b>Register</b>: every route with its km, minutes, and ✓/✗ = legal under the current line; ★ = on the frontier. Crossings: ' + legend + '.</p>') +
      '<h3 style="margin-top:14px">Route register</h3><div class="scroll" style="max-height:260px;overflow-y:auto"><table class="tb" id="reg"></table></div></div>';
    var svg = root.querySelector('svg'), fb = root.querySelector('#fb'), task = root.querySelector('#task');
    function X(c) { return M.l + (c - x0) / (x1 - x0) * (W - M.l - M.r); }
    function Y(t) { return H - M.b - (t - y0) / (y1 - y0) * (H - M.t - M.b); }
    function Yinv(py) { return y0 + (H - M.b - py) / (H - M.t - M.b) * (y1 - y0); }
    function lim() { return limits[li]; }
    function lineOn() { return phase === 'line' || phase === 'pick' || phase === 'done'; }

    function draw() {
      var d = fit(svg); W = d[0]; H = d[1]; if (!W || !H) return;
      var wide = W > 560; M.t = wide ? 40 : 58;
      var o = '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/><rect x="' + M.l + '" y="' + M.t + '" width="' + (W - M.l - M.r) + '" height="' + (H - M.t - M.b) + '" fill="#fff" stroke="' + INK + '" stroke-width="2"/>';
      // legend band
      var lg = [['dot', '#fff', INK, 'one route (km, min)'], ['dot', '#fff', DPET, 'frontier'], ['dot', '#cfc8ba', INK, 'over the limit'], ['line', TOM, '', 'Rᵐᵃˣ = limit (min)']];
      var lx = M.l, lyy = 16;
      lg.forEach(function (g, k) {
        if (!wide && k === 2) { lx = M.l; lyy = 34; }
        o += g[0] === 'dot' ? '<circle cx="' + (lx + 7) + '" cy="' + (lyy - 4) + '" r="6" fill="' + g[1] + '" stroke="' + g[2] + '" stroke-width="' + (g[2] === DPET ? 4 : 2.5) + '"/>'
          : '<line x1="' + lx + '" y1="' + (lyy - 4) + '" x2="' + (lx + 18) + '" y2="' + (lyy - 4) + '" stroke="' + TOM + '" stroke-width="4" stroke-dasharray="7 4"/>';
        o += txt(lx + 22, lyy, g[3], { fs: 12, fw: 400 });
        lx += 34 + g[3].length * 7.2;
      });
      var c, t;
      for (c = Math.ceil(x0 / 2) * 2; c <= x1; c += 2) o += '<line x1="' + X(c) + '" y1="' + M.t + '" x2="' + X(c) + '" y2="' + (H - M.b) + '" stroke="#e4ddcf"/>' + txt(X(c), H - M.b + 18, c, { a: 'middle', fw: 400 });
      for (t = Math.ceil(y0 / 5) * 5; t <= y1; t += 5) o += '<line x1="' + M.l + '" y1="' + Y(t) + '" x2="' + (W - M.r) + '" y2="' + Y(t) + '" stroke="#e4ddcf"/>' + txt(M.l - 8, Y(t) + 4, t, { a: 'end', fw: 400 });
      o += txt((M.l + W - M.r) / 2, H - 8, 'route length (km)  →', { a: 'middle', fill: SLATE }) + '<text x="14" y="' + ((H + M.t) / 2) + '" transform="rotate(-90 14 ' + ((H + M.t) / 2) + ')" text-anchor="middle" font-size="13" font-weight="600" fill="' + SLATE + '">driving time (min)  →</text>';
      if (showFront) {
        var f = front.slice().sort(function (a, b) { return a.c - b.c; }), pts = [];
        f.forEach(function (p, k) { pts.push(X(p.c) + ',' + Y(p.t)); if (f[k + 1]) pts.push(X(f[k + 1].c) + ',' + Y(p.t)); });
        o += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + TEAL + '" stroke-width="5" stroke-dasharray="10 6"/>';
      }
      if (lineOn()) {
        var ly = Y(line);
        o += '<rect x="' + M.l + '" y="' + M.t + '" width="' + (W - M.l - M.r) + '" height="' + Math.max(0, ly - M.t) + '" fill="' + TOM + '" opacity=".08"/>' +
          '<line x1="' + M.l + '" y1="' + ly + '" x2="' + (W - M.r) + '" y2="' + ly + '" stroke="' + TOM + '" stroke-width="4" stroke-dasharray="14 7"/>' +
          '<circle cx="' + M.l + '" cy="' + ly + '" r="11" fill="' + TOM + '" stroke="' + INK + '" stroke-width="3" style="cursor:ns-resize"/>' +
          txt(W - M.r - 6, ly - 8, 'R<tspan baseline-shift="super" font-size="9">max</tspan> = ' + line + ' min', { a: 'end', fill: TOM });
      }
      dots.forEach(function (p) {
        var above = lineOn() && p.t > line, isF = showFront && front.indexOf(p) >= 0, picked = answers.indexOf(p) >= 0, marked = !lineOn() && sel.indexOf(p) >= 0;
        var fill = picked ? TOM : marked ? MUST : above ? '#cfc8ba' : '#fff';
        o += '<circle cx="' + X(p.c) + '" cy="' + Y(p.t) + '" r="6.5" fill="' + fill + '" stroke="' + (isF ? DPET : INK) + '" stroke-width="' + (isF ? 4 : 2.5) + '"/>' +
          txt(X(p.c) + 10, Y(p.t) + 4, '(' + p.c + ',' + p.t + ')', { fs: 11, fw: isF || marked ? 700 : 400, fill: above ? SLATE : INK });
      });
      svg.innerHTML = o;
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);

    function nearest(ev) {
      var r = svg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, best = null, bd = 18;
      dots.forEach(function (p) { var d = Math.hypot(X(p.c) - px, Y(p.t) - py); if (d < bd) { bd = d; best = p; } });
      return best;
    }
    svg.addEventListener('pointerdown', function (ev) {
      if (!lineOn()) return;
      var r = svg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
      if (Math.abs(py - Y(line)) < 12 || px < M.l + 12) { drag = true; moved = false; svg.setPointerCapture(ev.pointerId); ev.preventDefault(); }
    });
    svg.addEventListener('pointermove', function (ev) {
      if (!drag) return;
      var r = svg.getBoundingClientRect(), v = Math.round(Yinv(ev.clientY - r.top));
      v = Math.max(Math.ceil(y0), Math.min(Math.floor(y1), v));
      if (v !== line) { moved = true; setLine(v); }
    });
    svg.addEventListener('pointerup', function () { drag = false; });
    svg.addEventListener('click', function (ev) { if (moved) { moved = false; return; } var p = nearest(ev); if (p) clickDot(p); });
    root.querySelector('#up').onclick = function () { if (lineOn()) setLine(Math.min(Math.floor(y1), line + 1)); };
    root.querySelector('#dn').onclick = function () { if (lineOn()) setLine(Math.max(Math.ceil(y0), line - 1)); };

    function setLine(v) {
      if (phase === 'done') return;
      line = v;
      if (phase === 'line' && line === lim()) { phase = 'pick'; api.fb(fb, 'Line at ' + line + ' min. Every dot above it is a route Mila may not drive tonight: it would put more than ' + line + ' min on her time sheet.', 'good'); }
      else if (phase === 'pick' && line !== lim()) { phase = 'line'; api.fb(fb, '', ''); }
      render();
    }
    function routeName(path) { return path.map(function (v) { return v; }).join('‑'); }
    function nameOf(p) { return p.paths.map(routeName).join(' / ') + ' (' + p.c + ',' + p.t + ')'; }
    function story(p) { return nameOf(p) + ' = ' + p.c + ' km, ' + p.t + ' min'; }
    function clickDot(p) {
      if (phase === 'f1') return api.fb(fb, 'Read my example first, then press Next.', '');
      if (phase === 'f2') {
        if (sevens.indexOf(p) < 0) return api.fb(fb, 'Look at the dots at <b>' + (shortest.c + 1) + ' km</b>: ' + sevens.map(function (d) { return '(' + d.c + ',' + d.t + ')'; }).join(' and ') + '.', '');
        if (p !== sevens[0]) { api.mistake(); return api.fb(fb, story(p) + '. Same km as ' + story(sevens[0]) + ', but ' + (p.t - sevens[0].t) + ' min slower. ≤ km and ≤ min: (' + sevens[0].c + ',' + sevens[0].t + ') beats it, so (' + p.c + ',' + p.t + ') is <b>not</b> on the frontier.', 'bad'); }
        sel.push(p); phase = 'frontier';
        api.fb(fb, 'Right: ' + story(p) + ' survives. Equal km, ' + (sevens[1] ? (sevens[1].t - p.t) + ' min faster than (' + sevens[1].c + ',' + sevens[1].t + '), which is dominated' : 'and nothing beats it') + '. It also beats (' + shortest.c + ',' + shortest.t + ') on minutes, so both are trade‑offs. <b>Now mark the rest alone.</b>', 'good');
        return render();
      }
      if (phase === 'frontier') { var i = sel.indexOf(p); if (i >= 0) sel.splice(i, 1); else sel.push(p); api.fb(fb, (i >= 0 ? 'Unmarked ' : 'Marked ') + story(p) + '.', ''); return render(); }
      if (phase === 'line') return api.fb(fb, 'First drag the red line (or use ▲ ▼) to the limit: <b>' + lim() + ' min</b>.', 'bad');
      if (phase !== 'pick') return;
      var best = bestFeasible(dots, lim());
      if (p.t > lim()) { api.mistake(); return api.fb(fb, story(p) + ': ' + p.t + ' min is above the ' + lim() + ' min line. Mila must stop for her break at minute ' + lim() + ', ' + (p.t - lim()) + ' min short of Fernwood Clinic.', 'bad'); }
      if (p !== best) { api.mistake(); return api.fb(fb, story(p) + ' is legal, but ' + (best.c < p.c ? 'a shorter dot (fewer km) is still on or under the line. Look further left.' : 'an equally short dot needs fewer minutes.'), 'bad'); }
      answers.push(p);
      var msg = 'R<sup>max</sup> = ' + lim() + ' min: <b>' + story(p) + '</b>. Every dot further left needs more than ' + lim() + ' min.';
      var prevLim = li > 0 ? limits[li - 1] : cfg.prev;
      if (prevLim !== undefined) { var pb = bestFeasible(dots, prevLim); if (pb && pb !== p) msg += ' The answer flips: at ' + prevLim + ' min it was ' + story(pb) + '; one minute less costs Mila ' + (p.c - pb.c) + ' km more.'; }
      if (front.indexOf(p) >= 0) msg += ' A frontier dot, as always.';
      api.fb(fb, msg, 'good');
      li++; phase = li < limits.length ? 'line' : 'done';
      render();
    }
    function checkFront() {
      var extra = sel.filter(function (p) { return front.indexOf(p) < 0; }), miss = front.filter(function (p) { return sel.indexOf(p) < 0; });
      if (!extra.length && !miss.length) {
        showFront = true; phase = 'line'; sel = [];
        api.fb(fb, 'Frontier: ' + front.slice().sort(byCost).map(function (p) { return '(' + p.c + ',' + p.t + ')'; }).join(', ') + '. The other ' + (dots.length - front.length) + ' dots are beaten on both km and minutes; they can never be the answer, whatever the limit.', 'good');
        return render();
      }
      api.mistake();
      if (extra.length) {
        var p = extra[0], q = dots.filter(function (d) { return d !== p && dominates(d, p) && (d.c < p.c || d.t < p.t); })[0];
        return api.fb(fb, '(' + p.c + ',' + p.t + ') is beaten by (' + q.c + ',' + q.t + '): ' + q.c + ' ≤ ' + p.c + ' km and ' + q.t + ' ≤ ' + p.t + ' min. Not on the frontier.', 'bad');
      }
      api.fb(fb, 'Missing: (' + miss[0].c + ',' + miss[0].t + '). Every dot with fewer km needs more minutes, so no other dot is ≤ in both.', 'bad');
    }
    function render() {
      root.querySelector('#lv').textContent = lineOn() ? line : '–';
      root.querySelector('#ctl').style.opacity = lineOn() ? 1 : 0.4;
      if (phase === 'f1') {
        sel = [shortest];
        task.innerHTML = Edu.stage(0) + '<p><b>The frontier, first dot.</b> The leftmost dot ' + story(shortest) + ' is the shortest route of all. No dot has fewer km, and no other dot ties it at ' + shortest.c + ' km, so no dot can be ≤ in km and better in something: <b>nothing beats it</b>. It is on the frontier (marked yellow), even though its ' + shortest.t + ' min are hopeless for Mila. The frontier keeps every trade‑off, not just the useful ones.</p><button class="btn" id="nx">Next ▸</button>';
        task.querySelector('#nx').onclick = function () { phase = 'f2'; api.fb(fb, '', ''); render(); };
      } else if (phase === 'f2') {
        task.innerHTML = Edu.stage(1) + '<p><b>Second dot, together.</b> Two routes are ' + (shortest.c + 1) + ' km long: ' + sevens.map(story).join(' and ') + '.</p><p class="e9-scaf">Same km, so only the minutes decide. The faster one is ≤ in km <i>and</i> ≤ in minutes: it dominates the other. <b>Click the dot that survives.</b></p>';
      } else if (phase === 'frontier') {
        task.innerHTML = Edu.stage(2) + '<p>Mark every other frontier dot: a dot that no other dot beats in <i>both</i> km and minutes. Scan left to right: a dot joins only if it is <b>faster</b> than every frontier dot to its left. Click to mark or unmark, then check.</p><button class="btn" id="chk">Check frontier (' + sel.length + ' marked)</button>';
        task.querySelector('#chk').onclick = checkFront;
      } else if (phase === 'line' || phase === 'pick') {
        task.innerHTML = '<p><b>Limit tonight: ' + lim() + ' min</b> of driving. ' + (phase === 'line' ? 'Drag the red line (or ▲ ▼) to ' + lim() + ' min.' : 'Click the <b>shortest</b> route (fewest km) on or below the line.') + '</p>';
      } else {
        var a = answers[answers.length - 1];
        task.innerHTML = '<p class="mono">' + answers.map(story).join('<br>') + '</p>' +
          Edu.recap({
            what: 'with R<sup>max</sup> = ' + limits[li - 1] + ' min the shortest legal route ' + cfg.start + '→' + cfg.target + ' is ' + a.paths.map(routeName).join(' / ') + ': <b>' + a.c + ' km</b>, ' + a.t + ' min.',
            why: 'a dot that another dot beats in both km and minutes loses under every limit, so the optimum is always the leftmost frontier dot that sits on or below the line.',
            drill: '"Draw the Pareto chart (x = length, y = consumption), mark the Pareto‑optimal paths and give the best path for R<sup>max</sup> = …". Expect to redo it for a second limit.',
            pit: 'picking the overall shortest route (6 km, 29 min) without checking the minutes, or forgetting that no dot under the line means: no feasible path exists.'
          }) + '<button class="btn" id="fin">Continue ▸</button>';
        task.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
      }
      var reg = '<tr><th>route</th><th>km</th><th>min</th><th>legal</th></tr>';
      paths.slice().sort(byCost).forEach(function (p) {
        var d = dots[idx[p.c + ',' + p.t]], isF = showFront && front.indexOf(d) >= 0;
        reg += '<tr><td style="text-align:left' + (isF ? ';font-weight:700' : '') + '">' + routeName(p.path) + (isF ? ' ★' : '') + '</td><td>' + p.c + '</td><td>' + p.t + '</td><td>' + (lineOn() ? (p.t <= line ? '✓' : '✗') : '') + '</td></tr>';
      });
      root.querySelector('#reg').innerHTML = reg;
      draw(); api.focus(task);
    }
    render();
  }

  G.modes.spprc = function (root, cfg, api) { return cfg.kind === 'pareto' ? paretoMode(root, cfg, api) : labelMode(root, cfg, api); };
  G.modes.spprc.core = core;

  // ======================= mode: shortest path as binary LP =======================
  // arcs [u, v, c]; flow balance in the textbook form: sum_j x_ij - sum_j x_ji = B(i)
  function buildLP(nodes, arcs, B) {
    return {
      sense: 'min', c: arcs.map(function (a) { return a[2]; }),
      A: nodes.map(function (i) { return arcs.map(function (a) { return a[0] === i ? 1 : a[1] === i ? -1 : 0; }); }),
      ops: nodes.map(function () { return '='; }), b: nodes.map(function (i) { return B[i] || 0; }),
      lb: arcs.map(function () { return 0; }), ub: arcs.map(function () { return 1; })
    };
  }
  function dijkstra(nodes, arcs, s) { // textbook Dijkstra on a digraph; permanent labels never change
    var L = {}, perm = {}; nodes.forEach(function (v) { L[v] = Infinity; }); L[s] = 0;
    for (;;) {
      var u = null; nodes.forEach(function (v) { if (!perm[v] && L[v] < Infinity && (u === null || L[v] < L[u])) u = v; });
      if (u === null) return L;
      perm[u] = true;
      arcs.forEach(function (a) { if (a[0] === u && !perm[a[1]] && L[u] + a[2] < L[a[1]]) L[a[1]] = L[u] + a[2]; });
    }
  }
  function digraph(cfg) { return { nodes: cfg.nodes, directed: true, edges: cfg.arcs.map(function (a) { return [a[0], a[1], a[2], 0]; }) }; }
  function costOptions(cfg, path, obj) { // correct value + plausible distractors
    var abs = 0, all = enumPaths(digraph(cfg), cfg.start, cfg.end).sort(byCost), o = [[obj, true, 'Right: the subsidy counts with its sign.']];
    for (var i = 0; i + 1 < path.length; i++) cfg.arcs.forEach(function (a) { if (a[0] === path[i] && a[1] === path[i + 1]) abs += Math.abs(a[2]); });
    if (abs !== obj) o.push([abs, false, 'You dropped the minus sign: arc ' + cfg.neg + ' costs −2, it pays you.']);
    all.forEach(function (p) {
      if (o.length < 4 && !o.some(function (x) { return x[0] === p.c; })) o.push([p.c, false, 'That is ' + pname(p.path) + ', not the path the solver chose.']);
    });
    return o.sort(function (a, b) { return a[0] - b[0]; });
  }

  G.modes.spplp = function (root, cfg, api) {
    var nodes = Object.keys(cfg.nodes), arcs = cfg.arcs, B = {}, coef = {}, wrong = {}, res = null, trace = [], phase = 'q', copts = null;
    var Bok = {}; nodes.forEach(function (i) { B[i] = 0; Bok[i] = i === cfg.start ? 1 : i === cfg.end ? -1 : 0; });
    var rn = cfg.rowNode, S0 = cfg.start, E0 = cfg.end;
    function outs(i) { return arcs.filter(function (a) { return a[0] === i; }); }
    function ins(i) { return arcs.filter(function (a) { return a[1] === i; }); }
    function eur(c) { return c < 0 ? '−€' + Math.abs(c) : '€' + c; }
    root.innerHTML = '<div class="fig e9-fig" style="min-height:400px"><svg></svg></div><div class="panel"><span class="tag">Model Desk · Shortest path LP</span>' +
      '<h2>' + (cfg.title || 'Route ' + S0 + ' → ' + E0 + ' as a binary LP') + '</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin-top:12px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      Edu.brief('spplp',
        'What is the cheapest way (in €) for Mila to drive from crossing ' + S0 + ' to crossing ' + E0 + ' through the one‑way harbour, where Vane\'s street ' + cfg.neg + ' even pays €2?',
        'Do not search at all: write the route as yes/no decisions x<sub>ij</sub>, one per one‑way street, and demand that every crossing "balances" (streets used out minus streets used in). The LP solver then finds the cheapest balanced choice, negative cost included.',
        ['Decide which node is q in the textbook notation.', 'Set the right‑hand side B(i) for every crossing: I show you the start, we do the end, you do the rest.', 'Write one flow‑balance row by hand.', 'Let the solver run, read the route off the x = 1 streets and type its cost.']) +
      Edu.howto('spplp', 'the model',
        '<p class="mono" style="background:#fff;border:2px solid ' + INK + ';padding:8px;border-radius:4px;margin-bottom:6px">min F = ΣΣ c<sub>ij</sub>·x<sub>ij</sub><br>Σ<sub>j</sub> x<sub>ij</sub> − Σ<sub>j</sub> x<sub>ji</sub> = B(i) &nbsp;∀ i &nbsp;&nbsp;(out − in)<br>x<sub>ij</sub> ∈ {0,1}</p>' +
        '<ul><li><b>i, j</b> = crossings 1–6 of the harbour district. An arrow on the map is a one‑way street i → j.</li>' +
        '<li><b>c<sub>ij</sub></b> = cost of driving street i → j in € (the number on the arrow). ' + cfg.neg + ' costs −2: Vane pays €2.</li>' +
        '<li><b>x<sub>ij</sub></b> = 1 if Mila drives street i → j, 0 if she does not. <b>F</b> = total cost of the streets she uses, in €.</li>' +
        '<li><b>Σ<sub>j</sub> x<sub>ij</sub></b> = how many used streets <b>leave</b> crossing i; <b>Σ<sub>j</sub> x<sub>ji</sub></b> = how many used streets <b>enter</b> it.</li>' +
        '<li><b>B(i)</b> = out − in at crossing i: +1 where the trip starts (one street leaves, none enters), −1 where it ends (one enters, none leaves), 0 where Mila only passes through (in = out).</li></ul>') +
      '</div>';
    var svg = root.querySelector('svg'), fb = root.querySelector('#fb'), task = root.querySelector('#task');
    function arcName(a) { return 'x<sub>' + a[0] + a[1] + '</sub>'; }
    function xOf(a) { return res ? res.x[arcs.indexOf(a)] : 0; }
    function bShown(v) { return phase !== 'q' && (phase !== 'B0' || v === S0) && (phase !== 'B1' || v === S0); }

    function draw() {
      var d = fit(svg), W = d[0], H = d[1]; if (!W || !H) return;
      var pos = positions({ nodes: cfg.nodes }, W, H, 50), o = '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1b1b1e"/></marker></defs>';
      o += '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>';
      arcs.forEach(function (a) {
        var p = pos[a[0]], q = pos[a[1]], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
        var onT = trace.length > 1 && trace.some(function (v, k) { return k > 0 && trace[k - 1] === a[0] && v === a[1]; });
        var col = onT ? TOM : xOf(a) > 0.5 ? MUST : a[2] < 0 ? TOM : INK;
        o += '<line x1="' + (p[0] + ux * 26) + '" y1="' + (p[1] + uy * 26) + '" x2="' + (q[0] - ux * 30) + '" y2="' + (q[1] - uy * 30) + '" stroke="' + col + '" stroke-width="' + (onT || xOf(a) > 0.5 ? 8 : 4) + '" marker-end="url(#ah)"/>';
        o += tagSVG((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, a[2] < 0 ? '−' + Math.abs(a[2]) : a[2], a[2] < 0 ? TOM : INK, a[2] < 0 ? 38 : 30);
      });
      nodes.forEach(function (v) {
        var p = pos[v];
        o += nodeSVG(v, p, trace.indexOf(v) >= 0 ? TOM : v === S0 ? MUST : v === E0 ? TEAL : '#fff');
        if (bShown(v)) o += txt(p[0], p[1] + (cfg.nodes[v][1] < 0.5 ? -32 : 44), 'B=' + (B[v] > 0 ? '+1' : B[v] < 0 ? '−1' : '0'), { a: 'middle', fill: B[v] ? TOM : SLATE });
      });
      // legend (top left)
      var lx = 8, ly = 8;
      o += '<rect x="' + lx + '" y="' + ly + '" width="206" height="80" rx="4" fill="#fff" stroke="' + INK + '" stroke-width="1.5" opacity=".94"/>' +
        txt(lx + 8, ly + 17, '→ one‑way street', { fs: 11.5, fw: 400 }) + txt(lx + 8, ly + 34, 'number = cost in €', { fs: 11.5, fw: 400 }) +
        txt(lx + 8, ly + 51, '−2 = Vane pays €2', { fs: 11.5, fill: TOM }) + txt(lx + 8, ly + 68, 'yellow start ' + S0 + ' · teal end ' + E0, { fs: 11.5, fw: 400 });
      svg.innerHTML = o;
      svg.querySelectorAll('.nd').forEach(function (g) { g.onclick = function () { clickNode(g.dataset.v); }; });
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);

    var Q = [
      ['q = ' + S0 + '. Out − in = +1 means one more used street leaves than enters: that is where the trip starts.', true, 'Right. The letters mislead; the signs do not. q is the start ' + S0 + ', s the end ' + E0 + '.'],
      ['q = ' + E0 + '. "s" surely stands for start, so q must be the end.', false, 'The letters fool you, the signs don\'t. No street leaves crossing ' + E0 + ', so out − in can only be −1 there.'],
      ['It does not matter, the model is symmetric.', false, 'Swap them and the model asks for a route ' + E0 + ' → ' + S0 + '. Every street is one‑way, so that is infeasible.']
    ];
    var WHY = [
      ['A permanent label is never revised. Dijkstra assumes a route can only get longer as it grows, so a negative street found later could undercut a label that is already fixed.', true,
        'Exactly. Chalk example: S→A 2, S→B 5, B→A −4. Dijkstra fixes A at 2, yet S→B→A costs 1. The LP has no such blind spot; it only needs no negative <i>cycle</i>.'],
      ['On this network Dijkstra gives the wrong answer.', false, 'Not here, by luck: run it and it reaches 13, because node 4 is still temporary when 5 is scanned. Risky does not mean always wrong.'],
      ['A negative arc always creates a negative cycle.', false, 'This digraph is acyclic: no cycle at all. One negative arc is harmless. A negative cycle would be the real danger: with 0 ≤ x ≤ 1 the LP stays bounded, but it would switch the cycle on and the answer would no longer be a path.'],
      ['Computers cannot add negative numbers.', false, 'AURA would like you to believe that.']
    ];
    function rowText() {
      var s = '';
      arcs.forEach(function (a) { var k = coef[a[0] + a[1]] || 0; if (k) s += (s ? (k > 0 ? ' + ' : ' − ') : (k > 0 ? '' : '−')) + 'x' + a[0] + a[1]; });
      return (s || '0') + ' = ' + Bok[rn];
    }
    function list(a) { return a.map(arcName).join(', ') || 'none'; }
    function render() {
      if (phase === 'q') {
        task.innerHTML = '<p>In the textbook notation, the right‑hand side is <b>+1 if i = q</b>, <b>−1 if i = s</b>, 0 otherwise. Mila drives from <b>' + S0 + '</b> to <b>' + E0 + '</b>. Which node is q?</p>' + choiceHTML(Q, wrong);
        task.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { mc(Q, +b.dataset.k, 'B0'); }; });
      } else if (phase === 'B0') {
        task.innerHTML = Edu.stage(0) + '<p><b>B(' + S0 + '), the start.</b></p><div class="e9-box">Streets leaving ' + S0 + ': ' + list(outs(S0)) + '. Streets entering ' + S0 + ': ' + list(ins(S0)) + '.<br>' +
          'Mila sets off from ' + S0 + ' on exactly one of the leaving streets and never comes back: out − in = 1 − 0 = <b>+1</b>.<br>So the row of node ' + S0 + ' reads ' + outs(S0).map(arcName).join(' + ') + ' = +1: "use exactly one street out of the depot crossing".</div><button class="btn" id="nx">Next ▸ set B(' + S0 + ') = +1</button>';
        task.querySelector('#nx').onclick = function () { B[S0] = 1; phase = 'B1'; api.fb(fb, 'B(' + S0 + ') = +1: one unit of "route" leaves crossing ' + S0 + '.', 'good'); render(); };
      } else if (phase === 'B1') {
        task.innerHTML = Edu.stage(1) + '<p><b>B(' + E0 + '), the end.</b></p><div class="e9-box">Streets leaving ' + E0 + ': ' + list(outs(E0)) + '. Streets entering ' + E0 + ': ' + list(ins(E0)) + '.' +
          '<ol class="e9-scaf"><li>How many used streets leave ' + E0 + ' when Mila arrives and stops? (out)</li><li>How many used streets enter it? (in)</li><li>B(' + E0 + ') = out − in = ?</li></ol>' +
          'B(' + E0 + ') = <input class="num e9n" id="b1" aria-label="B of end node"></div><button class="btn" id="chk">Check ▸</button>';
        var inp = task.querySelector('#b1'), go = function () {
          var raw = inp.value.trim().replace('−', '-'), v = Number(raw);
          if (raw === '' || !isFinite(v)) return api.fb(fb, 'Type a number, e.g. 0, 1 or −1.', 'bad');
          if (v !== -1) { api.mistake(); return api.fb(fb, v === 1 ? 'That is the start\'s value. At ' + E0 + ' nothing leaves and one street enters: 0 − 1 = −1.' : 'Mila arrives on exactly one street and leaves on none: out − in = 0 − 1 = −1.', 'bad'); }
          B[E0] = -1; phase = 'B'; api.fb(fb, 'B(' + E0 + ') = −1: the route arrives at the end crossing and stays there. Now the pass‑through crossings, on your own.', 'good'); render();
        };
        task.querySelector('#chk').onclick = go; inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      } else if (phase === 'B') {
        task.innerHTML = Edu.stage(2) + '<p>Set <b>B(i)</b> for the remaining crossings (click to cycle 0 → +1 → −1). Ask: does Mila start here, end here, or only pass through?</p><div class="scroll"><table class="tb"><tr><th>i</th><th>leaves (out)</th><th>enters (in)</th><th>B(i)</th></tr>' +
          nodes.map(function (i) {
            var fixed = i === S0 || i === E0;
            return '<tr><td>' + i + '</td><td>' + (outs(i).map(arcName).join(', ') || '–') + '</td><td>' + (ins(i).map(arcName).join(', ') || '–') + '</td>' +
              '<td>' + (fixed ? '<b>' + (B[i] > 0 ? '+1' : '−1') + '</b>' : '<button class="btn small ghost" data-b="' + i + '">' + (B[i] > 0 ? '+1' : B[i] < 0 ? '−1' : '0') + '</button>') + '</td></tr>';
          }).join('') + '</table></div><div class="row" style="margin-top:10px"><button class="btn" id="chk">Check B(i) ▸</button></div>';
        task.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { var i = b.dataset.b; B[i] = B[i] === 0 ? 1 : B[i] === 1 ? -1 : 0; render(); }; });
        task.querySelector('#chk').onclick = checkB;
      } else if (phase === 'row') {
        task.innerHTML = '<p>Now the flow‑balance row of crossing <b>' + rn + '</b>: Σ<sub>j</sub> x<sub>' + rn + 'j</sub> − Σ<sub>j</sub> x<sub>j' + rn + '</sub> = B(' + rn + '). In words: streets used out of ' + rn + ' minus streets used into ' + rn + '. Click each variable to cycle its coefficient 0 → +1 → −1.</p><div class="row">' +
          arcs.map(function (a) { var k = coef[a[0] + a[1]] || 0; return '<button class="btn small ' + (k ? '' : 'ghost') + '" data-x="' + a[0] + a[1] + '">' + (k > 0 ? '+' : k < 0 ? '−' : '') + arcName(a) + '</button>'; }).join('') +
          '</div><p class="mono" style="font-size:18px;margin-top:10px">' + rowText() + '</p><button class="btn" id="chk">Check row ▸</button>';
        task.querySelectorAll('[data-x]').forEach(function (b) { b.onclick = function () { var k = b.dataset.x, v = coef[k] || 0; coef[k] = v === 0 ? 1 : v === 1 ? -1 : 0; render(); }; });
        task.querySelector('#chk').onclick = checkRow;
      } else if (phase === 'solve') {
        task.innerHTML = '<p>Model complete: ' + arcs.length + ' yes/no variables (one per street), ' + nodes.length + ' flow‑balance rows (one per crossing). AURA\'s Dijkstra subroutine is sulking, so the LP solver takes it.</p><button class="btn" id="run">Run ORSolver.solveLP ▸</button>';
        task.querySelector('#run').onclick = solve;
      } else if (phase === 'trace') {
        task.innerHTML = resHTML() + '<p>Read the route off the solution: x = 1 means "Mila drives this street". Click the crossings from <b>' + S0 + '</b> to <b>' + E0 + '</b> along the yellow streets.</p><p class="mono">Route: ' + (trace.join(' → ') || '…') + '</p>';
      } else if (phase === 'cost') {
        task.innerHTML = resHTML() + '<p class="mono">Route: ' + trace.join(' → ') + '</p><p>What does it cost? Add the € of the streets on the route.</p>' +
          '<div class="e9-box">F = <input class="num e9n" id="cost" inputmode="numeric" aria-label="cost in euro"> €</div><button class="btn" id="chk">Check ▸</button>';
        var ci = task.querySelector('#cost'), cgo = function () { typedCost(ci.value); };
        task.querySelector('#chk').onclick = cgo; ci.onkeydown = function (e) { if (e.key === 'Enter') cgo(); };
      } else if (phase === 'why') {
        task.innerHTML = '<p class="mono">F* = €' + res.obj + ' via ' + trace.join(' → ') + '</p><p>Last question. Why is Dijkstra <b>risky</b> with negative arcs?</p>' + choiceHTML(WHY, wrong);
        task.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { mc(WHY, +b.dataset.k, 'done'); }; });
      } else {
        task.innerHTML = '<p class="mono" style="font-size:18px">' + trace.join(' → ') + ' = €' + res.obj + '</p>' +
          Edu.recap({
            what: 'the cheapest route through the one‑way harbour, ' + trace.join(' → ') + ' = ' + sumStr() + ' = <b>€' + res.obj + '</b>, Vane\'s subsidy included.',
            why: 'each crossing balances (out − in = B(i)), so the x = 1 streets form one connected route from ' + S0 + ' to ' + E0 + '; the solver then just minimises the € on those streets, and flow‑balance LPs already come out 0/1.',
            drill: 'Write the shortest path as a binary LP with one flow‑balance row per node (often written out for one node), then implement it in GAMS.',
            pit: 'flipping the signs: the textbook notation calls the start q (out − in = +1) and the end s. Swapped, the model looks for a route ' + E0 + ' → ' + S0 + ' against the one‑way streets: infeasible.'
          }) + '<button class="btn" id="fin">Continue ▸</button>';
        task.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
      }
      draw(); api.focus(task);
    }
    function resHTML() {
      return '<p class="mono">status: ' + res.status + ' · F = €' + res.obj + '<br>' + arcs.map(function (a, k) { return '<span style="' + (res.x[k] > 0.5 ? 'color:' + TOM + ';font-weight:700' : 'color:' + SLATE) + '">x' + a[0] + a[1] + '=' + res.x[k] + '</span>'; }).join(' ') + '</p>';
    }
    function mc(opts, k, next) {
      if (!opts[k][1]) { wrong[k] = true; api.mistake(); render(); return api.fb(fb, opts[k][2], 'bad'); }
      wrong = {}; phase = next; api.fb(fb, opts[k][2], 'good'); render();
    }
    function sumStr() { return trace.slice(1).map(function (n, k) { var c = arcs.filter(function (a) { return a[0] === trace[k] && a[1] === n; })[0][2]; return k === 0 ? String(c) : c < 0 ? ' − ' + Math.abs(c) : ' + ' + c; }).join(''); }
    function typedCost(raw) {
      raw = String(raw).trim().replace('−', '-').replace('€', '');
      var v = Number(raw);
      if (raw === '' || !isFinite(v)) return api.fb(fb, 'Type the total cost in €, a whole number.', 'bad');
      if (v === res.obj) { phase = 'why'; return api.fb(fb, 'Right: ' + sumStr() + ' = €' + res.obj + '. The subsidy counts with its sign: Vane pays Mila €2 on ' + cfg.neg + '.', 'good'), render(); }
      api.mistake();
      var hit = copts.filter(function (o) { return o[0] === v && !o[1]; })[0];
      api.fb(fb, hit ? hit[2] : 'Not €' + v + '. Add the costs of the streets with x = 1, one by one; ' + cfg.neg + ' counts as −2.', 'bad');
    }
    function checkB() {
      var bad = nodes.filter(function (i) { return B[i] !== Bok[i]; });
      if (!bad.length) { phase = 'row'; api.fb(fb, 'B = +1 at ' + S0 + ', −1 at ' + E0 + ', 0 elsewhere. One unit of "route" leaves the start, passes through some crossings (in = out there) and arrives at the end.', 'good'); return render(); }
      api.mistake();
      var r = ORSolver.solveLP(buildLP(nodes, arcs, B)), i = bad[0], sum = 0;
      nodes.forEach(function (n) { sum += B[n]; });
      var msg = 'AURA runs your right‑hand side: <b>' + r.status.toUpperCase() + '</b>' + (r.status === 'optimal' ? ' (F = €' + r.obj + ')' : '') + '. ';
      if (sum !== 0) msg += 'Σ B(i) = ' + sum + ', but every route that starts must end somewhere: the B(i) must sum to 0.';
      else msg += 'Crossing ' + i + ' is a pass‑through: if Mila drives in, she drives out again, so in = out and B = 0.';
      api.fb(fb, msg, 'bad');
    }
    function checkRow() {
      var bad = arcs.filter(function (a) { var want = a[0] === rn ? 1 : a[1] === rn ? -1 : 0; return (coef[a[0] + a[1]] || 0) !== want; });
      if (!bad.length) { phase = 'solve'; api.fb(fb, 'Row ' + rn + ': ' + rowText() + '. If Mila enters crossing ' + rn + ' on one street, she must leave it on one: in = out.', 'good'); return render(); }
      api.mistake();
      var a = bad[0];
      api.fb(fb, 'x<sub>' + a[0] + a[1] + '</sub>: ' + (a[0] === rn ? 'street ' + a[0] + '→' + a[1] + ' leaves crossing ' + rn + ', so it sits in Σ<sub>j</sub> x<sub>' + rn + 'j</sub> with +1.' : a[1] === rn ? 'street ' + a[0] + '→' + a[1] + ' enters crossing ' + rn + ', so it is subtracted (−1).' : 'street ' + a[0] + '→' + a[1] + ' does not touch crossing ' + rn + ': coefficient 0.'), 'bad');
    }
    function solve() {
      B = {}; nodes.forEach(function (i) { B[i] = Bok[i]; });
      res = ORSolver.solveLP(buildLP(nodes, arcs, B));
      phase = 'trace'; trace = [];
      api.fb(fb, 'The LP relaxation already returns 0/1 values: flow‑balance matrices are well behaved. Negative costs are fine without a negative cycle.', 'good');
      render();
    }
    function clickNode(v) {
      if (phase !== 'trace') return;
      var last = trace[trace.length - 1];
      var ok = !trace.length ? v === S0 : arcs.some(function (a) { return a[0] === last && a[1] === v && xOf(a) > 0.5; });
      if (!ok) { api.mistake(); return api.fb(fb, !trace.length ? 'Start at crossing ' + S0 + '.' : 'From ' + last + ', follow the street with x = 1.', 'bad'); }
      trace.push(v); api.fb(fb, trace.length > 1 ? 'Mila drives ' + trace[trace.length - 2] + ' → ' + v + '.' : '', '');
      if (v === E0) { copts = costOptions(cfg, trace, res.obj); phase = 'cost'; }
      render();
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      var m = { q: 'Read the signs: out − in = +1 where more leaves than enters.', B0: 'Just press Next.', B1: 'Nothing leaves the end, one street enters.', B: 'B(' + S0 + ') = +1, B(' + E0 + ') = −1, the rest 0.', row: 'Streets leaving ' + rn + ': +1. Streets entering ' + rn + ': −1. Others: 0.', solve: 'Press the button.', trace: 'Follow the highlighted streets.', cost: 'Add the street costs, the −2 included.', why: 'What happens to a permanent label?' }[phase] || '';
      api.fb(fb, m, '');
    };
    render();
  };
  G.modes.spplp.core = { buildLP: buildLP, dijkstra: dijkstra, costOptions: costOptions };
})();
