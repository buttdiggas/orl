/* Episode 7 "Warehouses on Fire": UWLP warm-up (540, a tie) → capacitated location (555), a fire at Zephyr Yard (570)
   and a demand jump at branch 4 (720, shadow price 2). Load after content.js and modes/cwlp.js.
   Numbers verified by game/tests/ep7.test.js. Data reading: branch 4 orders 15 t/day in the base case; the 25 t/day
   variant of the same instance is used as Vane's demand jump. */
(function () {
  Content.cards.cwlp = { title: 'Capacitated location (CWLP)',
    body: 'Depots i with running cost f<sub>i</sub> (€/day) and wall a<sub>i</sub> (t/day); branches j order d<sub>j</sub> t/day; c<sub>ij</sub> in € per tonne. x<sub>ij</sub> ≥ 0 is an amount, so a branch may be fed by several depots (multi‑sourcing). y<sub>i</sub> sits on the right of the wall: a closed depot has room 0.',
    f: 'min Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij\nΣ_i x_ij ≥ d_j            ∀ j\nΣ_j x_ij ≤ a_i·y_i        ∀ i\nx ≥ 0, y ∈ {0,1}\nKranich Express: open C, Z → 280 + 275 = 555',
    pit: 'Without walls {C} and {C, Z} tie at 540. With walls a single depot cannot cover 55 t/day at all.' };
  Content.cards.bigm = { title: 'Big‑M links',
    body: 'x<sub>ij</sub> ≤ M·y<sub>i</sub> lets line i→j carry tonnes only if depot i is open. Any M at least as large as the biggest legal flow is valid; the smallest, min(a<sub>i</sub>, d<sub>j</sub>), gives the tightest LP relaxation.',
    f: 'M = min(a_i, d_j):   LP relaxation 555 = optimum\nM = 1000:            LP relaxation 520\nno link (wall only): LP relaxation 520',
    pit: 'M too small cuts off legal plans; M huge is valid but lets the LP open a depot by a tiny fraction.' };
  Content.cards.capshadow = { title: 'Shadow prices of capacity',
    body: 'The shadow price of a wall = € per day saved by 1 more t/day of capacity there. Price it by moving one tonne from a dearer line onto the cheaper line through that wall. Walls with spare room price at 0; a full wall can price at 0 too.',
    f: '555 plan: C 8 − 5 = 3 €/t, Z 0\nafter fire + jump: Z 6 − 4 = 2 €/t\nrepair 10 t for 25 €/day saves 20: refuse',
    pit: 'Full ≠ valuable. And a shadow price is only valid for a limited range of the right‑hand side.' };

  Content.episodes[7] = {
    title: 'Warehouses on Fire', pin: [0.86, 0.72], reward: 950, cards: ['cwlp', 'bigm', 'capshadow'], debriefBg: 'office',
    blurb: 'Kranich Express needs depots for its five parcel branches. This time the warehouses have walls, and one of them catches fire.',
    teaches: 'UWLP → CWLP · capacities, multi‑sourcing, big‑M · capacity shadow prices · re‑solve',
    debrief: 'Without walls two plans tied at 540 €/day. With walls x<sub>ij</sub> became tonnes, each depot got the row Σ<sub>j</sub> x<sub>ij</sub> ≤ a<sub>i</sub>·y<sub>i</sub>, and the link x<sub>ij</sub> ≤ min(a<sub>i</sub>, d<sub>j</sub>)·y<sub>i</sub> made the LP relaxation exact. ' +
      'Cobblemoor + Zephyr Yard won at <b>555 €/day</b>, branch 1 split 50/50, and only Cobblemoor\'s wall was worth money (3 €/day per t). ' +
      'The fire cut Zephyr to 20 t/day: re‑solved, Zephyr closed and Lanternfield opened, <b>570 €/day</b>. Then branch 4 jumped to 25 t/day: all three depots, <b>720 €/day</b>. Zephyr\'s wall priced at 2 €/day per t, so Vane\'s 25 € repair for 10 t was 5 € too dear.',
    steps: [
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'smile', 'Sol Petro paid. With the money we are finally starting <b>Kranich Express</b>: parcels, five branches, overnight.'],
        ['greta', 'neutral', 'Three sheds are for rent as transshipment depots: <b>Cobblemoor</b> (C), <b>Lanternfield</b> (L) and <b>Zephyr Yard</b> (Z). Each one costs a daily running fee.'],
        ['aura', 'smile', 'LOCATION PROBLEM RECOGNISED. LOADING EPISODE 6 MODEL. EVERY BRANCH TO ONE DEPOT. CONFIDENCE 104 %.', 'mainframe'],
        ['mila', 'worried', 'One small detail, boss. I have been inside those sheds. Cobblemoor fits 25 tonnes a day, tops. The others 30. They have <b>walls</b>.', 'road'],
        ['prof', 'neutral', 'Then the old model is missing a row. First we warm up without walls, then we give each depot its capacity and see what breaks.', 'archive']
      ] },
      { type: 'mode', mode: 'cwlp', cfg: { phase: 'model' } },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'smile', 'Three depots, so seven open sets. For each set the flows are a small transport problem. AURA may solve that part. You check the walls and the sums.'],
        ['aura', 'neutral', 'TRANSPORT SUBROUTINE READY. I WILL SHIP. YOU WILL ADD. A FAIR DIVISION OF LABOUR.', 'mainframe']
      ] },
      { type: 'mode', mode: 'cwlp', cfg: { phase: 'plan' } },
      { type: 'talk', bg: 'tower', lines: [
        ['vane', 'smug', 'Five hundred and fifty‑five euros a day, and both sheds full to the rafters. How very… flammable.'],
        ['greta', 'angry', 'Was that a threat?', 'office'],
        ['vane', 'smug', 'A weather forecast.']
      ] },
      { type: 'vane', tier: 'T2', title: 'ZEPHYR YARD · "ELECTRICAL FAULT"', eq: 'Σ<sub>j</sub> x<sub>Zj</sub> ≤ 20·y<sub>Z</sub>', text: 'Such a shame about the west hall. Thirty tonnes a day was ambitious anyway. — C.V.',
        note: 'The fire changes one number: Zephyr Yard\'s wall a<sub>Z</sub> drops from 30 to 20 t/day. Does the 555 plan survive? If not, re‑solve.' },
      { type: 'mode', mode: 'cwlp', cfg: { phase: 'fire' } },
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'neutral', 'Fifteen euros a day more, and we do not even need the burnt shed. Good.'],
        ['mila', 'worried', 'Bad news from branch 4. NULLPUNKT just shut its parcel counter next door. Their customers are all coming to us.', 'road']
      ] },
      { type: 'vane', tier: 'T3', title: 'BRANCH 4 · "A GIFT OF CUSTOMERS"', eq: 'x<sub>C4</sub> + x<sub>L4</sub> + x<sub>Z4</sub> ≥ 25', text: 'Consider them my present. Ten more tonnes a day, and your burnt shed still at twenty. — C.V.',
        note: 'Demand d<sub>4</sub> jumps from 15 to 25 t/day while the fire wall stays. Re‑solve, then read the shadow price before you answer Vane\'s repair offer.' },
      { type: 'mode', mode: 'cwlp', cfg: { phase: 'jump' } },
      { type: 'talk', bg: 'office', lines: [
        ['greta', 'smile', 'All three depots, seven hundred and twenty a day, and not a cent for his repair crew.'],
        ['aura', 'neutral', 'NOTE: A FULL WALL IS NOT ALWAYS A VALUABLE WALL. ADDING TO MY LIST OF THINGS I DID NOT KNOW. LIST LENGTH: GROWING.', 'mainframe'],
        ['vane', 'angry', 'You priced my crew at two euros a tonne. Nobody prices my crew.', 'tower'],
        ['prof', 'smile', 'The model did. That is what the marginals are for.', 'archive']
      ] }
    ]
  };
})();
