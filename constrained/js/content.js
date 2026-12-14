/* Kranich Logistics — story content. All numbers are hand-checked textbook-style instances. */
var Content = (function () {
  // C–G network: length c, travel time t
  // Story reading: c = road length in km (Dijkstra), t = driving time in minutes on Mila's tachograph (SPPRC; stylised city map).
  var CG = {
    nodes: { C: [0.84, 0.14], E: [0.16, 0.16], G: [0.5, 0.38], B: [0.14, 0.66], A: [0.5, 0.68], D: [0.84, 0.62], F: [0.52, 0.92] },
    edges: [['C', 'E', 4, 3], ['C', 'G', 2, 8], ['C', 'D', 6, 9], ['E', 'G', 3, 2], ['E', 'B', 2, 8], ['G', 'B', 2, 5], ['G', 'A', 2, 8], ['A', 'D', 1, 8], ['A', 'F', 5, 4], ['B', 'F', 3, 2], ['D', 'F', 1, 5]],
    names: { C: 'Crane Yard', E: 'Eastgate', G: 'Grand Plaza', B: 'Bridge St', A: 'Arsenal', D: 'Docks', F: 'Fernwood Clinic' },
    units: { c: 'km', t: 'min' },
    meaning: { c: 'road length in km', t: 'driving time in minutes (Mila\'s tachograph)' },
    roles: { C: 'Crane Yard, our depot (start)', F: 'Fernwood Clinic (target)' },
    labelLeft: { A: 1 }
  };

  // Shared explanation widgets for the modes in this pass (brief, "how to read", recap). Scoped CSS, injected once.
  var ui = (function () {
    var seen = {}, paid = {};
    function style() {
      if (document.getElementById('cx-a-style')) return;
      var s = document.createElement('style'); s.id = 'cx-a-style';
      s.textContent = '.cx-brief{background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:8px 12px;margin:0 0 12px;font-size:15px;line-height:1.45}' +
        '.cx-brief p{margin:0 0 .35em}.cx-brief ol{margin:.15em 0 0;padding-left:1.35em}.cx-brief li{margin:.1em 0}' +
        'details.cx-d{border:2px dashed #6b7a80;border-radius:6px;padding:4px 10px;margin:10px 0;background:#fffdf7;font-size:15px;line-height:1.45}' +
        'details.cx-d>summary{cursor:pointer;font-family:Oswald,sans-serif;font-size:17px;padding:4px 0;min-height:30px}' +
        'details.cx-d[open]>summary{margin-bottom:4px}details.cx-d ul{margin:.2em 0 .4em;padding-left:1.2em}details.cx-d li{margin:.15em 0}' +
        '.cx-recap{border:3px solid #1b1b1e;background:#fff;border-radius:6px;padding:10px 12px;margin:10px 0;font-size:15px}' +
        '.cx-recap h3{font-size:19px;margin:0 0 6px}.cx-recap p{margin:0 0 .45em}.cx-recap b{font-family:Oswald,sans-serif;font-weight:500;letter-spacing:.02em}' +
        '.cx-legend{display:flex;flex-wrap:wrap;gap:4px 14px;padding:8px 12px;border-top:3px solid #1b1b1e;background:#fffdf7;font-size:13px;line-height:1.35;color:#1b1b1e}' +
        '.cx-legend span{white-space:nowrap}.cx-sw{display:inline-block;width:14px;height:14px;border:2px solid #1b1b1e;border-radius:50%;vertical-align:-2px;margin-right:4px}' +
        '.cx-box{display:inline-block;min-width:20px;padding:0 3px;border:2px solid #1b1b1e;border-radius:3px;background:#fff;text-align:center;font-weight:600;margin-right:4px}' +
        '.cx-step{background:#fff;border:2px solid #1b1b1e;border-left:8px solid #e0a526;border-radius:6px;padding:10px 12px;margin:6px 0 8px}' +
        '.cx-step .k{font-family:Oswald,sans-serif;font-size:14px;color:#6b7a80;letter-spacing:.04em;text-transform:uppercase}' +
        '.cx-calc{font-family:"IBM Plex Mono",monospace;font-size:17px;margin:6px 0}.cx-calc input.num{width:4.2em}' +
        '.cx-deal td,.cx-deal th{font-size:14px}' +
        'details.cx-paid>summary .cx-price{font-family:"IBM Plex Sans",sans-serif;font-size:13px;color:#a33221;margin-left:8px}details.cx-paid.is-paid>summary .cx-price{color:#3f8f4f}';
      document.head.appendChild(s);
    }
    // o = { q, idea, steps[] }; collapsible, open on the first visit of `key` in this session
    function brief(key, o, priced) {
      style();
      var open = false; seen['b:' + key] = true; // folded: the current step comes first (UX pass)
      return '<details class="cx-d cx-brief' + (priced ? ' cx-paid' + (paid['b:' + key] ? ' is-paid' : '') : '') + '" data-pk="b:' + key + '"' + (open ? ' open' : '') + ' style="border-style:solid"><summary>What\'s going on' + priceTag('b:' + key, priced) + '</summary>' +
        '<p><b>The question:</b> ' + o.q + '</p><p><b>The idea:</b> ' + o.idea + '</p><div><b>What you\'ll do:</b><ol>' +
        o.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol></div></details>';
    }
    function howto(key, title, html, priced) {
      style();
      var open = false; seen['h:' + key] = true;
      return '<details class="cx-d' + (priced ? ' cx-paid' + (paid['h:' + key] ? ' is-paid' : '') : '') + '" data-pk="h:' + key + '"' + (open ? ' open' : '') + '><summary>' + title + priceTag('h:' + key, priced) + '</summary>' + html + '</details>';
    }
    var PRICE = 40;
    function priceTag(k, priced) { return priced ? '<span class="cx-price">' + (paid[k] ? 'paid, free to reopen' : 'open: −€' + PRICE + ' (counts as a hint)') + '</span>' : ''; }
    // charge one hint the first time a priced panel is opened (per session)
    function wirePaid(root, api) {
      root.querySelectorAll('details.cx-paid').forEach(function (d) {
        d.addEventListener('toggle', function () {
          var k = d.getAttribute('data-pk');
          if (!d.open || paid[k]) return;
          paid[k] = true; api.hint(); d.classList.add('is-paid');
          var pt = d.querySelector('.cx-price'); if (pt) pt.textContent = 'paid, free to reopen';
          if (api.toast) api.toast('−€' + PRICE + ' · explanation unlocked');
        });
      });
    }
    // o = { title, computed, why, drill, pit }
    function recap(o) {
      style();
      return '<div class="cx-recap"><h3>' + (o.title || 'Recap') + '</h3><p><b>What we computed:</b> ' + o.computed + '</p><p><b>Why it works:</b> ' + o.why +
        '</p><p><b>Typical exercise:</b> ' + o.drill + '</p><p><b>Classic pitfall:</b> ' + o.pit + '</p></div>';
    }
    return { style: style, brief: brief, howto: howto, recap: recap, seen: seen, paid: paid, wirePaid: wirePaid, PRICE: PRICE };
  })();

  var episodes = {
    0: {
      title: 'The Parcel', pin: [0.56, 0.2], reward: 400, cards: ['graph', 'dijkstra'], debriefBg: 'road',
      blurb: 'A medical parcel must cross the city now. AURA routed it through a closed tunnel.',
      teaches: 'Graphs · Dijkstra labels in km',
      debrief: 'The insulin went Crane Yard → Grand Plaza → Arsenal → Docks → Fernwood Clinic (C → G → A → D → F): 2 + 2 + 1 + 1 = <b>6 km</b>, one km shorter than the obvious C → D → F (7 km). Each round you fixed the smallest temporary label, because nothing can undercut it when no road has negative length. You updated a label only when L(i) + c was strictly shorter ("!") and wrote "|" otherwise. Remember Mila\'s tachograph: the shortest route in km can still break a limit in <i>minutes</i>. That comes back in Episode 9.',
      steps: [
        { type: 'talk', bg: 'mainframe', lines: [
          ['aura', 'smile', 'GOOD MORNING, KRANICH FREIGHT. ROUTE FOR MEDICAL PARCEL COMPUTED. CONFIDENCE: 112 %.'],
          ['greta', 'worried', 'AURA, your route goes through the Elbe tunnel. The tunnel has been closed since Tuesday.', 'office'],
          ['aura', 'neutral', 'TUNNEL STATUS: NOT IN TRAINING DATA. CONFIDENCE NOW 111 %.'],
          ['greta', 'neutral', 'You must be the new dispatcher. Welcome to Kranich. <b>Fernwood Clinic</b> needs insulin within the hour, and it leaves from our depot, <b>Crane Yard</b>. Every road on the city map is marked with its length in <b>km</b>.', 'office'],
          ['greta', 'angry', 'NULLPUNKT leased us that machine. I am done trusting answers I cannot check. Find the shortest route <b>by hand</b>, and show me every step.', 'office'],
          ['prof', 'smile', 'Dijkstra, then. Every crossing gets a label: the best distance from Crane Yard found so far, in km, and the crossing you came from. <span class="mono">4(G)</span> means "4 km, arriving from G".', 'archive'],
          ['prof', 'neutral', 'Each round, make the <b>smallest temporary label permanent</b>. Then check its neighbours: label of the fixed crossing + road length = a candidate distance. If the candidate is shorter, update the label and mark it <b>!</b>. If it is not, keep the old label and mark the new way <b>|</b>.', 'archive'],
          ['prof', 'smile', 'I will do the first round with you, step by step. The second we do together. After that, you are on your own.', 'archive']
        ] },
        { type: 'mode', mode: 'dijkstra', cfg: { net: CG, start: 'C', target: 'F', note: 'The direct‑looking Crane Yard → Docks → Fernwood Clinic (C → D → F) is 6 + 1 = 7 km: fewer roads, but one km longer.' } },
        { type: 'talk', bg: 'road', lines: [
          ['mila', 'neutral', 'Six kilometres, nice work, rookie. But C‑G‑A‑D‑F crawls through the old town: four short roads, all of them slow.'],
          ['mila', 'worried', 'On my tachograph those streets count 8 + 8 + 8 + 5 = <b>29 minutes</b> of driving. I had only <b>12 minutes</b> left before my mandatory 45‑minute break. The shortest route in km is not always a route I can drive in one go.'],
          ['greta', 'neutral', 'Noted, Mila. We will need a method that respects your clock. One fire at a time.', 'office'],
          ['vane', 'smug', 'So Kranich hired a <i>human</i>. How quaint. AURA was supposed to sink them quietly.', 'tower'],
          ['vane', 'smug', 'No matter. Every constraint has a price, and I am the one who sets it.', 'tower']
        ] }
      ]
    },
    1: {
      title: 'Five Spaces, Nine Tons', pin: [0.42, 0.1], reward: 700, cards: ['lpmodel', 'region', 'shadow'], unlocksGams: 'G1 The Empty Truck · G2 Generalise It',
      blurb: 'AURA booked 7 pallets on a truck with 5 spaces. Rebuild the Kiel → Hamburg load plan.',
      teaches: 'LP model · graphical method · shadow prices',
      debrief: 'Model first, then geometry: the optimum sits on a corner, (3, 2) = 3 light pallets + 2 heavy pallets, using all 5 spaces and all 9 t, for F = <b>€120</b>. The shadow prices say what each limit is worth: <b>€15 per extra pallet space</b> and <b>€5 per extra tonne</b>. That is how you saw through Vane\'s offers. His crane "maintenance" (x₂ ≤ 1, at most one heavy pallet) moved the optimum to (4, 1) = €110 and cost you exactly <b>€10</b>.',
      steps: [
        { type: 'talk', bg: 'office', lines: [
          ['greta', 'angry', 'AURA booked <b>seven</b> pallets on tonight\'s Kiel → Hamburg truck. The truck has <b>5 pallet spaces</b> and a <b>9‑tonne</b> limit.'],
          ['aura', 'neutral', 'SEVEN PALLETS = MORE REVENUE THAN FIVE. LOGIC IRREFUTABLE.', 'mainframe'],
          ['greta', 'neutral', 'The freight exchange has two offers. <b>Offer 1</b>: light pallets, 1 t each, paying €20 per pallet. <b>Offer 2</b>: heavy pallets, 3 t each, paying €30 per pallet. Any quantity of either.'],
          ['prof', 'neutral', 'Before any arithmetic, answer three questions. What do we <b>decide</b>? What do we <b>want</b>? What <b>limits</b> us? That gives the variables, the objective and the constraints, in that order.', 'archive']
        ] },
        { type: 'mode', mode: 'modeldesk', cfg: 'pallets' },
        { type: 'talk', bg: 'archive', lines: [
          ['prof', 'smile', 'Two variables, so we can draw it: x₁ pallets across, x₂ pallets up. Each constraint is a half‑plane, and where they overlap is the <b>feasible region</b>: every load that fits the truck.'],
          ['prof', 'neutral', 'The revenue line joins all loads that earn the same number of euros. Push it outwards. The last point it touches is optimal, and it is always a <b>corner</b>.']
        ] },
        { type: 'mode', mode: 'lpgraph', cfg: { id: 'pallets', phase: 'base' } },
        { type: 'vane', tier: 'T2', title: 'HAMBURG HEAVY CRANE · "SCHEDULED MAINTENANCE"', eq: 'x₂ ≤ 1', text: 'Only one 3‑tonne pallet can be lifted at Hamburg tonight. Such a pity. — C.V.',
          note: 'Vane bribed the crane operator. Add his constraint, redraw the region and find the new optimum. How much did his sabotage cost?' },
        { type: 'mode', mode: 'lpgraph', cfg: { id: 'pallets', phase: 'sabotage' } },
        { type: 'talk', bg: 'tower', lines: [
          ['vane', 'angry', 'Ten euros? I paid that crane operator more than ten euros.'],
          ['prof', 'neutral', 'And now you see why: x₂ ≤ 1 cut off the corner (3, 2). The best corner left is (4, 1): 20·4 + 30·1 = €110 instead of €120.', 'archive'],
          ['greta', 'smile', 'Then you overpaid. We know exactly what each constraint is worth now.', 'office']
        ] }
      ]
    },
    3: {
      title: 'Half a Truck', pin: [0.24, 0.5], reward: 800, cards: ['relax', 'bnb'],
      blurb: 'AURA dispatched 2.5 trucks. Meanwhile a 37 k€ budget must go to the right survival projects.',
      teaches: 'Integer programs · LP relaxation · Branch & Bound',
      debrief: 'The LP relaxation promised 31.9 k€ (8 + 14 + 16·13/21) and was only a bound: it bought 13/21 of a project. Branch and bound turned that bound into a proof. Fund projects 2 and 3 (16 + 21 = 37 k€ invested) for an earning of <b>30 k€</b>, the best possible: every other branch ended with F ≤ 30 k€ (P10 29.2, P01 29.5, P00 29), while P0 at 30.4 still had to be opened (or cut by the rounding shortcut: whole k€ earnings, so at most 30). AURA\'s 2.5 trucks were the same disease: a relaxed answer taken as a plan.',
      steps: [
        { type: 'talk', bg: 'mainframe', lines: [
          ['aura', 'smile', 'DISPATCH COMPLETE: 2.5 TRUCKS TO DORTMUND. EFFICIENCY: MAXIMAL.'],
          ['mila', 'angry', 'Two and a half? Which half do I drive, the front or the back?', 'road'],
          ['greta', 'worried', 'That is the small problem. The big one: we have <b>37 k€</b> to invest before the quarter ends, and five projects that could save us. Each has a price w (in k€) and an earning u (in k€).', 'office'],
          ['greta', 'neutral', 'Each project is all or nothing. Either we invest in it or we do not.', 'office'],
          ['prof', 'neutral', 'Integer programs. First solve the <b>LP relaxation</b>: allow fractions and fill the budget by best ratio u/w (k€ earned per k€ invested). That gives a bound <b>F</b> in k€, never a plan.', 'archive'],
          ['prof', 'smile', 'Then <b>branch</b> on the fractional project: x = 1 on one side, x = 0 on the other. <b>Prune</b> any node whose F cannot beat your best whole plan so far.', 'archive']
        ] },
        { type: 'mode', mode: 'bnb', cfg: { V: 37, items: [[17, 11], [16, 14], [21, 16], [8, 8], [12, 7]], start: 22 } },
        { type: 'talk', bg: 'tower', lines: [
          ['vane', 'neutral', 'Projects two and three. Precisely the two I hoped Kranich would skip.'],
          ['vane', 'smug', 'Enjoy your little tree, dispatcher. Next time I will cut the budget while you are still climbing it.']
        ] }
      ]
    },
    4: {
      title: 'Bread Before Dawn', pin: [0.72, 0.36], reward: 900, cards: ['hitchcock', 'nwc', 'modi'], unlocksGams: 'G5 Berlin, Hamburg, Munich',
      blurb: 'First big contract: 3 bakeries, 3 cafés, costs in € per crate. AURA ships bread to nowhere.',
      teaches: 'Transport problem · dummy node · NWC · MODI',
      debrief: 'Balanced the market with a dummy café (50 crates nobody ordered, €0 per crate), built a legal NWC start (€460 per morning) including the degenerate 0‑cell, then let MODI find the hidden prices u, v: €460 → €440 → €430. All evaluation numbers f ≤ 0 (no empty cell saves money per crate moved), so <b>€430</b> is optimal.',
      steps: [
        { type: 'talk', bg: 'office', lines: [
          ['greta', 'smile', 'Our first real contract: <b>Brotzeit bakeries</b>. Three ovens (A1 to A3, supply in crates) and three cafés (N1 to N3, demand in crates), delivered every morning before dawn. Each route has a cost in € per crate.'],
          ['aura', 'smile', 'PLAN READY: ALL 180 CRATES DELIVERED. CUSTOMER SATISFACTION: 138 %.', 'mainframe'],
          ['greta', 'angry', 'The cafés ordered <b>130</b>. You sent 50 crates of bread to nobody.'],
          ['prof', 'neutral', 'Supply 180, demand 130. First <b>balance</b> it: a dummy café takes the 50 crates left over, at zero cost. Every transport problem starts with that check.', 'archive'],
          ['prof', 'neutral', 'Next, a first plan from the <b>north‑west corner rule</b>. It ignores costs, so it is a poor plan, but a legal one. After that, MODI tells us whether it can be improved.', 'archive']
        ] },
        { type: 'mode', mode: 'transport', cfg: { sup: [40, 90, 50], dem: [10, 50, 70], c: [[2, 3, 5], [4, 7, 3], [5, 6, 4]], rows: ['A1 Altona', 'A2 Barmbek', 'A3 Harburg'], cols: ['N1', 'N2', 'N3'] } },
        { type: 'talk', bg: 'tower', lines: [
          ['vane', 'neutral', 'A degenerate zero in the basis. I hoped that would trip you up.'],
          ['greta', 'smile', 'It is a legal zero, Vane, and it is the reason the potentials could be computed.', 'office']
        ] }
      ]
    }
  };
  // Not yet playable in the draft: shown as locked pins (story lives in GAME_DESIGN.md)
  var upcoming = [
    [2, 'The Price of Sabotage', [0.36, 0.26], 'Simplex tableau, ≥/= constraints, Big‑M, duality'],
    [5, 'Hidden Prices II', [0.82, 0.52], 'MODI on fresh instances'],
    [6, 'Ping‑Pong Gateway', [0.12, 0.3], 'Facility location (Spin Sports case)'],
    [7, 'Warehouses on Fire', [0.86, 0.72], 'UWLP → CWLP, capacities and single sourcing'],
    [8, 'Tariff War', [0.6, 0.6], 'Freight tariffs, SOS1/SOS2'],
    [9, 'Mila\'s Clock', [0.38, 0.78], 'Shortest path LP, SPPRC'],
    [10, 'Six Little Loops', [0.18, 0.82], 'TSP and subtours'],
    [11, 'The Grand Tour', [0.62, 0.86], 'CVRP finale']
  ];

  var cards = {
    graph: { title: 'Graphs & paths', body: 'A graph G = (V, E) has nodes and (directed or undirected) edges with weights c<sub>ij</sub>. A path is a sequence of adjacent nodes, and its length is the sum of its weights. In the C–G network the nodes are crossings (C = Crane Yard, F = Fernwood Clinic) and c = road length in km.', f: 'P = (v0, v1, …, vp),  len(P) = Σ c(v_i, v_i+1)\nC→G→A→D→F: 2 + 2 + 1 + 1 = 6 km', pit: 'An undirected edge can be used both ways. A one‑way arc (as in the harbour district) cannot.' },
    dijkstra: { title: 'Dijkstra\'s algorithm', body: 'Label = value(predecessor): 4(G) = best known distance 4 km, reached from G. One table row per iteration: make the smallest temporary label permanent (*), then scan its non‑permanent neighbours with the candidate L(i) + c<sub>ij</sub>. Mark "!" when the candidate is strictly shorter than L(j) (update) and "|" when a new path is no better (ignore). Finally trace the predecessors back from the target.', f: 'L(j) ← min( L(j), L(i) + c_ij )\nC→F: 6 km via G, A, D', pit: 'It only works for non‑negative weights. A permanent label never changes again.' },
    lpmodel: { title: 'LP model', body: 'Decision variables (what we choose: pallets per offer), a linear objective (what we score: revenue in €), linear constraints (limits, each in one unit: spaces, tonnes) and non‑negativity. The base form is max cᵀx s.t. Ax ≤ b, x ≥ 0.', f: 'max F = 20x₁ + 30x₂     (€)\n  x₁ +  x₂ ≤ 5   (spaces)\n  x₁ + 3x₂ ≤ 9   (tonnes)\n  x₁, x₂ ≥ 0     (pallets)', pit: 'Without x ≥ 0 the model may "deliver" negative pallets.' },
    region: { title: 'Feasible region & graphical method', body: 'Each constraint is a half‑plane, and L(P) is their intersection: closed and convex. Every point in it is a load that fits. The iso‑revenue line joins loads with the same revenue in €; shift it in the improving direction. The last contact point is optimal, and one optimal solution is always a corner (extreme point).', f: 'corners of L(P) = basis solutions\npallets: (0,0) €0 · (5,0) €100\n         (3,2) €120 · (0,3) €90', pit: 'There are three possible outcomes: infeasible (empty L(P)), unbounded, or optimal.' },
    shadow: { title: 'Shadow prices (duals)', body: 'The dual value π<sub>i</sub> of a constraint is how much the optimum improves per extra unit of b<sub>i</sub>, measured in the objective\'s unit per the constraint\'s unit. It is 0 if the constraint is not a bottleneck. In GAMS it is the marginal <span class="mono">capa.M</span>. Pay for an extra unit only if it costs less than π.', f: 'pallets: π_space = 15 (€ per space)\n         π_ton   =  5 (€ per tonne)\nstrong duality: cᵀx* = bᵀy*\n  5·15 + 9·5 = 120', pit: 'It is only valid while the same corner stays optimal (in a range of b).' },
    relax: { title: 'ILP & LP relaxation', body: 'Drop the integrality to get the LP relaxation. For a max‑problem z(ILP) ≤ z(LP); for a min‑problem z(ILP) ≥ z(LP). Rounding the relaxed solution is neither optimal nor guaranteed feasible.', f: 'knapsack LP: x4 = x2 = 1, x3 = 13/21\n→ F = 22 + 16·13/21 ≈ 31.9 k€ (a bound, not a plan)', pit: '"This solution does not help!" A fraction of a project is no plan.' },
    bnb: { title: 'Branch & Bound', body: 'Branch: split on a fractional variable (x=1 / x=0). Bound: F = N + S, the fixed part plus the relaxed potential. Prune when F ≤ the incumbent G<sup>max</sup> (max‑problem) or the node is infeasible. If every earning is a whole number, ⌊F⌋ ≤ G<sup>max</sup> is already enough (P0: 30.41 → at most 30). An integral relaxation becomes the new incumbent. Selection: FIFO, LIFO or best‑first.', f: 'G_max = 22 → 30 k€ (projects 2+3)', pit: 'Prune by bound only against an integer solution you actually have.' },
    hitchcock: { title: 'Hitchcock transport problem', body: 'Supplies a<sub>i</sub>, demands d<sub>j</sub>, unit costs c<sub>ij</sub>. Minimise Σ c<sub>ij</sub> x<sub>ij</sub> such that rows ship their supply and columns get their demand. If Σa ≠ Σd, add a dummy node with cost 0.', f: 'min ΣΣ c_ij x_ij\nΣ_j x_ij = a_i,  Σ_i x_ij = d_j', pit: 'Greedy start (cheapest cell first) must leave the 0‑cost dummy cells until last; otherwise it "ships" the cheapest crates to nobody. Bakeries: NWC 460 €, Greedy 440 €, optimum 430 €.' },
    nwc: { title: 'North‑West‑Corner rule', body: 'Fill the top‑left free cell with the maximal amount, then move down if the row is exhausted or right if the column is filled. If both happen at once, move one way and place a 0: the degenerate basic cell.', f: 'basic cells = m + n − 1', pit: 'Forgetting the 0 cell makes the potentials impossible to compute.' },
    modi: { title: 'MODI (potentials)', body: 'For basic cells set c<sub>ij</sub> = u<sub>i</sub> + v<sub>j</sub>, with v₁ = 0. Evaluate the empty cells with f<sub>ij</sub> = u<sub>i</sub> + v<sub>j</sub> − c<sub>ij</sub>. If all f ≤ 0 the plan is optimal. Otherwise enter the cell with the largest f, follow the zig‑zag path with alternating +Δ/−Δ, where Δ = min over the −Δ cells.', f: 'f > 0 : saves €f per crate moved\nPractice: €460 → €440 → €430', pit: 'Some texts say "negative" in one place and "≤ 0" in another; f = 0 means an alternative optimum.' },
    gams: { title: 'GAMS skeleton', body: 'Sets → Parameters/Tables → Variables (the objective variable is always free) → Equations (declare, then define with ..) → Model → Solve … using lp/mip → Display .L / .M', f: 'solve m maximizing F using lp;\ndisplay F.l, x.l, capa.m;', pit: 'Use =E= =L= =G= instead of = <= >=, and finish every statement with ;' }
  };
  return { episodes: episodes, upcoming: upcoming, cards: cards, CG: CG, ui: ui };
})();
