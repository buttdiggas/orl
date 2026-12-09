/* Episode 2 — The Price of Sabotage: simplex tableau, ≥ / = constraints with artificial
   variables, Big-M vs 2-phase (factory model), simplex multipliers = shadow prices (duality).
   Load after content.js and modes/simplex.js. All numbers are checked in tests/simplex.test.js. */
Content.episodes[2] = {
  title: 'The Price of Sabotage', pin: [0.36, 0.26], reward: 800, cards: ['simplex', 'nonstd', 'duality'],
  unlocksGams: 'G3 Read the Listing · G4 Debug Clinic', debriefBg: 'archive',
  blurb: 'Vane slipped two clauses into the factory contract. AURA cannot even start the tableau.',
  teaches: 'Simplex tableau · ≥/= constraints, Big‑M / 2‑phase · shadow prices',
  debrief: 'Two pivots took the pallets from (0; 0) to (3; 2), F = €120, and the F row handed you the multipliers π = (15, 5) for free. Vane\'s €16 pallet space was €1 too dear. ' +
    'His contract clauses x₁ + x₂ ≥ 10 and x₂ = 3x₁ made the slack start infeasible (s₄ = −10). An artificial k₁ carried the start, and Big‑M or phase 1 pushed it out again. ' +
    'The factory optimum moved from (5; 30), z = 300, to (8; 24), z = 288. The fine print cost exactly €12.',
  steps: [
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'angry', 'The factory contract came back from NULLPUNKT\'s lawyers. Two new clauses, typed in red. And a black card stapled to page nine.'],
      ['vane', 'smug', '"At least ten items per run. And three B for every A." Standard industry practice, my dear.', 'tower'],
      ['aura', 'worried', 'START SOLUTION: s₄ = −10. NEGATIVE SLACK. DOES NOT COMPUTE. CONFIDENCE: −10 %.', 'mainframe'],
      ['greta', 'neutral', 'AURA has never seen a ≥ before. Neither, it turns out, has its manual.'],
      ['prof', 'neutral', 'Then we open the machine. Before Vane\'s clauses, the engine underneath: the <b>simplex tableau</b>.', 'archive'],
      ['prof', 'smile', 'We practise on last week\'s pallets. You know the answer is (3, 2). Now watch the tableau find it <b>without a picture</b>.', 'archive']
    ] },
    { type: 'talk', bg: 'archive', lines: [
      ['prof', 'neutral', 'Each ≤ gets a slack: <span class="mono">x₁ + x₂ + s₁ = 5</span>, <span class="mono">x₁ + 3x₂ + s₂ = 9</span>. At x = 0 the slacks are the basis: s₁ = 5, s₂ = 9, F = 0.'],
      ['prof', 'neutral', 'The F row starts as −c: (−20, −30, 0, 0). A negative entry means "raising me still pays". Take the <b>most negative</b>.'],
      ['prof', 'smile', 'Then the ratio test θ = b ÷ column entry, <b>only for positive entries</b>. The smallest θ leaves. Then elimination. Then again, until nothing in the F row is negative.'],
      ['prof', 'neutral', 'Too fast? Then we walk through it once together, step by step: the tableau on one side, the picture on the other. Every number explained.']
    ] },
    { type: 'mode', mode: 'simplexExplain' },
    { type: 'mode', mode: 'simplex', cfg: {
      c: [20, 30], A: [[1, 1], [1, 3]], b: [5, 9], names: ['x₁', 'x₂'], rows: ['pallet spaces', 'tonnes'], unit: '€',
      title: 'Kiel → Hamburg, by tableau', tag: 'Field Ops · Simplex', teach: true,
      question: 'the truck Kiel → Hamburg has 5 free pallet spaces and 9 t of free load. Offer 1 pays €20 per pallet (1 t), offer 2 pays €30 per pallet (3 t). How many pallets of each maximise revenue F (€)?',
      story: { vars: ['light pallets, offer 1 (1 t, €20 each)', 'heavy pallets, offer 2 (3 t, €30 each)'], short: ['light pallets', 'heavy pallets'],
        slacks: ['unused pallet spaces', 'unused tonnes'] },
      recap: { answer: 'load <b>3 pallets of offer 1 and 2 of offer 2</b>: 5 spaces and 3·1 + 2·3 = 9 t, both full. Revenue F* = <b>€120</b>. π = (15, 5): one more pallet space would add €15, one more tonne €5.',
        drill: 'Typical task: state the simplex assumptions, add slacks, fill the 3 tableaux BV | x₁ x₂ | s₁ s₂ || b<sub>i</sub> | θ<sub>i</sub> with the F row, then give x*, F* and the simplex multipliers π. The same π come back in GAMS as the marginals.',
        pitfall: 'taking θ for a row with entry ≤ 0, or the <b>largest</b> θ. With θ = 5 (spaces) instead of 3 (tonnes), 5 heavy pallets would weigh 15 t on a 9 t truck.' },
      offer: { row: 0, price: 16, from: 'NULLPUNKT RENTAL OFFER · REVISED',
        text: '"Last week you liked my extra pallet space at €12. Demand is up. €16 tonight." — C.V.',
        after: 'π₁ = 15 is the most one more space can ever earn while this corner stays optimal.' } } },
    { type: 'talk', bg: 'road', lines: [
      ['mila', 'smile', 'Sixteen euros for a space worth fifteen. He thinks we can\'t count.'],
      ['greta', 'smile', 'He thought AURA couldn\'t count. He was right about that.', 'office'],
      ['mila', 'neutral', 'So the bottom row of that ledger tells you what every limit is worth? Put my sleep in there one day.'],
      ['prof', 'neutral', 'One more drill, no story. AURA\'s practice sheet: three products, two resources. Fewer pivots than you think.', 'archive']
    ] },
    { type: 'mode', mode: 'simplex', cfg: {
      c: [1, 9, 1], A: [[1, 2, 3], [3, 2, 2]], b: [9, 15], names: ['x₁', 'x₂', 'x₃'], rows: ['resource 1', 'resource 2'],
      title: 'AURA\'s practice sheet', tag: 'Field Ops · Simplex',
      question: 'which amounts x₁, x₂, x₃ of three products give the largest F = x₁ + 9x₂ + x₃ with resource 1 ≤ 9 and resource 2 ≤ 15 units? No story, just the drill.',
      story: { vars: ['amount of product 1', 'amount of product 2', 'amount of product 3'], short: ['units of product 1', 'units of product 2', 'units of product 3'],
        slacks: ['unused units of resource 1', 'unused units of resource 2'] },
      recap: { answer: 'x = (0; 4.5; 0) and F* = 40.5 after <b>one pivot</b>. Resource 1 is used up (π₁ = 4.5); 6 units of resource 2 stay idle (s₂ = 6, π₂ = 0). The optimum is fractional: an LP may well say 4.5 products.',
        drill: 'Typical task: transform to equations, give the slack start solution, fill 2 tableaux and state the optimum. Expect a "no story" tableau where you must see that one pivot is enough.',
        pitfall: 'pivoting on after all z<sub>j</sub> ≥ 0, or reading x₂ from the old b column instead of the final one.' },
      offer: { row: 1, price: 1, from: 'NULLPUNKT SURPLUS SALE',
        text: '"Resource 2, one unit, one euro. Practically charity." — C.V.',
        after: 'π₂ = 0: six units of resource 2 already sit idle (s₂ = 6). Vane is selling sand in the desert.' } } },
    { type: 'vane', tier: 'T2', title: 'CONTRACT ADDENDUM · FACTORY PRODUCTION', eq: 'x₁ + x₂ ≥ 10 · x₂ = 3x₁',
      text: 'Clause 4: a minimum lot of ten. Clause 5: three B for every A. Read the fine print, dispatcher. — C.V.',
      note: 'The factory plan was max 12x₁ + 8x₂ under three machine stages, optimum (5; 30), z = 300. Vane\'s clauses are a ≥ and an =. The slack trick no longer gives a feasible start. Fix the model, then find what the clauses cost.' },
    { type: 'talk', bg: 'archive', lines: [
      ['prof', 'worried', 'A ≥ row flips to −x₁ − x₂ ≤ −10. Its slack at the origin is −10. Negative. The tableau refuses to start there.'],
      ['prof', 'neutral', 'So we hire scaffolding: an <b>artificial variable</b> k. It holds the start value and must be driven out before the plan is real.'],
      ['prof', 'smile', 'Two ways to evict it. <b>Big‑M</b>: fine it −M in the objective. <b>2‑phase</b>: first minimise the k\'s to zero, then optimise properly.'],
      ['greta', 'neutral', 'Scaffolding that has to leave before the client walks in. Mila would call it a rental truck.', 'office']
    ] },
    { type: 'mode', mode: 'nonstandard', cfg: {} },
    { type: 'talk', bg: 'tower', lines: [
      ['vane', 'angry', 'Twelve euros. I had two lawyers draft those clauses. They bill by the hour.'],
      ['aura', 'smile', 'ARTIFICIAL VARIABLE k₁ HAS LEFT THE BASIS. I FEEL… LIGHTER. CONFIDENCE 100 %. EXACTLY.', 'mainframe'],
      ['greta', 'smile', 'Every constraint has a price, Vane. Now we can read the price tag.', 'office'],
      ['vane', 'smug', 'Then read this one, dispatcher: next time the numbers will not be so round.']
    ] }
  ]
};

(function (cards) {
  var add = {
    simplex: { title: 'Primal simplex tableau',
      body: 'Slacks turn Ax ≤ b into equations, and at x = 0 they form the start basis. Tableau columns: BV | x | s || b<sub>i</sub> | θ<sub>i</sub>, F row = −c. Loop: (1) all z<sub>j</sub> ≥ 0 → optimal. (2) Pivot column = most negative z<sub>j</sub>. (3) θ<sub>i</sub> = b<sub>i</sub> / a<sub>il</sub> only for a<sub>il</sub> &gt; 0; the minimum θ leaves. (4) Gaussian elimination: divide the pivot row by the pivot element, clear the column elsewhere (F row included).',
      f: 'Pallets:\nT0 F row (−20, −30, 0, 0 | 0)   x₂ in, s₂ out (θ 5, 3)\nT1 F row (−10, 0, 0, 10 | 90)  x₁ in, s₁ out (θ 3, 9)\nT2 F row (0, 0, 15, 5 | 120)  optimal: x = (3, 2)',
      pit: 'Skip rows with a ≤ 0 in the ratio test: they never limit the entering variable. No positive entry at all → unbounded.' },
    nonstd: { title: '≥ / = constraints: Big‑M & 2‑phase',
      body: '≥ rows (×(−1) gives a negative b) and = rows break the slack start. ≤ with b ≥ 0: + s. ≥: − s + k (surplus plus artificial). =: + k, or split into two ≤ rows (with b = 0 plain slacks start at 0). <b>Big‑M</b> adds −M·k to the objective; <b>2‑phase</b> first minimises Σk (Z<sub>sub</sub> = 0 → feasible start), then runs the real objective. Both clean the z<sub>j</sub> row in the k‑columns first.',
      f: 'Factory: max 12x₁ + 8x₂, three machine rows,\n  plus x₁ + x₂ ≥ 10 and x₂ = 3x₁\nstart s₄ = −10 → k₁ = 10\nx₁ + x₂ − s₄ + k₁ = 10\nBig‑M row: −12−M, −8−M, …, s₄: M | −10M\noptimum (8; 24), z = 288  (was 300)',
      pit: 'An artificial variable left positive at the end means the original model is infeasible, not that k is part of the plan.' },
    duality: { title: 'Duality & simplex multipliers',
      body: 'Primal max cᵀx, Ax ≤ b, x ≥ 0 ↔ dual min bᵀy, Aᵀy ≥ c, y ≥ 0. Max ↔ min, c ↔ b, A → Aᵀ; a ≤ row gives y ≥ 0, an = row gives a free y. The final tableau\'s F row under s<sub>i</sub> holds π<sub>i</sub> = y<sub>i</sub>: the <b>shadow price</b> of resource i. Strong duality: cᵀx* = bᵀy*.',
      f: 'pallets: π = (15, 5)\n5·15 + 9·5 = 120 = F*\nPractice: π = (4.5, 0), s₂ = 6 idle',
      pit: 'π = 0 means "not a bottleneck". A shadow price holds only while the same basis stays optimal.' }
  };
  for (var k in add) cards[k] = add[k];
})(Content.cards);
