/* Cold Run: no story, no hints. A task, a free toolbox, and a full marking on hand-in.
   This file: registry, seeded RNG, marking helpers, menu, task sheet, tool widgets, work serialization,
   marking view, timer, best scores. Topic generators live in js/coldrun/<group>.js (see README.md there). */
var ColdRun = (function () {
  var gens = [], byId = {};
  function register(g) {
    if (byId[g.id]) throw new Error('Cold Run: duplicate id ' + g.id);
    ['gen', 'statement', 'solve', 'check', 'perfectWork'].forEach(function (k) { if (typeof g[k] !== 'function') throw new Error('Cold Run ' + g.id + ': missing ' + k); });
    gens.push(g); byId[g.id] = g; return g;
  }

  // mulberry32; rng() in [0,1), plus int(lo,hi) inclusive, pick, shuffle. Same seed, same task.
  function rng(seed) {
    var a = seed >>> 0;
    function r() { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    r.seed = seed;
    r.int = function (lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); };
    r.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    r.shuffle = function (arr) { var b = arr.slice(); for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = b[i]; b[i] = b[j]; b[j] = t; } return b; };
    return r;
  }

  // ======================= marking helpers (pure, used by every generator) =======================
  var OPS = { '=': '=', '≤': '<=', '<=': '<=', '=<': '<=', '≥': '>=', '>=': '>=', '=>': '>=' };
  function str(s) { return s == null ? '' : String(s); }
  function norm(s) { return str(s).trim().toLowerCase().replace(/\s+/g, ' '); }
  // "3/4", "-2", "−2", "1,5", "1,500", "€12", "12 km", "∞" -> number; NaN if not a number
  function num(s) {
    if (typeof s === 'number') return s;
    s = str(s).replace(/[−–]/g, '-').replace(/[€$£\s]/g, '');
    if (/^[+-]?(∞|inf(inity)?|oo)$/i.test(s)) return s[0] === '-' ? -Infinity : Infinity;
    s = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?([a-z%]|$)/i.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    var m = s.match(/^([+-]?(?:\d+\.?\d*|\.\d+))(?:\/([+-]?(?:\d+\.?\d*|\.\d+)))?(?:[a-z%][a-z%/]*)?$/i);
    if (!m) return NaN;
    var v = parseFloat(m[1]); return m[2] !== undefined ? v / parseFloat(m[2]) : v;
  }
  function numEq(got, exp, tol) {
    var g = num(got), e = num(exp);
    if (isNaN(g) || isNaN(e)) return false;
    if (!isFinite(e)) return g === e;
    return Math.abs(g - e) <= (tol == null ? 1e-6 : tol) * Math.max(1, Math.abs(e));
  }
  // "4(G)", "4 (G) *!", "0(-)*", "∞" -> {v, pred, marks}; marks = sorted subset of "*!|"
  function label(s) {
    s = str(s).replace(/\s+/g, '');
    var marks = ['*', '!', '|'].filter(function (c) { return s.indexOf(c) >= 0; }).join('');
    s = s.replace(/[*!|]/g, '');
    var m = s.match(/^([^()]+)(?:\(([^()]*)\))?$/); if (!m) return null;
    var v = num(m[1]); if (isNaN(v)) return null;
    return { v: v, pred: str(m[2]).replace(/^[-–—]$/, '').toUpperCase(), marks: marks };
  }
  function labelEq(got, exp, o) {
    var a = label(got), b = typeof exp === 'string' ? label(exp) : exp;
    return !!(a && b && numEq(a.v, b.v) && a.pred === b.pred && (o && o.marks === false || a.marks === b.marks));
  }
  // first table whose header row holds every name in `need` (case-insensitive); rows = non-empty body rows
  function findTable(work, need) {
    var ts = (work && work.tables) || [];
    for (var i = 0; i < ts.length; i++) {
      var h = (ts[i].head || []).map(norm);
      if (!need.every(function (n) { return h.indexOf(norm(n)) >= 0; })) continue;
      return {
        t: ts[i], head: h,
        rows: (ts[i].rows || []).filter(function (r) { return r.some(function (c) { return str(c).trim() !== ''; }); }),
        col: function (n) { return h.indexOf(norm(n)); },
        get: function (row, n) { var k = h.indexOf(norm(n)); return k < 0 ? '' : str(row[k]).trim(); }
      };
    }
    return null;
  }
  // expected row i -> index of the matched got row (or -1). ordered: by position. Otherwise greedy on sim(gotRow, expRow) > 0.
  function matchRows(got, exp, sim, ordered) {
    if (ordered) return exp.map(function (e, i) { return i < got.length ? i : -1; });
    var used = {};
    return exp.map(function (e) {
      var best = -1, bs = 0;
      got.forEach(function (g, j) { if (used[j]) return; var s = sim(g, e); if (s > bs) { bs = s; best = j; } });
      if (best >= 0) used[best] = true;
      return best;
    });
  }
  // token line -> {c:{var:coef}, op, rhs} with everything moved to "Σ c·x  op  rhs"; null if not an explicit linear row
  function lin(toks) {
    var c = {}, k = 0, op = null, side = 1, sg = 1, pn = null, ok = true;
    function flush() { if (pn !== null) k += side * sg * pn; pn = null; sg = 1; }
    (toks || []).forEach(function (t) {
      t = str(t).trim().replace(/[−–]/g, '-');
      if (!ok || t === '' || t === '·' || t === '*' || t === '×') return;
      if (OPS[t]) { flush(); if (op) ok = false; op = OPS[t]; side = -1; return; }
      if (t === '+') { flush(); return; }
      if (t === '-') { var s = sg; flush(); sg = -s; return; }
      var n = num(t);
      if (!isNaN(n) && isFinite(n)) { pn = (pn === null ? 1 : pn) * n; return; }
      if (/^[A-Za-zλμπ]/.test(t) && !/^(min|max|s\.?t\.?)$/i.test(t)) { c[t] = (c[t] || 0) + side * sg * (pn === null ? 1 : pn); pn = null; sg = 1; return; }
      ok = false;
    });
    flush();
    if (!ok) return null;
    Object.keys(c).forEach(function (v) { if (Math.abs(c[v]) < 1e-12) delete c[v]; });
    return { c: c, op: op, rhs: -k };
  }
  // same row up to a nonzero factor (an inequality flips under a negative factor)
  function rowEq(a, b) {
    if (!a || !b) return false;
    var keys = Object.keys(a.c).concat(Object.keys(b.c)), f = null;
    for (var i = 0; i < keys.length; i++) {
      var x = a.c[keys[i]] || 0, y = b.c[keys[i]] || 0;
      if (!x !== !y) return false;
      if (!x) continue;
      if (f === null) f = x / y; else if (Math.abs(x / y - f) > 1e-9) return false;
    }
    if (f === null) f = 1;
    if (Math.abs(a.rhs - f * b.rhs) > 1e-9 * Math.max(1, Math.abs(a.rhs))) return false;
    if (b.op === '=' || b.op === null) return a.op === b.op;
    return a.op === (f > 0 ? b.op : b.op === '<=' ? '>=' : '<=');
  }
  // token sequence equals one of the alternatives ("min Σ(i,j)∈A c_ij x_ij"), ignoring "·" and spacing
  function seqEq(toks, alts) {
    var g = (toks || []).map(function (t) { return str(t).trim(); }).filter(function (t) { return t && t !== '·' && t !== '*'; }).join(' ');
    return alts.some(function (a) { return a.split(/\s+/).filter(function (t) { return t !== '·'; }).join(' ') === g; });
  }
  function line(work, lbl) {
    var l = ((work && work.tokens) || []).filter(function (x) { return norm(x.label) === norm(lbl); })[0];
    return l ? l.items.slice() : [];
  }
  // "C-G-A", "C → G → A", "CGA" (single-letter ids) -> ['C','G','A'], mapped onto `ids` case-insensitively
  function path(s, ids) {
    s = str(s).trim(); if (!s) return [];
    var parts = s.split(/[\s,;→>\-–—]+/).filter(Boolean);
    if (parts.length === 1 && ids && ids.every(function (i) { return String(i).length === 1; })) parts = parts[0].split('');
    return parts.map(function (p) { var m = (ids || []).filter(function (i) { return String(i).toUpperCase() === p.toUpperCase(); })[0]; return m !== undefined ? String(m) : p; });
  }
  // walk the marked graph edges from `start` (undirected unless directed=true)
  function graphPath(work, start, directed) {
    var es = ((work && work.graph && work.graph.edges) || []).slice(), out = [start], cur = start;
    for (;;) {
      var k = -1, nx = null;
      es.forEach(function (e, i) { if (k >= 0) return; if (e[0] === cur) { k = i; nx = e[1]; } else if (!directed && e[1] === cur) { k = i; nx = e[0]; } });
      if (k < 0) return out;
      es.splice(k, 1); out.push(nx); cur = nx;
    }
  }
  function item(lbl, ok, expected, got, why, pts) { return { label: lbl, ok: !!ok, expected: str(expected), got: str(got), why: why || '', pts: pts == null ? 1 : pts }; }
  function score(items) {
    var s = 0, m = 0; items.forEach(function (it) { m += it.pts; if (it.ok) s += it.pts; });
    return { score: s, max: m, items: items };
  }
  function emptyWork() { return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: {} }; }

  var M = { num: num, numEq: numEq, label: label, labelEq: labelEq, norm: norm, findTable: findTable, matchRows: matchRows,
    lin: lin, rowEq: rowEq, seqEq: seqEq, line: line, path: path, graphPath: graphPath, item: item, score: score };

  var api = { register: register, gens: gens, byId: byId, rng: rng, M: M, emptyWork: emptyWork,
    TOOLS: { table: 'Blank table', tokens: 'Token board', graph: 'Graph sketch', tree: 'B&B tree', answers: 'Answer fields' } };
  if (typeof G === 'undefined' || !G.screens || typeof document === 'undefined') return api;

  // ======================= UI =======================
  var esc = G.esc, TOOLS = api.TOOLS, BEST = 'constrained-coldrun-v1';
  var PALETTE = ['min', 'max', '=', '≤', '≥', '+', '−', '·', 'Σ', '∀', '∈', '{0,1}', '≥ 0', 'binary', 'continuous', 'integer', 'SOS1', 'SOS2', '0', '1', '−1'];
  var STATUS = ['', 'branch', 'prune-bound', 'prune-infeasible', 'incumbent'];
  function best() { try { return JSON.parse(localStorage.getItem(BEST) || '{}') || {}; } catch (e) { return {}; } }
  function saveBest(k, pct) { var b = best(); b[k] = Math.max(b[k] || 0, pct); try { localStorage.setItem(BEST, JSON.stringify(b)); } catch (e) {} }
  function clock(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function css() {
    if (document.getElementById('cr-style')) return;
    var s = document.createElement('style'); s.id = 'cr-style';
    s.textContent = '.cr{max-width:1100px;width:100%;margin:0 auto;align-content:start}.cr .panel{padding:14px}' +
      '.cr-head{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;position:sticky;top:0;z-index:3;background:#efe8da;padding:6px 0;box-shadow:0 2px 0 #1b1b1e}.cr-head h2{margin:0;font-size:26px}' +
      '.cr-clock{font:600 20px "IBM Plex Mono",monospace;padding:2px 10px;border:2px solid #1b1b1e;border-radius:4px;background:#fff;margin-left:auto}.cr-clock.over{color:#d2452f;border-color:#d2452f}' +
      '.cr-st{font-size:15px;line-height:1.5}.cr-st table.tb{margin:6px 0}.cr-tbx{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0;padding-top:10px;border-top:2px dashed #6b7a80}' +
      '.cr-tool{border:2px solid #1b1b1e;border-radius:6px;background:#fffdf7;margin:10px 0;padding:8px 10px}.cr-tool>header{display:flex;align-items:center;gap:8px;font-family:Oswald,sans-serif;font-size:17px;margin-bottom:6px}.cr-tool>header .x{margin-left:auto}' +
      '.cr-tb input{width:6.2em;min-height:34px;font:14px "IBM Plex Mono",monospace;border:1px solid #c9bfa9;background:#fff;color:#1b1b1e;padding:2px 4px;text-align:center}.cr-tb th input{font-weight:600;background:#f6f1e6}.cr-tb td,.cr-tb th{padding:2px!important}' +
      '.cr-x{all:unset;cursor:pointer;padding:2px 6px;color:#a33221;font-weight:700}.cr-x:focus-visible{outline:2px solid #5cc8c0}' +
      '.cr-chip{all:unset;box-sizing:border-box;cursor:grab;display:inline-block;min-height:34px;min-width:34px;padding:4px 9px;margin:3px;border:2px solid #1b1b1e;border-radius:5px;background:#fff;font:15px "IBM Plex Mono",monospace;text-align:center;touch-action:manipulation}' +
      '.cr-chip:focus-visible{outline:3px solid #5cc8c0}.cr-chip.sel{background:#e0a526}.cr-pal{padding:4px;background:#efe8da;border-radius:5px}' +
      '.cr-line{display:flex;flex-wrap:wrap;align-items:center;min-height:48px;margin:6px 0;padding:3px 6px;border:2px dashed #6b7a80;border-radius:6px;background:#fff;cursor:pointer}.cr-line.over,.cr-line:focus-visible{border-color:#e0a526;background:#fff7dd;outline:none}' +
      '.cr-ll{font-family:Oswald,sans-serif;font-size:14px;color:#6b7a80;margin-right:6px;min-width:5em}.cr-line .cr-chip{background:#d9efe9}' +
      '.cr-gsvg{width:100%;height:auto;max-height:420px;background:#efe8da;border-radius:4px;display:block}.cr-gsvg .e,.cr-gsvg .n{cursor:pointer}' +
      '.cr-node{border-left:3px solid #1d4e5a;padding:4px 0 4px 8px;margin:4px 0}.cr-node .row{gap:6px}.cr-node input{width:7em;min-height:34px}.cr-node input[data-f=fix]{width:auto;flex:1 1 9em;min-width:9em}.cr-node select{min-height:34px;font:14px "IBM Plex Sans",sans-serif;background:#fff;color:#1b1b1e;border:2px solid #1b1b1e;border-radius:4px}' +
      '.cr-ans{display:grid;grid-template-columns:auto minmax(0,16em) auto;justify-content:start;gap:6px 8px;align-items:center}.cr-ans input{width:100%;max-width:18em}' +
      '.cr-mark{border:3px solid #1b1b1e;border-radius:6px;background:#fff;padding:10px 12px;margin:8px 0}.cr-mark .sc{font:600 22px Oswald,sans-serif}' +
      '.cr-mark table.tb td{white-space:normal;text-align:left;font-size:13px}.cr-ok{color:#3f8f4f;font-weight:700}.cr-no{color:#d2452f;font-weight:700}' +
      '.cr-ro .cr-chip{cursor:default}.cr-menu td{white-space:normal}' +
      '.cr-gl{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:8px 0;border-bottom:2px dashed #ddd3bf}.cr-gl>span:first-child{flex:1 1 14em}' +
      '@media(max-width:520px){.cr .panel{padding:10px}.cr-head .tag{display:none}.cr-head h2{font-size:19px}.cr-ans{grid-template-columns:minmax(0,1fr) auto}.cr-ans label{grid-column:1/-1}}';
    document.head.appendChild(s);
  }

  // ---------- task lifecycle ----------
  function makeTask(g, seed, classic) {
    var inst = g.gen(rng(seed), !!classic);
    return { g: g, seed: seed, classic: !!classic, inst: inst, sol: g.solve(inst), w: { tables: [], tokens: null, graph: null, tree: null, answers: null }, res: null };
  }
  // serialized work as generators see it: every field present, closed tools empty
  function serialize(w) {
    var e = emptyWork();
    return JSON.parse(JSON.stringify({ tables: w.tables, tokens: w.tokens || e.tokens, graph: w.graph || e.graph, tree: w.tree || e.tree, answers: w.answers || e.answers }));
  }
  function load(t, work) { // perfectWork / saved work -> widget state
    t.w = { tables: (work.tables || []).map(function (x) { return { head: x.head.slice(), rows: x.rows.map(function (r) { return r.slice(); }) }; }),
      tokens: work.tokens && work.tokens.length ? JSON.parse(JSON.stringify(work.tokens)) : null,
      graph: work.graph && (work.graph.edges.length || work.graph.nodes.length) ? JSON.parse(JSON.stringify(work.graph)) : null,
      tree: work.tree && work.tree.length ? JSON.parse(JSON.stringify(work.tree)) : null,
      answers: work.answers && Object.keys(work.answers).length ? JSON.parse(JSON.stringify(work.answers)) : null };
  }
  function seedNew() { return 1 + Math.floor(Math.random() * 99998); }

  G.screens.coldrun = function (root, arg) {
    css();
    try { history.replaceState(null, '', '#cold-run'); } catch (e) {}
    if (arg && arg.tasks) sheet(root, arg); else menu(root);
  };

  function menu(root) {
    var b = best(), topics = [];
    gens.forEach(function (g) { if (topics.indexOf(g.topic) < 0) topics.push(g.topic); });
    root.innerHTML = G.bar() + '<main class="stage single cr cr-menu"><div class="panel"><span class="tag">Cold Run</span><h2>Cold Run</h2>' +
      '<p>No story, no hints, no help. You get a task and the full toolbox. Pick your tools, do the work, hand it in. Every cell, row, token and answer is marked.</p>' +
      '<div class="row"><button class="btn" id="cr-rand"' + (gens.length ? '' : ' disabled') + '>Random task</button><button class="btn dark" id="cr-paper"' + (gens.length ? '' : ' disabled') + '>Paper · 3–4 tasks · 60 min</button>' +
      (b.paper ? '<span class="mono">best paper: ' + b.paper + ' %</span>' : '') + '</div>' +
      (gens.length ? '' : '<p class="muted">No task generators are loaded.</p>') +
      topics.map(function (tp) {
        return '<h3 style="margin-top:16px">' + esc(tp) + '</h3>' + gens.filter(function (g) { return g.topic === tp; }).map(function (g) {
          return '<div class="cr-gl"><span>' + esc(g.title) + '</span><span class="mono">best ' + (b[g.id] != null ? b[g.id] + ' %' : '–') + '</span>' +
            '<button class="btn small ghost" data-one="' + g.id + '" data-classic="1">Classic</button><button class="btn small" data-one="' + g.id + '">Fresh</button></div>';
        }).join('');
      }).join('') + '</div></main>';
    G.wireBar(root);
    root.querySelectorAll('[data-one]').forEach(function (x) { x.onclick = function () { G.go('coldrun', { kind: 'single', tasks: [makeTask(byId[x.dataset.one], x.dataset.classic ? 0 : seedNew(), !!x.dataset.classic)] }); }; });
    var r = root.querySelector('#cr-rand'); r.onclick = function () { G.go('coldrun', { kind: 'single', tasks: [makeTask(gens[Math.floor(Math.random() * gens.length)], seedNew(), false)] }); };
    root.querySelector('#cr-paper').onclick = startPaper;
  }
  function startPaper() {
    var pick = rng(seedNew()).shuffle(gens), n = 3 + Math.floor(Math.random() * 2), ts = [];
    for (var i = 0; i < n; i++) ts.push(makeTask(pick[i % pick.length], seedNew(), false));
    G.go('coldrun', { kind: 'paper', tasks: ts, limit: 3600 });
  }

  function sheet(root, run) {
    run.t0 = run.t0 || Date.now(); api.cur = run;
    var paper = run.kind === 'paper';
    root.innerHTML = G.bar() + '<main class="stage single cr"><div class="panel cr-head"><span class="tag" style="margin:0">Cold Run · ' + (paper ? 'Paper' : 'Single task') + '</span>' +
      '<h2>' + (paper ? run.tasks.length + ' tasks' : esc(run.tasks[0].g.title)) + '</h2><span class="cr-clock" id="cr-clock" aria-live="off"></span></div>' +
      '<div id="cr-sum"></div>' +
      run.tasks.map(function (t, i) {
        return '<section class="panel" id="cr-t' + i + '"><span class="tag teal">Task ' + (i + 1) + ' · ' + esc(t.g.topic) + '</span><h3>' + esc(t.g.title) + ' <span class="muted mono" style="font-size:13px">' + (t.classic ? 'classic' : 'variant ' + t.seed) + '</span></h3>' +
          '<div class="cr-res"></div><div class="cr-st">' + t.g.statement(t.inst) + '</div>' +
          '<div class="cr-tbx" role="group" aria-label="Toolbox">' + Object.keys(TOOLS).map(function (k) { return '<button class="btn small ghost" data-tool="' + k + '">+ ' + TOOLS[k] + '</button>'; }).join('') + '</div>' +
          '<div class="cr-work"></div><div class="cr-sol"></div></section>';
      }).join('') +
      '<div class="panel row" id="cr-foot"><button class="btn red" id="cr-hand">Hand in' + (paper ? ' the paper' : '') + '</button><button class="btn ghost" id="cr-leave">Leave</button></div></main>';
    G.wireBar(root);
    run.tasks.forEach(function (t, i) {
      var sec = root.querySelector('#cr-t' + i);
      t.el = sec;
      sec.querySelectorAll('[data-tool]').forEach(function (b) { b.onclick = function () { openTool(t, b.dataset.tool); }; });
      drawWork(t);
    });
    var clk = root.querySelector('#cr-clock');
    function tick() {
      if (!clk.isConnected) return clearInterval(run.iv);
      var used = (run.done ? run.used : (Date.now() - run.t0) / 1000);
      if (paper) { var left = run.limit - used; clk.textContent = left >= 0 ? clock(left) + ' left' : '+' + clock(-left) + ' over'; clk.classList.toggle('over', left < 0); }
      else clk.textContent = clock(used) + ' used';
    }
    clearInterval(run.iv); run.iv = setInterval(tick, 1000); tick(); run.tick = tick;
    root.querySelector('#cr-leave').onclick = function () { clearInterval(run.iv); G.go('coldrun'); };
    root.querySelector('#cr-hand').onclick = function () { handIn(root, run); };
  }

  function openTool(t, k) {
    var w = t.w;
    if (k === 'table') w.tables.push({ head: [], rows: [] });
    else if (w[k]) { toast(TOOLS[k] + ' is already open'); return; }
    else if (k === 'tokens') w.tokens = t.g.board && t.g.board(t.inst).lines ? t.g.board(t.inst).lines.map(function (l) { return { label: l, items: [] }; }) : [{ label: '', items: [] }];
    else if (k === 'graph') w.graph = { edges: [], nodes: [] };
    else if (k === 'tree') w.tree = [{ id: 0, parent: null, fix: '', F: '', status: '' }];
    else if (k === 'answers') { w.answers = {}; (t.g.answers ? t.g.answers(t.inst) : []).forEach(function (a) { w.answers[a.key] = ''; }); }
    drawWork(t);
    var el = t.el.querySelectorAll('[data-k="' + k + '"]'); el = el[el.length - 1]; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }
  function toast(m) { if (G.toast) G.toast(m); }

  // ---------- work area ----------
  function drawWork(t) {
    var box = t.el.querySelector('.cr-work'), ro = !!t.res;
    box.innerHTML = '';
    t.w.tables.forEach(function (tb, i) { box.appendChild(shell(t, 'table', 'Blank table ' + (t.w.tables.length > 1 ? i + 1 : ''), function () { t.w.tables.splice(i, 1); }, function (b) { tableW(b, tb, ro); })); });
    if (t.w.tokens) box.appendChild(shell(t, 'tokens', TOOLS.tokens, function () { t.w.tokens = null; }, function (b) { tokensW(b, t, ro); }));
    if (t.w.graph) box.appendChild(shell(t, 'graph', TOOLS.graph, function () { t.w.graph = null; }, function (b) { graphW(b, t, ro); }));
    if (t.w.tree) box.appendChild(shell(t, 'tree', TOOLS.tree, function () { t.w.tree = null; }, function (b) { treeW(b, t, ro); }));
    if (t.w.answers) box.appendChild(shell(t, 'answers', TOOLS.answers, function () { t.w.answers = null; }, function (b) { answersW(b, t, ro); }));
    t.el.querySelectorAll('[data-tool]').forEach(function (b) { b.disabled = ro; });
  }
  function shell(t, k, title, remove, fill) {
    var s = document.createElement('section'); s.className = 'cr-tool' + (t.res ? ' cr-ro' : ''); s.dataset.k = k;
    s.innerHTML = '<header>' + esc(title) + (t.res ? '' : '<button class="cr-x x" title="Discard this tool" aria-label="Discard ' + esc(title) + '">✕ discard</button>') + '</header><div></div>';
    var b = s.querySelector('div'), x = s.querySelector('.x');
    if (x) x.onclick = function () { remove(); drawWork(t); };
    fill(b);
    return s;
  }

  function tableW(b, tb, ro) {
    function redo() { b.innerHTML = ''; tableW(b, tb, ro); }
    if (!tb.head.length) {
      b.innerHTML = '<div class="row"><label>Rows <input class="num" type="number" min="1" max="40" value="4" data-n="r" style="width:4.5em"></label><label>Columns <input class="num" type="number" min="1" max="20" value="5" data-n="c" style="width:4.5em"></label><button class="btn small">Create</button></div>';
      b.querySelector('button').onclick = function () {
        var r = Math.min(40, Math.max(1, +b.querySelector('[data-n=r]').value || 1)), c = Math.min(20, Math.max(1, +b.querySelector('[data-n=c]').value || 1));
        tb.head = new Array(c).fill(''); tb.rows = []; for (var i = 0; i < r; i++) tb.rows.push(new Array(c).fill('')); redo();
      };
      return;
    }
    var dis = ro ? ' disabled' : '';
    b.innerHTML = '<div class="scroll"><table class="tb cr-tb"><tr><th></th>' + tb.head.map(function (h, c) { return '<th><input data-r="-1" data-c="' + c + '" value="' + esc(h) + '" aria-label="Header ' + (c + 1) + '" placeholder="head"' + dis + '></th>'; }).join('') + '</tr>' +
      tb.rows.map(function (r, i) { return '<tr><td class="mono">' + (ro ? i + 1 : '<button class="cr-x" data-del="' + i + '" aria-label="Delete row ' + (i + 1) + '">✕</button>') + '</td>' + r.map(function (v, c) { return '<td><input data-r="' + i + '" data-c="' + c + '" value="' + esc(v) + '" aria-label="Row ' + (i + 1) + ' column ' + (c + 1) + '"' + dis + '></td>'; }).join('') + '</tr>'; }).join('') + '</table></div>' +
      (ro ? '' : '<div class="row" style="margin-top:6px"><button class="btn small ghost" data-a="r+">+ row</button><button class="btn small ghost" data-a="c+">+ column</button><button class="btn small ghost" data-a="c-">− last column</button></div>');
    if (ro) return;
    b.querySelector('table').addEventListener('input', function (e) {
      var r = +e.target.dataset.r, c = +e.target.dataset.c; if (isNaN(c)) return;
      if (r < 0) tb.head[c] = e.target.value; else tb.rows[r][c] = e.target.value;
    });
    b.querySelectorAll('[data-del]').forEach(function (x) { x.onclick = function () { tb.rows.splice(+x.dataset.del, 1); redo(); }; });
    b.querySelectorAll('[data-a]').forEach(function (x) {
      x.onclick = function () {
        var a = x.dataset.a;
        if (a === 'r+') tb.rows.push(new Array(tb.head.length).fill(''));
        if (a === 'c+') { tb.head.push(''); tb.rows.forEach(function (r) { r.push(''); }); }
        if (a === 'c-' && tb.head.length > 1) { tb.head.pop(); tb.rows.forEach(function (r) { r.pop(); }); }
        redo();
      };
    });
  }

  // Token board: drag a token onto a line (or onto a placed token to insert before it); drag a placed token back to the palette to remove it.
  // Click fallback: click a palette token to pick it, then click a line (or a placed token). Click a placed token with nothing picked to remove it.
  function tokensW(b, t, ro) {
    var lines = t.w.tokens, bd = t.g.board ? t.g.board(t.inst) : {}, pal = (bd.palette || PALETTE).concat(t.w.custom || []), free = !bd.lines;
    var sel = tokensW.sel && tokensW.sel.t === t ? tokensW.sel.tok : null;
    function redo() { b.innerHTML = ''; tokensW(b, t, ro); }
    function chip(tok, attrs, cls) { return '<button class="cr-chip' + (cls || '') + '" ' + attrs + (ro ? ' disabled' : ' draggable="true"') + '>' + esc(tok) + '</button>'; }
    b.innerHTML = (ro ? '' : '<div class="cr-pal" data-pal="1" aria-label="Token palette">' + pal.map(function (tok, i) { return chip(tok, 'data-p="' + i + '" aria-pressed="' + (sel === tok) + '"', sel === tok ? ' sel' : ''); }).join('') + '</div>' +
      '<div class="row" style="margin:6px 0"><input class="num" id="cr-cust" placeholder="own token" style="width:9em" aria-label="Type your own token"><button class="btn small ghost" data-a="cust">Add token</button>' + (free ? '<button class="btn small ghost" data-a="line">+ line</button>' : '') + '<span class="muted" style="font-size:13px">Drag tokens onto a line, or click a token then a line. Click a placed token to remove it.</span></div>') +
      lines.map(function (l, li) {
        return '<div class="cr-line" data-li="' + li + '" tabindex="' + (ro ? -1 : 0) + '" role="button" aria-label="Line ' + esc(l.label || li + 1) + ': place picked token">' + (l.label ? '<span class="cr-ll">' + esc(l.label) + '</span>' : '<span class="cr-ll">' + (li + 1) + '</span>') +
          l.items.map(function (tok, ti) { return chip(tok, 'data-li="' + li + '" data-ti="' + ti + '" aria-label="' + esc(tok) + ' (click to remove)"'); }).join('') + '</div>';
      }).join('');
    if (ro) return;
    function place(tok, li, before) { var it = lines[li].items; it.splice(before == null || before < 0 ? it.length : before, 0, tok); }
    function drop(data, li, before) {
      if (data.src === 'pal') place(data.tok, li, before);
      else { var from = lines[data.li].items; from.splice(data.ti, 1); if (li === data.li && before != null && before > data.ti) before--; place(data.tok, li, before); }
      redo();
    }
    b.querySelectorAll('.cr-chip').forEach(function (c) {
      c.addEventListener('dragstart', function (e) {
        var d = c.dataset.p != null ? { src: 'pal', tok: pal[+c.dataset.p] } : { src: 'line', li: +c.dataset.li, ti: +c.dataset.ti, tok: lines[+c.dataset.li].items[+c.dataset.ti] };
        e.dataTransfer.setData('text/plain', JSON.stringify(d)); e.dataTransfer.effectAllowed = 'move';
      });
      c.onclick = function (e) {
        e.stopPropagation();
        if (c.dataset.p != null) { var tok = pal[+c.dataset.p]; tokensW.sel = sel === tok ? null : { t: t, tok: tok }; return redo(); }
        var li = +c.dataset.li, ti = +c.dataset.ti;
        if (sel) place(sel, li, ti); else lines[li].items.splice(ti, 1);
        redo();
      };
    });
    function data(e) { try { return JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return null; } }
    b.querySelectorAll('.cr-line').forEach(function (L) {
      var li = +L.dataset.li;
      L.addEventListener('dragover', function (e) { e.preventDefault(); L.classList.add('over'); });
      L.addEventListener('dragleave', function () { L.classList.remove('over'); });
      L.addEventListener('drop', function (e) {
        e.preventDefault(); var d = data(e); if (!d) return;
        var on = e.target.closest && e.target.closest('.cr-chip[data-ti]');
        drop(d, li, on ? +on.dataset.ti : null);
      });
      L.onclick = function () { if (sel) { place(sel, li); redo(); } else toast('Pick a token first'); };
      L.onkeydown = function (e) { if (e.target === L && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); L.onclick(); } };
    });
    var P = b.querySelector('[data-pal]');
    P.addEventListener('dragover', function (e) { e.preventDefault(); });
    P.addEventListener('drop', function (e) { e.preventDefault(); var d = data(e); if (d && d.src === 'line') { lines[d.li].items.splice(d.ti, 1); redo(); } });
    b.querySelectorAll('[data-a]').forEach(function (x) {
      x.onclick = function () {
        if (x.dataset.a === 'line') lines.push({ label: '', items: [] });
        else { var v = b.querySelector('#cr-cust').value.trim(); if (!v) return; t.w.custom = (t.w.custom || []).concat([v]); tokensW.sel = { t: t, tok: v }; }
        redo();
      };
    });
  }

  // Graph sketch: generator's sketch(inst) = {nodes:{id:[x,y] in 0..1}, edges:[[a,b,label]], directed, extra(P) -> svg}
  function graphW(b, t, ro) {
    var sk = t.g.sketch ? t.g.sketch(t.inst) : null, st = t.w.graph;
    if (!sk) { b.innerHTML = '<p class="muted">No drawing comes with this task.</p>'; return; }
    var W = t.el.clientWidth && t.el.clientWidth < 520 ? 420 : 600, H = W < 600 ? 440 : 400, pad = 30; // narrow screens: smaller viewBox, bigger marks
    function P(xy) { return [pad + xy[0] * (W - 2 * pad), pad + xy[1] * (H - 2 * pad)]; }
    function idx(a, c) { for (var i = 0; i < st.edges.length; i++) { var e = st.edges[i]; if ((e[0] === a && e[1] === c) || (!sk.directed && e[0] === c && e[1] === a)) return i; } return -1; }
    function redo() { b.innerHTML = ''; graphW(b, t, ro); }
    var o = '<svg class="cr-gsvg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Network sketch: click roads and points to mark them"><defs><marker id="cr-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#1b1b1e"/></marker></defs>' + (sk.extra ? sk.extra(P) : '');
    sk.edges.forEach(function (e) {
      var a = P(sk.nodes[e[0]]), c = P(sk.nodes[e[1]]), k = idx(e[0], e[1]), on = k >= 0, dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, r = 17;
      var x1 = a[0] + dx / L * r, y1 = a[1] + dy / L * r, x2 = c[0] - dx / L * (r + 3), y2 = c[1] - dy / L * (r + 3), mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
      o += '<g class="e" data-a="' + esc(e[0]) + '" data-b="' + esc(e[1]) + '" tabindex="' + (ro ? -1 : 0) + '" role="button" aria-pressed="' + on + '" aria-label="Edge ' + esc(e[0] + '–' + e[1]) + '"><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="transparent" stroke-width="22"/>' +
        '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (on ? '#d2452f' : '#1b1b1e') + '" stroke-width="' + (on ? 7 : 3) + '"' + (sk.directed ? ' marker-end="url(#cr-ah)"' : '') + '/>' +
        (e[2] != null ? '<rect x="' + (mx - 15) + '" y="' + (my - 11) + '" width="30" height="22" rx="3" fill="#fff" stroke="#1b1b1e" stroke-width="1.5"/><text x="' + mx + '" y="' + (my + 5) + '" text-anchor="middle" font-size="14" font-weight="600">' + esc(e[2]) + '</text>' : '') +
        (on ? '<text x="' + (mx + 18) + '" y="' + (my - 10) + '" font-size="12" fill="#d2452f" font-weight="700">' + (k + 1) + '</text>' : '') + '</g>';
    });
    Object.keys(sk.nodes).forEach(function (v) {
      var p = P(sk.nodes[v]), on = st.nodes.indexOf(v) >= 0;
      o += '<g class="n" data-v="' + esc(v) + '" tabindex="' + (ro ? -1 : 0) + '" role="button" aria-pressed="' + on + '" aria-label="Point ' + esc(v) + '"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="16" fill="' + (on ? '#e0a526' : '#fff') + '" stroke="#1b1b1e" stroke-width="3"/><text x="' + p[0] + '" y="' + (p[1] + 6) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="17" font-weight="700">' + esc(v) + '</text></g>';
    });
    b.innerHTML = o + '</svg><p class="mono" style="margin:6px 0;font-size:13px">Marked edges (in click order): ' + (st.edges.map(function (e) { return e[0] + '–' + e[1]; }).join(', ') || 'none') + ' · points: ' + (st.nodes.join(', ') || 'none') + '</p>' +
      (ro ? '' : '<button class="btn small ghost" data-a="clr">Clear marks</button>');
    if (ro) return;
    function act(g) {
      if (g.dataset.v != null) { var i = st.nodes.indexOf(g.dataset.v); if (i >= 0) st.nodes.splice(i, 1); else st.nodes.push(g.dataset.v); }
      else { var k = idx(g.dataset.a, g.dataset.b); if (k >= 0) st.edges.splice(k, 1); else st.edges.push([g.dataset.a, g.dataset.b]); }
      redo();
    }
    b.querySelectorAll('.e,.n').forEach(function (g) { g.addEventListener('click', function () { act(g); }); g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(g); } }); });
    b.querySelector('[data-a=clr]').onclick = function () { st.edges = []; st.nodes = []; redo(); };
  }

  // B&B tree: outline list; each node: fixing, bound F, status
  function treeW(b, t, ro) {
    var T = t.w.tree, dis = ro ? ' disabled' : '';
    function redo() { b.innerHTML = ''; treeW(b, t, ro); }
    function depth(n) { var d = 0; while (n.parent != null) { n = T.filter(function (m) { return m.id === n.parent; })[0]; if (!n) break; d++; } return d; }
    function order() { var out = []; (function walk(p) { T.filter(function (n) { return n.parent === p; }).forEach(function (n) { out.push(n); walk(n.id); }); })(null); return out; }
    b.innerHTML = order().map(function (n) {
      return '<div class="cr-node" style="margin-left:' + Math.min(depth(n) * 14, 70) + 'px" data-id="' + n.id + '"><div class="row"><b class="mono">N' + n.id + '</b>' +
        (n.parent == null ? '<span class="muted">root</span>' : '<input class="num" data-f="fix" value="' + esc(n.fix) + '" placeholder="fixing, e.g. x2 ≤ 0" aria-label="Fixing of node ' + n.id + '"' + dis + '>') +
        '<label>F <input class="num" data-f="F" value="' + esc(n.F) + '" style="width:6em" aria-label="Bound F of node ' + n.id + '"' + dis + '></label>' +
        '<select data-f="status" aria-label="Status of node ' + n.id + '"' + dis + '>' + STATUS.map(function (s) { return '<option value="' + s + '"' + (n.status === s ? ' selected' : '') + '>' + (s || 'status…') + '</option>'; }).join('') + '</select>' +
        (ro ? '' : '<button class="btn small ghost" data-add="' + n.id + '">+ child</button>' + (n.parent == null ? '' : '<button class="cr-x" data-del="' + n.id + '" aria-label="Delete node ' + n.id + '">✕</button>')) + '</div></div>';
    }).join('');
    if (ro) return;
    b.oninput = b.onchange = function (e) { var id = e.target.closest('[data-id]'); if (!id || !e.target.dataset.f) return; T.filter(function (n) { return n.id === +id.dataset.id; })[0][e.target.dataset.f] = e.target.value; };
    b.querySelectorAll('[data-add]').forEach(function (x) { x.onclick = function () { var id = T.reduce(function (m, n) { return Math.max(m, n.id); }, 0) + 1; T.push({ id: id, parent: +x.dataset.add, fix: '', F: '', status: '' }); redo(); }; });
    b.querySelectorAll('[data-del]').forEach(function (x) {
      x.onclick = function () { var kill = [+x.dataset.del], i; for (i = 0; i < kill.length; i++) T.forEach(function (n) { if (n.parent === kill[i]) kill.push(n.id); }); t.w.tree = T.filter(function (n) { return kill.indexOf(n.id) < 0; }); T = t.w.tree; redo(); };
    });
  }

  // Answer fields: the generator's answers(inst) = [{key,label,unit}]; without it, free "name = value" rows
  function answersW(b, t, ro) {
    var A = t.w.answers, spec = t.g.answers ? t.g.answers(t.inst) : null, dis = ro ? ' disabled' : '';
    function redo() { b.innerHTML = ''; answersW(b, t, ro); }
    if (!spec || !spec.length) spec = Object.keys(A).map(function (k) { return { key: k, label: k, unit: '' }; });
    b.innerHTML = '<div class="cr-ans">' + spec.map(function (a) {
      return '<label for="cr-a-' + esc(a.key) + '">' + a.label + '</label><input class="num" id="cr-a-' + esc(a.key) + '" data-k="' + esc(a.key) + '" value="' + esc(A[a.key] || '') + '"' + dis + '><span class="muted">' + esc(a.unit || '') + '</span>';
    }).join('') + '</div>' + (t.g.answers || ro ? '' : '<div class="row" style="margin-top:6px"><input class="num" id="cr-akey" placeholder="name" style="width:8em" aria-label="Name of a new answer"><button class="btn small ghost">+ field</button></div>');
    if (ro) return;
    b.querySelectorAll('input[data-k]').forEach(function (x) { x.oninput = function () { A[x.dataset.k] = x.value; }; });
    var add = b.querySelector('.btn'); if (add) add.onclick = function () { var k = b.querySelector('#cr-akey').value.trim(); if (k && !(k in A)) { A[k] = ''; redo(); } };
  }

  // ---------- hand in, marking, model solution ----------
  function handIn(root, run) {
    if (run.done) return;
    run.done = true; run.used = (Date.now() - run.t0) / 1000; run.tick();
    var S = 0, Mx = 0;
    run.tasks.forEach(function (t) {
      var r;
      try { r = t.g.check(t.inst, serialize(t.w), t.sol); } catch (e) { r = score([item('Checker', false, '', '', 'internal error: ' + e.message)]); }
      t.res = r; S += r.score; Mx += r.max;
      var pct = r.max ? Math.round(100 * r.score / r.max) : 0;
      if (run.kind === 'single') saveBest(t.g.id, pct);
      t.el.querySelector('.cr-res').innerHTML = marking(r);
      drawWork(t);
      var sb = document.createElement('button'); sb.className = 'btn small'; sb.textContent = 'Show model solution';
      sb.onclick = function () { sb.remove(); t.el.querySelector('.cr-sol').innerHTML = '<h3 style="margin-top:12px">Model solution</h3>' + (t.g.explain ? '<div class="cr-st">' + t.g.explain(t.inst, t.sol) + '</div>' : '') + staticWork(t.g.perfectWork(t.sol)); };
      t.el.querySelector('.cr-res').appendChild(sb);
    });
    var pct = Mx ? Math.round(100 * S / Mx) : 0;
    if (run.kind === 'paper') saveBest('paper', pct);
    run.score = S; run.max = Mx;
    root.querySelector('#cr-sum').innerHTML = '<div class="panel"><span class="tag ' + (pct >= 80 ? 'teal' : pct >= 50 ? '' : 'red') + '">Handed in</span><h2>' + S + ' / ' + Mx + ' · ' + pct + ' %</h2><p class="mono">Time used ' + clock(run.used) +
      (run.kind === 'paper' ? ' of ' + clock(run.limit) + (run.used > run.limit ? ' (over time, recorded)' : '') : '') + '</p></div>';
    var f = root.querySelector('#cr-foot');
    f.innerHTML = '<button class="btn" id="cr-again">Another ' + (run.kind === 'paper' ? 'paper' : 'one like this') + '</button><button class="btn ghost" id="cr-menu">Cold Run menu</button>';
    f.querySelector('#cr-menu').onclick = function () { G.go('coldrun'); };
    f.querySelector('#cr-again').onclick = function () {
      if (run.kind === 'paper') return startPaper();
      G.go('coldrun', { kind: 'single', tasks: [makeTask(run.tasks[0].g, seedNew(), false)] });
    };
    window.scrollTo(0, 0);
  }
  function marking(r) {
    var bad = r.items.filter(function (i) { return !i.ok; }), good = r.items.filter(function (i) { return i.ok; });
    function rows(list) {
      return '<div class="scroll"><table class="tb"><tr><th></th><th>Item</th><th>Yours</th><th>Expected</th><th>Why</th></tr>' + list.map(function (i) {
        return '<tr><td class="' + (i.ok ? 'cr-ok">✓' : 'cr-no">✗') + '</td><td>' + esc(i.label) + '</td><td>' + esc(i.got || '—') + '</td><td>' + esc(i.expected) + '</td><td>' + esc(i.why) + '</td></tr>';
      }).join('') + '</table></div>';
    }
    return '<div class="cr-mark"><div class="sc">' + r.score + ' / ' + r.max + '</div>' +
      (bad.length ? '<p style="margin:4px 0"><b>' + bad.length + ' item' + (bad.length > 1 ? 's' : '') + ' to fix</b></p>' + rows(bad) : '<p class="cr-ok">Everything checks out.</p>') +
      (good.length ? '<details><summary>' + good.length + ' correct item' + (good.length > 1 ? 's' : '') + '</summary>' + rows(good) + '</details>' : '') + '</div>';
  }
  function staticWork(w) {
    var o = '';
    (w.tables || []).forEach(function (tb) { o += '<div class="scroll"><table class="tb tight"><tr>' + tb.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' + tb.rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>'; });
    (w.tokens || []).forEach(function (l) { o += '<div class="cr-line cr-ro" style="cursor:default"><span class="cr-ll">' + esc(l.label) + '</span>' + l.items.map(function (x) { return '<span class="cr-chip">' + esc(x) + '</span>'; }).join('') + '</div>'; });
    if (w.graph && (w.graph.edges.length || w.graph.nodes.length)) o += '<p class="mono">Edges: ' + w.graph.edges.map(function (e) { return e.join('–'); }).join(', ') + (w.graph.nodes.length ? ' · points: ' + w.graph.nodes.join(', ') : '') + '</p>';
    (w.tree || []).forEach(function (n) { o += '<p class="mono" style="margin:2px 0">N' + n.id + (n.parent != null ? ' ← N' + n.parent + ' · ' + esc(n.fix) : ' root') + ' · F = ' + esc(n.F) + ' · ' + esc(n.status) + '</p>'; });
    var A = w.answers || {}; if (Object.keys(A).length) o += '<table class="tb">' + Object.keys(A).map(function (k) { return '<tr><th>' + esc(k) + '</th><td>' + esc(A[k]) + '</td></tr>'; }).join('') + '</table>';
    return o;
  }

  // debug hook: fill task k of the open sheet with the model solution
  api.fill = function (k) { var t = api.cur && api.cur.tasks[k || 0]; if (!t || t.res) return false; load(t, t.g.perfectWork(t.sol)); drawWork(t); return true; };
  api.serialize = serialize;
  return api;
})();
