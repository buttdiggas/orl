/* ROCK CANDY: Notebook (GAMS) templates per desk, and the canonical symbol list of each desk's injected
   `$include week` prelude (design/06_tech.md §1.5). RC.models.mix and RC.gams.bridge both use these names.
   Units in the prelude: kg, hours, dollars (2 decimals), never dag or cents. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.gams = RC.gams || {};
RC.gams.templates = (function () {
  // ---- cook desk: canonical prelude symbols (order = emission order in the prelude) ----
  var cookSymbols = {
    sets: [
      { name: 'p', labels: ['HC', 'BR'], text: 'products' },
      { name: 'r', labels: ['SUG', 'CS', 'FC', 'SYR'], text: 'raw materials (SYR = BR by-product, substitutes 1:1 for CS)' }
    ],
    params: [
      { name: 'a', dom: ['r', 'p'], text: 'kg of raw material r per batch of p' },
      { name: 'yield', dom: ['p'], text: 'kg of product per batch' },
      { name: 'byp', dom: ['p'], text: 'kg of SYR by-product per batch' },
      { name: 'stove', dom: ['p'], text: 'stove hours per batch' },
      { name: 'labour', dom: ['p'], text: 'labour hours per batch' },
      { name: 'tank', dom: ['p'], text: 'crystallisation tanks per batch (7 days)' },
      { name: 'opc', dom: ['p'], text: '$ operating cost per batch (stove energy + wages + packaging)' },
      { name: 'price', dom: ['p'], text: '$/kg forecast selling price (your draft prices, weighted by forecast kg; before freight)' },
      { name: 'dem', dom: ['p'], text: 'kg you can sell from new batches (HC: this week minus stock; BR: next week minus stock left over)' },
      { name: 'cost', dom: ['r'], text: '$/kg to buy beyond the ration (SUG = Smuggler A, CS/FC = grocery)' },
      { name: 'cap', dom: ['r'], text: 'kg you may buy beyond the ration this week (SYR = 0: cannot be bought)' },
      { name: 'stock', dom: ['r'], text: 'kg on hand at the kitchen' }
    ],
    scalars: [
      { name: 'capStove', text: 'stove hours this week' },
      { name: 'capLabour', text: 'labour hours this week' },
      { name: 'tanks', text: 'free crystallisation tanks' },
      { name: 'ration', text: 'kg of legal sugar available at rationPrice' },
      { name: 'rationPrice', text: '$/kg legal ration sugar' }
    ],
    output: { name: 'batches', dom: ['p'], required: true, text: 'integer batches cooked at K1' },
    optional: [
      { name: 'buy', dom: ['r'], text: 'kg bought beyond the ration (SUG from Smuggler A, CS/FC grocery)' },
      { name: 'legal', dom: [], text: 'kg of legal ration sugar bought' }
    ]
  };

  var cook = [
    '$include week',
    '* ---------------------------------------------------------------',
    '*  COOK DESK: the line above is replaced by this week\'s data:',
    '*   sets p (HC, BR) and r (SUG, CS, FC, SYR)',
    '*   a(r,p) kg per batch, yield(p) kg, byp(p) kg SYR by-product,',
    '*   stove(p), labour(p) hours, tank(p), opc(p) $ per batch,',
    '*   price(p) $/kg, dem(p) kg, cost(r) $/kg, cap(r) kg, stock(r) kg,',
    '*   capStove, capLabour, tanks, ration (kg), rationPrice ($/kg)',
    '*  The game reads batches.L after your Solve. buy.L and legal.L',
    '*  (if you keep them) become your shopping list.',
    '* ---------------------------------------------------------------',
    '',
    'Integer Variable batches(p)  batches cooked;',
    'Positive Variables',
    '    buy(r)    kg bought beyond the ration',
    '    legal     kg of ration sugar',
    '    sell(p)   kg sold;',
    'Free Variable profit;',
    '',
    'legal.up = ration;',
    '* buy(r) is capped by what the sellers have this week (cap of SYR = 0)',
    'buy.up(r) = cap(r);',
    '',
    'Equations obj, sugar, syrup, colour, stoveH, labourH, tankC, sales(p), market(p);',
    '',
    '* TODO 1: objective = revenue - ingredient cost - operating cost',
    '* obj..      profit =e= ... ;',
    '',
    '* TODO 2: sugar used <= stock + ration + bought',
    '* sugar..    sum(p, a(\'SUG\',p)*batches(p)) =l= ... ;',
    '',
    '* TODO 3: corn syrup used <= CS stock + CS bought + SYR stock + SYR made',
    '* syrup..    ... ;',
    '',
    '* TODO 4: food colouring, stove hours, labour hours, tanks',
    '* colour..   ... ;',
    '* stoveH..   ... ;',
    '* labourH..  ... ;',
    '* tankC..    ... ;',
    '',
    '* TODO 5: you can only sell what you make, and only what the market wants',
    '* sales(p).. sell(p) =l= ... ;',
    '* market(p)..sell(p) =l= ... ;',
    '',
    'Model cook /all/;',
    'Solve cook using mip maximizing profit;',
    'Display batches.l, buy.l, legal.l;',
    ''
  ].join('\n');

  // reference solution (tests, hints). Same line layout idea as the starter.
  var cookSolution = [
    '$include week',
    '* reference cook model',
    'Integer Variable batches(p);',
    'Positive Variables buy(r), legal, sell(p);',
    'Free Variable profit;',
    'legal.up = ration;',
    'buy.up(r) = cap(r);',
    'Equations obj, sugar, syrup, colour, stoveH, labourH, tankC, sales(p), market(p);',
    'obj..      profit =e= sum(p, price(p)*sell(p)) - sum(r, cost(r)*buy(r)) - rationPrice*legal - sum(p, opc(p)*batches(p));',
    "sugar..    sum(p, a('SUG',p)*batches(p)) =l= stock('SUG') + legal + buy('SUG');",
    "syrup..    sum(p, a('CS',p)*batches(p)) =l= stock('CS') + buy('CS') + stock('SYR') + sum(p, byp(p)*batches(p));",
    "colour..   sum(p, a('FC',p)*batches(p)) =l= stock('FC') + buy('FC');",
    'stoveH..   sum(p, stove(p)*batches(p)) =l= capStove;',
    'labourH..  sum(p, labour(p)*batches(p)) =l= capLabour;',
    'tankC..    sum(p, tank(p)*batches(p)) =l= tanks;',
    'sales(p).. sell(p) =l= yield(p)*batches(p);',
    'market(p)..sell(p) =l= dem(p);',
    'Model cook /all/;',
    'Solve cook using mip maximizing profit;',
    'Display batches.l, buy.l, legal.l;',
    ''
  ].join('\n');

  return { cookSymbols: cookSymbols, cook: cook, cookSolution: cookSolution };
})();
if (typeof module !== 'undefined') module.exports = RC.gams.templates;
