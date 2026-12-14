/* Field Ops for Episode 11 (The Grand Tour): capacitated vehicle routing (CVRP) on the Rhine-Ruhr map of Episode 10.
   Instance (built for the game; the notes give the model but no instance): depot Düsseldorf (0), backup yard Bochum (4),
   7 customers with demands a_i in tonnes, K = 3 identical trucks of C = 10 t. Distances in km = TSPKit.D.
   Each truck's stop order is the exact TSP of its customers (brute force), so the player only clusters.
   Exact optimum by enumerating all 3^7 = 2 187 splits: 412 km from Düsseldorf, 420 km from Bochum.
   NULLPUNKT's bid: 425 km, beaten (strictly) only by the optimum in both cases. Verified in tests/ep11.test.js.
   G.modes.cvrp  cfg.part 'plan'   : read AURA's 319‑km plan, spot the 19‑t truck, write capacity cuts, build the plan.
                 cfg.part 'replan' : Düsseldorf lost, re‑plan from Bochum, then the three planning levels + recap. */
var CVRPKit = (function () {
  var TK = typeof TSPKit !== 'undefined' ? TSPKit : require('./tsp.js');
  var D = TK.D, CUST = [1, 2, 3, 5, 7, 8, 10], A = { 1: 3, 2: 4, 3: 5, 5: 4, 7: 3, 8: 3, 10: 4 }, C = 10, K = 3;
  var AURA = [[10], [8], [1, 2, 3, 5, 7]], OLD = [[1, 10], [5, 7, 8], [2, 3]];
  function perms(a) {
    if (a.length < 2) return [a];
    var r = [];
    a.forEach(function (x, i) { perms(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (p) { r.push([x].concat(p)); }); });
    return r;
  }
  var memo = {};
  function route(dep, S) { // shortest round trip dep → S → dep; {order, legs, km}
    var key = dep + ':' + S.slice().sort(function (p, q) { return p - q; }).join(',');
    if (memo[key]) return memo[key];
    var best = { order: [dep, dep], legs: [], km: 0 };
    if (S.length) perms(S.slice().sort(function (p, q) { return p - q; })).forEach(function (p) {
      var o = [dep].concat(p, [dep]), legs = [], km = 0;
      for (var q = 0; q + 1 < o.length; q++) { legs.push(D[o[q]][o[q + 1]]); km += legs[q]; }
      if (best.order.length === 2 || km < best.km) best = { order: o, legs: legs, km: km };
    });
    return (memo[key] = best);
  }
  function load(S) { return S.reduce(function (s, v) { return s + A[v]; }, 0); }
  function plan(dep, groups) {
    var routes = groups.map(function (S) { return route(dep, S); }), loads = groups.map(load);
    var total = routes.reduce(function (s, r) { return s + r.km; }, 0);
    return { routes: routes, loads: loads, total: total, feasible: loads.every(function (l) { return l <= C; }) };
  }
  function groupsOf(asg) { var g = []; for (var k = 0; k < K; k++) g.push(CUST.filter(function (v) { return asg[v] === k; })); return g; }
  function all(dep) { // every split of the customers over the K trucks (empty trucks allowed), sorted by km
    var out = [], n = CUST.length;
    for (var m = 0; m < Math.pow(K, n); m++) {
      var asg = {}, x = m;
      CUST.forEach(function (v) { asg[v] = x % K; x = Math.floor(x / K); });
      var g = groupsOf(asg), p = plan(dep, g);
      out.push({ groups: g, total: p.total, feasible: p.feasible, loads: p.loads });
    }
    return out.sort(function (p, q) { return p.total - q.total; });
  }
  function optimum(dep) { return all(dep).filter(function (r) { return r.feasible; })[0]; }
  function inside(routes, S) { // x(S): one‑way legs with both ends in S
    var c = 0;
    routes.forEach(function (r) { for (var q = 0; q + 1 < r.order.length; q++) if (S.indexOf(r.order[q]) >= 0 && S.indexOf(r.order[q + 1]) >= 0) c++; });
    return c;
  }
  function trucksNeeded(S) { return Math.ceil(load(S) / C); }
  function rhs(S) { return S.length - trucksNeeded(S); }
  return { D: D, names: TK.names, abbr: TK.abbr, geo: TK.geo, km: TK.km, CUST: CUST, A: A, C: C, K: K, AURA: AURA, OLD: OLD,
    DEPOT: 0, BACKUP: 4, BID: 425, OPT: 412, OPT_B: 420, route: route, load: load, plan: plan, groupsOf: groupsOf, all: all,
    optimum: optimum, inside: inside, trucksNeeded: trucksNeeded, rhs: rhs };
})();
if (typeof module !== 'undefined') module.exports = CVRPKit;

(function () {
  if (typeof G === 'undefined') return;
  var K = CVRPKit, INK = '#1b1b1e', PAPER = '#efe8da', PETROL = '#1d4e5a', MUSTARD = '#e0a526', TOMATO = '#d2452f', TEAL = '#5cc8c0', SLATE = '#6b7a80';
  var TC = [MUSTARD, TEAL, '#9b7fd0'], TN = ['A', 'B', 'C'];
  function nm(v) { return K.names[v]; }
  function list(S) { return S.map(nm).join(', '); }
  function css() {
    if (document.getElementById('cv-css')) return;
    var s = document.createElement('style'); s.id = 'cv-css';
    s.textContent = '.cv-t{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0}.cv-t td,.cv-t th{border-bottom:1px solid #d6cbb2;padding:4px 5px;text-align:left;vertical-align:top}' +
      '.cv-t th{font-family:Oswald,sans-serif;font-weight:500}.cv-sw{display:inline-block;width:12px;height:12px;border:2px solid #1b1b1e;border-radius:50%;vertical-align:-1px;margin-right:4px}' +
      '.cv-over{color:#a33221;font-weight:700}.cv-pick button{color:#1b1b1e;min-width:34px;padding:2px 6px;margin:1px;border:2px solid #1b1b1e;border-radius:4px;background:#fff;cursor:pointer;font-weight:600}' +
      '.cv-pick button.on{color:#1b1b1e}.cv-eq{font-family:"IBM Plex Mono",monospace;font-size:16px;line-height:1.7}.cv-eq input.num{width:3.6em}' +
      '.cv-tot{font-family:Oswald,sans-serif;font-size:20px;margin:6px 0}@media(max-width:480px){.cv-t{font-size:13px}.cv-t td,.cv-t th{padding:3px 2px}}';
    document.head.appendChild(s);
  }
  function num(el) { var raw = (el.value || '').trim().replace(',', '.'); return raw === '' ? NaN : Number(raw); }

  /* o = { dep, lost, groups, over:{k:true}, onClick(v) } */
  function paint(svg, o) {
    var W = svg.clientWidth || 600, H = svg.clientHeight || 460, pad = 50, show = [0, 4].concat(K.CUST), big = W > 560;
    var pts = {}, minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    show.forEach(function (v) { var p = K.km(K.geo[v]); pts[v] = p; minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    var sc = Math.min((W - 2 * pad) / (maxx - minx), (H - 2 * pad - 70) / (maxy - miny)), ox = (W - sc * (maxx - minx)) / 2, oy = 62;
    var P = {}; show.forEach(function (v) { P[v] = [ox + (pts[v][0] - minx) * sc, oy + (pts[v][1] - miny) * sc]; });
    var s = '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>' +
      '<text x="16" y="30" font-family="Oswald,sans-serif" font-size="22" font-weight="700" fill="' + INK + '">RHEIN · RUHR · DAWN RUN</text>' +
      '<text x="16" y="48" font-size="12" fill="' + SLATE + '">3 trucks × ' + K.C + ' t · legs in km</text>';
    var col = {}, tags = '', plan = o.groups ? K.plan(o.dep, o.groups) : null;
    if (plan) plan.routes.forEach(function (r, k) {
      o.groups[k].forEach(function (v) { col[v] = TC[k]; });
      var d = r.order.map(function (v, q) { return (q ? 'L' : 'M') + P[v][0].toFixed(1) + ' ' + P[v][1].toFixed(1); }).join(' ');
      if (r.order.length < 3) return;
      if (o.over && o.over[k]) s += '<path d="' + d + '" fill="none" stroke="' + TOMATO + '" stroke-width="16" stroke-linejoin="round" stroke-linecap="round" opacity=".55"/>';
      s += '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="' + TC[k] + '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>';
      var oab = r.legs.length === 2; // out and back on one road: one tag "km ×2"
      for (var q = 0; q + 1 < r.order.length && !(oab && q); q++) { // leg tags, painted after the cities
        var a = P[r.order[q]], b = P[r.order[q + 1]], f = oab ? 0.5 : 0.58, mx = a[0] + (b[0] - a[0]) * f, my = a[1] + (b[1] - a[1]) * f, t = r.legs[q] + (oab ? ' ×2' : ''), w = 10 + t.length * 7;
        tags += '<rect x="' + (mx - w / 2) + '" y="' + (my - 9) + '" width="' + w + '" height="18" rx="3" fill="#fff" stroke="' + TC[k] + '" stroke-width="2"/><text x="' + mx + '" y="' + (my + 4) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + INK + '">' + t + '</text>';
      }
    });
    show.forEach(function (v) {
      var p = P[v], label = big ? nm(v) : K.abbr[v];
      if (v === 0 || v === 4) {
        var active = v === o.dep, lost = v === o.lost;
        s += '<rect x="' + (p[0] - 14) + '" y="' + (p[1] - 14) + '" width="28" height="28" fill="' + (active ? MUSTARD : '#d6cbb2') + '" stroke="' + INK + '" stroke-width="4"/>';
        if (lost) s += '<path d="M' + (p[0] - 18) + ' ' + (p[1] - 18) + 'L' + (p[0] + 18) + ' ' + (p[1] + 18) + 'M' + (p[0] + 18) + ' ' + (p[1] - 18) + 'L' + (p[0] - 18) + ' ' + (p[1] + 18) + '" stroke="' + TOMATO + '" stroke-width="6"/>';
        s += '<text x="' + p[0] + '" y="' + (p[1] + 34) + '" text-anchor="middle" font-size="12" font-weight="600" fill="' + INK + '" style="paint-order:stroke;stroke:' + PAPER + ';stroke-width:4px">' + label + (lost ? ' (lost)' : active ? ' depot' : ' yard') + '</text>';
        return;
      }
      s += '<g class="cv-city" data-v="' + v + '" style="cursor:' + (o.onClick ? 'pointer' : 'default') + '" role="button" aria-label="' + nm(v) + ', ' + K.A[v] + ' t">' +
        '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="24" fill="transparent"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="15" fill="' + (col[v] || '#fff') + '" stroke="' + INK + '" stroke-width="4"/>' +
        '<text x="' + p[0] + '" y="' + (p[1] + 5) + '" text-anchor="middle" font-size="13" font-weight="700" fill="' + INK + '">' + K.A[v] + '</text>' +
        '<text x="' + p[0] + '" y="' + (p[1] - 21) + '" text-anchor="middle" font-size="12" font-weight="600" fill="' + INK + '" style="paint-order:stroke;stroke:' + PAPER + ';stroke-width:4px">' + label + '</text></g>';
    });
    s += tags;
    var ly = H - 14;
    s += '<g font-size="11" fill="' + INK + '">' + TN.map(function (t, k) { return '<circle cx="' + (22 + k * 74) + '" cy="' + (ly - 4) + '" r="6" fill="' + TC[k] + '" stroke="' + INK + '" stroke-width="2"/><text x="' + (32 + k * 74) + '" y="' + ly + '">truck ' + t + '</text>'; }).join('') +
      '<text x="16" y="' + (ly - 20) + '">circle = demand a_i in t · square = depot</text><text x="' + (22 + 3 * 74) + '" y="' + ly + '">×2 = out and back</text></g>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = s;
    svg.querySelectorAll('.cv-city').forEach(function (g) { g.onclick = function () { if (o.onClick) o.onClick(+g.dataset.v); }; });
  }

  G.modes.cvrp = function (root, cfg, api) {
    cfg = cfg || {};
    css();
    var E = window.EduKit9, UI = Content.ui, replan = cfg.part === 'replan';
    E.css();
    var dep = replan ? K.BACKUP : K.DEPOT, groups = replan ? K.OLD.map(function (g) { return g.slice(); }) : K.AURA.map(function (g) { return g.slice(); });
    var phase = replan ? 'r0' : 'a0', over = {}, lv = 0;
    var aura = K.plan(K.DEPOT, K.AURA);
    var brief = replan
      ? UI.brief('cvrp-replan', { q: 'Düsseldorf is gone. Which split of the 7 customers over the 3 trucks, now starting from Bochum, is shortest in km and still keeps every truck ≤ 10 t?', idea: 'A lost depot is a <b>design</b> change. Every route depends on it, so the clusters must be rebuilt, not just re‑driven.', steps: ['Read yesterday\'s clusters driven from Bochum and type their total km.', 'Decide whether that still beats NULLPUNKT\'s 425 km.', 'Re‑cluster until you beat the bid.', 'Sort three decisions into the planning levels.'] })
      : UI.brief('cvrp-plan', { q: 'How do we split 7 deliveries (26 t in all) over 3 trucks of 10 t each, so that the total distance in km is as small as possible and no truck is overloaded?', idea: 'CVRP = clustering + sequencing. The sequencing of one truck is the TSP of Episode 10. The new rule is the load: Σ a<sub>i</sub>·y<sub>ik</sub> ≤ C for every truck k.', steps: ['Check AURA\'s plan truck by truck: load in t, length in km.', 'Write capacity cuts for sets of customers (I show, we do, you do).', 'Build your own split and beat NULLPUNKT\'s bid of 425 km.'] });
    root.innerHTML = '<div class="fig e9-fig" style="min-height:460px"><svg></svg></div><div class="panel"><span class="tag">Field Ops · ' + (replan ? 'Lost depot' : 'Capacitated routing') + '</span>' +
      '<h2>' + (replan ? 'Re‑plan from Bochum' : 'The dawn run') + '</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' + brief +
      UI.howto('cvrp-read', 'How to read this',
        '<div class="mono" style="background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:6px 10px;font-size:14px;line-height:1.6;margin-bottom:6px">min Σ<sub>k</sub>Σ<sub>i</sub>Σ<sub>j</sub> c<sub>ij</sub>·x<sub>ijk</sub> (km)<br>Σ<sub>k</sub> y<sub>ik</sub> = 1 ∀ customers i<br>Σ<sub>i</sub> a<sub>i</sub>·y<sub>ik</sub> ≤ C ∀ trucks k<br>flow: in = out = y<sub>ik</sub> · short‑cycle cuts per k</div>' +
        '<ul><li><b>a<sub>i</sub></b> = demand of customer i in tonnes (the number in each circle). <b>C</b> = 10 t per truck, <b>k</b> = truck A, B or C.</li>' +
        '<li><b>y<sub>ik</sub></b> = 1 if truck k serves customer i. <b>x<sub>ijk</sub></b> = 1 if truck k drives i → j without a stop. <b>c<sub>ij</sub></b> = road km (the tags on the map).</li>' +
        '<li><b>Load</b> of a truck = sum of a<sub>i</sub> of its customers, in t. <b>Length</b> = sum of its legs, depot to depot, in km.</li>' +
        '<li><b>x(S)</b> = number of one‑way legs with both ends in the customer set S. <b>a(S)</b> = total demand of S in t. <b>⌈·⌉</b> = round up.</li>' +
        '<li>Each truck\'s stop order is its shortest round trip (Episode 10\'s TSP); you only decide who rides on which truck.</li></ul>') +
      UI.howto('cvrp-why', 'Why |S| − ⌈a(S)/C⌉ is safe',
        '<p>Inside S the trucks drive as separate lines. A line through m customers uses m − 1 legs inside S. If S is cut into p lines, x(S) = |S| − p.</p>' +
        '<p>Each line belongs to a different truck visit, and one truck carries at most C. So p ≥ ⌈a(S)/C⌉, and x(S) ≤ |S| − ⌈a(S)/C⌉. If a(S) ≤ C this is ⌈…⌉ = 1: the short‑cycle cut |S| − 1 of Episode 10. The capacity cut is its heavier cousin.</p>', true) +
      '</div>';
    UI.wirePaid(root, api);
    var svg = root.querySelector('svg'), task = root.querySelector('#task'), fb = root.querySelector('#fb');

    function draw() {
      var clickable = phase === 'asg';
      paint(svg, { dep: dep, lost: replan ? K.DEPOT : null, groups: groups, over: over, onClick: clickable ? cycle : null });
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);

    function truckRow(k, p, hideLoad, hideKm) {
      var r = p.routes[k], l = p.loads[k];
      return '<tr><td><span class="cv-sw" style="background:' + TC[k] + '"></span>' + TN[k] + '</td><td>' + (r.order.length > 2 ? r.order.map(function (v) { return K.abbr[v]; }).join('→') : '<i>parked</i>') + '</td>' +
        '<td class="' + (!hideLoad && l > K.C ? 'cv-over' : '') + '">' + (hideLoad ? '?' : l + ' t') + '</td><td>' + (hideKm ? '?' : r.km + ' km') + '</td></tr>';
    }
    function table(p, hide) {
      hide = hide || {};
      return '<table class="cv-t"><tr><th>Truck</th><th>Stops</th><th>Load (≤ ' + K.C + ' t)</th><th>Length</th></tr>' +
        p.routes.map(function (_, k) { return truckRow(k, p, hide['l' + k], hide['k' + k]); }).join('') + '</table>';
    }
    function legs(r) { return r.legs.join(' + '); }
    function loads(S) { return S.map(function (v) { return K.A[v]; }).join(' + '); }
    function bind(id, fn) { var el = task.querySelector(id); if (el) el.onclick = fn; }
    function enter(fn) { task.querySelectorAll('input').forEach(function (i) { i.onkeydown = function (e) { if (e.key === 'Enter') fn(); }; }); var f = task.querySelector('input'); if (f) f.focus(); }

    var S1 = K.AURA[2], SALL = K.CUST, S3 = [2, 3, 5];
    function render() {
      var p = K.plan(dep, groups);
      draw();
      if (phase === 'a0') {
        task.innerHTML = E.stage(0) + '<p>AURA\'s plan: <b>' + aura.total + ' km</b> in total, far below NULLPUNKT\'s bid of ' + K.BID + ' km. Check it truck by truck.</p>' + table(p, { l1: 1, k1: 1, l2: 1, k2: 1 }) +
          '<div class="e9-box">Truck A serves Köln only. <b>Load</b> = a<sub>Köln</sub> = <b>' + K.A[10] + ' t</b> ≤ 10 t ✓.<br><b>Length</b> = Düsseldorf → Köln → Düsseldorf = ' + legs(p.routes[0]) + ' = <b>' + p.routes[0].km + ' km</b>.</div>' +
          '<button class="btn" id="nx">Next ▸ truck B together</button>';
        bind('#nx', function () { phase = 'a1'; render(); });
      } else if (phase === 'a1') {
        task.innerHTML = E.stage(1) + table(p, { l1: 1, k1: 1, l2: 1, k2: 1 }) +
          '<ol class="e9-scaf"><li>Truck B serves Krefeld only. Its load is Krefeld\'s demand (the number in the circle).</li><li>The road Düsseldorf–Krefeld is ' + K.D[0][8] + ' km; the truck drives it out and back.</li></ol>' +
          '<div class="cv-eq">Load B = <input class="num e9n" id="l" inputmode="numeric" aria-label="load of truck B in t"> t<br>Length B = <input class="num e9n" id="k" inputmode="numeric" aria-label="length of truck B in km"> km</div>' +
          '<button class="btn" id="ck">Check ▸</button>';
        var ckB = function () {
          var l = num(task.querySelector('#l')), k = num(task.querySelector('#k'));
          if (isNaN(l) || isNaN(k)) return api.fb(fb, 'Type both numbers: load in t, length in km.', 'bad');
          if (l !== K.A[8]) { api.mistake(); return api.fb(fb, 'The load is the demand of the customers on board. Truck B only carries Krefeld\'s order: read the circle.', 'bad'); }
          if (k !== p.routes[1].km) { api.mistake(); return api.fb(fb, k === K.D[0][8] ? 'That is one way only. The truck has to come back to the depot: ' + K.D[0][8] + ' km out plus ' + K.D[0][8] + ' km home.' : 'Out and back on the same ' + K.D[0][8] + '‑km road.', 'bad'); }
          api.fb(fb, 'Right: 3 t on a 10‑t truck, ' + p.routes[1].km + ' km. Mila will call that "a lonely trip", but it is legal.', 'good'); phase = 'a2'; render();
        };
        bind('#ck', ckB); enter(ckB);
      } else if (phase === 'a2') {
        task.innerHTML = E.stage(2) + table(p, { l2: 1 }) + '<p>Truck C\'s route is ' + p.routes[2].order.map(function (v) { return K.abbr[v]; }).join('→') + '. Add up what it carries.</p>' +
          '<div class="cv-eq">Load C = <input class="num e9n" id="l" inputmode="numeric" aria-label="load of truck C in t"> t</div><button class="btn" id="ck">Check ▸</button>';
        var ckC = function () {
          var l = num(task.querySelector('#l'));
          if (isNaN(l)) return api.fb(fb, 'Type the load in t.', 'bad');
          if (l !== K.load(S1)) { api.mistake(); return api.fb(fb, 'Add the demands of all five customers on truck C: Wuppertal, Hagen, Dortmund, Essen, Duisburg.', 'bad'); }
          api.fb(fb, 'Load C = ' + loads(S1) + ' = ' + l + ' t.', 'good'); phase = 'a3'; render();
        };
        bind('#ck', ckC); enter(ckC);
      } else if (phase === 'a3') {
        task.innerHTML = E.stage(2) + table(p) + '<p><b>Which truck breaks the capacity rule Σ a<sub>i</sub>·y<sub>ik</sub> ≤ C?</b></p>' +
          '<div class="row">' + TN.map(function (t, k) { return '<button class="btn small" data-k="' + k + '">Truck ' + t + '</button>'; }).join('') + '</div>';
        task.querySelectorAll('[data-k]').forEach(function (b) {
          b.onclick = function () {
            var k = +b.dataset.k;
            if (k !== 2) { api.mistake(); return api.fb(fb, 'Truck ' + TN[k] + ' carries ' + p.loads[k] + ' t, within 10 t. Look for a load above C.', 'bad'); }
            over = { 2: true };
            api.fb(fb, 'Truck C: 19 t on a 10‑t truck, 9 t over. Mila would be stopped at the first weigh station, and the Dortmund pallets would sit on the roadside. AURA\'s ' + aura.total + ' km is not a plan; like the 262 km of Episode 10, it only looks cheap because a rule is missing.', 'good');
            phase = 'c0'; render();
          };
        });
      } else if (phase === 'c0') {
        task.innerHTML = E.stage(0) + '<p><b>Capacity cut.</b> AURA lost its capacity row, so we hand it cuts on the route variables x, one customer set S at a time:</p>' +
          '<div class="e9-box"><div class="big">x(S) ≤ |S| − ⌈a(S)/C⌉</div>' +
          'S = truck C\'s customers {' + list(S1) + '}, |S| = ' + S1.length + '.<br>a(S) = ' + loads(S1) + ' = ' + K.load(S1) + ' t. ⌈' + K.load(S1) + '/10⌉ = ⌈1.9⌉ = <b>' + K.trucksNeeded(S1) + '</b> truck visits at least.<br>' +
          'Right‑hand side: ' + S1.length + ' − ' + K.trucksNeeded(S1) + ' = <b>' + K.rhs(S1) + '</b>.<br>AURA\'s truck C drives W→HA→DO→E→DU: x(S) = <b>' + K.inside(aura.routes, S1) + '</b> legs inside S. 4 > 3, so the cut removes AURA\'s plan.</div>' +
          '<p class="muted" style="font-size:14px">In words: 19 t cannot ride in one truck, so S must be split into at least 2 lines, and 2 lines through 5 customers use at most 3 legs inside S.</p>' +
          '<button class="btn" id="nx">Next ▸ we do one together</button>';
        bind('#nx', function () { phase = 'c1'; render(); });
      } else if (phase === 'c1') {
        task.innerHTML = E.stage(1) + '<p>S = <b>all 7 customers</b>. Their demands: ' + K.CUST.map(function (v) { return K.abbr[v] + ' ' + K.A[v]; }).join(', ') + ' (t).</p>' +
          '<ol class="e9-scaf"><li>Add the demands: a(S) in t.</li><li>Divide by C = 10 t and round <b>up</b>: the fewest truck visits S needs.</li><li>Right‑hand side = |S| minus that number.</li></ol>' +
          '<div class="cv-eq">a(S) = <input class="num e9n" id="a" inputmode="numeric" aria-label="total demand in t"> t<br>⌈a(S)/C⌉ = <input class="num e9n" id="n" inputmode="numeric" aria-label="trucks needed"><br>x(S) ≤ 7 − ⌈a(S)/C⌉ = <input class="num e9n" id="r" inputmode="numeric" aria-label="right-hand side"></div>' +
          '<button class="btn" id="ck">Check ▸</button>';
        var ck1 = function () {
          var a = num(task.querySelector('#a')), n = num(task.querySelector('#n')), r = num(task.querySelector('#r'));
          if ([a, n, r].some(isNaN)) return api.fb(fb, 'Fill all three boxes.', 'bad');
          if (a !== K.load(SALL)) { api.mistake(); return api.fb(fb, 'a(S) is the sum of all seven demands in t. Add again.', 'bad'); }
          if (n !== K.trucksNeeded(SALL)) { api.mistake(); return api.fb(fb, n === 2 ? '26/10 = 2.6. Two trucks carry only 20 t; 6 t would stay behind. Round <b>up</b>.' : '26 t / 10 t per truck = 2.6, rounded up.', 'bad'); }
          if (r !== K.rhs(SALL)) { api.mistake(); return api.fb(fb, '|S| = 7 customers, minus ' + n + ' truck visits.', 'bad'); }
          api.fb(fb, 'x(S) ≤ 4: with all 3 trucks on the road, the 7 customers split into 3 lines, and 3 lines through 7 customers use 7 − 3 = 4 legs between customers. The other legs leave or enter the depot.', 'good');
          phase = 'c2'; render();
        };
        bind('#ck', ck1); enter(ck1);
      } else if (phase === 'c2') {
        task.innerHTML = E.stage(2) + '<p>S = {' + list(S3) + '}. Write the right‑hand side of its capacity cut.</p>' +
          '<div class="cv-eq">x(S) ≤ <input class="num e9n" id="r" inputmode="numeric" aria-label="right-hand side"></div><button class="btn" id="ck">Add the cut ▸</button>';
        var ck2 = function () {
          var r = num(task.querySelector('#r'));
          if (isNaN(r)) return api.fb(fb, 'Type the right‑hand side.', 'bad');
          if (r !== K.rhs(S3)) {
            api.mistake();
            if (r === S3.length - 1) return api.fb(fb, 'That is the short‑cycle cut of Episode 10, |S| − 1. It ignores the load: 4 + 5 + 4 = 13 t is more than one truck can carry.', 'bad');
            return api.fb(fb, 'a(S) = 13 t, so ⌈13/10⌉ = 2 trucks, and |S| = 3.', 'bad');
          }
          api.fb(fb, 'x(S) ≤ 1: Hagen, Dortmund and Essen (13 t) need two trucks, so at most one leg may join two of them. Now AURA has its capacity back. Your turn to plan.', 'good');
          groups = K.AURA.map(function (g) { return g.slice(); }); phase = 'asg'; render();
        };
        bind('#ck', ck2); enter(ck2);
      } else if (phase === 'r0') {
        var pr = K.plan(dep, groups);
        task.innerHTML = E.stage(2) + '<p>Yesterday\'s winning clusters, now driven from the Bochum yard (each truck re‑sequenced optimally):</p>' + table(pr) +
          '<div class="cv-eq">Total = <input class="num e9n" id="t" inputmode="numeric" aria-label="total km"> km</div><button class="btn" id="ck">Check ▸</button>';
        var ckT = function () {
          var t = num(task.querySelector('#t'));
          if (isNaN(t)) return api.fb(fb, 'Type the total km.', 'bad');
          if (t !== pr.total) { api.mistake(); return api.fb(fb, 'Add the three lengths: ' + pr.routes.map(function (r) { return r.km; }).join(' + ') + '.', 'bad'); }
          api.fb(fb, 'Total ' + t + ' km.', 'good'); phase = 'r1'; render();
        };
        bind('#ck', ckT); enter(ckT);
      } else if (phase === 'r1') {
        task.innerHTML = table(K.plan(dep, groups)) + '<p class="cv-tot">' + K.plan(dep, groups).total + ' km vs NULLPUNKT ' + K.BID + ' km</p><p><b>Does yesterday\'s split still win the contract?</b></p>' +
          '<div class="row"><button class="btn small" id="y">Yes, keep it</button><button class="btn small" id="n">No, re‑cluster</button></div>';
        bind('#y', function () { api.mistake(); api.fb(fb, '432 km is more than 425 km. The board would sign with NULLPUNKT.', 'bad'); });
        bind('#n', function () { api.fb(fb, 'Right: 432 > 425 by 7 km. The clusters were built around Düsseldorf. From Bochum the east is next door and Köln is far, so the split itself has to change.', 'good'); phase = 'asg'; render(); });
      } else if (phase === 'asg') {
        var tot = p.total, bad = p.loads.some(function (l) { return l > K.C; });
        over = {}; p.loads.forEach(function (l, k) { if (l > K.C) over[k] = true; }); draw();
        task.innerHTML = '<p><b>Build the split.</b> Click a city on the map, or a truck letter below, to put the customer on truck A, B or C. Each truck takes its shortest order automatically.</p>' +
          '<table class="cv-t"><tr><th>Customer</th><th>a<sub>i</sub></th><th>Truck</th></tr>' + K.CUST.map(function (v) {
            var k = groups.findIndex(function (g) { return g.indexOf(v) >= 0; });
            return '<tr><td>' + nm(v) + '</td><td>' + K.A[v] + ' t</td><td class="cv-pick">' + TN.map(function (t, q) { return '<button data-v="' + v + '" data-k="' + q + '" class="' + (q === k ? 'on' : '') + '" style="background:' + (q === k ? TC[q] : '#fff') + '" aria-pressed="' + (q === k) + '" aria-label="' + nm(v) + ' on truck ' + t + '">' + t + '</button>'; }).join('') + '</td></tr>';
          }).join('') + '</table>' + table(p) +
          '<p class="cv-tot">Total: ' + tot + ' km · NULLPUNKT: ' + K.BID + ' km</p>' +
          '<button class="btn" id="sub">Submit to the board ▸</button>';
        task.querySelectorAll('.cv-pick button').forEach(function (b) { b.onclick = function () { put(+b.dataset.v, +b.dataset.k); }; });
        bind('#sub', function () {
          if (bad) { api.mistake(); return api.fb(fb, 'Truck ' + TN[Object.keys(over)[0]] + ' carries ' + p.loads[Object.keys(over)[0]] + ' t on a 10‑t truck. An overloaded plan is AURA‑style: move a customer off it.', 'bad'); }
          if (tot >= K.BID) { api.mistake(); return api.fb(fb, 'Feasible, but ' + tot + ' km does not beat ' + K.BID + ' km (' + (tot - K.BID === 0 ? 'a tie goes to the incumbent' : (tot - K.BID) + ' km too many') + '). Try clusters that keep each truck in one part of the map.', 'bad'); }
          var best = replan ? K.OPT_B : K.OPT;
          api.fb(fb, 'The board reads ' + tot + ' km against NULLPUNKT\'s ' + K.BID + '. ' + (replan ? 'Even without Düsseldorf, Kranich wins by ' + (K.BID - tot) + ' km.' : 'Kranich wins the contract by ' + (K.BID - tot) + ' km.') +
            ' AURA, with its capacity row restored, checked all 3<sup>7</sup> = 2 187 splits: ' + best + ' km is the proven optimum.', 'good');
          phase = replan ? 'lv' : 'won'; render();
        });
      } else if (phase === 'won') {
        task.innerHTML = table(p) + '<p class="cv-tot">' + p.total + ' km · every truck ≤ 10 t</p>' +
          UI.recap({ computed: 'the shortest legal split of 7 deliveries (26 t) over 3 trucks of 10 t from Düsseldorf: <b>' + K.OPT + ' km</b> (trucks ' + p.routes.map(function (r, k) { return TN[k] + ' ' + r.km; }).join(', ') + ' km). AURA\'s ' + aura.total + ' km put 19 t on one truck.',
            why: 'a set S with demand a(S) needs at least ⌈a(S)/C⌉ trucks, so its customers form that many separate lines and use at most |S| − ⌈a(S)/C⌉ legs inside S. Every legal plan obeys the cut; the overloaded one does not.',
            drill: 'State the CVRP with y<sub>ik</sub>, x<sub>ijk</sub>, the capacity row Σ a<sub>i</sub>y<sub>ik</sub> ≤ C, flow preservation and short‑cycle cuts; check a given plan for load and length; write the capacity cut for a set S.',
            pit: 'rounding a(S)/C down instead of up (26/10 → 2 lets 6 t stay behind), or writing |S| − 1 for a heavy set: that is only the short‑cycle cut and lets an overloaded route survive.' }) +
          '<button class="btn" id="fin">Back to the board ▸</button>';
        bind('#fin', function () { ro.disconnect(); api.done(); });
      } else if (phase === 'lv') {
        var Q = LV[lv];
        task.innerHTML = '<p><b>Three planning levels.</b> The board wants to know which kind of decision broke and which one you fixed. Decision ' + (lv + 1) + '/' + LV.length + ':</p><div class="e9-box">' + Q[0] + '</div>' +
          '<div class="row">' + ['Design', 'Configuration', 'Deployment'].map(function (t, q) { return '<button class="btn small" data-q="' + q + '">' + t + '</button>'; }).join('') + '</div>' +
          '<p class="muted" style="font-size:14px">Design = long‑lived network structure, rough data. Configuration = medium‑term flows and capacities on that network. Deployment = the next day\'s concrete jobs, exact data, decided in under a day.</p>';
        task.querySelectorAll('[data-q]').forEach(function (b) {
          b.onclick = function () {
            var q = +b.dataset.q;
            if (q !== Q[1]) { api.mistake(); return api.fb(fb, Q[3], 'bad'); }
            api.fb(fb, Q[2], 'good'); lv++; if (lv >= LV.length) phase = 'end'; render();
          };
        });
      } else if (phase === 'end') {
        task.innerHTML = UI.recap({ computed: 'from the Bochum yard the best legal split is <b>' + K.OPT_B + ' km</b> (trucks ' + p.routes.map(function (r, k) { return TN[k] + ' ' + r.km; }).join(', ') + ' km). Yesterday\'s clusters cost 432 km from there; re‑clustering saved 12 km and beat the 425‑km bid.',
          why: 'the depot is a design decision. It fixes every route length, so a lost depot changes the whole CVRP instance, and only a full re‑solve of clustering and sequencing finds the new optimum.',
          drill: 'Name the three planning levels with an example each (location, flows, routing), and say which data each one uses and how long its decisions last.',
          pit: 'patching only the order of stops after a design change. Keeping the old clusters looked safe and lost the contract by 7 km.', title: 'Recap · the whole toolbox' }) +
          '<p>Location (Episodes 6–7) put the yards on the map. Flows (Episodes 4–5, 8) sized what moves between them. Routing (Episodes 9–11) drives it, truck by truck, tonne by tonne.</p>' +
          '<button class="btn" id="fin">Face the board ▸</button>';
        bind('#fin', function () { ro.disconnect(); api.done(); });
      }
      api.focus(task);
    }
    var LV = [
      ['Kranich keeps two yards, in Düsseldorf and Bochum, for the next ten years.', 0, 'Design: the structure of the network, valid for years, planned with rough forecasts. Losing a yard hits this level.', 'Yards are built and closed over years, not days. That is the longest‑lived level.'],
      ['Each month, roughly how many tonnes flow from each yard to each region, and how many trucks each yard keeps.', 1, 'Configuration: flows and capacities on the given network, valid for weeks or months, with aggregated data.', 'Monthly totals per region are aggregated flows on a fixed network: the middle level.'],
      ['Tomorrow at dawn: truck B leaves Bochum for Essen and Duisburg, in that order.', 2, 'Deployment: concrete requests, concrete trucks, exact data, decided in less than a day. The CVRP lives here.', 'Exact stops for a named truck tomorrow: that is the short‑term level.']
    ];
    function put(v, k) {
      groups = groups.map(function (g) { return g.filter(function (w) { return w !== v; }); });
      groups[k].push(v); api.fb(fb, '', ''); render();
    }
    function cycle(v) {
      var k = groups.findIndex(function (g) { return g.indexOf(v) >= 0; });
      put(v, (k + 1) % K.K);
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      var o = K.optimum(dep);
      if (phase === 'asg') api.fb(fb, 'Think in regions around the depot. One truck in the east, one in the north‑west, one for what is left, and keep each ≤ 10 t. The optimum uses ' + o.groups.map(function (g) { return g.length; }).join(' + ') + ' customers per truck; one of its trucks is {' + list(o.groups[2]) + '}.', '');
      else if (phase === 'c1' || phase === 'c2') api.fb(fb, '⌈x⌉ rounds up: ⌈1.3⌉ = 2, ⌈2.6⌉ = 3. Right‑hand side = |S| − ⌈a(S)/C⌉.', '');
      else if (phase === 'a1' || phase === 'a2') api.fb(fb, 'Load = sum of the circle numbers on that truck, in t. Length = sum of its legs, out and back home.', '');
      else if (phase === 'lv') api.fb(fb, 'Ask: how long does this decision last, and how exact is its data?', '');
      else api.fb(fb, 'Nothing to hint here. Read and continue.', '');
    };
    render();
  };
  G.modes.cvrp.core = K;
})();
