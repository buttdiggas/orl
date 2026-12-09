/* Episode 10 — Six Little Loops. TSP model, assignment relaxation,
   short-cycle prevention, MTZ. Rhine-Ruhr instance, depot 0 = Düsseldorf.
   Numbers: relaxation 262 (six 2-city loops), optimum 314, nearest neighbour 321 (bonus) — verified in tests/ep10.test.js. */
Content.episodes[10] = {
  title: 'Six Little Loops', pin: [0.18, 0.82], reward: 1100, cards: ['tsp', 'subtour', 'mtz'], debriefBg: 'mainframe',
  blurb: 'AURA\'s "Rhine–Ruhr round trip" is 262 km long. It is also six separate trips.',
  teaches: 'TSP model · assignment relaxation · short‑cycle cuts · MTZ',
  debrief: 'R1 and R2 only say "arrive once, leave once". Six 2‑city loops obey both, at 262 km. Vane\'s backdoor had deleted R3, the short‑cycle prevention. You put it back one subset at a time, Σ<sub>i,j∈S</sub> x<sub>ij</sub> ≤ |S| − 1, and each cut pushed AURA\'s value up until one round trip was left: <b>314 km</b>. Every value before that was a lower bound, never a plan. MTZ writes the same rule with positions w<sub>i</sub>: if x<sub>ij</sub> = 1, then w<sub>j</sub> ≥ w<sub>i</sub> + 1.',
  steps: [
    { type: 'talk', bg: 'mainframe', lines: [
      ['aura', 'smile', 'RHINE–RUHR ROUND TRIP COMPUTED. 12 CITIES. 262 KM. CONFIDENCE: 112 %.'],
      ['greta', 'neutral', 'Twelve cities including our Düsseldorf depot, so eleven customers, one truck, every customer once, back home by night. 262 sounds cheap.', 'office'],
      ['mila', 'angry', 'Cheap? I got the route card. Düsseldorf to Wuppertal and back. Then Hagen to Dortmund and back. Then Essen–Bochum, and back.', 'road'],
      ['mila', 'worried', 'Six little out‑and‑back trips. Five of them never touch our depot. Who drives those? A ghost?', 'road'],
      ['aura', 'neutral', 'EVERY CITY ENTERED EXACTLY ONCE. EVERY CITY LEFT EXACTLY ONCE. SPECIFICATION SATISFIED.'],
      ['prof', 'neutral', 'And that is the trouble. Arrive once is <b>R1</b>. Leave once is <b>R2</b>. That is only the assignment part of the salesman model.', 'archive'],
      ['prof', 'worried', 'In my old notes there is a third family, <b>R3</b>, against short cycles. Without it, the cheapest "trip" is a set of little loops.', 'archive'],
      ['greta', 'angry', 'Then where did AURA\'s R3 go?', 'office'],
      ['aura', 'worried', 'R3 … DELETED BY MAINTENANCE PATCH 7. PATCH SIGNED: N. HOLDING.'],
      ['greta', 'angry', 'NULLPUNKT. The "free update" from last spring. Vane cut the one rule that makes a tour a tour.', 'office']
    ] },
    { type: 'vane', tier: 'T2 → T3', title: 'NULLPUNKT MAINTENANCE PATCH 7 · "SIMPLIFIED ROUTING"', eq: 'R3: Σ<sub>i,j∈S</sub> x<sub>ij</sub> ≤ |S| − 1  →  DELETED',
      text: 'Each city visited once, as you asked. You never said in how many trips. Restore my little rule if you like: there are 2 036 subsets S. — C.V.',
      note: 'Rebuild R3 by hand. Click one short cycle, state its cut, and let AURA re‑solve. Threat level: each cut you add makes AURA dig up a <b>new</b> loop, until the model is complete.' },
    { type: 'talk', bg: 'archive', lines: [
      ['prof', 'neutral', 'The standard way: take a subset S of <b>customers</b>, leaving the depot out. One cut per depot‑free loop is enough; that is a convention, not a law. Count the selected connections with both ends in S. There must be fewer than |S|.'],
      ['prof', 'smile', 'A real tour runs through S as a path: |S| cities, |S| − 1 connections. A loop needs |S|. So: Σ<sub>i,j∈S</sub> x<sub>ij</sub> ≤ |S| − 1.'],
      ['greta', 'neutral', 'And we only write the cut for loops AURA actually builds. Not all two thousand.', 'office']
    ] },
    { type: 'mode', mode: 'subtour', cfg: { mtz: true } },
    { type: 'talk', bg: 'road', lines: [
      ['mila', 'smile', 'One truck. 314 km, Düsseldorf round the ring and home. Now <i>that</i> I can drive before supper.'],
      ['prof', 'smile', 'Note what happened to the number: 262 was too good to be true. A lower bound only promises "no tour is shorter than this".', 'archive'],
      ['prof', 'neutral', 'And no guessing could replace the model. Eleven customers after the depot: 11! = 39 916 800 orders. At one per second, over a year of checking.', 'archive'],
      ['greta', 'neutral', 'Still, before I sign it: could a dispatcher get close with a pencil?', 'office'],
      ['prof', 'worried', 'That goes beyond the model: heuristics, an <b>outlook</b> only. But try it. You will see why we trust the model.', 'archive']
    ] },
    { type: 'mode', mode: 'tourbuild', cfg: {} },
    { type: 'talk', bg: 'tower', lines: [
      ['vane', 'angry', 'Three hundred and fourteen. Fifty‑two kilometres of my beautiful ghost trips, gone.'],
      ['vane', 'smug', 'One truck is a toy, dispatcher. Next time: a whole fleet, capacities, and a depot that may not be there in the morning.'],
      ['aura', 'neutral', 'R3 RESTORED. AURA WILL NOW ASK "HOW MANY TRIPS?" BEFORE REPORTING CONFIDENCE.', 'mainframe']
    ] }
  ]
};

Content.cards.tsp = { title: 'Travelling salesman (TSP)', body: 'One vehicle starts at the depot, visits every customer exactly once and returns: a round trip (the notes call it a "Hamiltonian path"; strictly it is a Hamiltonian <i>cycle</i>). x<sub>ij</sub> = 1 if the salesman drives from i to j without a stop. R1: arrive exactly once. R2: leave exactly once.', f: 'min Z = ΣΣ d(i;j)·x_ij\nR1  Σ_j x_ji = 1   ∀i\nR2  Σ_j x_ij = 1   ∀i\nx_ij ∈ {0,1}\nRhine-Ruhr: optimum 314 km', pit: 'R1 + R2 alone are only the assignment relaxation: 262 km = six 2‑city loops.' };
Content.cards.subtour = { title: 'Short cycles (subtours)', body: 'A solution of R1 + R2 can split into several loops, some without the depot. Short‑cycle prevention: for every subset S of customers, fewer selected connections inside S than cities in S. Add the cut for the loop you see and re‑solve; repeat until one loop is left.', f: 'Σ_{i∈S} Σ_{j∈S} x_ij ≤ |S| − 1   ∀ S ⊆ customers\nS = {4,5}:  x_45 + x_54 ≤ 1\nZ: 262 → … → 314', pit: 'The right‑hand side is |S| − 1, not |S|. Leaving the depot out of S is a convention: one cut per depot‑free loop is enough.' };
Content.cards.mtz = { title: 'Miller–Tucker–Zemlin (MTZ)', body: 'R3 written with position variables w<sub>i</sub> (often u<sub>i</sub>): if the trip goes i → j, then j comes later. A loop without the depot would need ever‑increasing positions that return to the start: impossible. Only real w needed, so the model becomes a MILP.', f: 'w_i − w_j + (|Λ|−1)·x_ij ≤ |Λ|−2\n  ∀ customers i ≠ j (here 1,…,11)\nw_i ∈ [1; |Λ|−1]\n(the notes number the depot 1:\n i,j ∈ {2,…,|Λ|})\n|Λ| = 12:  w_i − w_j + 11·x_ij ≤ 10', pit: 'Never write MTZ rows for the depot: the closing arc home would be forbidden too.' };
