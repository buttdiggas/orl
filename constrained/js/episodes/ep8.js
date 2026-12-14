/* Episode 8 "Tariff War": integer truck counts, vehicle classes as S1 sets, degressive tariffs with S1 + big-M,
   general tariffs with S2 interpolation. Load after content.js and modes/tariff.js. Numbers verified by tests/ep8.test.js.
   Data reading for the S-curve network (chosen to resolve an ambiguous source, kept self-consistent):
   - freight on relation i→j is F_ij = c_ij · g(x_ij), g(x) = (x − 30)³/1800 + x/4 + 15 ("tariff points"), c_ij in € per point;
   - g is replaced by its piecewise-linear interpolation on S = 0, 10, 20, 40, 50, 60 t (an S2 set per relation);
   - demand is (10, 10, 10, 15, 10) t = 55 t, capacities (25, 30, 30) t, fixed opening costs (100, 120, 180) €; objective = fixed + freight.
   Under this reading the MILP optimum is €625.69 (depots C and Z); dropping the S2 rule gives €443.61. */
(function () {
  function g(x) { return Math.pow(x - 30, 3) / 1800 + x / 4 + 15; }
  var S = [0, 10, 20, 40, 50, 60], C4 = function (x) { return 4 * g(x); };
  var SCURVE = { xs: S, ys: S.map(C4), ymax: 200, smooth: C4, rel: 'Zollhafen → branch B4 (c = €4 per point)', title: 'Vane\'s S‑tariff on Zollhafen → B4: F = 4 · g(Q) in €' };
  var NET = {
    depots: ['C Copper Quay', 'L Lindenhof', 'Z Zollhafen'], branches: ['B1', 'B2', 'B3', 'B4', 'B5'],
    c: [[5, 20, 3, 6, 7], [4, 12, 9, 6, 9], [8, 5, 7, 4, 12]], // € per tariff point
    f: [100, 120, 180], o: [25, 30, 30], d: [10, 10, 10, 15, 10], S: S, g: g,
    plan: [[5, 0, 10, 0, 10], [0, 0, 0, 0, 0], [5, 10, 0, 15, 0]], // tonnes, optimal S2 plan
    withS2: 625.69, withoutS2: 443.61
  };
  G.tariffNet = NET;

  Content.episodes[8] = {
    title: 'Tariff War', pin: [0.6, 0.6], reward: 1000, cards: ['trucks', 'sos1', 'degressive', 'sos2'], debriefBg: 'office',
    blurb: 'NULLPUNKT has bought the freight exchange. The new tariff sheets are long, strange, and change shape overnight.',
    teaches: 'Integer trucks N_ij · S1 vehicle classes · degressive tariffs (S1 + big‑M) · S2 interpolation',
    debrief: 'Per‑truck freight made N an integer: 23 t on 10‑t trucks is N = 3, €540. Vehicle classes became an S1 set, exactly one y<sub>k</sub> = 1, and the cheapest class that is big enough wins (3.5 t → class II, €95). ' +
      'The degressive tariff fell to S1 + big‑M: every piece ZF<sub>k</sub> as its own line, big‑M switching off the unchosen ones, and the minimiser picking the cheapest legal line, which on a downward‑bending curve is the true one. ' +
      'Vane\'s S‑curve broke that: at 42 t the next line sits under the curve, and the model charged €86 instead of €107.33. S2 fixed it. 13 t on the Professor\'s board = 2/5·28 + 3/5·37 = <b>€33.4</b>; 15 t on Zollhafen → B4 = €65. AURA\'s mix of non‑neighbours cut under the bend (€38.33). ' +
      'Over the whole network the S2 model costs <b>€625.69</b> per day (Copper Quay and Zollhafen open); AURA\'s chord model promised €443.61.',
    steps: [
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'worried', 'The freight exchange changed hands overnight. New owner: NULLPUNKT Holding. New tariff sheets on every desk by seven.'],
        ['vane', 'smug', 'Modern prices for a modern age. From today, freight is charged <b>per truck</b>. Fill it or not, the truck is yours.', 'tower'],
        ['aura', 'smile', 'BOOKING COMPLETE. 23 TONNES TO BRANCH B2: 2.3 TRUCKS. COST MINIMAL. CONFIDENCE 108 %.', 'mainframe'],
        ['mila', 'angry', 'Point three of a truck. Which third do I drive, the cab?', 'road'],
        ['prof', 'neutral', 'The number of trucks N<sub>ij</sub> on relation i → j is an <b>integer</b> variable. N<sub>ij</sub>·K ≥ x<sub>ij</sub>: enough capacity for the tonnes. Each truck costs P<sub>ij</sub>, so the freight is P<sub>ij</sub>·N<sub>ij</sub>.', 'archive'],
        ['prof', 'neutral', 'And Vane\'s second sheet prices vehicle <b>classes</b>: small van to heavy truck. One binary per class, and exactly one may be 1. That family of binaries is a <b>Special Ordered Set of type 1</b>, S1.', 'archive']
      ] },
      { type: 'mode', mode: 'tariff', cfg: {
        kind: 'sos1', title: 'Trucks and vehicle classes', K: 10, P: 180, xmaxT: 50, xmaxC: 25,
        classes: [{ n: 'I', R: 1.5, P: 60 }, { n: 'II', R: 3.5, P: 95 }, { n: 'III', R: 10, P: 160 }, { n: 'IV', R: 25, P: 290 }],
        tasks: [
          { t: 'truck', Q: 23, role: 'I DO', rel: 'Copper Quay → B2' },
          { t: 'truck', Q: 30, role: 'WE DO', rel: 'Lindenhof → B1' },
          { t: 'cls', Q: 2.8, role: 'I DO', rel: 'Copper Quay → B3' },
          { t: 'cls', Q: 3.5, role: 'WE DO', rel: 'Zollhafen → B5' },
          { t: 'cls', Q: 12, role: 'YOU DO', rel: 'Lindenhof → B4' }
        ],
        recap: { title: 'Recap: trucks and S1 classes',
          computed: '23 t on 10‑t trucks: N = ⌈2.3⌉ = 3, F = 3 · €180 = <b>€540</b>; 30 t: N = 3, €540. Classes: 2.8 t → II (€95), 3.5 t → II (€95), 12 t → IV (€290).',
          why: 'N·K ≥ Q with integer N forces whole trucks; Σ y<sub>k</sub> = 1 with Q ≤ Σ R<sub>k</sub>y<sub>k</sub> lets the minimiser pick the cheapest class that can carry the load.',
          drill: 'Extend a transport model by vehicle‑based freight: add integer N<sub>ij</sub>, the capacity row N<sub>ij</sub>·K ≥ x<sub>ij</sub>, and objective Σ P<sub>ij</sub>N<sub>ij</sub>; or model classes with an S1 set of binaries.',
          pit: 'Declaring N continuous (AURA\'s 2.3 trucks), or writing N·K > Q so a full truck counts as too small.' },
        finBtn: 'Back to the exchange ▸' } },
      { type: 'vane', tier: 'T2', title: 'FREIGHT EXCHANGE · "VOLUME DISCOUNT"', eq: 'F(Q) = min{ 40·Q,  200 + 20·Q,  400 + 10·Q }',
        text: 'The more you ship, the less each tonne costs. Generous, is it not? Naturally, a straight line it is not. Good luck with your linear models. — C.V.',
        note: 'A degressive tariff: the price per tonne falls with volume. Not linear. Can a MILP still charge it correctly?' },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'smile', 'Cut the curve where it bends. Between two bends it is a straight piece, ZF<sub>k</sub>(Q). Three pieces, three binaries y<sub>k</sub>, again an S1 set.'],
        ['prof', 'neutral', 'For every piece one row: b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)·M. With y<sub>k</sub> = 0 the big number M makes the row harmless. And Q ≤ Σ R<sub>k</sub>·y<sub>k</sub>: the chosen interval must reach Q.'],
        ['greta', 'neutral', 'And the minimiser picks the right piece by itself?', 'office'],
        ['prof', 'neutral', 'On a curve that bends downwards, yes: the true piece is the lowest line on its own interval. Watch.']
      ] },
      { type: 'mode', mode: 'tariff', cfg: {
        kind: 'degressive', title: 'Degressive tariff: S1 + big‑M', chartTitle: 'Volume‑discount tariff: F(Q) in € with substitute lines ZF<sub>k</sub>',
        xs: [0, 10, 20, 40], ys: [0, 400, 600, 800], ymax: 900, M: 2000,
        tasks: [{ Q: 15, role: 'I DO', rel: 'Copper Quay → B5' }, { Q: 8, role: 'WE DO', rel: 'Lindenhof → B3' }, { Q: 30, role: 'YOU DO', rel: 'Zollhafen → B2' }],
        recap: { title: 'Recap: degressive tariff with S1 + big‑M',
          computed: 'Q = 15 t → y<sub>2</sub> = 1, b = 200 + 20·15 = <b>€500</b>; Q = 8 t → y<sub>1</sub> = 1, €320; Q = 30 t → y<sub>3</sub> = 1, €700. Each equals the tariff curve.',
          why: 'On a downward‑bending (degressive) curve each piece is the lowest of all lines on its own interval; Q ≤ Σ R<sub>k</sub>y<sub>k</sub> removes the intervals left of Q, and the minimiser automatically picks the true piece.',
          drill: 'Linearise a degressive tariff with interval binaries: write ZF<sub>k</sub>, the conditional rows b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)M, Σ y<sub>k</sub> = 1, Q ≤ Σ R<sub>k</sub>y<sub>k</sub>, objective b.',
          pit: 'M too small: a switched‑off row (y<sub>k</sub> = 0) still bites and pushes b above the tariff. M must exceed every ZF<sub>k</sub>(Q) on the whole range (here 40·40 = €1600 &lt; M = €2000).' },
        finBtn: 'Back to the exchange ▸' } },
      { type: 'talk', bg: 'tower', lines: [
        ['vane', 'angry', 'Five hundred. Exactly what my own clerks computed. How irritating.'],
        ['vane', 'smug', 'Then let us have a curve with more… character. Cheap in the middle, ruinous at the ends.']
      ] },
      { type: 'vane', tier: 'T3', title: 'FREIGHT EXCHANGE · "NEW INDEX, EFFECTIVE IMMEDIATELY"', eq: 'F<sub>ij</sub>(x) = c<sub>ij</sub> · [ (x − 30)³/1800 + x/4 + 15 ]',
        text: 'A tariff index in points, times your relation\'s rate in € per point. It falls in price per tonne, then climbs again. Your little lines will love it. — C.V.',
        note: 'The curve changes shape: first bending down, then up (an S‑curve). Try the S1 trick on it at 42 t.' },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'worried', 'Breakpoints at 0, 10, 20, 40, 50 and 60 tonnes. Relation Zollhafen → B4 pays €4 per point. Same S1 recipe as before. Let us see whether it still behaves.'],
        ['aura', 'neutral', 'S1 MODEL LOADED. I WILL FIND THE CHEAPEST LINE. I ALWAYS FIND THE CHEAPEST LINE.', 'mainframe']
      ] },
      { type: 'mode', mode: 'tariff', cfg: {
        kind: 'degressive', trap: true, title: 'The S‑curve versus the S1 trick', chartTitle: 'Vane\'s S‑tariff on Zollhafen → B4 with substitute lines',
        xs: SCURVE.xs, ys: SCURVE.ys, ymax: 200, M: 2000, smooth: C4,
        tasks: [{ Q: 42, role: 'WE DO', rel: 'Zollhafen → B4' }],
        recap: { title: 'Recap: where S1 + big‑M breaks',
          computed: 'At Q = 42 t the legal lines are ZF<sub>4</sub>(42) = <b>€107.33</b> (the true piece) and ZF<sub>5</sub>(42) = <b>€86</b>. The minimiser takes €86: €21.33 below the tariff.',
          why: 'The trick relies on the true piece being the lowest legal line. Where the curve bends upwards, the next piece, extended backwards, runs below it.',
          drill: 'Explain why the substitute‑line model is exact only for degressive tariffs, and show a counter‑example point on a non‑degressive curve.',
          pit: 'Trusting a correct‑looking MILP on the wrong curve shape. (Adding a left‑border row L<sub>k</sub>y<sub>k</sub> ≤ Q would rescue it; the standard tool is S2.)' },
        finBtn: 'Call the Professor ▸' } },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'neutral', 'Stop fighting the lines. Use the points. Any load between two neighbouring breakpoints is a <b>mix</b> of them: Q = λ<sub>k</sub>S<sub>k</sub> + λ<sub>k+1</sub>S<sub>k+1</sub>, with λ<sub>k</sub> + λ<sub>k+1</sub> = 1. The freight is the same mix of their freights.'],
        ['prof', 'neutral', 'All λ ≥ 0, adding up to 1, at most two non‑zero, and those two neighbours: a <b>Special Ordered Set of type 2</b>. My chalkboard first: the old regulated tariff, breakpoints every 5 t.'],
        ['aura', 'worried', 'NEIGHBOURS. WHY MUST THEY BE NEIGHBOURS. MY SOLUTION WITHOUT THAT RULE IS MUCH CHEAPER.', 'mainframe'],
        ['greta', 'neutral', 'Cheaper on paper. Let\'s see what it is on the invoice.', 'office']
      ] },
      { type: 'mode', mode: 'tariff', cfg: {
        kind: 'sos2', title: 'General tariff: S2 interpolation', tag: 'Freight exchange · S2 tariff sheet',
        lect: { xs: [0, 5, 10, 15, 20], ys: [10, 19, 28, 37, 46], ymax: 50, rel: 'The Professor\'s chalkboard', title: 'Chalkboard tariff: freight in € against tonnes' },
        curve: SCURVE,
        tasks: [
          { lect: true, Q: 13, role: 'I DO' },
          { Q: 15, role: 'WE DO', say: 'That is exactly the 15 t Zollhafen ships to B4 in the network plan: 4 € per point × 16.25 points.' },
          { cheat: true, Q: 15, a: 0, b: 3 },
          { Q: 42, role: 'YOU DO', say: 'The S1 model said €86. S2 lands on the tariff line: Vane\'s invoice, to the cent.' }
        ],
        net: { html: '<b>Whole network (3 depots, 5 branches, one S2 set per relation)</b><br>S2 model: open Copper Quay and Zollhafen. C → B1 5 t, B3 10 t, B5 10 t; Z → B1 5 t, B2 10 t, B4 15 t.<br>Fixed €280 + freight €345.69 = <b>€625.69</b> per day.<br>AURA without the S2 rule: <b>€443.61</b>. A budget no invoice will ever match.' },
        recap: { title: 'Recap: S2 interpolation',
          computed: 'Q = 13 t on the chalkboard: λ<sub>3</sub> = 2/5, λ<sub>4</sub> = 3/5, F ≈ 2/5·28 + 3/5·37 = <b>€33.4</b>. On Vane\'s curve: 15 t → λ = ½, ½, €65; 42 t → λ<sub>4</sub> = 0.8, λ<sub>5</sub> = 0.2, €107.33. AURA\'s non‑neighbour mix at 15 t: €38.33.',
          why: 'Q = Σ λ<sub>k</sub>S<sub>k</sub> and F ≈ Σ λ<sub>k</sub>F(S<sub>k</sub>) with Σ λ<sub>k</sub> = 1 are linear; the S2 rule (two adjacent non‑zero λ) keeps the point on the tariff line between breakpoints, whatever the curve\'s shape.',
          drill: 'Given a tariff formula: compute its values at the breakpoints, write Q as a convex combination of two neighbours, and add one S2 set per relation to the transport model (λ variables, Σλ = 1, x = ΣλS, cost Σλ·c·F(S)).',
          pit: 'Dropping the adjacency rule: λ may then mix far‑apart breakpoints, the point falls on a chord below the curve, and the model under‑states the freight.' },
        finBtn: 'Send the plan to the exchange ▸' } },
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'smile', 'Six hundred twenty‑five euros sixty‑nine, and every cent of it on Vane\'s own curve. No surprises on the invoice.'],
        ['mila', 'smile', 'And whole trucks. I counted.', 'road'],
        ['aura', 'worried', 'MY 443.61 WAS… A CHORD. RECALIBRATING. NEIGHBOURS NOW MANDATORY.', 'mainframe'],
        ['vane', 'angry', 'You read the small print of my own tariff better than my clerks.', 'tower'],
        ['vane', 'smug', 'Enjoy your exchange, dispatcher. Your drivers still sleep, I hope. Every one of them has a clock.', 'tower']
      ] }
    ]
  };

  Content.cards.trucks = { title: 'Integer truck counts',
    body: 'Freight charged per vehicle: N<sub>ij</sub> ∈ ℤ<sub>≥0</sub> trucks on relation i → j, capacity K each, fee P<sub>ij</sub> per truck. The capacity row N<sub>ij</sub>·K ≥ x<sub>ij</sub> forces enough whole trucks; the objective pays Σ P<sub>ij</sub>N<sub>ij</sub>.',
    f: 'min Σ P_ij·N_ij\nN_ij·K ≥ x_ij,  N_ij ∈ {0,1,2,…}\n23 t, K = 10 t, P = €180 → N = 3, €540',
    pit: 'N continuous gives 2.3 trucks. Use ≥, not >: a truck filled to exactly K is legal.' };
  Content.cards.sos1 = { title: 'S1 sets (vehicle classes)',
    body: 'A Special Ordered Set of type 1: a family of variables of which exactly one (or at most one) is non‑zero. Vehicle classes: y<sub>k</sub> = 1 books class k, Σ y<sub>k</sub> = 1, Q ≤ Σ R<sub>k</sub>y<sub>k</sub>. The minimiser books the cheapest class that can carry Q.',
    f: 'Σ_k y_k = 1,  y_k ∈ {0,1}\nQ ≤ Σ_k R_k·y_k\nF = Σ_k P_k·y_k\n3.5 t → class II (R = 3.5 t), €95',
    pit: 'Two y<sub>k</sub> = 1 is two vehicles, not a choice. Without the capacity row the model books the smallest van for any load.' };
  Content.cards.degressive = { title: 'Degressive tariff: S1 + big‑M',
    body: 'Cut the tariff into intervals I<sub>k</sub> = [L<sub>k</sub>, R<sub>k</sub>]; on each it is a line ZF<sub>k</sub>(Q). Binaries y<sub>k</sub> form an S1 set; conditional rows b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)M bind only for the chosen interval. Works when the curve bends downwards (degressive): the true piece is then the lowest line on its interval.',
    f: 'min b\nb ≥ ZF_k(Q) − (1 − y_k)·M   ∀k\nΣ y_k = 1,  Q ≤ Σ R_k·y_k\nQ = 15 t → ZF₂ = 200 + 20·15 = €500',
    pit: 'On an S‑curve the next line can lie below the true one: at 42 t the model charged €86, the tariff says €107.33.' };
  Content.cards.sos2 = { title: 'S2 sets (general tariffs)',
    body: 'A Special Ordered Set of type 2: λ<sub>1</sub>, …, λ<sub>N</sub> ≥ 0, Σ λ<sub>k</sub> = 1, at most two non‑zero, and they are neighbours. Q = Σ λ<sub>k</sub>S<sub>k</sub>, F ≈ Σ λ<sub>k</sub>F(S<sub>k</sub>): piecewise‑linear interpolation of any tariff curve inside a MILP.',
    f: 'S = 0, 5, 10, 15, 20 t;  F(S) = 10, 19, 28, 37, 46 €\nQ = 13 = 2/5·10 + 3/5·15\nF ≈ 2/5·28 + 3/5·37 = €33.4',
    pit: 'Without adjacency the LP mixes far‑apart breakpoints and lands on a chord below the curve: Vane\'s S‑curve network costs €625.69, the chord model claims €443.61.' };
})();
