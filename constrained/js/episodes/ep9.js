/* Episode 9 "Mila's Clock": shortest path LP + SPPRC labelling and Pareto frontier.
   Load after content.js and modes/spprc.js. Numbers verified by game/tests/ep9.test.js. */
(function () {
  var CG = Content.CG;
  // B → C training map. NB: B–E is (2,2) here; the full map has (2,8).
  var CHALK = {
    nodes: { C: [0.9, 0.12], E: [0.1, 0.12], G: [0.5, 0.5], B: [0.1, 0.9] },
    edges: [['B', 'E', 2, 2], ['E', 'C', 4, 3], ['E', 'G', 3, 2], ['B', 'G', 2, 5], ['G', 'C', 2, 8]],
    names: { B: 'Bridge St', E: 'Eastgate', G: 'Grand Plaza', C: 'Crane Yard', F: 'Fernwood Clinic' }
  };
  // Practice digraph (one-way harbour district), start 1, end 6, subsidised arc 5→4 = −2
  var HARBOUR = {
    nodes: { 1: [0.04, 0.5], 2: [0.34, 0.1], 3: [0.34, 0.9], 4: [0.7, 0.1], 5: [0.62, 0.78], 6: [0.96, 0.5] },
    arcs: [['1', '2', 7], ['1', '3', 6], ['3', '2', 5], ['2', '4', 8], ['2', '5', 4], ['3', '5', 6], ['5', '4', -2], ['4', '6', 4], ['5', '6', 5]],
    start: '1', end: '6', rowNode: '5', neg: '5→4', title: 'One‑way harbour: 1 → 6 as a binary LP'
  };

  Content.episodes[9] = {
    title: 'Mila\'s Clock', pin: [0.38, 0.78], reward: 1000, cards: ['spplp', 'spprc', 'pareto'], unlocksGams: 'G10 Fastest Route to the Hub', debriefBg: 'road',
    blurb: 'Mila has 12 minutes of driving left before her mandatory break, not one second more. Vane closes roads and pays a subsidy on one of them.',
    teaches: 'Shortest path LP · SPPRC labels · Pareto frontier',
    debrief: 'Two tools for one clock. The binary LP with flow balance (out − in = +1 at start 1, −1 at end 6, 0 elsewhere) took Vane\'s −2 subsidy in its stride: 1‑2‑5‑4‑6 = 7 + 4 − 2 + 4 = 13. ' +
      'The labelling algorithm kept every non‑dominated (cost, time) label, because a longer but faster partial path may be the only one that stays legal. On the chalkboard: (B;E;C) = (6,5). ' +
      'On the road the Pareto frontier (6,29), (7,14), (9,13), (12,12) answered every card: 14 min → C‑D‑F, 13 min → C‑E‑B‑F, 12 min → C‑E‑G‑B‑F, the only legal route left. (Times are in minutes on Mila\'s tachograph; the city map is stylised.)',
    steps: [
      { type: 'talk', bg: 'road', lines: [
        ['mila', 'neutral', 'Remember the insulin run, rookie? Six kilometres. <b>Twenty‑nine</b> minutes on my tachograph.'],
        ['mila', 'angry', 'My tachograph gives me <b>12</b> more minutes behind the wheel. Then the law says: 45 minutes of break, truck parked. Not negotiable. Not even for Kranich.'],
        ['greta', 'worried', 'And Vane has been busy. His "roadworks" turned the harbour district into one‑way streets overnight.', 'office'],
        ['vane', 'smug', 'Civic improvement, my dear. And to prove NULLPUNKT\'s generosity, road <b>5 → 4</b> now pays every driver a subsidy. Cost: <b>−2</b>.', 'tower'],
        ['aura', 'worried', 'NEGATIVE DISTANCE DETECTED. DIJKSTRA SUBROUTINE: UNCOMFORTABLE. CONFIDENCE 97 %.', 'mainframe'],
        ['prof', 'neutral', 'When a method gets nervous, write a model. x<sub>ij</sub> = 1 if Mila drives the one‑way street i → j, 0 if not. Every street costs € in fuel and tolls, and every crossing balances its flow.', 'archive'],
        ['prof', 'worried', 'Mind the textbook notation. It writes out − in = +1 at <b>q</b> and −1 at <b>s</b>. So q is the <i>start</i>. The letters lie. The signs don\'t.', 'archive']
      ] },
      { type: 'mode', mode: 'spplp', cfg: HARBOUR },
      { type: 'talk', bg: 'archive', lines: [
        ['greta', 'smile', 'Thirteen, subsidy included. Vane paid us two euros to beat him.', 'office'],
        ['vane', 'angry', 'Refund denied. Retroactively.', 'tower'],
        ['prof', 'neutral', 'Now Mila\'s clock. Every road costs kilometres <i>and</i> minutes. A label is the pair (km, minutes) of a partial route, and the minutes may not exceed R<sup>max</sup>, the driving time Mila has left.'],
        ['prof', 'smile', 'Label T dominates S if T is ≤ in <b>every</b> resource: no more km <i>and</i> no more minutes. Shorter but slower dominates nothing, so both labels stay: a Pareto list per crossing.'],
        ['prof', 'neutral', 'Chalkboard first: a training map from B to C, R<sup>max</sup> = 12 minutes. On my board B–E is 2 km and takes 2 minutes, not the 8 of the real map. Do not write in.'],
        ['prof', 'neutral', 'The routine: take a path from <b>U</b>, the unprocessed paths, and move it to <b>P</b>, the useful ones. Build its forward star. Strike cycles, overtime and anything dominated. The rest goes into U.']
      ] },
      { type: 'mode', mode: 'spprc', cfg: { kind: 'label', net: CHALK, start: 'B', target: 'C', rmax: 12, title: 'Chalkboard: B → C, R<sup>max</sup> = 12' } },
      { type: 'talk', bg: 'archive', lines: [
        ['prof', 'smile', '(B;E;C): 6 km, 5 minutes. Note (B;E;G;C) = (7,12): legal at exactly 12 minutes, and still useless. (6,5) is shorter <i>and</i> faster, so it dominates.'],
        ['greta', 'neutral', 'Back to the real map. Crane Yard to Fernwood Clinic, real driving times.', 'office'],
        ['aura', 'smile', 'SHORTEST ROUTE C‑G‑A‑D‑F, LENGTH 6. DRIVING TIME 29 MINUTES. DRIVER FATIGUE: NOT MY DEPARTMENT.', 'mainframe'],
        ['mila', 'angry', 'It\'s <i>my</i> department.', 'road'],
        ['prof', 'neutral', 'There are fourteen elementary routes from C to F. Plot each one: x = length in km, y = driving minutes. The dots no other dot beats on both counts form the <b>Pareto frontier</b>. The answer always lives there.'],
        ['greta', 'neutral', 'Tonight Mila has a waiver: <b>14 minutes</b> before the break. Drag the clock line and pick the shortest legal route.', 'office']
      ] },
      { type: 'mode', mode: 'spprc', cfg: { kind: 'pareto', net: CG, start: 'C', target: 'F', limits: [14], frontier: true, lineStart: 29 } },
      { type: 'vane', tier: 'T2', title: 'MINISTRY OF TRANSPORT · "WAIVER REVOKED"', eq: 't(P) ≤ 13', text: 'Your driver\'s waiver was filed in the wrong colour of ink. Thirteen minutes. — C.V.',
        note: 'Move the line to 13. Does C‑D‑F survive?' },
      { type: 'mode', mode: 'spprc', cfg: { kind: 'pareto', net: CG, start: 'C', target: 'F', limits: [13], prev: 14, lineStart: 14 } },
      { type: 'vane', tier: 'T3', title: 'TACHOGRAPH SEALED · "NO EXCEPTIONS"', eq: 't(P) ≤ R<sup>max</sup> = 12', text: 'The legal limit. I had nothing to do with it. I merely enforce it with enthusiasm. — C.V.',
        note: 'Twelve minutes. Find the one route that is still legal.' },
      { type: 'mode', mode: 'spprc', cfg: { kind: 'pareto', net: CG, start: 'C', target: 'F', limits: [12], prev: 13, lineStart: 13 } },
      { type: 'talk', bg: 'road', lines: [
        ['mila', 'smile', 'C‑E‑G‑B‑F. Twelve kilometres, twelve minutes, and my break at the end. I like this rookie.'],
        ['greta', 'smile', 'Fourteen, thirteen, twelve. Each card moved the line, and the answer slid along the frontier.', 'office'],
        ['vane', 'angry', 'I tightened the limit three times. You simply… had the answer waiting.', 'tower'],
        ['vane', 'smug', 'Enjoy your frontier, dispatcher. I wonder what AURA does with a round trip.', 'tower']
      ] }
    ]
  };

  Content.cards.spplp = { title: 'Shortest path as a binary LP',
    body: 'x<sub>ij</sub> ∈ {0,1}: arc (i,j) is on the path. Minimise Σ c<sub>ij</sub>x<sub>ij</sub>. One flow‑balance row per node: out − in = B(i), with B = +1 at the start, −1 at the end, 0 elsewhere. The LP relaxation already returns 0/1 values. Negative arcs are fine as long as there is no negative cycle.',
    f: 'min F = ΣΣ c_ij x_ij\nΣ_j x_ij − Σ_j x_ji = B(i)  ∀ i\nHarbour: 1-2-5-4-6 = 7+4−2+4 = 13',
    pit: 'The textbook notation calls the start q and the end s. Flip the signs and the model looks for a path 6 → 1: infeasible. Dijkstra is risky with negative arcs, because a permanent label is never revised.' };
  Content.cards.spprc = { title: 'SPPRC labelling',
    body: 'Resource‑constrained shortest path. A label is a partial path with its resource vector, here (cost, time), and time ≤ R<sup>max</sup>. U = unprocessed paths, P = useful paths. Repeat: move a path from U to P, build its forward star, strike cycles, infeasible and dominated extensions, insert the rest into U. When U is empty, filter the best feasible s–t path.',
    f: 'T dominates S  ⇔  T^i ≤ S^i for all i\nB→C, R^max = 12: (B;E;C) = (6,5)',
    pit: 'Shorter is not dominant. (C;E;G;B) = (9,10) loses to (C;E;B) = (6,11) on length, yet it is the only label at B that still reaches F within 12.' };
  Content.cards.pareto = { title: 'Pareto frontier',
    body: 'Treat cost as one more resource. A path is Pareto‑optimal if no other path is at least as good in every resource and better in one. For any limit R<sup>max</sup>, the optimum is the leftmost frontier point on or below the limit line.',
    f: 'C→F: (6,29) (7,14) (9,13) (12,12)\nR^max 14 → C-D-F, 13 → C-E-B-F, 12 → C-E-G-B-F',
    pit: 'If no point lies under the line, no feasible path exists. The frontier tells you before you search.' };
})();
