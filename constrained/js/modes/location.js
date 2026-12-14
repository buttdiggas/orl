/* Field Ops: facility location on a map (Spin Sports case) and the Sol Petro UWLP branch & bound
   with the standard combinatorial lower bound. Every optimum shown is computed by enumeration here. */
(function () {
  var INK = '#1b1b1e', SEA = '#1d4e5a', SEAD = '#143841', LAND = '#efe8da', MUS = '#e0a526', TOM = '#d2452f', TEAL = '#5cc8c0';

  // ---------- data ----------
  G.locData = {
    spin: {
      res: [
        { id: 'FRA', name: 'Azur Sport', port: 'Marseille', f: 95, p: [300, 400], lab: [258, 452] },
        { id: 'GER', name: 'Kanal Sport', port: 'Bremerhaven', f: 90, p: [340, 224], lab: [222, 82] },
        { id: 'UK', name: 'Fit Albion', port: 'Felixstowe', f: 70, p: [250, 256], lab: [18, 300] }
      ],
      mk: [
        { id: 'FRA', name: 'France', p: [262, 345] }, { id: 'GER', name: 'Germany', p: [398, 288] },
        { id: 'UK', name: 'United Kingdom', p: [205, 212] }, { id: 'SEE', name: 'South‑Eastern Europe', p: [515, 412], cap: 'South‑East' },
        { id: 'SWE', name: 'South‑Western Europe', p: [156, 440], cap: 'South‑West' }, { id: 'NEU', name: 'Northern Europe', p: [414, 118], cap: 'North' }
      ],
      c: [[4, 24, 12, 23, 16, 19], [24, 1, 19, 11, 14, 13], [30, 16, 3, 24, 21, 17]] // 1000 €/yr
    }
  };
  G.uwlpData = {
    solpetro: {
      rows: ['N. America', 'S. America', 'Europe', 'Asia', 'Africa'], cols: ['NA', 'SA', 'EU', 'Asia', 'Africa'],
      c: [[972, 736, 1414, 2080, 805], [1404, 616, 1512, 1568, 700], [1224, 840, 1330, 1904, 777], [1380, 1000, 1260, 944, 518], [1704, 800, 1442, 1680, 497]],
      f: [7500, 5625, 8125, 5125, 5000],
      slide: { '00011': 15027 } // printing slip; correct bound is 15006
    }
  };

  // ---------- pure logic (tested in tests/ep6.test.js) ----------
  function costOf(D, open, asg, cap) {
    var fixed = 0, trans = 0, load = D.res.map(function () { return 0; }), un = [], bad = [], over = [];
    open.forEach(function (o, i) { if (o) fixed += D.res[i].f; });
    asg.forEach(function (i, j) { if (i < 0) un.push(j); else { trans += D.c[i][j]; load[i]++; if (!open[i]) bad.push(j); } });
    if (cap) load.forEach(function (l, i) { if (l > cap) over.push(i); });
    return { fixed: fixed, trans: trans, total: fixed + trans, load: load, un: un, bad: bad, over: over, feasible: !un.length && !bad.length && !over.length };
  }
  function enumerate(D, cap) { // all 7 open sets × all 3^6 assignments
    var nR = D.res.length, nM = D.mk.length, best = null, bySet = {}, combos = Math.pow(nR, nM);
    for (var mask = 1; mask < (1 << nR); mask++) {
      var open = D.res.map(function (_, i) { return !!((mask >> i) & 1); }), asg = new Array(nM);
      for (var code = 0; code < combos; code++) {
        var x = code;
        for (var j = 0; j < nM; j++) { asg[j] = x % nR; x = Math.floor(x / nR); }
        var r = costOf(D, open, asg, cap);
        if (!r.feasible) continue;
        if (!bySet[mask] || r.total < bySet[mask].total) bySet[mask] = { mask: mask, open: open.slice(), asg: asg.slice(), fixed: r.fixed, trans: r.trans, total: r.total };
      }
      if (bySet[mask] && (!best || bySet[mask].total < best.total)) best = bySet[mask];
    }
    var ties = Object.keys(bySet).filter(function (k) { return bySet[k].total === best.total; }).length;
    return { best: best, bySet: bySet, ties: ties };
  }
  function cheapest(D, open) {
    return D.mk.map(function (_, j) { var b = -1; open.forEach(function (o, i) { if (o && (b < 0 || D.c[i][j] < D.c[b][j])) b = i; }); return b; });
  }
  function maskOf(open) { return open.reduce(function (m, o, i) { return m | (o ? 1 << i : 0); }, 0); }
  function setName(D, open) { return '{' + D.res.filter(function (_, i) { return open[i]; }).map(function (r) { return r.id; }).join(', ') + '}'; }
  G.locLogic = { cost: costOf, enumerate: enumerate, cheapest: cheapest, setName: setName };

  function uK(D, fix) { // combinatorial bound: fees of opened regions + column minima over regions not closed
    var k = 0, allowed = [];
    fix.forEach(function (v, i) { if (v === 1) k += D.f[i]; if (v !== 0) allowed.push(i); });
    if (!allowed.length) return Infinity;
    D.cols.forEach(function (_, j) { k += Math.min.apply(null, allowed.map(function (i) { return D.c[i][j]; })); });
    return k;
  }
  function uBreak(D, fix) {
    var allowed = [], fees = [], cols = [];
    fix.forEach(function (v, i) { if (v === 1) fees.push(i); if (v !== 0) allowed.push(i); });
    D.cols.forEach(function (_, j) { var b = allowed[0]; allowed.forEach(function (i) { if (D.c[i][j] < D.c[b][j]) b = i; }); cols.push([j, b]); });
    return { fees: fees, cols: cols };
  }
  function uLabel(fix) { return fix.map(function (v) { return v === null ? '-' : String(v); }).join(''); }
  function uKids(fix) {
    var k = fix.indexOf(null); if (k < 0) return [];
    var one = fix.slice(), zero = fix.slice(), forced = false; one[k] = 1; zero[k] = 0;
    if (zero.indexOf(1) < 0) { var rest = []; zero.forEach(function (v, i) { if (v === null) rest.push(i); }); if (rest.length === 1) { zero[rest[0]] = 1; forced = true; } }
    return [{ fix: one, v: k, val: 1 }, { fix: zero, v: k, val: 0, forced: forced }];
  }
  function uSimulate(D) { // best-first B&B, the textbook method
    var root = D.f.map(function () { return null; }), open = [{ fix: root, K: uK(D, root) }], UB = Infinity, best = null, log = [[uLabel(root), open[0].K]];
    while (open.length) {
      open.sort(function (a, b) { return a.K - b.K; });
      var nd = open.shift();
      if (nd.K >= UB) continue;
      uKids(nd.fix).forEach(function (ch) {
        var K = uK(D, ch.fix); log.push([uLabel(ch.fix), K]);
        if (ch.fix.indexOf(null) < 0) { if (K < UB) { UB = K; best = ch.fix; } } else open.push({ fix: ch.fix, K: K });
      });
    }
    return { UB: UB, best: best, log: log };
  }
  function uBrute(D) {
    var n = D.f.length, best = null;
    for (var m = 1; m < (1 << n); m++) { var fix = D.f.map(function (_, i) { return (m >> i) & 1; }), K = uK(D, fix); if (!best || K < best.K) best = { fix: fix, K: K }; }
    return best;
  }
  G.uwlpLogic = { K: uK, kids: uKids, label: uLabel, simulate: uSimulate, brute: uBrute, breakdown: uBreak };

  function css() {
    if (typeof document === 'undefined' || document.getElementById('loc-css')) return;
    var s = document.createElement('style'); s.id = 'loc-css';
    s.textContent = '.loc-tb button{all:unset;box-sizing:border-box;cursor:pointer;display:block;min-width:52px;min-height:36px;line-height:32px;text-align:center;border:2px solid #1b1b1e;border-radius:4px;background:#fff;font-family:"IBM Plex Mono",monospace}' +
      '.loc-tb button:hover{background:#fff2cc}.loc-tb button.on{background:#e0a526;font-weight:700}.loc-tb button[disabled]{opacity:.35;cursor:not-allowed}.loc-tb button:focus-visible{outline:3px solid #5cc8c0}' +
      '.loc-bars{margin-top:12px;display:grid;gap:6px}.loc-row{display:grid;grid-template-columns:78px minmax(0,1fr) 70px;gap:8px;align-items:center;font-family:"IBM Plex Mono",monospace;font-size:14px}' +
      '.loc-track{display:flex;height:26px;border:3px solid #1b1b1e;border-radius:4px;background:#fff;overflow:hidden}.loc-seg{height:100%;border-right:2px solid #1b1b1e;font-size:12px;line-height:20px;text-align:center;overflow:hidden;white-space:nowrap}' +
      '.loc-chip{display:inline-block;margin:3px 4px 0 0;padding:1px 8px;border:2px solid #1b1b1e;border-radius:12px;background:#fff;font:13px "IBM Plex Mono",monospace}.loc-chip.best{background:#e6f2e2}' +
      '.loc-res{display:grid;gap:8px;margin:8px 0}.loc-d{margin:8px 0;border:2px solid #1b1b1e;border-radius:6px;background:#fff;padding:6px 10px}.loc-d summary{cursor:pointer;font-weight:600;font-family:Oswald,sans-serif;letter-spacing:.5px}.loc-d p,.loc-d li{font-size:15px;margin:6px 0}.loc-d ol,.loc-d ul,.loc-recap{margin:4px 0;padding-left:22px}.loc-d b.k{color:#1d4e5a}.loc-recap li{margin:6px 0;font-size:15px}@media(max-width:760px){.loc-fig{position:relative!important}}@media(max-width:480px){.loc-tb .mkn{display:none}}' +
      '.uw-row.open td{background:#fde9b0}.uw-row.closed td{color:#6b7a80;text-decoration:line-through}';
    document.head.appendChild(s);
  }

  function det(title, body, open) { return '<details class="loc-d"' + (open ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>'; }
  function brief(q, idea, steps, open) { return det('What\'s going on', '<p><b class="k">The question:</b> ' + q + '</p><p><b class="k">The idea:</b> ' + idea + '</p><p><b class="k">What you\'ll do:</b></p><ol>' + steps.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>', open); }
  function focusOf(api) { return function (el) { if (api.focus) api.focus(el); }; }
  function recap(items) { return '<h3 style="margin:12px 0 4px">Recap</h3><ul class="loc-recap">' + items.map(function (x) { return '<li><b>' + x[0] + ':</b> ' + x[1] + '</li>'; }).join('') + '</ul>'; }

  // ---------- the map ----------
  var LANDS = [
    // continent: France, Germany, central and eastern Europe, Italy, Balkans
    '200,305 240,345 232,395 150,392 100,396 92,440 110,485 160,500 205,490 235,455 262,415 295,410 335,395 370,382 405,420 440,460 465,480 472,462 456,432 482,430 432,396 412,366 450,395 490,440 530,490 555,470 560,430 600,420 640,410 640,190 560,200 480,215 420,228 385,215 372,188 362,222 345,215 320,240 285,258 262,275 245,290',
    '195,150 215,145 225,180 232,215 252,240 248,268 225,278 190,282 168,290 185,265 195,240 178,215 185,185', // Great Britain
    '130,210 155,205 160,235 145,258 120,252 115,228', // Ireland
    '330,150 345,110 380,70 420,30 470,15 500,30 470,60 445,110 440,160 420,190 400,185 385,165 360,175 340,170', // Scandinavia
    '480,80 510,60 540,70 545,130 520,180 495,175 490,130', // Finland
    '402,478 425,474 420,492 400,490', '352,420 362,418 364,446 352,448' // Sicily, Sardinia
  ];
  function staticMap() {
    var o = '<rect width="640" height="520" fill="' + SEA + '"/>';
    [[60, 120], [90, 360], [300, 150], [560, 120], [330, 500], [40, 210], [600, 300]].forEach(function (w) {
      o += '<path d="M' + w[0] + ' ' + w[1] + ' q8 -7 16 0 q8 7 16 0" fill="none" stroke="' + TEAL + '" stroke-width="2.5" opacity=".55"/>';
    });
    LANDS.forEach(function (p) { o += '<polygon points="' + p + '" fill="' + SEAD + '" transform="translate(5 6)"/>'; });
    LANDS.forEach(function (p) { o += '<polygon points="' + p + '" fill="' + LAND + '" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>'; });
    o += '<g font-family="Oswald,sans-serif" font-size="15" fill="' + TEAL + '" letter-spacing="2"><text x="268" y="168">NORTH SEA</text><text x="18" y="390">ATLANTIC</text><text x="380" y="512">MEDITERRANEAN</text></g>';
    o += '<g transform="translate(14 14)"><rect width="196" height="52" fill="' + LAND + '" stroke="' + INK + '" stroke-width="4"/><rect x="0" y="36" width="196" height="16" fill="' + TOM + '" stroke="' + INK + '" stroke-width="4"/>' +
      '<text x="98" y="27" text-anchor="middle" font-family="Oswald,sans-serif" font-size="19" font-weight="700" fill="' + INK + '">EUROPE · GATEWAY PLAN</text>' +
      '<text x="98" y="49" text-anchor="middle" font-family="Oswald,sans-serif" font-size="11" fill="#fff">SPIN SPORTS · 1000 €/YEAR</text></g>';
    o += '<g transform="translate(596 64)"><circle r="24" fill="' + LAND + '" stroke="' + INK + '" stroke-width="3"/><path d="M0 -20 L7 0 L0 20 L-7 0 Z" fill="' + INK + '"/><path d="M0 -20 L7 0 L-7 0 Z" fill="' + TOM + '"/><text y="-28" text-anchor="middle" font-family="Oswald,sans-serif" font-size="13" fill="' + LAND + '">N</text></g>';
    o += '<g transform="translate(26 440)"><path d="M0 18 L70 18 L62 32 L8 32 Z" fill="' + TOM + '" stroke="' + INK + '" stroke-width="3"/><rect x="12" y="4" width="16" height="14" fill="' + MUS + '" stroke="' + INK + '" stroke-width="2.5"/><rect x="30" y="4" width="16" height="14" fill="' + TEAL + '" stroke="' + INK + '" stroke-width="2.5"/><rect x="52" y="-6" width="9" height="24" fill="' + LAND + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<text x="35" y="50" text-anchor="middle" font-family="Oswald,sans-serif" font-size="12" fill="' + LAND + '">FROM SHANGHAI ▸</text></g>';
    return o;
  }
  var STATIC = staticMap();

  // ---------- G.modes.location ----------
  G.modes.location = function (root, cfg, api) {
    css();
    cfg = cfg || {};
    var D = G.locData[cfg.id || 'spin'], cap = cfg.phase === 'cap' ? (cfg.cap || 3) : 0, nR = D.res.length, nM = D.mk.length;
    var E = enumerate(D, cap), OPT = E.best, BASE = cap ? enumerate(D, 0).best : OPT;
    var open, asg, manual = 0, phase = 'find', tried = {}, hintN = 0, locked = false, focus = focusOf(api);
    if (cap) { open = BASE.open.slice(); asg = BASE.asg.slice(); } else { open = D.res.map(function () { return false; }); asg = D.mk.map(function () { return -1; }); }

    root.innerHTML = '<div class="fig loc-fig" style="min-height:0;aspect-ratio:640/520;align-self:start;position:sticky;top:12px;background:' + SEA + '"><svg viewBox="0 0 640 520" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Map of Europe with three candidate resellers and six markets"></svg></div>' +
      '<div class="panel"><span class="tag' + (cap ? ' red' : '') + '">' + (cap ? 'Threat level T2 · Vane rule: at most ' + cap + ' markets per reseller' : 'Field Ops · Facility location') + '</span>' +
      '<h2>' + (cap ? 'Re‑plan under the cap' : 'Open gateways, assign markets') + '</h2>' +
      '<p style="margin:0 0 4px">' + (cap ? 'Your 172 plan gives Kanal Sport all six markets. Vane allows three. Every market still needs exactly one open reseller.' :
        'Click a reseller to open or close it (fee f<sub>i</sub>). Assign every market to an open reseller (cost c<sub>ij</sub>). Find the cheapest plan. All money in <b>k€/year</b> (1000 € per year).') + '</p>' +
      '<div id="task" style="margin-top:10px"></div><div class="loc-res" id="res"></div><div class="scroll"><table class="tb loc-tb" id="asg"></table></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn small" id="auto">Assign each market to its cheapest open reseller</button></div>' +
      '<div class="loc-bars" id="bars"></div><div id="ledger" style="margin-top:8px"></div>' +
      '<div class="row" id="sendrow" style="margin-top:10px"><button class="btn" id="send">Send the plan to Greta ▸</button></div><div class="fb" id="fb"></div>' +
      '<div class="row" style="margin-top:10px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      (cap ? brief('with no reseller allowed more than ' + cap + ' markets, which resellers should Spin Sports use and who serves which market, at the lowest fees + transport per year?',
        'one reseller can no longer serve all six markets, so a second fee is unavoidable. The cheapest open reseller is no longer automatically the right one: the cap makes the assignment a decision again.',
        ['Open the resellers you want (at least two).', 'Move markets so no reseller serves more than ' + cap + ' (the <i>n/' + cap + '</i> counter on the map).', 'Compare the pairs and send the cheapest plan.', 'Price the rule: how many k€/year does it cost Spin Sports?'], false) :
       brief('which of the three resellers should Spin Sports use as European gateways, and which reseller serves each of the six markets, so that <b>fees + transport per year</b> is as small as possible?',
        'each reseller we use costs a <b>fixed annual fee</b> (paid once, however many markets it serves). Transport costs depend on which reseller serves which market. More gateways = shorter, cheaper lines but more fees. Once the open set is fixed, every market simply goes to its cheapest open reseller, so only 2³ − 1 = 7 open sets need checking.',
        ['Open a reseller (click its button or its warehouse on the map).', 'Assign markets to open resellers: click a cost in the table or a market circle on the map.', 'Watch the cost bars and the list of plans checked; try the open sets.', 'Send the cheapest plan to Greta.'], false)) +
      det('How to read the map, table and bars', '<ul>' +
        '<li><b>Fee f<sub>i</sub></b> (e.g. Kanal Sport 90) = annual fixed cost of using that reseller: 90 k€ = 90 000 € per year, paid as soon as it serves at least one market.</li>' +
        '<li><b>Transport c<sub>ij</sub></b> = annual cost of moving market j\'s <i>whole</i> yearly shipment from reseller i, in k€/year. A lump sum per connection, not per ball.</li>' +
        '<li><b>Map:</b> warehouse icon = candidate reseller (yellow = open, grey = closed). Circle = market (dashed red = nobody serves it yet). A line = "this reseller serves this market"; the number on it is c<sub>ij</sub>.</li>' +
        '<li><b>Table:</b> one row per market j, one column per reseller i; each number is c<sub>ij</sub> in k€/year. Highlighted = the chosen reseller for that market. Greyed out = reseller closed.</li>' +
        '<li><b>Bars:</b> <i>Fixed</i> = sum of the fees of open resellers (one block each). <i>Transport</i> = sum of the chosen c<sub>ij</sub> (one block per market). <i>Total</i> = Fixed + Transport = the objective. The number at the right end is the sum in k€/year.</li>' +
        '<li><b>Plans checked</b> = the best total you found for each open set, cheapest first.</li></ul>', false) + '</div>';
    var svg = root.querySelector('svg'), fb = root.querySelector('#fb'), task = root.querySelector('#task');

    function plan() { return costOf(D, open, asg, cap); }
    function drawMap(r) {
      var o = STATIC, mids = '';
      asg.forEach(function (i, j) {
        if (i < 0) return;
        var a = D.res[i].p, b = D.mk[j].p, bad = !open[i] || (cap && r.load[i] > cap);
        o += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + INK + '" stroke-width="10" stroke-linecap="round"/>' +
          '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (bad ? TOM : MUS) + '" stroke-width="5" stroke-linecap="round"' + (bad ? ' stroke-dasharray="10 7"' : '') + '/>';
        var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        mids += '<g transform="translate(' + mx + ' ' + my + ')"><rect x="-15" y="-11" width="30" height="21" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/><text y="5" text-anchor="middle" font-size="13" font-weight="600" fill="' + INK + '">' + D.c[i][j] + '</text></g>';
      });
      D.res.forEach(function (R, i) { // label boxes with leader lines
        var L = R.lab, on = open[i], over = cap && r.load[i] > cap;
        o += '<line x1="' + (L[0] + 60) + '" y1="' + (L[1] + 20) + '" x2="' + R.p[0] + '" y2="' + R.p[1] + '" stroke="' + INK + '" stroke-width="2" stroke-dasharray="4 4"/>' +
          '<g data-r="' + i + '" style="cursor:pointer"><rect x="' + L[0] + '" y="' + L[1] + '" width="128" height="40" rx="4" fill="' + (on ? MUS : '#c9c2b4') + '" stroke="' + (over ? TOM : INK) + '" stroke-width="3"/>' +
          '<text x="' + (L[0] + 64) + '" y="' + (L[1] + 16) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="14" font-weight="700" fill="' + INK + '">' + R.name.toUpperCase() + '</text>' +
          '<text x="' + (L[0] + 64) + '" y="' + (L[1] + 33) + '" text-anchor="middle" font-size="11" fill="' + INK + '">' + R.port + ' · fee ' + R.f + (on ? '' : ' · closed') + (cap ? ' · ' + r.load[i] + '/' + cap : '') + '</text></g>';
      });
      o += mids;
      D.mk.forEach(function (m, j) {
        var un = asg[j] < 0;
        o += '<g data-m="' + j + '" style="cursor:pointer"><circle cx="' + m.p[0] + '" cy="' + m.p[1] + '" r="19" fill="' + (un ? '#fff' : '#f6d98f') + '" stroke="' + (un ? TOM : INK) + '" stroke-width="4"' + (un ? ' stroke-dasharray="6 4"' : '') + '/>' +
          '<text x="' + m.p[0] + '" y="' + (m.p[1] + 5) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="14" font-weight="700" fill="' + INK + '">' + m.id + '</text></g>' +
          (m.cap ? '<text x="' + m.p[0] + '" y="' + (m.p[1] + 36) + '" text-anchor="middle" font-size="11" font-style="italic" fill="' + INK + '">' + m.cap + '</text>' : '');
      });
      D.res.forEach(function (R, i) { // warehouse icons on the ports
        var x = R.p[0], y = R.p[1], on = open[i];
        o += '<g data-r="' + i + '" style="cursor:pointer"><path d="M' + (x - 17) + ' ' + (y + 12) + ' L' + (x - 17) + ' ' + (y - 4) + ' L' + x + ' ' + (y - 16) + ' L' + (x + 17) + ' ' + (y - 4) + ' L' + (x + 17) + ' ' + (y + 12) + ' Z" fill="' + (on ? MUS : '#c9c2b4') + '" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
          '<rect x="' + (x - 6) + '" y="' + (y + 1) + '" width="12" height="11" fill="' + (on ? INK : LAND) + '" stroke="' + INK + '" stroke-width="2"/></g>';
      });
      svg.innerHTML = o;
    }
    function bars(r) {
      var sc = Math.max(320, r.total), resCol = ['#e0a526', '#b88317', '#f0c766'];
      function seg(v, col, title) { return v ? '<div class="loc-seg" style="width:' + (v / sc * 100) + '%;background:' + col + '" title="' + title + '">' + (v / sc > 0.06 ? v : '') + '</div>' : ''; }
      var fx = '', tr = '';
      D.res.forEach(function (R, i) { if (open[i]) fx += seg(R.f, resCol[i], R.name + ' fee ' + R.f); });
      asg.forEach(function (i, j) { if (i >= 0) tr += seg(D.c[i][j], j % 2 ? '#3fa39b' : TEAL, D.mk[j].id + ' from ' + D.res[i].id + ': ' + D.c[i][j]); });
      return '<p class="muted" style="margin:0;font-size:13px;color:#40525a">Cost bars, k€ per year (fees + transport = objective)</p>' +
        '<div class="loc-row"><span>Fixed</span><div class="loc-track">' + fx + '</div><b>' + r.fixed + ' k€</b></div>' +
        '<div class="loc-row"><span>Transport</span><div class="loc-track">' + tr + '</div><b>' + r.trans + ' k€</b></div>' +
        '<div class="loc-row"><span>Total</span><div class="loc-track">' + seg(r.fixed, MUS, 'fixed') + seg(r.trans, TEAL, 'transport') + '</div><b>' + r.total + ' k€</b></div>' +
        (r.un.length ? '<p class="muted" style="margin:0;font-size:14px">Unassigned: ' + r.un.map(function (j) { return D.mk[j].id; }).join(', ') + ' (constraint (2) still open)</p>' : '') +
        (r.over.length ? '<p style="margin:0;font-size:14px;color:' + TOM + '"><b>Vane rule broken:</b> ' + r.over.map(function (i) { return D.res[i].name + ' serves ' + r.load[i]; }).join(', ') + ' &gt; ' + cap + '</p>' : '');
    }
    function render() {
      var r = plan();
      if (r.feasible) { var k = maskOf(open); if (tried[k] === undefined || r.total < tried[k]) tried[k] = r.total; }
      drawMap(r);
      root.querySelector('#res').innerHTML = D.res.map(function (R, i) {
        return '<button class="opt ' + (open[i] ? 'ok' : '') + '" data-r="' + i + '"' + (locked ? ' disabled' : '') + '><b>' + R.name + '</b> (' + R.id + ', ' + R.port + ') · fee ' + R.f + ' k€/yr · ' + (open[i] ? 'OPEN' : 'closed') + '</button>';
      }).join('');
      root.querySelector('#asg').innerHTML = '<tr><th style="font-size:13px">market j ↓ reseller i →<br><span style="font-weight:400;font-size:12px">c<sub>ij</sub> in k€/yr</span></th>' + D.res.map(function (R) { return '<th>' + R.id + '</th>'; }).join('') + '</tr>' +
        D.mk.map(function (m, j) {
          return '<tr><td style="text-align:left">' + m.id + ' <span class="mkn" style="font-size:12px;color:#40525a">' + (m.cap || m.name) + '</span></td>' + D.res.map(function (R, i) {
            return '<td><button data-i="' + i + '" data-j="' + j + '" class="' + (asg[j] === i ? 'on' : '') + '"' + (!open[i] || locked ? ' disabled' : '') + ' aria-label="' + m.name + ' from ' + R.name + ', cost ' + D.c[i][j] + '">' + D.c[i][j] + '</button></td>';
          }).join('') + '</tr>';
        }).join('');
      root.querySelector('#bars').innerHTML = bars(r);
      var keys = Object.keys(tried).sort(function (a, b) { return tried[a] - tried[b]; });
      root.querySelector('#ledger').innerHTML = keys.length ? '<span class="muted" style="font-size:14px">Plans checked (' + keys.length + ' of 7 open sets): </span>' +
        keys.map(function (k) { var o = D.res.map(function (_, i) { return !!((k >> i) & 1); }); return '<span class="loc-chip">' + setName(D, o) + ' ' + tried[k] + '</span>'; }).join('') : '';
      var auto = root.querySelector('#auto');
      auto.disabled = locked || (!cap && manual < 2) || !open.some(Boolean);
      auto.title = !cap && manual < 2 ? 'Assign two markets by hand first' : '';
      root.querySelectorAll('#res [data-r]').forEach(function (b) { b.onclick = function () { toggle(+b.dataset.r); }; });
      root.querySelectorAll('#asg [data-i]').forEach(function (b) { b.onclick = function () { assign(+b.dataset.j, +b.dataset.i); }; });
    }
    function toggle(i) {
      if (locked) return;
      open[i] = !open[i];
      if (!open[i]) asg = asg.map(function (a) { return a === i ? -1 : a; });
      api.fb(fb, '', ''); render();
    }
    function assign(j, i) { if (locked || !open[i]) return; asg[j] = i; manual++; render(); }
    svg.onclick = function (e) {
      var t = e.target.closest('[data-r],[data-m]'); if (!t || locked) return;
      if (t.dataset.r !== undefined) return toggle(+t.dataset.r);
      var j = +t.dataset.m, cand = []; open.forEach(function (o, i) { if (o) cand.push(i); });
      if (!cand.length) return api.fb(fb, 'Open a reseller first: a market can only be served by an open one (constraint (1)).', '');
      var p = cand.indexOf(asg[j]); assign(j, cand[(p + 1) % cand.length]);
    };
    root.querySelector('#auto').onclick = function () {
      asg = cheapest(D, open); render();
      if (cap && plan().over.length) api.fb(fb, '"Cheapest open reseller" ignores Vane\'s cap. Under a capacity, the assignment is a decision again: move some markets yourself.', 'bad');
    };

    function setTask() {
      if (phase === 'find') {
        root.querySelector('#send').onclick = submit;
        return;
      }
      // after the plan is sent: next question and its feedback go to the top, the send row goes away
      root.querySelector('#sendrow').hidden = true; task.insertAdjacentElement('afterend', fb);
      if (phase === 'aha') {
        task.innerHTML = '<div class="panel dark" style="box-shadow:none;padding:12px"><p style="margin:0 0 8px"><b>AURA:</b> "OPEN ALL THREE RESELLERS. TRANSPORT ONLY ' + allThree().trans + '. CONFIDENCE 109 %."</p>' +
          '<button class="btn small dark" id="aura">Put AURA\'s plan on the map</button></div><div id="q"></div>';
        task.querySelector('#aura').onclick = function () {
          open = D.res.map(function () { return true; }); asg = cheapest(D, open); locked = true; render();
          ask(this);
        };
      } else if (phase === 'price') {
        task.innerHTML = '<p><b>Greta:</b> "What does Vane\'s rule cost Spin Sports per year, in 1000 €?"</p><div class="row"><input class="num" id="pr" inputmode="numeric" aria-label="Cost of the Vane rule"><button class="btn small" id="prc">Check</button></div>';
        var inp = task.querySelector('#pr');
        task.querySelector('#prc').onclick = function () {
          var v = +String(inp.value).replace(/[^0-9.\-]/g, ''), want = OPT.total - BASE.total;
          if (v !== want) { api.mistake(); return api.fb(fb, 'Not quite. Compare the new optimum (' + OPT.total + ') with the optimum without the rule.', 'bad'); }
          inp.disabled = this.disabled = true; var moved = [];
          D.mk.forEach(function (m, j) { if (OPT.asg[j] !== BASE.asg[j]) moved.push(m.id + ' → ' + D.res[OPT.asg[j]].name); });
          api.fb(fb, 'Exactly: ' + OPT.total + ' − ' + BASE.total + ' = <b>' + want + '</b> k€ a year. The cap forces a second gateway (fees ' + BASE.fixed + ' → ' + OPT.fixed + ') and moves markets: ' + moved.join(', ') + '. A capacity can flip the open/close decision.', 'good');
          phase = 'done'; finishBtn(recap([
            ['What we computed', 'the optimum under the cap: ' + setName(D, OPT.open) + ', fees ' + OPT.fixed + ' + transport ' + OPT.trans + ' = <b>' + OPT.total + ' k€/year</b>, ' + want + ' k€/year more than the uncapped ' + BASE.total + '.'],
            ['Why it works', 'all open sets and all ' + Math.pow(nR, nM) + ' assignments were checked; a capacity can only make the optimum dearer or equal, never cheaper.'],
            ['Typical exercise', 'the Spin Sports case discussion (question 4): what if a reseller cannot handle the demand? Explain that a capacity constraint Σ<sub>j</sub> x<sub>ij</sub> ≤ cap·y<sub>i</sub> changes the open set. Vane\'s rule itself is an extension, not part of the base model.'],
            ['Classic pitfall', '"each market to its cheapest open reseller" is only valid without capacities. Under a cap, the assignment must be optimised too.']]));
        };
      }
      focus(task);
    }
    function allThree() { var o = D.res.map(function () { return true; }); return costOf(D, o, cheapest(D, o), 0); }
    function ask(btn) {
      btn.disabled = true;
      var A = allThree(), opts = [
        ['The fees. Compared with ' + setName(D, OPT.open) + ', transport drops by ' + (OPT.trans - A.trans) + ' (' + OPT.trans + ' → ' + A.trans + ') but the fees rise by ' + (A.fixed - OPT.fixed) + ' (' + OPT.fixed + ' → ' + A.fixed + ').', true,
          'Right. ' + A.fixed + ' + ' + A.trans + ' = ' + A.total + ' against ' + OPT.total + '. Each extra gateway must save more transport than its fee, and none does. Cheapest lines are not the cheapest plan.'],
        ['AURA mis‑added the transport; it is really higher than ' + A.trans + '.', false, 'For once AURA added correctly: ' + D.mk.map(function (_, j) { return D.c[cheapest(D, [true, true, true])[j]][j]; }).join(' + ') + ' = ' + A.trans + '. The problem is what it left out.'],
        ['Single sourcing forbids using three resellers.', false, 'No. Three resellers, each market served by exactly one of them, is still single sourcing.'],
        ['More resellers ship more balls, so transport grows.', false, 'Demand is fixed. Transport even falls to ' + A.trans + '. Look at the other bar.']
      ];
      var q = task.querySelector('#q');
      q.innerHTML = '<p style="margin-top:10px"><b>Why is AURA\'s plan (' + A.total + ') worse than yours (' + OPT.total + ')?</b></p><div class="opts">' + opts.map(function (o, k) { return '<button class="opt" data-k="' + k + '">' + o[0] + '</button>'; }).join('') + '</div>';
      focus(q);
      q.querySelectorAll('[data-k]').forEach(function (b) {
        b.onclick = function () {
          var o = opts[+b.dataset.k];
          if (!o[1]) { api.mistake(); b.classList.add('no'); return api.fb(fb, o[2], 'bad'); }
          b.classList.add('ok'); q.querySelectorAll('[data-k]').forEach(function (x) { x.disabled = true; });
          api.fb(fb, o[2], 'good'); phase = 'done'; finishBtn(recap([
            ['What we computed', 'the cheapest gateway plan: only ' + D.res.filter(function (_, i) { return OPT.open[i]; }).map(function (R) { return R.name; }).join(' + ') + ', fees ' + OPT.fixed + ' + transport ' + OPT.trans + ' = <b>' + OPT.total + ' k€/year</b>. AURA\'s three gateways: ' + A.fixed + ' + ' + A.trans + ' = ' + A.total + ' k€/year.'],
            ['Why it works', 'once the open set is fixed, each market belongs on its cheapest open reseller, so checking all 2³ − 1 = 7 open sets is a complete proof.'],
            ['Typical exercise', 'model the Spin Sports case in four steps (sets A and M, f<sub>i</sub> and c<sub>ij</sub>, binary y and x, objective, constraints y<sub>i</sub> ≥ x<sub>ij</sub> and Σ<sub>i</sub> x<sub>ij</sub> ≥ 1), then interpret or enumerate the solution.'],
            ['Classic pitfall', 'minimising transport alone (forgetting the fees), or dropping the link y<sub>i</sub> ≥ x<sub>ij</sub> so that markets are served from resellers nobody pays for.']]));
        };
      });
    }
    function finishBtn(rc) {
      var w = document.createElement('div'); w.innerHTML = rc || ''; fb.insertAdjacentElement('afterend', w); // recap below the feedback
      var d = document.createElement('div'); d.className = 'row'; d.style.marginTop = '10px';
      d.innerHTML = '<button class="btn" id="nx">Continue ▸</button>'; w.appendChild(d);
      d.querySelector('#nx').onclick = api.done; focus(d);
    }
    function submit() {
      var r = plan(), names = function (js) { return js.map(function (j) { return D.mk[j].id; }).join(', '); };
      if (r.un.length) { api.mistake(); return api.fb(fb, 'Constraint (2): ' + names(r.un) + ' ' + (r.un.length > 1 ? 'have' : 'has') + ' no reseller. Every market must be served.', 'bad'); }
      if (r.over.length) { api.mistake(); return api.fb(fb, 'Vane rule broken: ' + r.over.map(function (i) { return D.res[i].name + ' serves ' + r.load[i] + ' markets'; }).join(', ') + ', at most ' + cap + ' allowed.', 'bad'); }
      if (r.total > OPT.total) {
        api.mistake();
        var idle = D.res.filter(function (_, i) { return open[i] && !r.load[i]; }), setBest = E.bySet[maskOf(open)], msg = 'Feasible: ' + r.fixed + ' fees + ' + r.trans + ' transport = <b>' + r.total + '</b>. Greta: "Can you prove nothing is cheaper?" ';
        if (idle.length) msg += idle.map(function (R) { return R.name; }).join(', ') + ' is open but serves nobody: its fee buys nothing.';
        else if (setBest && r.total > setBest.total) msg += cap ? 'This open set can be served for less. Under the cap, swap markets between the two resellers.' : 'Some market is not on its cheapest open reseller.';
        else msg += 'With these resellers open the assignment is already best. Change which resellers are open: there are only 7 open sets.';
        return api.fb(fb, msg, 'bad');
      }
      api.fb(fb, (cap ? 'Optimal under the Vane rule: ' : 'Optimal: ') + setName(D, open) + ' open, fees ' + r.fixed + ' + transport ' + r.trans + ' = <b>' + r.total + '</b> k€/yr. ' +
        (cap ? 'Checked against all open sets and all ' + Math.pow(nR, nM) + ' assignments.' : 'Checked against all 7 open sets: nothing beats it.'), 'good');
      locked = true; render();
      phase = cap ? 'price' : 'aha'; setTask();
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      var H = cap ? ['With at most ' + cap + ' markets each, one reseller cannot cover six. At least two must be open.',
        'For a pair, start with every market on one reseller, then move the ' + cap + ' markets whose extra cost is smallest (it may even be negative).',
        'Three open resellers cost ' + allThree().fixed + ' in fees alone. Compare the three pairs.'] :
        ['There are only 2³ − 1 = 7 ways to open resellers. Start with each one alone: open it, give it all six markets, note the total.',
          'For a given open set, every market belongs on its cheapest open reseller. The auto button does that after you have assigned two markets by hand.',
          'Closing a reseller saves its fee but moves its markets to dearer lines. Is any fee worth its transport savings?'];
      api.fb(fb, H[Math.min(hintN++, H.length - 1)], '');
    };
    render(); setTask();
  };

  // ---------- G.modes.uwlpbnb ----------
  G.modes.uwlpbnb = function (root, cfg, api) {
    css();
    cfg = cfg || {};
    var D = G.uwlpData[cfg.id || 'solpetro'], n = D.f.length, UB = Infinity, incI = -1, firstUB = null, sel = -1;
    var nodes = [mk(null, D.f.map(function () { return null; }), null)];
    function mk(parent, fix, ch) { return { parent: parent, fix: fix, label: uLabel(fix), K: uK(D, fix), status: 'pending', via: ch }; }
    function leaf(nd) { return nd.fix.indexOf(null) < 0; }
    function openNames(fix) { return fix.map(function (v, i) { return v === 1 ? D.rows[i] : null; }).filter(Boolean).join(' + '); }

    var r0 = D.f.map(function () { return null; }), B0 = uBreak(D, r0), K0 = uK(D, r0), c1 = r0.slice(), o1 = r0.slice(); c1[0] = 0; o1[0] = 1;
    var B1 = uBreak(D, c1), moved = B0.cols.filter(function (cb, j) { return B1.cols[j][1] !== cb[1]; }).map(function (cb) { var j = cb[0], to = B1.cols[j][1]; return D.cols[j] + ' ' + D.c[cb[1]][j] + ' → ' + D.c[to][j] + ' (' + D.rows[to] + ', +' + (D.c[to][j] - D.c[cb[1]][j]) + ')'; });
    root.innerHTML = '<div class="fig" style="min-height:480px"><svg role="img" aria-label="Branch and bound tree: box label = decisions on y1 to y5, K = lower bound"></svg></div><div class="panel"><span class="tag red">Field Ops · Vane\'s global bid</span><h2>Sol Petro: beat the bid</h2>' +
      '<p class="mono" id="ub"></p><div id="task"></div><div class="fb" id="fb"></div>' +
      '<div class="scroll"><table class="tb" id="tbl"></table></div>' +
      '<p class="mono" style="margin:8px 0 0;font-size:14px">K = Σ f<sub>i</sub> (opened) + Σ<sub>j</sub> min c<sub>ij</sub> over regions not closed · decide y1…y5 in order · best‑first</p>' +
      '<div class="row" style="margin-top:10px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      brief('in which of the five regions should Sol Petro run a plant, and which plant supplies each of the five markets, so that <b>plant fees + supply costs per year</b> (in 1000 $) is smallest? Vane bids ' + uK(D, [0, 0, 0, 0, 1]) + ' with one plant in Africa.',
        'branch &amp; bound. Decide y1, y2, … one region at a time (1 = open, 0 = closed). For every node compute a cheap <b>lower bound K</b>: no plan below that node can cost less. Once we hold a complete plan (upper bound), every node with K ≥ that plan is cut off unseen.',
        ['Type K for each new node (the hint shows the pieces).', 'Pick the open node with the <b>smallest K</b> and branch on the next region (best‑first).', 'Prune nodes whose K ≥ the upper bound.', 'Stop when no open node is left: the best complete plan is optimal.'], false) +
      det('How the bound K works (with the numbers)', '<p><b>K = fees of the regions already opened + for every market, its cheapest region that is not closed.</b></p>' +
        '<p><b>Root (nothing decided):</b> every market may still use its cheapest region, the column minima: ' + B0.cols.map(function (cb) { return D.c[cb[1]][cb[0]] + ' (' + D.cols[cb[0]] + '←' + D.rows[cb[1]] + ')'; }).join(' + ') + ' = <b>' + K0 + '</b>. No fees yet: no region is forced open.</p>' +
        '<p><b>Open a region (y = 1):</b> no market loses an option; only its fee is added. K(' + uLabel(o1) + ') = ' + K0 + ' + ' + D.f[0] + ' = <b>' + uK(D, o1) + '</b>.</p>' +
        '<p><b>Close a region (y = 0):</b> markets whose minimum sat in that row move to their next cheapest region: ' + (moved.join(', ') || 'none') + '. K(' + uLabel(c1) + ') = <b>' + uK(D, c1) + '</b>.</p>' +
        '<p><b>Why it is a lower bound:</b> it ignores the fees of undecided regions and lets every market use its best remaining option at once. Any real plan below the node pays at least that much. When all y are fixed, K is the plan\'s true cost.</p>', false) +
      det('How to read the table and the tree', '<ul><li><b>Table:</b> rows = supply regions i (candidate plants), columns = markets j. c<sub>ij</sub> = annual cost of supplying market j from region i (unit cost × demand), in 1000 $/year. f<sub>i</sub> = annual plant fee. Yellow row = opened at the current node, struck through = closed.</li>' +
        '<li><b>Node label</b>, e.g. 01---: digit k is the decision on y<sub>k</sub> (1 open, 0 closed, - undecided). The edge text y1=0 is the branch taken; * = forced (the last region must open).</li>' +
        '<li><b>Colours:</b> dashed = K still to compute, white = open node, grey = branched, red ✂ = pruned or worse, mustard = best complete plan (the upper bound).</li></ul>', false) +
      '</div>';
    var svg = root.querySelector('svg'), task = root.querySelector('#task'), fb = root.querySelector('#fb');

    function focusNode() { var p = nodes.filter(function (nd) { return nd.status === 'pending'; })[0]; return p || (sel >= 0 ? nodes[sel] : null); }
    function table() {
      var nd = focusNode(), fix = nd ? nd.fix : D.f.map(function () { return null; });
      root.querySelector('#tbl').innerHTML = '<tr><th>' + (nd ? nd.label : 'region') + '</th>' + D.cols.map(function (c) { return '<th>' + c + '</th>'; }).join('') + '<th>f<sub>i</sub></th></tr>' +
        D.rows.map(function (r, i) {
          return '<tr class="uw-row ' + (fix[i] === 1 ? 'open' : fix[i] === 0 ? 'closed' : '') + '"><td style="text-align:left">' + (i + 1) + ' ' + r + '</td>' + D.c[i].map(function (v) { return '<td>' + v + '</td>'; }).join('') + '<td>' + D.f[i] + '</td></tr>';
        }).join('');
    }
    function draw() {
      var W = svg.clientWidth || 600, H = svg.clientHeight || 480, kids = {}, depth = {}, xs = {}, leafN = 0, maxD = 0;
      nodes.forEach(function (nd, i) { kids[i] = []; if (nd.parent !== null) kids[nd.parent].push(i); });
      (function walk(i, d) { depth[i] = d; maxD = Math.max(maxD, d); if (!kids[i].length) { xs[i] = leafN++; return; } kids[i].forEach(function (k) { walk(k, d + 1); }); xs[i] = (xs[kids[i][0]] + xs[kids[i][kids[i].length - 1]]) / 2; })(0, 0);
      var bw = Math.min(104, (W - 20) / Math.max(leafN, 1) - 8), bh = 50;
      var px = function (i) { return 10 + (xs[i] + 0.5) * (W - 20) / Math.max(leafN, 1); }, py = function (i) { return 16 + depth[i] * Math.min(92, (H - 80) / Math.max(maxD, 1)); };
      var o = '<rect width="' + W + '" height="' + H + '" fill="' + LAND + '"/>';
      nodes.forEach(function (nd, i) {
        if (nd.parent === null) return;
        var p = nd.parent;
        o += '<line x1="' + px(p) + '" y1="' + (py(p) + bh) + '" x2="' + px(i) + '" y2="' + py(i) + '" stroke="' + INK + '" stroke-width="3"/>' +
          '<text x="' + ((px(p) + px(i)) / 2 + (px(i) < px(p) ? -5 : 5)) + '" y="' + ((py(p) + bh + py(i)) / 2) + '" text-anchor="' + (px(i) < px(p) ? 'end' : 'start') + '" font-size="12" font-weight="600" fill="' + SEAD + '" style="paint-order:stroke;stroke:' + LAND + ';stroke-width:4px">y' + (nd.via.v + 1) + '=' + nd.via.val + (nd.via.forced ? '*' : '') + '</text>';
      });
      nodes.forEach(function (nd, i) {
        var fill = { pending: '#fff8e0', open: '#fff', branched: '#ddd3bf', pruned: '#f3c9bf', worse: '#f3c9bf', inc: MUS }[nd.status];
        o += '<g class="tn" data-i="' + i + '" style="cursor:pointer"><rect x="' + (px(i) - bw / 2) + '" y="' + py(i) + '" width="' + bw + '" height="' + bh + '" rx="6" fill="' + fill + '" stroke="' + (i === sel ? TOM : INK) + '" stroke-width="' + (i === sel ? 5 : 3) + '"' + (nd.status === 'pending' ? ' stroke-dasharray="6 4"' : '') + '/>' +
          '<text x="' + px(i) + '" y="' + (py(i) + 21) + '" text-anchor="middle" font-size="15" font-weight="700" fill="' + INK + '">' + nd.label + '</text>' +
          '<text x="' + px(i) + '" y="' + (py(i) + 40) + '" text-anchor="middle" font-size="13" fill="' + INK + '">K=' + (nd.status === 'pending' ? '?' : nd.K) + (nd.status === 'pruned' || nd.status === 'worse' ? ' ✂' : '') + '</text></g>';
      });
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = o;
      svg.querySelectorAll('.tn').forEach(function (g) { g.onclick = function () { var i = +g.dataset.i; if (nodes[i].status === 'open') { sel = i; api.fb(fb, '', ''); render(); } }; });
    }
    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(draw) : null; if (ro) ro.observe(svg);

    function how(nd) {
      if (nd.parent === null) return 'Root: nothing decided. K = sum of the column minima.';
      var v = nd.via.v, txt = nd.via.val ? 'y' + (v + 1) + ' = 1: open ' + D.rows[v] + '.' : 'y' + (v + 1) + ' = 0: close ' + D.rows[v] + '.';
      if (nd.via.forced) txt += ' Every other region is closed, so ' + openNames(nd.fix) + ' <b>must</b> open: a complete plan.';
      else if (leaf(nd)) txt += ' All regions decided: K is the plan\'s true cost.';
      return txt;
    }
    function render() {
      table();
      root.querySelector('#ub').innerHTML = 'Upper bound (best complete plan): <b>' + (UB < Infinity ? UB + '</b> (only ' + openNames(nodes[incI].fix) + ')' : '—</b> none yet') + (firstUB ? ' · Vane\'s bid: ' + firstUB.K + ' (' + openNames(firstUB.fix) + ')' : '');
      var pend = []; nodes.forEach(function (nd, i) { if (nd.status === 'pending') pend.push(i); });
      var opn = []; nodes.forEach(function (nd, i) { if (nd.status === 'open') opn.push(i); });
      if (pend.length) {
        task.innerHTML = pend.map(function (i) {
          return '<div style="margin:8px 0"><p style="margin:0 0 4px">' + how(nodes[i]) + '</p><div class="row"><label class="mono" for="k' + i + '">K(<b>' + nodes[i].label + '</b>) =</label><input class="num" id="k' + i + '" inputmode="numeric"><button class="btn small" data-k="' + i + '">Check</button></div></div>';
        }).join('');
        task.querySelectorAll('[data-k]').forEach(function (b) {
          var i = +b.dataset.k, inp = task.querySelector('#k' + i);
          b.onclick = function () { check(i, inp.value); };
          inp.onkeydown = function (e) { if (e.key === 'Enter') check(i, inp.value); };
        });
      } else if (opn.length) {
        if (sel >= 0 && nodes[sel].status !== 'open') sel = -1;
        var nd = sel >= 0 ? nodes[sel] : null, k = nd ? nd.fix.indexOf(null) : -1;
        task.innerHTML = '<p style="margin:0 0 6px">Open nodes (click one, here or in the tree):</p><div class="row">' + opn.map(function (i) { return '<button class="btn small ' + (i === sel ? '' : 'ghost') + '" data-s="' + i + '">' + nodes[i].label + ' · K=' + nodes[i].K + '</button>'; }).join('') + '</div>' +
          (nd ? '<div class="row" style="margin-top:10px"><button class="btn small" data-a="branch">Branch on y' + (k + 1) + ' (' + D.rows[k] + ')</button><button class="btn small ghost" data-a="prune">Prune: K ≥ upper bound</button></div>' : '');
        task.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { sel = +b.dataset.s; api.fb(fb, '', ''); render(); }; });
        task.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { act(b.dataset.a); }; });
      } else {
        var best = nodes[incI];
        task.innerHTML = '<p><b>No open nodes left.</b> Optimal: open only <b>' + openNames(best.fix) + '</b>, total <b>' + best.K + '</b>. Vane\'s bid (' + openNames(firstUB.fix) + ', ' + firstUB.K + ') is beaten by ' + (firstUB.K - best.K) + ' a year, and the tree proves nobody can do better.</p>' +
          recap([['What we computed', 'the cheapest Sol Petro network: only ' + openNames(best.fix) + ', fee ' + D.f[best.fix.indexOf(1)] + ' + supply ' + (best.K - D.f[best.fix.indexOf(1)]) + ' = <b>' + best.K + '</b> thousand $ a year, with ' + nodes.length + ' tree nodes instead of 31 open sets.'],
            ['Why it works', 'K never overestimates (fees of opened regions + every market at its cheapest region not closed), so a node with K ≥ the best complete plan cannot hide anything better.'],
            ['Typical exercise', 'compute K for each node (column minima + fees), branch best‑first, prune with K ≥ upper bound, state the optimum.'],
            ['Classic pitfall', 'pruning a node whose K is <i>below</i> the upper bound (01--- has ' + uK(D, [0, 1, null, null, null]) + ' &lt; ' + best.K + ' and must be expanded), or copying the printing slip 15027 for node 00011 (correct: ' + uK(D, [0, 0, 0, 1, 1]) + ').']]) +
          '<button class="btn" id="nx">Send the counter‑offer ▸</button>';
        task.querySelector('#nx').onclick = function () { if (ro) ro.disconnect(); api.done(); };
      }
      draw(); if (api.focus) api.focus(task.querySelector('#nx') || task);
    }
    function check(i, raw) {
      var nd = nodes[i], v = +String(raw).replace(/[^0-9]/g, '');
      if (!String(raw).trim()) return;
      if (D.slide[nd.label] && v === D.slide[nd.label]) {
        return api.fb(fb, v + ' is the value printed in my old notes, and it is a slip. Recompute: the fees of both open regions plus, for each market, the cheaper of the two. Enter the corrected bound.', 'bad');
      }
      if (v !== nd.K) {
        api.mistake();
        var msg;
        if (nd.parent === null) msg = 'Take the cheapest entry of every column and add them up. Nothing is open yet, so no fees.';
        else if (nd.via.forced || leaf(nd)) msg = 'A complete plan: add the fees of the open regions and, for each market, its cheapest open region.';
        else if (nd.via.val === 1) msg = 'Opening ' + D.rows[nd.via.v] + ' removes no option. Only its fee is added to the parent\'s K.';
        else msg = 'Closing ' + D.rows[nd.via.v] + ': which markets had their cheapest allowed option in that row? Each one moves to its next cheapest region not closed. Add those increases to the parent\'s K.';
        return api.fb(fb, 'K(' + nd.label + ') ≠ ' + v + '. ' + msg, 'bad');
      }
      var note = D.slide[nd.label] ? ' (The old notes print ' + D.slide[nd.label] + ' here, a slip; the correct bound is ' + nd.K + '. Pruned either way.)' : '';
      if (leaf(nd)) {
        if (nd.K < UB) {
          if (incI >= 0) nodes[incI].status = 'worse';
          nd.status = 'inc'; incI = i; UB = nd.K;
          if (!firstUB) firstUB = nd;
          api.fb(fb, 'Complete plan, only ' + openNames(nd.fix) + ': ' + nd.K + '. New upper bound = ' + UB + (firstUB === nd ? '. That is exactly Vane\'s bid. Now prune every open node with K ≥ ' + UB + '.' : '. Vane\'s ' + firstUB.K + ' is beaten. Prune what can no longer win.') + note, 'good');
        } else { nd.status = 'worse'; api.fb(fb, 'Complete plan costs ' + nd.K + ' ≥ ' + UB + ': discarded.' + note, 'good'); }
      } else { nd.status = 'open'; api.fb(fb, 'K(' + nd.label + ') = ' + nd.K + '. Correct.' + note, 'good'); }
      render();
    }
    function act(a) {
      var nd = nodes[sel], minK = Math.min.apply(null, nodes.filter(function (m) { return m.status === 'open'; }).map(function (m) { return m.K; }));
      if (a === 'prune') {
        if (UB === Infinity) { api.mistake(); return api.fb(fb, 'No complete plan yet, so there is no upper bound to prune against.', 'bad'); }
        if (nd.K < UB) { api.mistake(); return api.fb(fb, 'K = ' + nd.K + ' &lt; ' + UB + ': a cheaper plan could still hide below this node. It must be inspected.', 'bad'); }
        nd.status = 'pruned'; sel = -1; api.fb(fb, 'Pruned: K = ' + nd.K + ' ≥ ' + UB + '. No plan below can beat the bound.', 'good'); return render();
      }
      if (nd.K >= UB) { api.mistake(); return api.fb(fb, 'K = ' + nd.K + ' ≥ ' + UB + ': nothing below can beat the upper bound. Prune it instead.', 'bad'); }
      if (nd.K > minK) { api.mistake(); return api.fb(fb, 'Best‑first: expand the open node with the smallest K first (K = ' + minK + ').', 'bad'); }
      nd.status = 'branched';
      uKids(nd.fix).forEach(function (ch) { nodes.push(mk(sel, ch.fix, ch)); });
      sel = -1; api.fb(fb, 'Branched ' + nd.label + ' on y' + (nd.fix.indexOf(null) + 1) + '. Compute both bounds.', 'good');
      render();
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      var nd = nodes.filter(function (m) { return m.status === 'pending'; })[0];
      if (!nd) return api.fb(fb, 'Best‑first: expand the open node with the smallest K. Prune any node with K ≥ the upper bound' + (UB < Infinity ? ' (' + UB + ')' : '') + '.', '');
      var B = uBreak(D, nd.fix);
      api.fb(fb, 'K(' + nd.label + ') = ' + (B.fees.length ? 'fees ' + B.fees.map(function (i) { return D.f[i] + ' (' + D.rows[i] + ')'; }).join(' + ') + ' + ' : '') +
        'columns ' + B.cols.map(function (c) { return D.c[c[1]][c[0]] + ' (' + D.cols[c[0]] + '←' + D.rows[c[1]] + ')'; }).join(' + ') + '. Add it up.', '');
    };
    render();
  };
})();
