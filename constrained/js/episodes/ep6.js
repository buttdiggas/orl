/* Episode 6 — Ping-Pong Gateway: uncapacitated facility location with single sourcing (Spin Sports case),
   a Vane capacity rule (case question 4, an extension of the base model), then the Sol Petro UWLP
   branch & bound with combinatorial bounds. Load after content.js, modes/modeldesk.js
   and modes/location.js. Numbers are checked in tests/ep6.test.js. */
G.modeldesks.spin = {
  title: 'Spin Sports · European gateways',
  brief: 'Celluloid‑free balls from Shanghai. Three resellers can take full containers (Marseille, Bremerhaven, Felixstowe). Six markets, each served by exactly one reseller. Fees and transport in 1000 €/yr.',
  primer: {
    q: 'Which resellers should Spin Sports use, and which reseller serves which market, so that annual fees plus transport (in 1000 € per year) are as small as possible?',
    idea: 'Write the model in four steps: information (sets and data), decisions, objective, constraints. The key line is the link: a reseller can serve a market only if it is used.',
    terms: 'The building blocks of this model',
    pre: '<li><b>i</b> = a reseller (Azur Sport = FRA, Kanal Sport = GER, Fit Albion = UK); <b>j</b> = a market (FRA, GER, UK, SEE, SWE, NEU).</li>' +
      '<li><b>f<sub>i</sub></b> = annual fee for using reseller i, in 1000 €/yr. <b>c<sub>ij</sub></b> = annual cost of shipping market j\'s whole demand from reseller i, in 1000 €/yr (a lump sum, not per ball).</li>',
    v: 'Here: y<sub>i</sub> (use reseller i: yes/no) and x<sub>ij</sub> (reseller i serves market j: yes/no).',
    o: 'Here: total annual cost, fees plus transport, in 1000 €/yr.',
    c: 'Here: the link between y and x, and "every market is served".'
  },
  steps: ['Pick the index sets (who is i, who is j).', 'Pick the parameters f<sub>i</sub> and c<sub>ij</sub> with their units.', 'Pick the decision variables and their values.', 'Pick the objective.', 'Pick the linking constraint.', 'Pick the "serve every market" constraint.'],
  recap: {
    title: 'Recap: the facility‑location model',
    computed: 'min Σ<sub>i</sub> f<sub>i</sub>·y<sub>i</sub> + Σ<sub>i</sub>Σ<sub>j</sub> c<sub>ij</sub>·x<sub>ij</sub> (1000 €/yr) s.t. y<sub>i</sub> ≥ x<sub>ij</sub> ∀ i, j; Σ<sub>i</sub> x<sub>ij</sub> ≥ 1 ∀ j; y, x ∈ {0,1}. Next you solve it: the answer will be only Kanal Sport, 90 + 82 = 172.',
    why: 'Fees push towards few resellers, transport towards many; the link makes the model pay a fee for every reseller it ships from.',
    drill: '"Formulate the facility‑location problem": sets, parameters with units, binary variables, objective, link and assignment constraints.',
    pit: 'Aggregated vs disaggregated link: Σ<sub>j</sub> x<sub>ij</sub> ≤ 6·y<sub>i</sub> is valid but has a weaker LP relaxation than y<sub>i</sub> ≥ x<sub>ij</sub>; Σ<sub>j</sub> x<sub>ij</sub> ≤ y<sub>i</sub> is simply wrong (one market per reseller).'
  },
  slots: [
    { q: 'Step 1: which index sets?', ph: 'sets:     ???', show: function () { return 'sets:     A = {FRA, GER, UK}   resellers, index i\n          M = {FRA, GER, UK, SEE, SWE, NEU}   markets, index j'; }, opts: [
      ['A = {FRA, GER, UK} resellers (i) · M = {FRA, GER, UK, SEE, SWE, NEU} markets (j)', true, 'Two kinds of place: candidates that can be opened, and markets that must be served. FRA appears in both, in two roles.'],
      ['One set of six countries; a reseller is just a market with a port', false, 'SEE, SWE and NEU cannot be opened. Candidates and markets play different roles, so they get different sets.'],
      ['A = {Azur Sport, Kanal Sport, Fit Albion, SEE, SWE, NEU}', false, 'That mixes resellers with market groups. SEE, SWE and NEU are only served, never opened.']] },
    { q: 'Which parameters?', ph: 'data:     ???', show: function () { return 'data:     c_ij = annual cost of shipment i → j   (e.g. c_GER,SEE = 11)\n          f_i  = annual fee for using reseller i  (e.g. f_UK = 70)'; }, opts: [
      ['c_ij = annual cost of the whole shipment i → j · f_i = annual fee if reseller i is used', true, 'Yes. c_ij is a lump sum per connection: the market\'s whole annual shipment moves as one object.'],
      ['c_ij = cost per ball shipped from i to j · f_i = annual fee', false, 'The cost table gives 1000 €/yr per connection, not per ball. With single sourcing the whole shipment is one object.'],
      ['c_ij = annual shipment cost · f_i = fee per market served', false, 'The fee is paid once per year for using the reseller, however many markets it serves. That is what makes it a fixed cost.']] },
    { q: 'Step 2: what do we decide?', ph: 'decide:   ???', show: function () { return 'decide:   y_i  ∈ {0,1}   1 iff reseller i is used\n          x_ij ∈ {0,1}   1 iff reseller i serves market j'; }, opts: [
      ['y_i ∈ {0,1} use reseller i · x_ij ∈ {0,1} reseller i serves market j', true, 'Binary x is the single‑sourcing assumption: each market goes wholly to one reseller.'],
      ['y_i ∈ [0,1] continuous · x_ij ∈ {0,1}', false, 'Not the model we write. In this exact model y would still come out 0/1, because x is binary and y_i ≥ x_ij forces y_i = 1 for any reseller that serves a market. But using a reseller is a yes/no decision, so declare it binary: the moment x is relaxed (LP relaxation) or the link is aggregated to Σ_j x_ij ≤ 6·y_i, a continuous y turns fractional, e.g. 1/6 of a fee per market served.'],
      ['only y_i ∈ {0,1}', false, 'Then who serves SEE? Without x the model cannot say which market goes where, nor charge c_ij.'],
      ['x_ij ≥ 0 = balls shipped from i to j', false, 'That is a per‑unit transport model with multi‑sourcing. The case assigns each market to exactly one reseller, with lump‑sum c_ij.']] },
    { q: 'Step 3: what do we want?', ph: 'goal:     ???', show: function () { return 'goal:     Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij → min'; }, opts: [
      ['Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij → min', true, 'Fixed fees plus transport, per year. The two parts pull in opposite directions.'],
      ['Σ_i Σ_j c_ij·x_ij → min', false, 'The fees vanish, so AURA opens everything: 46 on paper, 301 on the invoice. Exactly its plan.'],
      ['Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij·y_i → min', false, 'x·y is a product: no longer linear, so no MILP. And it adds nothing, because the link belongs in a constraint.'],
      ['Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij → max', false, 'Maximising Spin Sports\' costs. Vane would sign that at once.']] },
    { q: 'Step 4a: link opening and serving', ph: 'link:     ???', show: function () { return 'link:     y_i ≥ x_ij            ∀ i∈A, j∈M   (1)'; }, opts: [
      ['y_i ≥ x_ij   ∀ i∈A, j∈M', true, '"We can send out something from reseller i only if we have decided to use it." One constraint per pair (i, j).'],
      ['Σ_j x_ij ≤ y_i   ∀ i∈A', false, 'Then an open reseller may serve at most ONE market. The valid aggregated form is Σ_j x_ij ≤ |M|·y_i = 6·y_i: correct, but with a weaker LP relaxation.'],
      ['x_ij ≥ y_i   ∀ i, j', false, 'Reversed. Opening a reseller would force it to serve every market.'],
      ['none: the fees in the objective take care of it', false, 'Without the link, minimisation sets every y_i = 0: AURA opens nothing, pays no fees and still ships from all three. 46 a year, and impossible.']] },
    { q: 'Step 4b: serve every market', ph: 'serve:    ???', show: function () { return 'serve:    Σ_i x_ij ≥ 1           ∀ j∈M        (2)'; }, opts: [
      ['Σ_i x_ij ≥ 1   ∀ j∈M', true, 'Every market is served. Under min with c ≥ 0 the optimum uses exactly one reseller anyway, so "= 1" is equally right.'],
      ['Σ_i x_ij ≤ 1   ∀ j∈M', false, 'With ≤ the cheapest choice is to serve nobody: cost 0. AURA\'s favourite plan.'],
      ['Σ_j x_ij ≥ 1   ∀ i∈A', false, 'Wrong index: that forces every reseller to serve something, so all three open, and it does not stop a market being left out.'],
      ['Σ_i Σ_j x_ij ≥ 6', false, 'Six deliveries in total, but GER could be served three times while NEU gets nothing. One constraint per market.']] }
  ]
};

(function (cards) {
  cards.uflp = { title: 'Facility location (UFLP)', body: 'Sets A (candidates, i) and M (markets, j). y<sub>i</sub> = 1 if facility i is used, x<sub>ij</sub> = 1 if i serves j. Minimise fixed fees plus transport. Build it in four steps: information, decisions, objective, constraints.',
    f: 'min Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij\n y_i ≥ x_ij        ∀ i, j   (1)\n Σ_i x_ij ≥ 1      ∀ j      (2)\n y_i, x_ij ∈ {0,1}\nSpin Sports: only Kanal Sport → 90 + 82 = 172', pit: 'Cheapest lines are not the cheapest plan: all three open gives transport 46 but a total of 301.' };
  cards.single = { title: 'Single sourcing & the linking constraint', body: 'Binary x<sub>ij</sub> sends a market\'s whole annual shipment from one reseller, so c<sub>ij</sub> is a lump sum per connection. The link y<sub>i</sub> ≥ x<sub>ij</sub> allows shipping only from used resellers. "≥ 1" and "= 1" in (2) give the same optimum under minimisation.',
    f: 'y_i ≥ x_ij          disaggregated (strong)\nΣ_j x_ij ≤ 6·y_i    aggregated (valid, weaker LP)\nVane rule Σ_j x_ij ≤ 3·y_i → {GER, UK} 236', pit: 'Without the link the model opens nothing and still ships. Σ_j x_ij ≤ y_i lets a reseller serve one market only.' };
  cards.uwlpbnb = { title: 'B&B with a combinatorial bound', body: 'Decide y1, y2, … in order (node 01--- = y1 = 0, y2 = 1). Lower bound K = fees of the opened regions + for every market the cheapest region not yet closed. Expand the least K (best‑first); prune when K ≥ the best complete plan. A complete node\'s K is its true cost.',
    f: 'root K = 972+616+1260+944+497 = 4289\nopen i : K += f_i\nclose i: its markets move to the next cheapest\nSol Petro: only Asia → 10227', pit: 'A node with K below the bound must still be expanded (01--- 10166 < 10227). Printing slip in my old notes: 00011 is 15006, not 15027.' };
})(Content.cards);

Content.episodes[6] = {
  title: 'Ping-Pong Gateway', pin: [0.12, 0.3], reward: 900, cards: ['uflp', 'single', 'uwlpbnb'], unlocksGams: 'G8 Which Warehouses?', debriefBg: 'office',
  blurb: 'A Shanghai ball maker needs European resellers. AURA wants to open all of them. Vane wants the contract.',
  teaches: 'Facility location (UFLP) · linking constraint · combinatorial B&B',
  debrief: 'Four steps built the model: sets A and M, fees f<sub>i</sub> and lump‑sum c<sub>ij</sub>, binary y and x, fees plus transport, and the link y<sub>i</sub> ≥ x<sub>ij</sub>. ' +
    'Seven open sets, checked by hand: only Kanal Sport, 90 + 82 = <b>172</b>. AURA\'s three gateways had the cheapest lines (46) and the worst invoice (301). ' +
    'Vane\'s three‑market cap forced a second gateway: Kanal Sport plus Fit Albion, 160 + 76 = <b>236</b>. ' +
    'Then Sol Petro: column minima plus fees bounded every branch, and best‑first proved that only Asia, <b>10227</b>, beats Vane\'s Africa bid of 11123.',
  steps: [
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'smile', 'A cable from Shanghai. <b>Spin Sports</b> built a factory for celluloid‑free table‑tennis balls. They need a European gateway, and they asked us to plan it.'],
      ['mila', 'worried', 'Celluloid? The balls that go off like fireworks in a hot container?', 'road'],
      ['greta', 'neutral', 'Hence the new ones. Three resellers can take full containers: <b>Azur Sport</b> at Marseille, <b>Kanal Sport</b> at Bremerhaven, <b>Fit Albion</b> at Felixstowe.'],
      ['greta', 'neutral', 'Six markets: France, Germany, the UK, and the groups SEE, SWE and NEU. Each market gets <b>exactly one</b> reseller. Each reseller we use costs an annual fee.'],
      ['vane', 'smug', 'NULLPUNKT is bidding for the same contract. Our machine has already answered.', 'tower'],
      ['aura', 'smile', 'OPEN ALL THREE RESELLERS. TRANSPORT COST MINIMAL. CONFIDENCE 109 %.', 'mainframe'],
      ['prof', 'neutral', 'Four steps, as always: information, decisions, objective, constraints. And watch the link between opening a reseller and using it.', 'archive']
    ] },
    { type: 'mode', mode: 'modeldesk', cfg: 'spin' },
    { type: 'talk', bg: 'archive', lines: [
      ['prof', 'smile', 'Three resellers, so 2³ − 1 = <b>7</b> ways to open them. Few enough to check every one by hand.'],
      ['prof', 'neutral', 'Once the open set is fixed the rest is easy: each market goes to its cheapest open reseller. The fees decide which set wins.']
    ] },
    { type: 'mode', mode: 'location', cfg: { id: 'spin', phase: 'base' } },
    { type: 'talk', bg: 'tower', lines: [
      ['vane', 'angry', 'One gateway. One hundred and seventy‑two. My machine said three.'],
      ['greta', 'smile', 'Your machine forgot the fees, Vane. We did not.', 'office'],
      ['vane', 'smug', 'Then let us see how you handle a little congestion.']
    ] },
    { type: 'vane', tier: 'T2', title: 'BREMERHAVEN · "LIMITED WAREHOUSE SPACE"', eq: 'Σ_j x_ij ≤ 3·y_i   ∀ i', text: 'My friends in the ports tell me no reseller can handle more than three markets. Call it a Vane rule. — C.V.',
      note: 'An extension of the base model: the case only asks what happens if a reseller cannot handle the demand (question 4). Add Vane\'s cap and re‑plan. The cap also does the linking job: a closed reseller serves at most 0 markets.' },
    { type: 'mode', mode: 'location', cfg: { id: 'spin', phase: 'cap', cap: 3 } },
    { type: 'talk', bg: 'tower', lines: [
      ['vane', 'neutral', 'Ping‑pong balls. Keep them.'],
      ['vane', 'smug', 'NULLPUNKT is bidding for the real prize: <b>Sol Petro</b>\'s world network. Five supply regions, five markets. My bid: one plant in Africa, <b>11123</b> a year.'],
      ['greta', 'neutral', 'Sol Petro wants our counter‑offer by six. Five supply regions, five markets, all costs in 1000 $ per year.', 'office'],
      ['prof', 'neutral', 'With assignments that is 2³⁰ plans. Too many to list. So: branch and bound. Decide y1 to y5 in order.', 'archive'],
      ['prof', 'smile', 'The bound K is simple arithmetic. Every market at its cheapest region <b>not yet closed</b>, plus the fees of regions already opened. Always expand the smallest K.', 'archive']
    ] },
    { type: 'mode', mode: 'uwlpbnb', cfg: { id: 'solpetro' } },
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'smile', 'Only Asia, 10227 against his 11123. Sol Petro signed with us.'],
      ['aura', 'neutral', 'NOTE: THE OLD NOTES STATE 15027 FOR NODE 00011. RECOMPUTED: 15006. CONFIDENCE IN OLD NOTES REDUCED TO 99 %.', 'mainframe'],
      ['vane', 'angry', 'Asia. I sold my Asian refinery last spring.', 'tower']
    ] }
  ]
};
