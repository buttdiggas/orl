/* ROCK CANDY — learning content for M0 (owner: learning agent).
   RC.content.lessons = {
     desks:     { cook:Desk, ship:Desk }     Model Desk card data (see below)
     logbook:   [Card]                        Logbook recall cards for the concepts M0 uses
     detectors: [Detector]                    mistake detectors the post-mortem can evaluate
     gamsErrors:{ code: plain-language text } GAMS error explanations used by the Notebook
   }
   Desk   = { id, title, brief, mentor, sets:[line], params:[line], slots:[Slot], done }
   Slot   = { id, q, kind:'one'|'many', good? (feedback when a 'many' slot is right), ph (placeholder line on the model sheet), head (sheet label),
              cards:[{ id, text, ok:bool, why, line? (sheet line when ok), miss? (hint when an ok card is missing), tag? }] }
   Card   = { id, concept, title, front, back, formula?, topic }
   Detector = { id, layer:'cook'|'buy'|'ship'|'price', test (condition in words, for the post-mortem implementer),
                text (player-facing; {placeholders} are filled by the post-mortem), card (Logbook id), tag? }
   Text uses a tiny markup: x_{sub} and x^{sup}. UI code escapes first, then turns these into <sub>/<sup>.
   Numbers are the M0 numbers of design/03_simulation.md (FREEZER = RV-kitchen stats; recipes §1.1). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.content = RC.content || {};

RC.content.lessons = (function () {
  'use strict';

  // ------------------------------------------------------------------ cook desk (product mix + buy + by-product)
  var cook = {
    id: 'cook',
    title: 'The cook model: what goes in the pot this week',
    mentor: 'Ben',
    brief: 'Before you light the stove, write the week down as a model. The Professor will solve exactly what you write here — your model, not the world. ' +
      'The FREEZER (ice-cream-truck kitchen in the desert wash at Copper Flats) has 30 stove hours, 40 crew hours and 2 crystallisation tanks. ' +
      'Hard candy (HC): 10 kg sugar, 4 kg corn syrup, 0.06 kg flavour kit, 1.5 stove h, 2 crew h, yields 12.5 kg. ' +
      'Blue rock candy (BR): 20 kg sugar, 0.02 kg flavour kit, 2 stove h, 1 crew h, one tank for 7 days, yields 12 kg — and leaves 6 kg of syrup that can replace corn syrup 1:1.',
    sets: [
      'P = {HC, BR}  products        R = {SUG, CS, FC}  ingredients',
      'S_{SUG} = {legal, smugA}      S_{CS} = S_{FC} = {grocery}'
    ],
    params: [
      'π̂_{p} forecast price ($/kg)   D̂_{p} kg new batches can sell: HC = forecast this week − HC on hand; BR (sells next week) = forecast next week − BR left over after this week',
      'c_{rs} price of r at source s ($/kg)   I_{r} stock at the kitchen (kg)',
      'yld = (12.5, 12) kg/batch     σ = 6 kg SYR per BR batch',
      'oc = ($65.25, $43.00) per batch: stove energy + wages + packaging'
    ],
    slots: [
      { id: 'vars', kind: 'many', head: 'Variables', q: 'What does the cook decide? (select every decision variable)',
        good: 'Three families of decisions: how much to cook (n), what to buy (b), and how much free syrup to reuse (w). Profit and prices are not decisions here.',
        ph: 'Variables   ???',
        cards: [
          { id: 'v-n', ok: true, text: 'n_{p} = batches of product p cooked this week (p ∈ P)',
            line: 'n_{p}     batches of p ∈ P cooked this week',
            miss: 'Nothing says how much of each candy to cook. One variable per product: n_{HC}, n_{BR}.' },
          { id: 'v-b', ok: true, text: 'b_{rs} = kg of ingredient r bought from source s',
            line: 'b_{rs}    kg of ingredient r bought from source s ∈ S_{r}',
            miss: 'Without purchase variables the sugar appears from nowhere — or the model can never buy any. Who pays the smuggler?' },
          { id: 'v-w', ok: true, text: 'w = kg of rock-candy syrup (SYR) used in place of corn syrup',
            line: 'w         kg of BR syrup (SYR) used instead of corn syrup',
            miss: 'The 6 kg of syrup each BR batch leaves behind needs its own column, or the model can never use it. Joint production = an extra variable and an extra balance row.' },
          { id: 'v-x', ok: false, tag: 'MD-AGG', text: 'x = total kg of candy cooked',
            why: 'One number cannot tell HC from BR, yet they use different sugar, hours and tanks and sell at different prices. One variable per product.' },
          { id: 'v-z', ok: false, tag: 'MD-RESULT', text: 'z_{p} = profit earned on product p',
            why: 'Profit is a result of the decisions, not a decision. The objective computes it from n and b.' },
          { id: 'v-pi', ok: false, tag: 'MD-PRICEVAR', text: 'π_{p} = selling price of product p',
            why: 'Prices are set on the price desk and enter this model as data π̂_{p}. A price variable times a quantity variable (π·n) makes the objective nonlinear — no longer an LP.' }
        ] },
      { id: 'dom', kind: 'one', head: 'Domains', q: 'Which values may they take?',
        ph: 'Domains     ???',
        cards: [
          { id: 'd-ok', ok: true, text: 'n_{p} ∈ ℤ_{≥0};  b_{rs}, w ≥ 0   (relax n_{p} ≥ 0 to read shadow prices)',
            line: 'n_{p} ∈ ℤ_{≥0}   b_{rs} ≥ 0   w ≥ 0      (LP relaxation: n_{p} ≥ 0)',
            why: 'Batches are whole; purchases and syrup are continuous kg. The LP relaxation gives the shadow prices; branch and bound gives the integer plan.' },
          { id: 'd-free', ok: false, tag: 'MD-NONNEG', text: 'all variables free (any real number)',
            why: 'Then b_{SUG,legal} = −50 "sells" sugar back to the ration office at $3.00, and n_{BR} = −1 frees a tank. Non-negativity belongs to every LP.' },
          { id: 'd-bin', ok: false, tag: 'MD-BINARY', text: 'n_{p} ∈ {0, 1}',
            why: 'That is a yes/no choice per product ("cook BR or not"). You may cook up to 2 BR batches and many HC batches.' },
          { id: 'd-round', ok: false, tag: 'M-08', text: 'n_{p} ≥ 0, then round the LP answer to the nearest whole batch',
            why: 'Rounding the relaxation can break a row (2.6 tanks → 3) or miss the integer optimum. "This solution does not help!" Keep n integer and let branch and bound find it.' }
        ] },
      { id: 'obj', kind: 'one', head: 'Objective', q: 'What do we want?',
        ph: 'max F = ???',
        cards: [
          { id: 'o-ok', ok: true, text: 'max F = Σ_{p} π̂_{p}·yld_{p}·n_{p} − Σ_{r} Σ_{s} c_{rs}·b_{rs} − Σ_{p} oc_{p}·n_{p}',
            line: 'max F = Σ_{p∈P} π̂_{p}·yld_{p}·n_{p} − Σ_{r∈R} Σ_{s∈S_r} c_{rs}·b_{rs} − Σ_{p∈P} oc_{p}·n_{p}',
            why: 'Forecast revenue, minus what you pay for ingredients, minus what each batch costs to run (stove energy, wages, packaging: $65.25 per HC batch, $43.00 per BR batch). Money in, money out, one unit ($).' },
          { id: 'o-nooc', ok: false, tag: 'MD-OBJ-OPC', text: 'max F = Σ_{p} π̂_{p}·yld_{p}·n_{p} − Σ_{r} Σ_{s} c_{rs}·b_{rs}',
            why: 'Almost: the stove, the crew and the packaging are not free. Without oc_{p}·n_{p} ($65.25 per HC batch, $43.00 per BR batch) a batch looks more profitable than it is, so the model overcooks, filling the stove with HC batches that barely pay for their wages.' },
          { id: 'o-rev', ok: false, tag: 'MD-OBJ-REV', text: 'max F = Σ_{p} π̂_{p}·yld_{p}·n_{p}',
            why: 'Revenue only: buying and cooking are free in this model, so it buys smuggler sugar at any price and runs the stove flat out. Subtract ingredient and operating costs.' },
          { id: 'o-count', ok: false, tag: 'MD-OBJ-UNIT', text: 'max F = Σ_{p} n_{p}',
            why: 'That maximises the number of batches: a batch of HC (12.5 kg × $32 ≈ $400) counts the same as a batch of BR (12 kg × $95 = $1 140). Maximise money.' },
          { id: 'o-min', ok: false, tag: 'MD-OBJ-DIR', text: 'min F = Σ_{r} Σ_{s} c_{rs}·b_{rs} + Σ_{p} oc_{p}·n_{p}',
            why: 'Minimising cost alone: the cheapest plan is to cook nothing at all. Revenue belongs in the objective.' },
          { id: 'o-double', ok: false, tag: 'MD-OBJ-DOUBLE', text: 'max F = Σ_{p} π̂_{p}·yld_{p}·n_{p} − Σ_{r}Σ_{p} c_{r}·u_{rp}·n_{p} − Σ_{r}Σ_{s} c_{rs}·b_{rs} − Σ_{p} oc_{p}·n_{p}',
            why: 'Ingredient cost is counted twice: once through the recipe and once through the purchases. The balance rows already tie purchases to batches.' },
          { id: 'o-syr', ok: false, tag: 'MD-BYPRODUCT-COST', text: 'max F = Σ_{p} π̂_{p}·yld_{p}·n_{p} − Σ_{r}Σ_{s} c_{rs}·b_{rs} − Σ_{p} oc_{p}·n_{p} − c_{CS}·w',
            why: 'The syrup is free: it is the part of BR\'s 20 kg of sugar that did not crystallise, already paid for. Charging for it hides its value; its shadow price will show what it is worth.' }
        ] },
      { id: 'cap', kind: 'many', head: 'Kitchen', q: 'Kitchen capacity rows (FREEZER: 30 stove h, 40 crew h, 2 tanks). Select every row that belongs.',
        good: 'One row per resource, each in its own unit, each an upper limit (≤). Their shadow prices will price an extra crew hour, stove hour or tank.',
        ph: 's.t.  kitchen rows ???',
        cards: [
          { id: 'c-st', ok: true, text: '1.5·n_{HC} + 2·n_{BR} ≤ 30   (stove hours)', line: '1.5·n_{HC} + 2·n_{BR} ≤ 30            (stove h)',
            miss: 'Nothing limits the stove: HC needs 1.5 h, BR 2 h per batch, and there are 30 h a week.' },
          { id: 'c-lb', ok: true, text: '2·n_{HC} + 1·n_{BR} ≤ 40   (crew hours)', line: '2·n_{HC} + 1·n_{BR} ≤ 40              (crew h)',
            miss: 'Nothing limits the crew: HC needs 2 h, BR 1 h per batch, and the crew works 40 h.' },
          { id: 'c-tk', ok: true, text: 'n_{BR} ≤ 2   (crystallisation tanks)', line: 'n_{BR} ≤ 2                             (tanks)',
            miss: 'Rock candy grows for 7 days in a tank; the FREEZER has 2. Without this row the model cooks BR forever.' },
          { id: 'c-ge', ok: false, tag: 'M-01', text: '1.5·n_{HC} + 2·n_{BR} ≥ 30   (stove hours)',
            why: '≥ forces at least 30 stove hours. A capacity is an upper limit — test the point (0;0): an idle kitchen must be feasible.' },
          { id: 'c-sum', ok: false, tag: 'MD-UNITS', text: '3.5·n_{HC} + 3·n_{BR} ≤ 70   (all hours)',
            why: 'Stove hours and crew hours are different resources. Adding them lets the model trade an idle cook for a busy stove. One row per resource, each in its own unit.' },
          { id: 'c-days', ok: false, tag: 'MD-TANKDAYS', text: 'n_{BR} ≤ 14   (2 tanks × 7 days)',
            why: 'A BR batch occupies a tank for the whole 7 days, so each tank holds one batch per week: n_{BR} ≤ 2.' },
          { id: 'c-swap', ok: false, tag: 'MD-COEF', text: '2·n_{HC} + 1.5·n_{BR} ≤ 30   (stove hours)',
            why: 'Coefficients swapped: HC uses 1.5 stove h per batch, BR uses 2. Read the recipe card column by column.' }
        ] },
      { id: 'sug', kind: 'many', head: 'Sugar', q: 'Sugar rows (legal ration 40 kg at $3.00; the smuggler sells more, dearer). Select every row that belongs.',
        good: 'A balance (what you cook ≤ what you buy + stock) and a bound on the cheap source. The dual of the balance row is what one more kg of sugar is worth to you this week.',
        ph: '      sugar rows ???',
        cards: [
          { id: 's-bal', ok: true, text: '10·n_{HC} + 20·n_{BR} ≤ b_{SUG,legal} + b_{SUG,smugA} + I_{SUG}   (sugar balance)',
            line: '10·n_{HC} + 20·n_{BR} ≤ b_{SUG,legal} + b_{SUG,smugA} + I_{SUG}   (sugar)',
            miss: 'The recipe never meets the purchases: nothing says the sugar you cook must be bought or in stock.' },
          { id: 's-rat', ok: true, text: 'b_{SUG,legal} ≤ 40   (ration permit)', line: 'b_{SUG,legal} ≤ 40                     (ration)',
            miss: 'The legal counter sells at most 40 kg a week. Without this bound the model buys all its sugar at $3.00.' },
          { id: 's-all', ok: false, tag: 'MD-RATION', text: 'b_{SUG,legal} + b_{SUG,smugA} ≤ 40',
            why: 'The 40 kg ration limits the legal counter only. The smuggler sells beyond it, at a higher price — this row would make black-market sugar useless.' },
          { id: 's-yield', ok: false, tag: 'MD-UNITS', text: '12.5·n_{HC} + 12·n_{BR} ≤ 40',
            why: 'Those are kg of candy (yields), not kg of sugar, and 40 is only the legal ration. Use the recipe: 10 kg and 20 kg of sugar per batch.' },
          { id: 's-eq', ok: false, tag: 'MD-EQ', text: '10·n_{HC} + 20·n_{BR} = b_{SUG,legal} + b_{SUG,smugA} + I_{SUG}',
            why: '"=" forces you to cook every kg in stock this week. Sugar may wait in the freezer: use ≤.' }
        ] },
      { id: 'syr', kind: 'many', head: 'Syrup', q: 'Corn syrup, the BR by-product, and the flavour kit. Select every row that belongs.',
        good: 'Joint production in two rows: BR makes syrup (w ≤ 6·n_{BR} + I_{SYR}), and the syrup enters the corn-syrup balance on the supply side.',
        ph: '      syrup rows ???',
        cards: [
          { id: 'y-cs', ok: true, text: '4·n_{HC} ≤ b_{CS} + w + I_{CS}   (corn syrup: bought, recycled or stocked)',
            line: '4·n_{HC} ≤ b_{CS} + w + I_{CS}                (corn syrup)',
            miss: 'HC needs 4 kg of corn syrup per batch, and nothing says where it comes from.' },
          { id: 'y-syr', ok: true, text: 'w ≤ 6·n_{BR} + I_{SYR}   (syrup left by rock candy)',
            line: 'w ≤ 6·n_{BR} + I_{SYR}                        (by-product SYR)',
            miss: 'w is free syrup, but only as much as the BR tanks leave behind: 6 kg per batch, plus any stored.' },
          { id: 'y-fc', ok: true, text: '0.06·n_{HC} + 0.02·n_{BR} ≤ b_{FC} + I_{FC}   (flavour kit)',
            line: '0.06·n_{HC} + 0.02·n_{BR} ≤ b_{FC} + I_{FC}   (flavour kit)',
            miss: 'Both candies need a little flavour-and-colour kit, and it costs $45/kg.' },
          { id: 'y-nosyr', ok: false, tag: 'MD-BYPRODUCT-LOST', text: '4·n_{HC} ≤ b_{CS} + I_{CS}',
            why: 'Right for a kitchen that pours the mother syrup away. Here the 6 kg per BR batch would be wasted while you pay $2.20/kg for corn syrup.' },
          { id: 'y-sign', ok: false, tag: 'MD-BYPRODUCT-SIGN', text: '4·n_{HC} + 6·n_{BR} ≤ b_{CS} + I_{CS}',
            why: 'Sign flipped: this treats BR\'s syrup as corn syrup consumed. BR produces 6 kg; what a process produces goes on the supply side of a balance.' },
          { id: 'y-hc', ok: false, tag: 'MD-BYPRODUCT-SRC', text: 'w ≤ 6·n_{HC}',
            why: 'The syrup is the mother liquor of the rock-candy tanks, not of hard candy.' },
          { id: 'y-eq', ok: false, tag: 'MD-EQ', text: 'w = 6·n_{BR}',
            why: '"=" forces you to use all fresh syrup this week. With few HC batches that is infeasible, or it forces extra HC. Unused syrup keeps: use ≤.' }
        ] },
      { id: 'mkt', kind: 'one', head: 'Market', q: 'How much can we sell?',
        ph: '      market rows ???',
        cards: [
          { id: 'm-ok', ok: true, text: 'yld_{p}·n_{p} ≤ D̂_{p}   ∀p ∈ P   (forecast at your prices)',
            line: 'yld_{p}·n_{p} ≤ D̂_{p}        ∀p ∈ P           (forecast)',
            why: 'Revenue π̂·yld·n is only real up to what the market will take at that price. One row per product. (The Professor writes it with a sales variable: s_{p} ≤ yld_{p}·n_{p} and s_{p} ≤ D̂_{p}, so a last batch that only partly sells still counts what it sells; with whole batches the two forms can differ by one batch.)' },
          { id: 'm-none', ok: false, tag: 'MD-NODEMAND', text: 'no market row: whatever we cook will sell',
            why: 'Then the LP cooks to capacity whatever the price, and the post-mortem shows unsold crates. The forecast is a constraint.' },
          { id: 'm-ge', ok: false, tag: 'M-01', text: 'yld_{p}·n_{p} ≥ D̂_{p}   ∀p ∈ P',
            why: '≥ forces you to cover the whole forecast even when a batch costs more than it earns — or makes the model infeasible when the kitchen is too small.' },
          { id: 'm-sum', ok: false, tag: 'MD-AGG', text: 'Σ_{p} yld_{p}·n_{p} ≤ Σ_{p} D̂_{p}',
            why: 'Pooling the markets lets the model sell 60 kg of rock candy to hard-candy buyers. One row per product.' }
        ] }
    ],
    done: 'Model complete. Every line has a meaning and a unit. The cook desk is open — and when the Professor is unlocked, this is the model it will solve.'
  };

  // ------------------------------------------------------------------ ship desk (Hitchcock / balanced transport)
  var ship = {
    id: 'ship',
    title: 'The transport model: from the kitchen to the corners',
    mentor: 'Ben',
    brief: 'Candy in the freezer earns nothing. Write the shipping week as a transport problem: supply rows (where stock sits), demand columns (the four territories: Dulce Springs N1, Alcott N3, Las Brasas N4, Santa Rosalia N12), and a cost per kg on each cell. ' +
      'If you have more candy than the corners will buy, the rest must go somewhere in the tableau.',
    sets: ['S = stock locations (rows i)      T = {N1, N3, N4, N12} (columns j)'],
    params: ['a_{i} kg on hand at i     b_{j} forecast kg at j     c_{ij} ¢/kg on the cheapest road i→j (10¢ × km, exactly what the books charge)'],
    slots: [
      { id: 'tvars', kind: 'one', head: 'Variables', q: 'What do we decide?', ph: 'Variables   ???',
        cards: [
          { id: 't-x', ok: true, text: 'x_{ij} ≥ 0 = kg shipped from location i to territory j',
            line: 'x_{ij} ≥ 0   kg shipped from i ∈ S to j ∈ T ∪ {dummy}',
            why: 'One variable per cell of the tableau: origin and destination both matter, because the cost does.' },
          { id: 't-xj', ok: false, tag: 'MD-AGG', text: 'x_{j} ≥ 0 = kg delivered to territory j',
            why: 'Without the origin you cannot price the trip: 1 kg from Copper Flats to Dulce Springs (47 km) costs more than to Las Brasas (27 km).' },
          { id: 't-bin', ok: false, tag: 'MD-BINARY', text: 'x_{ij} ∈ {0, 1} = do we drive from i to j?',
            why: 'That decides whether a road is used, not how much travels on it. The transport model ships kg.' },
          { id: 't-van', ok: false, tag: 'M-21', text: 'N_{ij} = x_{ij} / 300 vans on (i;j)',
            why: 'A van count must be a whole number (N_{ij} ∈ ℤ, x_{ij} ≤ 300·N_{ij}). x/300 gives half-vans. In M0 the books charge freight per kg (c_{ij} = 10¢ × road km, the number in each cell), so no van count is needed; counting vans with a cost per run is a fixed-charge model (M1).' }
        ] },
      { id: 'tsup', kind: 'one', head: 'Supply', q: 'Supply rows (one per row i of the tableau)', ph: 's.t.  supply ???',
        cards: [
          { id: 'ts-ok', ok: true, text: 'Σ_{j} x_{ij} = a_{i}   ∀i ∈ S   (row sums, dummy included)',
            line: 'Σ_{j∈T∪{d}} x_{ij} = a_{i}         ∀i ∈ S   (supply rows)',
            why: 'Each row ships out exactly what it holds; whatever is not sold goes to the dummy column.' },
          { id: 'ts-idx', ok: false, tag: 'M-35', text: 'Σ_{i} x_{ij} = a_{i}   ∀i ∈ S',
            why: 'The sum runs over the wrong index: Σ over i is a column sum, and i is then both summed and fixed. A supply row sums across the territories j.' },
          { id: 'ts-agg', ok: false, tag: 'MD-AGG', text: 'Σ_{i} Σ_{j} x_{ij} = Σ_{i} a_{i}',
            why: 'One pooled row lets a location ship stock it does not have, as long as the total matches. One row per supply location.' }
        ] },
      { id: 'tdem', kind: 'one', head: 'Demand', q: 'Demand columns (one per territory j)', ph: '      demand ???',
        cards: [
          { id: 'td-ok', ok: true, text: 'Σ_{i} x_{ij} = b_{j}   ∀j ∈ T',
            line: 'Σ_{i∈S} x_{ij} = b_{j}              ∀j ∈ T   (demand columns)',
            why: 'Each territory receives its forecast. Column sums over the rows i.' },
          { id: 'td-idx', ok: false, tag: 'M-35', text: 'Σ_{j} x_{ij} = b_{j}   ∀j ∈ T',
            why: 'Wrong index again: summing over j inside a row for j. A demand column sums down the rows i.' },
          { id: 'td-ge', ok: false, tag: 'MD-EQ', text: 'Σ_{i} x_{ij} ≥ Σ_{j} b_{j}   ∀j ∈ T',
            why: 'This asks every territory to take the whole county\'s demand. One column, one b_{j}.' }
        ] },
      { id: 'tdum', kind: 'one', head: 'Dummy', q: 'Supply Σa_{i} is larger than demand Σb_{j}. How do we balance the tableau?', ph: '      balance ???',
        cards: [
          { id: 'tm-ok', ok: true, text: 'Add a dummy column d ("carry over"), b_{d} = Σa_{i} − Σb_{j}, cost c_{id} = 0',
            line: 'dummy column d "carry over": b_{d} = Σ_{i} a_{i} − Σ_{j} b_{j},  c_{id} = 0',
            why: 'The dummy collects the surplus at zero cost: it is the stock that stays in the freezer. Now Σ supply = Σ demand, the form NWC and MODI need.' },
          { id: 'tm-none', ok: false, tag: 'M-14', text: 'No dummy: the extra candy is not our problem',
            why: 'Then the "=" supply rows cannot all hold. Where do the extra kg go? The tableau must balance before NWC can start.' },
          { id: 'tm-cost', ok: false, tag: 'M-14', text: 'Dummy column with the highest cost of its row',
            why: 'Carrying over costs nothing to ship. A non-zero dummy cost changes which real cells look cheap and distorts the MODI potentials.' },
          { id: 'tm-row', ok: false, tag: 'M-14', text: 'Add a dummy row (a fake supply location)',
            why: 'A dummy row is for the opposite case, demand larger than supply (it marks unmet demand). Here the surplus is on the supply side, so the dummy is a column.' },
          { id: 'tm-all', ok: false, tag: 'M-14', text: 'Dummy column with b_{d} = Σa_{i}',
            why: 'Then the tableau is still unbalanced (demand now exceeds supply). The dummy takes only the difference Σa − Σb.' }
        ] },
      { id: 'tobj', kind: 'one', head: 'Objective', q: 'What do we want?', ph: 'min F = ???',
        cards: [
          { id: 'to-ok', ok: true, text: 'min F = Σ_{i} Σ_{j} c_{ij}·x_{ij}',
            line: 'min F = Σ_{i∈S} Σ_{j∈T∪{d}} c_{ij}·x_{ij}',
            why: 'Total shipping cost: cost per kg times kg, summed over every cell (the dummy cells add 0).' },
          { id: 'to-km', ok: false, tag: 'MD-OBJ-UNIT', text: 'min F = Σ_{i} Σ_{j} km_{ij}',
            why: 'A sum of distances ignores how much travels: shipping 1 kg would cost as much as 100 kg. Multiply cost by x_{ij}.' },
          { id: 'to-max', ok: false, tag: 'MD-OBJ-DIR', text: 'max F = Σ_{i} Σ_{j} c_{ij}·x_{ij}',
            why: 'Maximising cost sends every kg on the longest road. Costs are minimised.' },
          { id: 'to-j', ok: false, tag: 'MD-AGG', text: 'min F = Σ_{j} c_{j}·x_{ij}',
            why: 'A cost per territory regardless of origin, and i is left uncontrolled (GAMS would stop with error 149). The cost belongs to the cell (i;j).' }
        ] }
    ],
    done: 'Balanced transport model. Start with the north-west corner, then let MODI (u_{i} + v_{j} = c_{ij} on basic cells, f_{ij} = u_{i} + v_{j} − c_{ij}) tell you which empty cell improves the plan.'
  };

  // the same slot for a week where demand exceeds supply (Σb > Σa): the Model Desk picks the variant from this week's tableau
  var tdumShort = { id: 'tdum', kind: 'one', head: 'Dummy', q: 'Demand Σb_{j} is larger than supply Σa_{i}. How do we balance the tableau?', ph: '      balance ???',
    cards: [
      { id: 'tm-ok', ok: true, text: 'Add a dummy row d ("shortfall"), a_{d} = Σb_{j} − Σa_{i}',
        line: 'dummy row d "shortfall": a_{d} = Σ_{j} b_{j} − Σ_{i} a_{i}   (demand nobody serves)',
        why: 'The dummy row supplies the kg you do not have: whatever it "ships" to a town is demand left unserved. Now Σ supply = Σ demand. Its cost is the price you lose per kg there; with equal prices in every town that is the same everywhere, so it can be written as 0.' },
      { id: 'tm-none', ok: false, tag: 'M-14', text: 'No dummy: the missing candy is not our problem',
        why: 'Then the "=" demand columns cannot all hold. The tableau must balance before NWC can start.' },
      { id: 'tm-col', ok: false, tag: 'M-14', text: 'Add a dummy column ("carry over")',
        why: 'A dummy column is for the opposite case, supply larger than demand (stock you keep). Here demand is the larger side, so the dummy is a row.' },
      { id: 'tm-all', ok: false, tag: 'M-14', text: 'Dummy row with a_{d} = Σb_{j}',
        why: 'Then supply now exceeds demand. The dummy takes only the difference Σb − Σa.' }
    ] };

  // ------------------------------------------------------------------ Logbook cards
  var logbook = [
    { id: 'lp-formulation', concept: 'LP formulation', title: 'Decide, want, obey',
      front: 'Name the four parts of an LP model and a check for each.',
      back: 'Variables (what you control, one per thing that differs), domains (≥ 0, integer?), objective (one unit: $), constraints (one row per resource, each in its own unit, ≤ for capacities). Check: test (0;0) for direction; read every coefficient against the recipe.',
      formula: 'max F = Σ_{j} c_{j}x_{j}  s.t.  Σ_{j} a_{ij}x_{j} ≤ b_{i} ∀i,  x ≥ 0', topic: 'LP basics; typical exercise "the empty van"' },
    { id: 'integer-rounding', concept: 'Integer batches', title: 'Do not round the relaxation',
      front: 'The LP says n_{BR} = 2.6. Why not cook 3?',
      back: 'Rounding can violate a row (only 2 tanks) or miss the integer optimum. Keep n integer and use branch and bound; the relaxation is an upper bound for a max problem.',
      topic: 'integer programming; misconception M-08' },
    { id: 'shadow-price', concept: 'Shadow prices', title: 'What is one more kg of sugar worth?',
      front: 'Your sugar row has a shadow price of exactly $7.00/kg, the price the smuggler charges. Is sugar your bottleneck?',
      back: 'No. Buying is inside the model and the smuggler still had sugar, so one more kg in stock only saves the $7 you would pay for it: the dual of a balance row with an open purchase column equals the marginal purchase price. If the border closed (no seller left), the dual would jump to what a kg earns in candy, and then a seller asking less than that is a deal. A shadow price of 0 means the resource is idle (slack > 0). Complementary slackness: slack · dual = 0.',
      formula: 'π_{i} = ∂F*/∂b_{i};   s_{i}·π_{i} = 0', topic: 'duality; §8.3 of the economy file' },
    { id: 'byproduct', concept: 'By-product / joint production', title: 'One batch, two outputs',
      front: 'Each BR batch yields 12 kg of crystal and 6 kg of syrup that replaces corn syrup. How do you model it?',
      back: 'Add a column w (syrup used) and a balance row w ≤ 6·n_{BR} + I_{SYR}; let w enter the corn-syrup row on the supply side: 4·n_{HC} ≤ b_{CS} + w + I_{CS}. The syrup is free (already paid for in BR\'s sugar); its shadow price is what one more kg of syrup saves you.',
      formula: '4·n_{HC} ≤ b_{CS} + w + I_{CS},  w ≤ 6·n_{BR} + I_{SYR}', topic: '[OWN] extension of the classic product mix' },
    { id: 'transport', concept: 'Transport problem', title: 'Rows supply, columns demand',
      front: 'Write the balanced transport model.',
      back: 'x_{ij} ≥ 0; min Σ c_{ij}x_{ij}; Σ_{j} x_{ij} = a_{i} (rows); Σ_{i} x_{ij} = b_{j} (columns). If Σa > Σb add a dummy column with cost 0 and b_{d} = Σa − Σb; if Σb > Σa a dummy row. A basic solution has m + n − 1 basic cells.',
      formula: 'min Σ_{i}Σ_{j} c_{ij}x_{ij}  s.t. Σ_{j} x_{ij} = a_{i}, Σ_{i} x_{ij} = b_{j}', topic: 'transport problem; typical exercise; misconception M-14' },
    { id: 'nwc', concept: 'North-west corner rule', title: 'Start top-left, never think',
      front: 'How does the north-west corner rule build a first plan?',
      back: 'Start in cell (1,1). Ship min(a_{i}, b_{j}); cross out the exhausted row or column (only one, even on a tie — write an explicit 0 basic cell then) and move right or down. It ignores costs: fast and feasible, rarely cheap.',
      topic: 'transport problem; misconceptions M-15, M-16' },
    { id: 'modi', concept: 'MODI method', title: 'Potentials and the stop rule',
      front: 'Compute f_{21} for u = (2,5,5), v = (0,1,−2,−5) and c_{21} = 4.',
      back: 'f_{21} = u_{2} + v_{1} − c_{21} = 5 + 0 − 4 = +1 > 0, so cell (2,1) improves the plan. Set v_{1} = 0, solve u_{i} + v_{j} = c_{ij} on basic cells; f_{ij} = u_{i} + v_{j} − c_{ij} on non-basic cells. Stop when all f ≤ 0. Shift Δ = min over the "−" corners of the zig-zag path.',
      formula: 'f_{ij} = u_{i} + v_{j} − c_{ij};  stop if all f_{ij} ≤ 0', topic: 'transport problem; misconceptions M-17, M-18, M-19' },
    { id: 'nwc-vs-cost', concept: 'Transport problem', title: 'Near before far',
      front: 'Why ship to Las Brasas (27 km) before Santa Rosalia (52 km) when both pay the same?',
      back: 'At equal prices the cheaper cell earns more per kg. MODI will show f > 0 on the near cell while a far cell is basic. Shipping far while near demand is unmet costs money every week.',
      topic: 'transport problem (cost-aware start vs NWC)' },
    { id: 'price-floor', concept: 'Contribution margin', title: 'Price below cost',
      front: 'One kg of BR costs about $5.00 in sugar (20 kg at $3.00 per 12 kg batch) plus $3.70 in hours, flavour kit and packaging. Is $8/kg a good price?',
      back: 'No: every kg sold below its variable cost loses money, and the LP would not cook it (reduced cost > 0). Price at or above variable cost, then let the forecast tell you how much sells.',
      topic: 'LP reduced costs' }
  ];

  // ------------------------------------------------------------------ mistake detectors (post-mortem)
  // Field names refer to the frozen Report shape (CONTRACTS_M0 §3). Quantities in dag, money in cents.
  var detectors = [
    { id: 'D-IDLE-SUGAR', layer: 'cook', card: 'shadow-price',
      test: 'report.shadow.SUG > 0 AND the player ended the week with SUG stock at the kitchen node (inv.N5.SUG ≥ 1000 dag) that a feasible extra batch could have used (stove, crew and tank slack allow one more batch of some product).',
      text: 'You left {kg} kg of sugar idle while your own model priced sugar at {shadow}/kg. A resource with a positive shadow price should be used up: one more batch of {product} was possible.' },
    { id: 'D-SMUG-BEFORE-LEGAL', layer: 'buy', card: 'lp-formulation',
      test: 'plan.buy has SUG from src "smugA" with q > 0 AND total SUG bought from src "legal" < 4000 dag (40 kg ration not used up).',
      text: 'You bought {kgA} kg from Smuggler A while {kgLeft} kg of the $3.00 legal ration went unused. In the LP the cheaper source always fills first.' },
    { id: 'D-SYR-WASTE', layer: 'cook', card: 'byproduct',
      test: 'player bought CS (plan.buy item CS, q > 0) while SYR stock at the kitchen (start of week + produced.SYR) covered part of that need, i.e. min(q_CS, SYR available) ≥ 100 dag.',
      text: 'You paid for {kg} kg of corn syrup while {syr} kg of your own rock-candy syrup sat in the freezer. The by-product substitutes 1:1 and costs nothing.' },
    { id: 'D-TANK-IDLE', layer: 'cook', card: 'shadow-price',
      test: 'BR batches cooked < 2 (tanks) AND hindsight.plan cooks more BR than the player AND BR demand next week (forecast) exceeds BR stock + tanks.',
      text: 'Only {n} of 2 crystallisation tanks were used, yet the optimum on the same market cooked {nOpt} BR batches. A tank is the most valuable hour in the kitchen.' },
    { id: 'D-ROUNDED-LP', layer: 'cook', card: 'integer-rounding', tag: 'M-08',
      test: 'the player\'s cook plan equals the component-wise rounding of the LP relaxation AND differs from hindsight.plan.cook (the integer optimum) with gap > 0.',
      text: 'Your batches look like the LP answer rounded ({plan}). The integer optimum was {opt}. Rounding a relaxation is not branch and bound.' },
    { id: 'D-OVERCOOK', layer: 'cook', card: 'lp-formulation',
      test: 'for some product p: unsold stock of p (sum over nodes of report.unsold) > 25 % of produced.p AND produced.p > 0.',
      text: 'You cooked {kgMade} kg of {product} but {kgLeft} kg is still unsold. Did your model include the market row yld·n ≤ D̂?' },
    { id: 'D-FAR-SHIP', layer: 'ship', card: 'nwc-vs-cost',
      test: 'there are territories j (far) and k (near) with dist(N5,j) > dist(N5,k), the player shipped product p to j, and at k the sold quantity of p was limited by the player\'s delivered stock (sold[k][p].q ≥ delivered − 0 and sold < demand) — i.e. near demand unmet while shipping far.',
      text: 'You shipped {kgFar} kg of {product} to {far} ({kmFar} km) while {near} ({kmNear} km) ran out with buyers still waiting. Near cells first when the prices are alike.' },
    { id: 'D-SHIP-NO-DUMMY', layer: 'ship', card: 'transport', tag: 'M-14',
      test: 'total stock shipped out of N5 exceeded total forecast demand (Σ territories) AND unsold stock ended up in territories while the kitchen kept 0 of that product — the surplus was pushed into the market instead of a carry-over (dummy) column.',
      text: 'You shipped everything out — {kg} kg more than the corners would buy. In a balanced tableau that surplus goes to the dummy column "carry over" at zero cost.' },
    { id: 'D-PRICE-BELOW-COST', layer: 'price', card: 'price-floor',
      test: 'for some territory j and product p with sold q > 0: plan.price[j][p] < variable cost per kg of p (ingredients at this week\'s prices + stove $6/h + crew $25/h + packaging $0.50/kg, divided by yield). BR is the main case.',
      text: '{product} in {node} sold at {price}/kg, below its variable cost of {cost}/kg. Every kg sold there lost money.' },
    { id: 'D-PRICE-NO-SALE', layer: 'price', card: 'lp-formulation',
      test: 'for some territory j and product p: the player delivered q > 0 but sold[j][p].q = 0 (the price was above every buyer\'s reservation).',
      text: 'Nobody in {node} bought your {product} at {price}/kg. A price is part of the forecast your model trusts.' },
    { id: 'D-STOVE-BIND-CREW-IDLE', layer: 'cook', card: 'shadow-price',
      test: 'report.shadow.stoveH > 0 AND crew hours used ≤ 30 of 40 AND hindsight gap on the cook layer > 0.',
      text: 'The stove was the bottleneck (worth {shadow}/h) while {idle} crew hours stood idle. A mix with more {product} uses the crew instead of the stove.' }
  ];

  // ------------------------------------------------------------------ GAMS errors in plain language (Notebook)
  var gamsErrors = {
    2: 'A name was expected here. Labels like HC or N5 must be quoted when used as constants: n.up(\'BR\') = 2;',
    8: 'A bracket is not closed. Count the ( and ) on this line; every sum needs a pair.',
    36: 'An equation definition needs two dots after its name: write  name..  left =L= right ;',
    37: 'Inside an equation "=" is not allowed. Use =E= (equal), =L= (less or equal) or =G= (greater or equal).',
    65: 'This model has integer or binary variables, so it must be solved "using mip", not "using lp".',
    66: 'A symbol is used in the model but never received values. A parameter declared without /data/?',
    71: 'An equation was declared but never defined with "..". Every declared equation needs a definition.',
    96: 'Probably a missing ; at the end of the previous statement: the next keyword was read as part of it.',
    97: 'Explanatory text cannot start with $, = or "..". Most often the ; on the previous line is missing.',
    120: 'Unknown set. Declare it, or use alias(p,q) if you need a second name for the same set. The week data defines P, R and the kitchen set — check the spelling.',
    125: 'This index is already controlled, e.g. sum(p, …) inside an equation declared over (p). Use an alias or drop the sum.',
    140: 'Unknown symbol: the name was never declared. Check the spelling against the $include week data.',
    141: 'This symbol has no values yet. Variables have levels only after a solve; parameters need data.',
    143: 'After a solve, display needs a suffix: n.L (level) or stove.M (marginal = shadow price).',
    148: 'Wrong number of indices: the symbol is used with more or fewer indices than declared.',
    149: 'An index here is not controlled. Put it in the equation domain, e.g. bal(r).., or inside a sum.',
    160: 'A single label is expected here. Quote it: \'HC\'.',
    170: 'This element is not in the set. Check the spelling, and use a decimal point (1.5), not a comma (1,5).',
    184: 'This name already exists. GAMS ignores case, so N and n are the same symbol.',
    191: 'A quote is opened but not closed on this line.',
    256: 'The solve statement could not be analysed. Look at the error just before it.',
    257: 'The solve was not attempted because of earlier errors. Fix the first error first.',
    300: 'Two variables are multiplied. Only linear models (LP/MIP) can be solved: prices are data, not variables.',
    301: 'The objective must be a single free variable: declare it with "variable F ;", not positive or indexed.',
    303: 'The kitchen computer overheated: the model is too large or ran out of time. Tighten it (fewer variables, integer only where needed).',
    409: 'Probably a missing ; on the line before the marker, so the start of the next statement was not found.'
  };

  // ship desk for this week's balance: short = true (Σb > Σa) swaps the dummy slot for the dummy-row variant
  function shipDesk(short) {
    if (!short) return ship;
    var d = {}; Object.keys(ship).forEach(function (k) { d[k] = ship[k]; });
    d.slots = ship.slots.map(function (sl) { return sl.id === 'tdum' ? tdumShort : sl; });
    d.brief = ship.brief.replace('If you have more candy than the corners will buy, the rest must go somewhere in the tableau.', 'This week the corners want more candy than you have: the missing kg must show up somewhere in the tableau.');
    return d;
  }
  return { desks: { cook: cook, ship: ship }, shipDesk: shipDesk, logbook: logbook, detectors: detectors, gamsErrors: gamsErrors };
})();

if (typeof module !== 'undefined') module.exports = RC.content.lessons;
