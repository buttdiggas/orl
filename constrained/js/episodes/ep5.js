/* Episode 5 "Hidden Prices II": MODI on a fresh 3×4 instance from a given column-minimum start (1110 → 1070 → 1020 €),
   then Vane's data change with a degenerate start plan (5 positive cells, the 0 basic cell is missing) → 980 €.
   Reuses G.modes.transport via cfg.start / cfg.scaffold. Load after content.js and modes/transport.js.
   Numbers are checked in tests/ep5.test.js. Story units: crates of bread, € per crate, per morning. */
(function () {
  var C = [[8, 6, 10, 9], [9, 12, 13, 7], [14, 9, 16, 5]];
  var ROWS = ['B1 Bergedorf', 'B2 Eppendorf', 'B3 Wandsbek'], COLS = ['C1', 'C2', 'C3', 'C4'];
  // Column-minimum start: each café column in turn takes its cheapest bakery that still has crates.
  var START = [[35, 0, 0, 0], [10, 0, 30, 10], [0, 20, 0, 20]];
  // Vane's change: B2 bakes 40 (was 50), C4 orders 20 (was 30). His plan is the column-minimum start of the new data:
  // x23 = 30 empties B2 and fills C3 at once, so only 5 cells are positive; the 6th basic cell (a 0) is missing.
  // Any empty cell except B1→C3 (which closes a loop) completes the basis; every choice ends at 980 €.
  var VANE = [[35, 0, 0, 0], [10, 0, 30, 0], [0, 20, 0, 20]];
  var HOWTO = '<li><b>Rows B1–B3</b> = Brotzeit\'s winter bakeries (Bergedorf, Eppendorf, Wandsbek). <b>a</b> = crates that bakery can bake per morning (supply).</li>' +
    '<li><b>Columns C1–C4</b> = cafés. <b>d</b> = crates that café ordered (demand). Σa = Σd here, so no dummy café is needed.</li>' +
    '<li><b>Cell</b> = route bakery → café. Small grey number top‑right = cost in € per crate. Big number = crates shipped on that route.</li>' +
    '<li><b>Yellow cell</b> = route in the plan (a <i>basic</i> cell). It may hold 0 crates and still count.</li>' +
    '<li><b>u<sub>i</sub>, v<sub>j</sub></b> (row and column headers) = hidden prices, with v<sub>1</sub> = 0. <b>f</b> (bottom‑left of an empty cell, green if positive) = € saved per crate moved onto that route.</li>' +
    '<li>Total cost = Σ (€ per crate × crates) over the yellow cells, in € per morning.</li>';
  function brief(q, steps) {
    return '<p><b class="k">The question:</b> ' + q + '</p><p><b class="k">The idea:</b> the used routes fix a hidden price for every bakery (u) and café (v). An empty route whose real cost is below u + v saves money: shift crates onto it around a loop, and repeat until no empty route saves anything.</p>' +
      '<p><b class="k">What you\'ll do:</b></p><ol>' + steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol>';
  }
  var COLMIN = '<details><summary>Where the start plan came from: the column‑minimum rule</summary><p>Go café by café. In each column, fill the cheapest bakery that still has crates, then the next cheapest, until the order is met.</p>' +
    '<p class="mono" style="font-size:14px">C1: B1 (8 €) 35, B2 (9 €) 10 · C2: B1 is empty, B3 (9 €) 20 · C3: B2 (13 €) 30 · C4: B3 (5 €) 20, B2 (7 €) 10<br>' +
    '35×8 + 10×9 + 20×9 + 30×13 + 20×5 + 10×7 = 280 + 90 + 180 + 390 + 100 + 70 = <b>1110 €</b></p>' +
    '<p>Cheaper than a blind corner rule, yet still 90 € per morning above the optimum: looking at one column at a time misses what a route does to the others.</p></details>';

  Content.cards.colmin = { title: 'Column‑minimum start',
    body: 'A start plan that looks at prices one café at a time: in each column fill the cheapest bakery that still has supply, then the next cheapest. Better than the north‑west corner, rarely optimal. MODI judges it like any other plan with m + n − 1 basic cells.',
    f: 'winter bakeries: 1110 € → 1070 → 1020 €\nentering: B1→C2 (f = 4, Δ = 10), B1→C3 (f = 2, Δ = 25)',
    pit: 'A cheap first column can force an expensive last one: C4 ends up on B2 at 7 € because B3 ran short.' };
  Content.cards.degen = { title: 'The missing zero (degenerate basis)',
    body: 'If one shipment empties a bakery and fills a café at the same moment, the plan has fewer than m + n − 1 positive cells. Add a basic cell holding 0 crates in an empty cell that links the two groups of yellow cells. A 0 that closes a loop adds no information. Later a loop through the 0 gives Δ = 0: the basis changes, the cost does not.',
    f: 'basic cells = m + n − 1 = 3 + 4 − 1 = 6\nVane\'s plan: 5 positive cells + one 0\n1040 € → 980 €',
    pit: 'Without the 0 one group of hidden prices has no link to v₁ = 0, so MODI stalls on a plan that is not optimal.' };

  Content.episodes[5] = {
    title: 'Hidden Prices II', pin: [0.82, 0.52], reward: 900, cards: ['modi', 'colmin', 'degen'], debriefBg: 'archive',
    blurb: 'Brotzeit\'s winter line: three new bakeries, four cafés. AURA calls the first plan optimal. Vane sends a plan with a zero missing.',
    teaches: 'MODI from a given start · degenerate basis · re‑optimising after a data change',
    debrief: 'The column‑minimum start cost <b>1110 €</b> per morning. The hidden prices (v₁ = 0) gave f = 4 on B1→C2: Δ = 10 crates, 1110 − 4×10 = <b>1070 €</b>. Then f = 2 on B1→C3: Δ = 25 crates, 1070 − 2×25 = <b>1020 €</b>, and every f ≤ 0. ' +
      'Vane cut Eppendorf to 40 crates and café C4 to 20, and sent a plan with only 5 used routes (1040 €). Six are needed (3 + 4 − 1), so you added a basic cell holding 0 crates where it closed no loop, and MODI carried on to <b>980 €</b>, 60 € per morning below Vane\'s plan.',
    steps: [
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'smile', 'Brotzeit liked our bread plan. Now they want the <b>winter line</b>: three new bakeries, Bergedorf, Eppendorf and Wandsbek, and four cafés, C1 to C4.'],
        ['greta', 'neutral', 'The bakeries manage <b>35, 50 and 40</b> crates per morning. The cafés ordered <b>45, 20, 30 and 30</b>. That is 125 crates on both sides, so no dummy café this time. Costs are in € per crate, from 5 € up to 16 €.'],
        ['aura', 'smile', 'START PLAN BUILT WITH THE COLUMN‑MINIMUM RULE. EVERY CAFÉ GETS ITS CHEAPEST BAKERY FIRST. THEREFORE OPTIMAL. CONFIDENCE 104 %.', 'mainframe'],
        ['prof', 'worried', 'Cheapest first, column by column, and AURA calls it done. The tableau is lying to you. It only shows the routes we use.', 'archive'],
        ['prof', 'neutral', 'Ask every empty cell one question: <i>how many euros per crate would you save if we used you?</i> The hidden prices u and v let you ask it without moving a single crate.', 'archive'],
        ['prof', 'smile', 'You did this for Brotzeit\'s first three bakeries. So I will not work the first step for you this time. We do one together, then it is yours.', 'archive']
      ] },
      { type: 'mode', mode: 'transport', cfg: {
        sup: [35, 50, 40], dem: [45, 20, 30, 30], c: C, rows: ROWS, cols: COLS, start: START, scaffold: 'we',
        title: 'Winter line: bakeries → cafés',
        brief: brief('which bakery sends how many crates to which café each morning, so that every café gets its order and the bill in € is as small as possible? The start plan (yellow) is AURA\'s column‑minimum plan.',
          ['Price the start plan (€ per morning).', 'Hidden prices u, v with v₁ = 0: the first one together, then on your own.', 'Saving f = u + v − c of every empty route: one together.', 'Enter the largest f, close the loop, find Δ, price the new plan. Repeat until no f &gt; 0.']),
        howto: HOWTO,
        cost0: 'AURA\'s column‑minimum plan costs <b>% € per morning</b>. It looked at prices, but one column at a time. Now ask the empty cells.',
        recap: { ref: [1110, 1070, 1020], refTxt: ' (the reference run goes 1110 → 1070 → 1020 €)', extra: COLMIN, btn: 'Send the winter plan to Brotzeit ▸',
          drill: 'start from a given plan (here column minimum, 1110 €), u and v with v<sub>1</sub> = 0, every f = u + v − c, the loop, Δ, the leaving cell and the new cost, until all f ≤ 0.',
          pit: 'trusting a "cheapest first" start. The column‑minimum plan picked the cheapest bakery per café and still missed 90 € per morning. Only f tells you whether a plan is optimal.' }
      } },
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'smile', 'One thousand and twenty per morning. Ninety euros a day back from a plan AURA called optimal.'],
        ['aura', 'worried', 'COLUMN‑MINIMUM PLAN RECLASSIFIED: "A START". CONFIDENCE ADJUSTED TO 96 %.', 'mainframe'],
        ['vane', 'smug', 'Charming. Allow me to help with tomorrow\'s plan. I have already written it for you.', 'tower']
      ] },
      { type: 'vane', tier: 'T2', title: 'EPPENDORF · "OVEN SAFETY SEAL"', eq: 'Σ<sub>j</sub> x<sub>2j</sub> ≤ 40 · d<sub>4</sub> = 20',
        text: 'One Eppendorf oven failed my inspection, and café C4 now buys a third of its bread from a friend of mine. Your new plan is enclosed. Every crate accounted for. — C.V.',
        note: 'Eppendorf bakes 40 crates (was 50) and C4 orders 20 (was 30), so the 1020 € plan no longer fits. Vane\'s plan: B1→C1 35, B2→C1 10, B2→C3 30, B3→C2 20, B3→C4 20. Re‑optimise from it, with no worked steps. Count its used routes first.' },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'neutral', 'Every crate is accounted for, yes. Count the yellow cells anyway. Hidden prices need one equation per used route.'],
        ['greta', 'angry', 'And if one is missing, the prices cannot be computed, we stall, and we ship his plan as it is. That is the trick.', 'office'],
        ['prof', 'smile', 'So we write the zero he forgot. A route with 0 crates still counts, as long as it does not close a loop.']
      ] },
      { type: 'mode', mode: 'transport', cfg: {
        sup: [35, 40, 40], dem: [45, 20, 30, 20], c: C, rows: ROWS, cols: COLS, start: VANE, scaffold: 'you',
        title: 'Vane\'s plan: find the missing zero',
        brief: brief('the same bakeries and cafés after Vane\'s change (Eppendorf 40 crates, C4 20 crates). Is his plan optimal, and if not, what is?',
          ['Count how many basic cells MODI needs and add the missing 0.', 'Price Vane\'s plan (€ per morning).', 'Hidden prices, f for every empty route, loop and Δ: on your own. A loop through the 0 gives Δ = 0; that is allowed.', 'Repeat until no f &gt; 0.']),
        howto: HOWTO,
        cost0: 'Vane\'s plan costs <b>% € per morning</b>. The 0 adds nothing to the bill (0 crates × c). Now the hidden prices can be computed.',
        recap: { ref: [], refTxt: '', extra: '', btn: 'Send the corrected plan to Brotzeit ▸',
          drill: 'a start plan with fewer than m + n − 1 positive cells: count, add the 0 where it closes no loop, then MODI as usual. A Δ = 0 step is legal.',
          pit: 'putting the 0 where it closes a loop (here B1→C3, which B1→C1, B2→C1 and B2→C3 already link). Then the hidden prices of B3, C2 and C4 still have no link to v₁ = 0.' }
      } },
      { type: 'talk', bg: 'tower', lines: [
        ['vane', 'angry', 'Nine hundred and eighty. My plan was perfectly legal.'],
        ['greta', 'smile', 'Legal, and sixty euros a morning too expensive. You left out the one number that would have shown it.', 'office'],
        ['prof', 'smile', 'A zero in the right cell is still information. Remember that when the numbers get bigger.', 'archive'],
        ['vane', 'smug', 'Then let us make them bigger. Somewhere far from your bakeries.']
      ] }
    ]
  };
})();
