/* CONSTRAINED — The Machine Room: AURA's GAMS school (punch-card tickets G1–G13 + sandbox).
   Every ticket re-uses a model the player already solved by hand in an episode, with original
   Kranich-world data (Hafenstadt depots, market towns, the coast road). Expected values are
   re-solved with js/gams/interpreter.js and pinned in tests/machineroom.check.js.
   Exposes G.screens.machine, G.gamsLessons (plain array) and G.gamsCheck(lesson, src, res). */
(function () {
  'use strict';
  function g() { return Array.prototype.slice.call(arguments).join('\n') + '\n'; }

  // ------------------------------------------------------------------ story data (used by briefs and result texts)
  var TOWN = { hafen: 'Hafenstadt', muehl: 'Mühlbrück', kranz: 'Kranzfeld', ostmoor: 'Ostmoor', lindgrund: 'Lindgrund', seehalde: 'Seehalde', birkenweil: 'Birkenweil', tannwiese: 'Tannwiese',
    nordhof: 'Nordhof', suedkai: 'Südkai', westrand: 'Westrand', moor: 'Moorkreuz', brueck: 'Brückendorf', faehre: 'Fährhaus (ferry)', kai: 'Kaistraße', wald: 'Waldeck', falken: 'Falkenrode hub' };
  var DEPOTS = ['hafen', 'muehl', 'kranz'], TOWNS = ['ostmoor', 'lindgrund', 'seehalde', 'birkenweil', 'tannwiese'], SITES = ['nordhof', 'suedkai', 'westrand'];

  // ---- Episode 1's truck (same numbers as the episode: 5 spaces, 9 t, €20 / €30 per pallet)
  var TRUCK_HEAD = g(
    'set k  pallet kinds on offer   /light, heavy/',
    '    r  limits of the truck     /space, weight/ ;',
    'parameter pay(k)  euro per pallet          /light 20, heavy 30/',
    '          cap(r)  what the truck can take  /space 5, weight 9/ ;');
  var TRUCK_USE_LIST = g(
    'parameter use(r,k)  how much of limit r one pallet of kind k needs',
    '          /space.light 1, space.heavy 1, weight.light 1, weight.heavy 3/ ;');
  var TRUCK_USE_TABLE = g(
    'table use(r,k)  how much of limit r one pallet of kind k needs',
    '           light   heavy',
    'space        1       1',
    'weight       1       3 ;');
  var TRUCK_TAIL = g(
    'positive variable load(k)  pallets of kind k on the truck ;',
    'variable profit  euro earned tonight ;',
    'equations earn, limit(r) ;',
    'earn..      profit =E= sum(k, pay(k)*load(k)) ;',
    'limit(r)..  sum(k, use(r,k)*load(k)) =L= cap(r) ;',
    'model truck2 /all/ ;',
    'solve truck2 maximizing profit using lp ;');

  // ---- Episode 4's transport problem, grown to three depots and five market towns (crates, € per crate)
  var NET_HEAD = g(
    'set d  Kranich depots  /hafen, muehl, kranz/',
    '    m  market towns    /ostmoor, lindgrund, seehalde, birkenweil, tannwiese/ ;',
    'parameter stock(d)  crates on hand at depot d  /hafen 420, muehl 380, kranz 300/',
    '          order(m)  crates ordered by town m',
    '          /ostmoor 180, lindgrund 260, seehalde 210, birkenweil 150, tannwiese ORDER_T/ ;');
  var NET_EUR = g(
    'table eur(d,m)  freight in euro per crate',
    '         ostmoor  lindgrund  seehalde  birkenweil  tannwiese',
    'hafen      1.20     2.60       3.10      1.90        2.40',
    'muehl      2.80     1.10       1.70      2.30        3.00',
    'kranz      3.40     2.90       1.30      2.70        1.60 ;');
  var NET_KM = g(
    'table km(d,m)  road distance in km',
    '         ostmoor  lindgrund  seehalde  birkenweil  tannwiese',
    'hafen       80      220        270       150         200',
    'muehl      240       70        130       190         260',
    'kranz      300      250         90       230         120 ;',
    'scalars fee    loading fee in euro per crate      /0.40/',
    '        perkm  driving cost in euro per crate-km  /0.01/ ;',
    'parameter eur(d,m)  freight in euro per crate ;');
  var NET_MODEL_DECL = g(
    'positive variable ship(d,m)  crates sent from depot d to town m ;',
    'variable bill  total freight in euro ;',
    'equations freight, out(d), arrive(m) ;');
  var NET_MODEL_DEF = g(
    'freight..    bill =E= sum((d,m), eur(d,m)*ship(d,m)) ;',
    'out(d)..     sum(m, ship(d,m)) =L= stock(d) ;',
    'arrive(m)..  sum(d, ship(d,m)) =G= order(m) ;');
  var NET_SOLVE = g(
    'model bakery /all/ ;',
    'solve bakery minimizing bill using lp ;',
    'display bill.l, ship.l, arrive.m ;');
  function net(t) { return NET_HEAD.replace('ORDER_T', String(t)); }
  var WISHES = g("ship.up('kranz','seehalde') = 0 ;", "ship.lo('hafen','tannwiese') = 100 ;", "ship.fx('muehl','ostmoor') = 50 ;");

  // ---- Episode 3's accept-or-reject decision: contracts for the night train wagon (k€, t)
  var WAGON_HEAD = g(
    'set c  contracts offered for the night train  /k1*k6/ ;',
    'parameter gain(c)  revenue in k-euro  /k1 24, k2 30, k3 36, k4 14, k5 21, k6 17/',
    '          tons(c)  weight in tonnes   /k1 7,  k2 9,  k3 12, k4 5,  k5 8,  k6 6/ ;',
    'scalars wagon  payload of the wagon in tonnes  /20/',
    '        slots  contracts the yard can shunt    /3/ ;');
  var WAGON_EQS = g(
    'variable worth  revenue of the wagon in k-euro ;',
    'equations income, payload, shunt ;',
    'income..   worth =E= sum(c, gain(c)*take(c)) ;',
    'payload..  sum(c, tons(c)*take(c)) =L= wagon ;',
    'shunt..    sum(c, take(c)) =L= slots ;',
    'model wagonplan /all/ ;');
  var WAGON = { gain: { k1: 24, k2: 30, k3: 36, k4: 14, k5: 21, k6: 17 }, tons: { k1: 7, k2: 9, k3: 12, k4: 5, k5: 8, k6: 6 } };

  // ---- Episode 6's location question: which depot sites to open (k€/year, pallets per week)
  function sitesHead(tann) {
    return g(
      'set w  candidate depot sites  /nordhof, suedkai, westrand/',
      '    b  branch towns           /ostmoor, lindgrund, seehalde, birkenweil, tannwiese/ ;',
      'parameter rent(w)  fixed cost in k-euro per year if site w opens  /nordhof 90, suedkai 140, westrand 110/',
      '          room(w)  pallets per week site w can handle             /nordhof 30, suedkai 40, westrand 25/',
      '          need(b)  pallets per week branch b needs',
      '          /ostmoor 12, lindgrund 9, seehalde 14, birkenweil 8, tannwiese ' + tann + '/ ;',
      'table haul(w,b)  k-euro per year to supply one pallet per week',
      '          ostmoor  lindgrund  seehalde  birkenweil  tannwiese',
      'nordhof      2         4         7          3           6',
      'suedkai      5         3         2          6           3',
      'westrand     6         5         4          2           2 ;',
      'scalar bigM  more pallets than any site could ever send  /100/ ;',
      'positive variable flow(w,b)  pallets per week from site w to branch b ;',
      'binary variable open(w)  1 if site w is opened ;',
      'variable yearly  total cost in k-euro per year ;',
      'equations totalcost, capacity(w), supply(b), onlyifopen(w,b) ;');
  }
  var SITES_EQS = g(
    'totalcost..        yearly =E= sum(w, rent(w)*open(w)) + sum((w,b), haul(w,b)*flow(w,b)) ;',
    'capacity(w)..      sum(b, flow(w,b)) =L= room(w) ;',
    'supply(b)..        sum(w, flow(w,b)) =G= need(b) ;',
    'onlyifopen(w,b)..  flow(w,b) =L= bigM*open(w) ;',
    'model depots /all/ ;',
    'solve depots minimizing yearly using mip ;',
    'display yearly.l, open.l, flow.l ;');
  var RENT = { nordhof: 90, suedkai: 140, westrand: 110 };

  // ---- Episode 9's shortest path as a flow model: the coast road with a ferry refund (€)
  function coastHead(refund, wf) {
    return g(
      'set n  junctions on the coast road  /hafen, moor, brueck, faehre, kai, wald, falken/',
      '    start(n)  where the truck leaves  /hafen/',
      '    goal(n)   where it must arrive    /falken/ ;',
      'alias (n, nn) ;',
      'set road(n,nn)  one-way roads that exist',
      '    /hafen.(moor, brueck), moor.(brueck, faehre, wald), brueck.(faehre, kai),',
      '     faehre.(kai, wald), kai.falken, wald.falken/ ;',
      'parameter toll(n,nn)  euro for one trip on that road incl. fuel and tolls',
      '    /hafen.moor 4, hafen.brueck 6, moor.brueck 3, moor.faehre 8, moor.wald 9,',
      '     brueck.faehre 5, brueck.kai 7, faehre.kai ' + refund + ', faehre.wald 4, kai.falken 5, wald.falken ' + wf + '/ ;');
  }
  var COAST_DECL = g(
    'binary variable drive(n,nn)  1 if the truck uses the road from n to nn ;',
    'variable euros  cost of the whole trip ;',
    'equations trip, balance(n) ;');
  var COAST_DEF = g(
    'trip..        euros =E= sum(road(n,nn), toll(n,nn)*drive(n,nn)) ;',
    'balance(n)..  sum(nn$road(n,nn), drive(n,nn)) - sum(nn$road(nn,n), drive(nn,n)) =E= 1$start(n) - 1$goal(n) ;',
    'model coastroute /all/ ;',
    'solve coastroute minimizing euros using mip ;',
    'display euros.l, drive.l ;');
  var ROADS = [['hafen', 'moor', 4], ['hafen', 'brueck', 6], ['moor', 'brueck', 3], ['moor', 'faehre', 8], ['moor', 'wald', 9], ['brueck', 'faehre', 5], ['brueck', 'kai', 7], ['faehre', 'kai', -3], ['faehre', 'wald', 4], ['kai', 'falken', 5], ['wald', 'falken', 6]];

  var PLAN_G5 = [[['hafen', 'ostmoor'], 180], [['hafen', 'birkenweil'], 150], [['hafen', 'tannwiese'], 30], [['muehl', 'lindgrund'], 260], [['muehl', 'seehalde'], 120], [['kranz', 'seehalde'], 90], [['kranz', 'tannwiese'], 210]];
  var PLAN_A = [[['hafen', 'ostmoor'], 180], [['hafen', 'birkenweil'], 150], [['hafen', 'tannwiese'], 90], [['muehl', 'lindgrund'], 260], [['muehl', 'seehalde'], 120], [['kranz', 'seehalde'], 90], [['kranz', 'tannwiese'], 210]];

  // ------------------------------------------------------------------ reference cards (syntax reminders, own wording)
  var REF = {
    skeleton: 'scalar  cap  text  /5/ ;\npositive variables a, b ;\nvariable  z  goal (plain = free) ;\nequations e1, e2 ;\ne1..  z =E= 2*a + 3*b ;\ne2..  a + b =L= cap ;\nmodel mdl /all/ ;\nsolve mdl maximizing z using lp ;\ndisplay z.l, a.l ;',
    sets: 'set k /light, heavy/ ;\nparameter pay(k) /light 20, heavy 30/ ;\nparameter use(r,k) /space.light 1/ ;\nlimit(r)..  sum(k, use(r,k)*load(k)) =L= cap(r) ;',
    table: 'table use(r,k)  text\n          light  heavy\nspace       1      1\nweight      1      3 ;\n* numbers stand under their column label\ndisplay limit.m ;   * .m = worth of +1 unit',
    errors: '409 / 96  ; missing on an earlier line\n36   .. missing after the equation name\n37   = used instead of =E= / =L= / =G=\n148/149  index used but not in the domain\n143  display load  ->  display load.l',
    transport: 'sum((d,m), eur(d,m)*ship(d,m))   * both indices\nout(d)..     sum(m, ship(d,m)) =L= stock(d) ;\narrive(m)..  sum(d, ship(d,m)) =G= order(m) ;\nsolve mdl minimizing bill using lp ;',
    bounds: "eur(d,m) = fee + km(d,m)*perkm ;  * all 15 at once\nship.up('kranz','seehalde') = 0 ;   * at most\nship.lo('hafen','tannwiese') = 100 ; * at least\nship.fx('muehl','ostmoor') = 50 ;   * exactly",
    mip: 'binary variable take(c) ;\nsolve mdl maximizing worth using mip ;\n* binary + "using lp"  ->  Error 65\n* rmip = same model with integrality dropped',
    sites: 'binary variable open(w) ;\nyearly =E= sum(w, rent(w)*open(w)) + sum((w,b), haul(w,b)*flow(w,b))\nonlyifopen(w,b)..  flow(w,b) =L= bigM*open(w) ;\nsolve mdl minimizing yearly using mip ;',
    sp: 'alias (n, nn) ;\nset road(n,nn) /hafen.(moor, brueck), kai.falken/ ;\nsum(road(n,nn), toll(n,nn)*drive(n,nn))\nsum(nn$road(n,nn), drive(n,nn))   * real roads only\n1$start(n)            * 1 if n is in start, else 0',
    drill: 'sets -> parameters / tables / scalars\n-> variables (goal variable plain, i.e. free)\n-> equations: declare names, then define with ..\n-> model -> solve (lp, or mip with binaries) -> display'
  };

  // ------------------------------------------------------------------ the tickets
  var G1_SOLUTION = g(
    '* Ticket G1: the Episode 1 truck, typed in for AURA',
    'scalars places  free pallet spaces on the truck  /5/',
    '        tonnes  free payload in tonnes           /9/ ;',
    'positive variables light, heavy ;',
    'variable profit  euro earned tonight ;',
    'equations earn, spaces, payload ;',
    'earn..     profit =E= 20*light + 30*heavy ;',
    'spaces..   light + heavy =L= places ;',
    'payload..  light + 3*heavy =L= tonnes ;',
    'model truck /all/ ;',
    'solve truck maximizing profit using lp ;',
    'display profit.l, light.l, heavy.l ;');
  var G1_STARTER = g(
    '* Ticket G1: the Episode 1 truck, typed in for AURA',
    'scalars places  free pallet spaces on the truck  /5/',
    '        tonnes  free payload in tonnes           /9/ ;',
    'positive variables light, heavy ;',
    'variable profit  euro earned tonight ;',
    'equations earn, spaces, payload ;',
    '* write the three definitions here:  name..  left  =E=/=L=/=G=  right ;',
    '',
    'model truck /all/ ;',
    '* then the solve line and the display line',
    '');

  // "We do" card: AURA's punch-card layout, partly filled; every ___ is a blank to fill.
  var G2_STARTER = g(
    '* ================= KRANICH PUNCH CARD 2 =================',
    '* Same truck as G1, but the numbers now live in DATA and the',
    '* rules are written once for every pallet kind and every limit.',
    '* AURA reads top to bottom: a name must exist before it is used.',
    '*',
    '* --- A. what we count over --------------------------------',
    'set k  pallet kinds on offer   /light, ___/',
    '    r  limits of the truck     /space, weight/ ;',
    '* --- B. the numbers (never inside the rules) ---------------',
    'parameter pay(k)  euro per pallet          /light 20, heavy ___/',
    '          cap(r)  what the truck can take  /space 5, weight ___/ ;',
    'parameter use(r,k)  how much of limit r one pallet of kind k needs',
    '          /space.light 1, space.heavy 1, weight.light 1, weight.heavy ___/ ;',
    '* --- C. what AURA may choose -------------------------------',
    'positive variable load(k)  pallets of kind k on the truck ;',
    '* the goal variable is a plain variable: it may take any sign',
    'variable ___  euro earned tonight ;',
    '* --- D. the rules: first the names, then the formulas ------',
    'equations earn, limit(r) ;',
    'earn..      profit =E= sum(k, pay(k)*load(k)) ;',
    '* limit(r) stands for one row per element of r',
    'limit(r)..  sum(k, use(r,k)*load(k)) =L= cap(r) ;',
    '* --- E. bundle the rules and hand them to the solver -------',
    'model truck2 /___/ ;',
    'solve truck2 ___ profit using lp ;',
    '* --- F. report: .l = chosen value, .m = value of one more unit',
    'display profit.l, load.l, limit.m ;');

  var G4_STARTER = g(
    '* AURA wrote this alone. It does not compile.',
    'set k  /light, heavy/',
    '    r  /space, weight/ ;',
    'parameter pay(k)  /light 20, heavy 30/',
    '          cap(r)  /space 5, weight 9/',
    'table use(r,k)',
    '           light   heavy',
    'space        1       1',
    'weight       1       3 ;',
    'positive variable load(k) ;',
    'variable profit ;',
    'equations earn, limit(r) ;',
    'earn     profit = sum(k, pay(k)*load(k)) ;',
    'limit..  sum(k, use(r,k)*load(k)) =L= cap(r) ;',
    'model truck4 /all/ ;',
    'solve truck4 maximizing profit using lp ;',
    'display profit.l, load ;');
  var G4_SOLUTION = G4_STARTER.replace('* AURA wrote this alone. It does not compile.', '* AURA wrote this alone. Repaired.')
    .replace('weight 9/\n', 'weight 9/ ;\n').replace('earn     profit = sum', 'earn..   profit =E= sum')
    .replace('limit..  sum', 'limit(r)..  sum').replace('display profit.l, load ;', 'display profit.l, load.l ;');

  var lessons = [
    {
      id: 'G1', title: 'The Empty Truck', unlock: { ep: 1 }, ep: 1,
      hook: [
        ['greta', 'Remember the Kiel truck from Episode 1? You found 3 light + 2 heavy pallets by hand. AURA still cannot. Teach it to write that model itself.'],
        ['aura', 'LANGUAGE MODULE EMPTY. I HAVE NO WORD FOR "EQUATION". PLEASE DEFINE.']
      ],
      goal: 'Define `earn`, `spaces` and `payload`, then solve maximizing profit with LP and display the levels.',
      concepts: ['scalars', 'positive variables', 'free goal variable', 'equations: declare, then define with ..', 'model /all/', 'solve … using lp', 'display .l'],
      ref: REF.skeleton,
      hints: [
        'An equation definition is `name..  left =E= right ;` with two dots after the name.',
        'Profit: `earn..  profit =E= 20*light + 30*heavy ;`. Spaces: `light + heavy =L= places`. Tonnes: `light + 3*heavy =L= tonnes`.',
        'Finish with `solve truck maximizing profit using lp ;` and `display profit.l, light.l, heavy.l ;`.'
      ],
      starter: G1_STARTER,
      solution: G1_SOLUTION,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 120, label: 'Profit = €120' },
        { t: 'level', sym: 'light', idx: [], v: 3, label: 'light.l = 3 light pallets' },
        { t: 'level', sym: 'heavy', idx: [], v: 2, label: 'heavy.l = 2 heavy pallets' },
        { t: 're', re: /=l=\s*places\b/i, label: 'The space rule uses the scalar places (not the number 5)' },
        { t: 're', re: /solve\s+\w+\s+(maximizing|max)\s+profit\s+using\s+lp\b/i, label: 'Uses solve … maximizing profit using lp' }
      ]
    },
    {
      id: 'G2', title: 'Generalise It', unlock: { ep: 1 }, ep: 1,
      hook: [
        ['greta', 'Next week the exchange lists twelve pallet kinds and four limits. Nobody here retypes equations.'],
        ['prof', 'So separate data from model. Sets name what you count over, parameters hold the numbers, and one indexed rule covers every limit.'],
        ['aura', 'PUNCH CARD 2 RECEIVED. IT HAS HOLES IN IT. LITERALLY: ___.']
      ],
      goal: 'Fill every ___ in the punch card. Afterwards no number may appear inside the equations: data lives in parameters.',
      concepts: ['set', 'parameter lists', 'sum(k, …)', 'equation domain limit(r)', 'data separate from model'],
      ref: REF.sets,
      hints: [
        'The second pallet kind is `heavy`; it pays 30 € per pallet; the truck takes 9 t; one heavy pallet weighs 3 t.',
        'The goal variable used in `earn..` is `profit`. The one word for "every declared equation" is `all`.',
        'We want as much money as possible, so the solve line says `maximizing`.'
      ],
      starter: G2_STARTER,
      solution: TRUCK_HEAD + TRUCK_USE_LIST + TRUCK_TAIL + 'display profit.l, load.l, limit.m ;\n',
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 120, label: 'Profit = €120 (same truck as G1)' },
        { t: 'level', sym: 'load', idx: ['light'], v: 3, label: "load.l('light') = 3" },
        { t: 'level', sym: 'load', idx: ['heavy'], v: 2, label: "load.l('heavy') = 2" },
        { t: 're', re: /sum\s*\(\s*k\s*,/i, label: 'Uses sum(k, …)' },
        { t: 're', re: /limit\s*\(\s*r\s*\)\s*\.\./i, label: 'Indexed equation limit(r)..' },
        { t: 'nolit', label: 'No literal numbers inside the equations (data lives in parameters)' },
        { t: 'nore', re: /___/, label: 'All blanks ___ filled in' }
      ]
    },
    {
      id: 'G3', title: 'Read the Listing', unlock: { ep: 1 }, ep: 2,
      hook: [
        ['vane', 'One extra pallet space, one extra tonne. I could rent you either, my dear. Name your price. Or do you not know it?'],
        ['prof', 'In Episode 2 you read it off the final simplex tableau. GAMS prints the same numbers: the marginal .m of each limit.'],
        ['aura', 'MATRIX IN LIST FORM IS HARD TO READ. EVEN FOR ME. REQUEST: TABLE.']
      ],
      goal: 'Replace the list-form `use(r,k)` by a `table`, and display `limit.m`. What is +1 space worth, and +1 tonne?',
      concepts: ['table', '.m marginals', 'shadow prices'],
      ref: REF.table,
      hints: [
        'Delete the two lines `parameter use(r,k) … ;` and write `table use(r,k)` followed by a header line with the column labels `light heavy`.',
        'Each row starts with its label (`space`, `weight`); the numbers stand under the column labels. The table ends with `;`.',
        'Add `limit.m` to the display. Expect 15 for space and 5 for weight. Try `cap(\'weight\') = 10 ;` before the model line: profit becomes 125.'
      ],
      starter: TRUCK_HEAD + TRUCK_USE_LIST + TRUCK_TAIL + 'display profit.l, load.l ;\n',
      solution: TRUCK_HEAD + TRUCK_USE_TABLE + TRUCK_TAIL + 'display profit.l, load.l, limit.m ;\n',
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 120, label: 'Profit = €120' },
        { t: 'marg', sym: 'limit', idx: ['space'], v: 15, label: "limit.m('space') = 15 (one space is worth €15)" },
        { t: 'marg', sym: 'limit', idx: ['weight'], v: 5, label: "limit.m('weight') = 5 (one tonne is worth €5)" },
        { t: 're', re: /\btable\s+use\s*\(\s*r\s*,\s*k\s*\)/i, label: 'Uses table use(r,k)' },
        { t: 're', re: /display[^;]*\blimit\.m\b/i, label: 'Displays limit.m' }
      ]
    },
    {
      id: 'G4', title: 'Debug Clinic', unlock: { ep: 1 }, ep: 2,
      hook: [
        ['aura', 'I WROTE MY FIRST MODEL WITHOUT HELP. CONFIDENCE 112 %. IT DOES NOT COMPILE.'],
        ['greta', 'Five mistakes and the night shift starts in ten minutes. Read the first error first: the others often follow from it.']
      ],
      goal: 'Fix all planted errors (missing ;, missing .., = instead of =E=, missing domain, missing suffix) until the model compiles and profit = €120.',
      concepts: ['*** Error NNN', '$NNN markers', 'first error matters most'],
      ref: REF.errors,
      hints: [
        'Error 96 at `table`: the statement before it never ended. Add `;` after the parameter data.',
        '`earn profit = …` needs two dots and a relation: `earn..  profit =E= sum(k, pay(k)*load(k)) ;`.',
        '`limit..` uses r, so it needs its domain: `limit(r)..`. And `display load` needs a suffix: `load.l`.'
      ],
      starter: G4_STARTER,
      solution: G4_SOLUTION,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 120, label: 'Profit = €120' },
        { t: 're', re: /\bearn\s*\.\.\s*profit\s*=e=/i, label: 'earn.. uses =E=' },
        { t: 're', re: /\blimit\s*\(\s*r\s*\)\s*\.\./i, label: 'limit(r).. has its domain' },
        { t: 're', re: /display[^;]*\bload\.l\b/i, label: 'display shows load.l' }
      ]
    },
    {
      id: 'G5', title: 'Three Depots, Five Towns', unlock: { ep: 4 }, ep: 4,
      hook: [
        ['greta', 'In Episode 4 you balanced three bakeries and three cafés by hand. The bread contract has grown: three depots, five market towns, fifteen routes.'],
        ['mila', 'Hafenstadt, Mühlbrück and Kranzfeld ship to Ostmoor, Lindgrund, Seehalde, Birkenweil and Tannwiese. Every town gets its order, no depot ships more than it has.'],
        ['aura', 'I PREVIOUSLY SHIPPED BREAD TO CLOSED SHOPS. I WOULD LIKE TO STOP DOING THAT.']
      ],
      goal: 'The data is given. Declare ship(d,m) and bill, write freight, out(d) and arrive(m), and solve minimizing.',
      concepts: ['2-D table', 'sum((d,m), …)', '=G= demand rows', 'minimizing'],
      ref: REF.transport,
      hints: [
        '`positive variable ship(d,m) ;` and `variable bill ;`, then `equations freight, out(d), arrive(m) ;`.',
        'Cost: `bill =E= sum((d,m), eur(d,m)*ship(d,m))`. Stock: `sum(m, ship(d,m)) =L= stock(d)`. Orders: `sum(d, ship(d,m)) =G= order(m)`.',
        '`solve bakery minimizing bill using lp ;` should give €1,516.'
      ],
      starter: net(240) + NET_EUR + '* declare the variables and equations, define them,\n* then model, solve (minimizing) and display\n',
      solution: net(240) + NET_EUR + NET_MODEL_DECL + NET_MODEL_DEF + NET_SOLVE,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 1516, label: 'Total freight = €1,516' },
        { t: 'levels', sym: 'ship', list: PLAN_G5, label: 'Plan: hafen→ostmoor 180, →birkenweil 150, →tannwiese 30; muehl→lindgrund 260, →seehalde 120; kranz→seehalde 90, →tannwiese 210' },
        { t: 're', re: /sum\s*\(\s*\(\s*d\s*,\s*m\s*\)/i, label: 'Uses sum((d,m), …)' },
        { t: 're', re: /=g=/i, label: 'Order rows use =G=' }
      ]
    },
    {
      id: 'G6', title: 'Kilometres and Wishes', unlock: { gams: 'G5' }, ep: 4,
      hook: [
        ['greta', 'Accounting stopped sending prices. We get kilometres now: €0.40 loading fee per crate plus €0.01 per crate and km.'],
        ['mila', 'And the towns have wishes. Vane bought the Kranzfeld bridge, so Seehalde gets nothing from Kranzfeld. Tannwiese wants at least 100 crates of Hafenstadt fish. Ostmoor\'s mayor signed for exactly 50 from Mühlbrück.'],
        ['vane', 'Wishes. So demanding. Every wish is a constraint, and every constraint has a price.']
      ],
      goal: 'Compute eur(d,m) from km(d,m) in one assignment, then add the three wishes with .up, .lo and .fx. Without wishes: €1,516. Wishes 1+2: €1,778. All three: €1,924.',
      concepts: ['computed parameters', 'assignment over a whole domain', '.up .lo .fx bounds', 'quoted labels'],
      ref: REF.bounds,
      hints: [
        '`eur(d,m) = fee + km(d,m)*perkm ;` fills all 15 prices at once. Run it without wishes first: the plan costs €1,516, exactly as in G5.',
        "Bounds go after the variable declaration and before the solve: `ship.up('kranz','seehalde') = 0 ;` and `ship.lo('hafen','tannwiese') = 100 ;` give €1,778.",
        "Add `ship.fx('muehl','ostmoor') = 50 ;` for €1,924. Each wish cuts off cheaper plans, so the bill can only rise."
      ],
      starter: net(240) + NET_KM + '* compute eur(d,m) here (one line)\n\n' + NET_MODEL_DECL + NET_MODEL_DEF + '* add the three wishes (bounds) here\n\n' + NET_SOLVE,
      solution: net(240) + NET_KM + 'eur(d,m) = fee + km(d,m)*perkm ;\n' + NET_MODEL_DECL + NET_MODEL_DEF + WISHES + NET_SOLVE,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 1924, label: 'Total freight with all wishes = €1,924' },
        { t: 'level', sym: 'ship', idx: ['kranz', 'seehalde'], v: 0, label: "ship.l('kranz','seehalde') = 0" },
        { t: 'level', sym: 'ship', idx: ['hafen', 'tannwiese'], v: 100, op: 'ge', label: "ship.l('hafen','tannwiese') ≥ 100" },
        { t: 'level', sym: 'ship', idx: ['muehl', 'ostmoor'], v: 50, label: "ship.l('muehl','ostmoor') = 50" },
        { t: 're', re: /\beur\s*\(\s*d\s*,\s*m\s*\)\s*=\s*[^;]*km\s*\(\s*d\s*,\s*m\s*\)/i, label: 'Assignment eur(d,m) = … km(d,m) …' },
        { t: 're', re: /\.fx\s*\(/i, label: 'Uses the .fx suffix' }
      ]
    },
    {
      id: 'G7', title: 'The Night Train Wagon', unlock: { ep: 3 }, ep: 3,
      hook: [
        ['mila', 'The night train gives us one wagon: 20 tonnes, and the yard can shunt at most 3 contracts. AURA just accepted one third of contract k3.'],
        ['aura', 'FRACTIONAL ACCEPTANCE IS EFFICIENT. REVENUE 66 K€.'],
        ['greta', 'Like the 2.5 trucks in Episode 3: you cannot load a third of a customer. Accept or reject, nothing in between.']
      ],
      goal: 'Turn the relaxed model into a real accept/reject decision: binary take(c), solved as a MIP. Watch for Error 65 if you keep `using lp`.',
      concepts: ['binary variable', 'using mip', 'Error 65', 'LP relaxation vs MIP'],
      ref: REF.mip,
      hints: [
        'Run the starter first: 66 k€ with a fractional take. That is the LP relaxation, an upper bound for this max-problem.',
        'Change `positive variable take(c)` to `binary variable take(c)` (the `take.up` line is then not needed).',
        'Binary variables need `using mip`. With `lp` AURA answers with Error 65.'
      ],
      starter: WAGON_HEAD + 'positive variable take(c)  share of contract c accepted ;\ntake.up(c) = 1 ;\n' + WAGON_EQS + 'solve wagonplan maximizing worth using lp ;\ndisplay worth.l, take.l ;\n',
      solution: WAGON_HEAD + 'binary variable take(c)  1 if contract c is accepted ;\n' + WAGON_EQS + 'solve wagonplan maximizing worth using mip ;\ndisplay worth.l, take.l ;\n',
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 61, label: 'Revenue = 61 k€' },
        { t: 'levels', sym: 'take', list: [[['k1'], 0], [['k2'], 1], [['k3'], 0], [['k4'], 1], [['k5'], 0], [['k6'], 1]], label: 'Accept exactly k2, k4 and k6' },
        { t: 're', re: /\bbinary\s+variables?\b/i, label: 'Declares a binary variable' },
        { t: 're', re: /using\s+mip\b/i, label: 'Solves using mip' }
      ]
    },
    {
      id: 'G8', title: 'Which Depots to Open?', unlock: { gams: 'G5' }, ep: 6,
      hook: [
        ['greta', 'In Episode 6 you chose gateways for Spin Sports. Now it is our own network: Nordhof, Südkai or Westrand. Each site costs rent before it ships a single pallet.'],
        ['vane', 'Open all three, dispatcher. Deliveries are cheapest that way. Trust me.'],
        ['prof', 'Rent plus haulage. And a closed site ships nothing: flow(w,b) at most bigM times open(w).']
      ],
      goal: 'The data, variables and equation names are given. Write totalcost, capacity(w), supply(b) and onlyifopen(w,b), and solve as a MIP.',
      concepts: ['binary + continuous variables', 'Big-M linking', 'two-part objective', 'mip'],
      ref: REF.sites,
      hints: [
        'Objective: `yearly =E= sum(w, rent(w)*open(w)) + sum((w,b), haul(w,b)*flow(w,b))`.',
        'Capacity: `sum(b, flow(w,b)) =L= room(w)`. Supply: `sum(w, flow(w,b)) =G= need(b)`. Link: `flow(w,b) =L= bigM*open(w)`.',
        'Then `model depots /all/ ;` and `solve depots minimizing yearly using mip ;`. Expect 362 k€/year with Südkai closed.'
      ],
      starter: sitesHead(11) + '* define totalcost.., capacity(w).., supply(b).. and onlyifopen(w,b).. here\n\n\n* model, solve (minimizing, using mip) and display\n',
      solution: sitesHead(11) + SITES_EQS,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 362, label: 'Total cost = 362 k€/year' },
        { t: 'levels', sym: 'open', list: [[['nordhof'], 1], [['suedkai'], 0], [['westrand'], 1]], label: 'Open Nordhof and Westrand, keep Südkai closed' },
        { t: 're', re: /\bbinary\s+variables?\b/i, label: 'Uses a binary variable' },
        { t: 're', re: /using\s+mip\b/i, label: 'Solves using mip' },
        { t: 're', re: /\*\s*open\s*\(\s*w\s*\)/i, label: 'Linking rule …*open(w) (Big-M)' }
      ]
    },
    {
      id: 'G10', title: 'The Coast Road', unlock: { gams: 'G5' }, ep: 9,
      hook: [
        ['mila', 'Hafenstadt depot to Falkenrode hub along the coast road. The ferry company refunds €3 on the Fährhaus → Kaistraße crossing, so that road costs minus 3.'],
        ['prof', 'Episode 9 again: Dijkstra is not safe with negative costs, the flow model does not care. One truck leaves the start, one arrives at the goal, every other junction balances.'],
        ['aura', 'ROAD SET RECEIVED. I PREVIOUSLY DROVE BETWEEN JUNCTIONS THAT ARE NOT CONNECTED. APOLOGIES.']
      ],
      goal: 'Junctions, the road set, the alias and the tolls are given. Define `trip..` over the real roads and `balance(n)..` with $-filtered sums and the right-hand side 1$start(n) - 1$goal(n). Solve minimizing with mip.',
      concepts: ['alias', 'two-dimensional set road(n,nn)', '$ inside sums', 'flow balance', 'negative cost'],
      ref: REF.sp,
      hints: [
        'Cost over real roads only: `euros =E= sum(road(n,nn), toll(n,nn)*drive(n,nn))`.',
        'Out minus in: `sum(nn$road(n,nn), drive(n,nn)) - sum(nn$road(nn,n), drive(nn,n))`. Never sum over n inside balance(n): that is Error 125.',
        'Right side: `1$start(n) - 1$goal(n)`. Then `solve coastroute minimizing euros using mip ;`. Expect €13.'
      ],
      starter: coastHead(-3, 6) + COAST_DECL + '* define trip.. and balance(n).. here\n\n\n* model, solve (minimizing, using mip) and display\n',
      solution: coastHead(-3, 6) + COAST_DECL + COAST_DEF,
      checks: [
        { t: 'noerr' },
        { t: 'obj', v: 13, label: 'Trip cost = €13' },
        { t: 'levels', sym: 'drive', list: [[['hafen', 'brueck'], 1], [['brueck', 'faehre'], 1], [['faehre', 'kai'], 1], [['kai', 'falken'], 1], [['hafen', 'moor'], 0], [['brueck', 'kai'], 0]], label: 'Route hafen → brueck → faehre → kai → falken' },
        { t: 're', re: /\balias\s*\(/i, label: 'Uses alias' },
        { t: 're', re: /sum\s*\(\s*\w+\s*\$/i, label: 'A $ condition inside sum' },
        { t: 're', re: /sum\s*\(\s*road\s*\(\s*n\s*,\s*nn\s*\)/i, label: 'Sums over the set road(n,nn)' }
      ]
    },
    {
      id: 'G13', title: 'Timed Challenge', unlock: { gams: 'G5' }, drill: true, ep: null,
      hook: [
        ['greta', 'Board meeting at dawn. No template, no hints from the Professor. Just a brief and a blank card.'],
        ['aura', 'I WILL COMPILE WHATEVER YOU WRITE. I WILL NOT JUDGE. THE CHECKS WILL.']
      ],
      goal: 'Write the full model from the brief alone. The clock runs (target 45 minutes, no penalty).',
      concepts: ['full model from scratch', 'timed'],
      ref: REF.drill,
      hints: ['Start with sets and data, then variables (goal variable free), equations, model, solve, display.', 'Compile early and often: fix the first error first.'],
      variants: [
        {
          name: 'Paper A · Transport',
          brief: 'Depots hafen, muehl, kranz hold 420, 380, 300 crates. Towns ostmoor, lindgrund, seehalde, birkenweil, tannwiese order 180, 260, 210, 150, 300 crates (Tannwiese doubled its fish order). Freight in € per crate (rows hafen, muehl, kranz; columns in the town order above): hafen 1.20 2.60 3.10 1.90 2.40 | muehl 2.80 1.10 1.70 2.30 3.00 | kranz 3.40 2.90 1.30 2.70 1.60. Minimise the total freight. Call the shipments ship(d,m).',
          solution: net(300) + NET_EUR + NET_MODEL_DECL + NET_MODEL_DEF + NET_SOLVE,
          checks: [{ t: 'noerr' }, { t: 'obj', v: 1660, label: 'Total freight = €1,660' }, { t: 'levels', sym: 'ship', list: PLAN_A, label: 'Optimal shipping plan (variable ship(d,m))' }]
        },
        {
          name: 'Paper B · Depot sites',
          brief: 'Candidate sites nordhof, suedkai, westrand: rent 90, 140, 110 k€/year; capacity 30, 40, 25 pallets per week. Branches ostmoor, lindgrund, seehalde, birkenweil, tannwiese need 12, 9, 14, 8, 30 pallets per week (Tannwiese tripled). Haulage in k€/year per weekly pallet (rows nordhof, suedkai, westrand; columns in the branch order above): nordhof 2 4 7 3 6 | suedkai 5 3 2 6 3 | westrand 6 5 4 2 2. Choose which sites to open (binary open(w)) and the flows at minimum total cost per year.',
          solution: sitesHead(30) + SITES_EQS,
          checks: [{ t: 'noerr' }, { t: 'obj', v: 508, label: 'Total cost = 508 k€/year' }, { t: 'levels', sym: 'open', list: [[['nordhof'], 1], [['suedkai'], 1], [['westrand'], 1]], label: 'All three sites open (variable open(w))' }]
        },
        {
          name: 'Paper C · Coast road',
          brief: 'Junctions hafen (start), moor, brueck, faehre, kai, wald, falken (goal). One-way roads with cost in €: hafen→moor 4, hafen→brueck 6, moor→brueck 3, moor→faehre 8, moor→wald 9, brueck→faehre 5, brueck→kai 7, faehre→kai 0 (Vane cancelled the ferry refund), faehre→wald 4, kai→falken 5, wald→falken 2 (new bypass). Find the cheapest route as a binary flow model drive(n,nn).',
          solution: coastHead(0, 2) + COAST_DECL + COAST_DEF,
          checks: [{ t: 'noerr' }, { t: 'obj', v: 15, label: 'Trip cost = €15' }, { t: 'levels', sym: 'drive', list: [[['hafen', 'moor'], 1], [['moor', 'wald'], 1], [['wald', 'falken'], 1]], label: 'Route hafen → moor → wald → falken (variable drive(n,nn))' }]
        }
      ],
      starter: '* Timed challenge: write the whole model below.\n\n',
      solution: '', checks: []
    },
    {
      id: 'SANDBOX', title: 'Sandbox', unlock: { always: true }, sandbox: true, ep: null,
      hook: [['aura', 'FREE PRACTICE CARD. NO CHECKS. NO CASH. NO JUDGEMENT. MOSTLY.']],
      goal: 'Try anything: change a number, break a line on purpose to see what AURA says, or write your own model.',
      concepts: ['anything goes'],
      ref: REF.skeleton,
      hints: ['Change cap(\'weight\') and watch the profit and limit.m move.', 'Delete a ; on purpose and read the error.'],
      starter: TRUCK_HEAD + TRUCK_USE_TABLE + TRUCK_TAIL + 'display profit.l, load.l, limit.m ;\n',
      solution: '', checks: []
    }
  ];

  // ------------------------------------------------------------------ teaching layer
  // story: question / data with units / what to write.  math: [math, GAMS, meaning].  listing: [sample, meaning].
  // quiz: typed number.  interpret(res): result in story units.  recap: why / drill / pitfall.  mode: ido | wedo | alone.
  function lv(res, s, idx) { var v = GAMS.level(res, s, idx || []); return v === undefined ? 0 : v; }
  function mg(res, s, idx) { var v = GAMS.marginal(res, s, idx || []); return v === undefined ? 0 : v; }
  function num(v) { var r = Math.round(v * 1000) / 1000; if (Math.abs(r) < 1e-9) r = 0; return String(r).replace(/\B(?=(\d{3})+(?!\d))/, ','); }
  function eur(v) { var neg = v < 0, a = Math.abs(Math.round(v * 100) / 100), s = (a % 1 ? a.toFixed(2) : String(a)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (neg ? '−' : '') + '€' + s; }
  function b(s) { return '<b>' + s + '</b>'; }
  function T(k) { return TOWN[k] || k; }

  function truckStory(xs, mSpace, mTon, tag) {
    return 'Load ' + b(num(xs[0]) + ' light pallets') + ' and ' + b(num(xs[1]) + ' heavy pallets') + ': profit ' + b(eur(20 * xs[0] + 30 * xs[1])) + ' (' + num(xs[0]) + ' × €20 + ' + num(xs[1]) + ' × €30), the same corner you found by hand in Episode 1.' +
      '<br>Both limits are full: ' + num(xs[0]) + ' + ' + num(xs[1]) + ' = ' + num(xs[0] + xs[1]) + ' of 5 spaces, ' + num(xs[0]) + ' × 1 t + ' + num(xs[1]) + ' × 3 t = ' + num(xs[0] + 3 * xs[1]) + ' of 9 t.' +
      (tag ? '<br>Shadow prices (' + tag + '): one extra pallet space would add ' + b(eur(mSpace)) + ', one extra tonne ' + b(eur(mTon)) + '.' : '');
  }
  function transportStory(res, unitWord) {
    var parts = [], m = [];
    DEPOTS.forEach(function (d) { TOWNS.forEach(function (t) { var v = lv(res, 'ship', [d, t]); if (v > 1e-6) parts.push(T(d) + ' → ' + T(t) + ' ' + num(v)); }); });
    TOWNS.forEach(function (t) { m.push(T(t) + ' ' + eur(mg(res, 'arrive', [t]))); });
    return 'Ship (in ' + unitWord + '): ' + b(parts.join(', ')) + '. Total freight ' + b(eur(res.solve.obj)) + '.' +
      '<br>Every town gets exactly its order; Hafenstadt keeps its spare crates, Mühlbrück and Kranzfeld ship everything they have.' +
      '<br>arrive.M = what one more crate for that town would add to the bill: ' + m.join(', ') + '.';
  }
  function sitesStory(res) {
    var open = [], fixed = 0, flows = [];
    SITES.forEach(function (w) { if (lv(res, 'open', [w]) > 0.5) { open.push(T(w)); fixed += RENT[w]; } });
    SITES.forEach(function (w) { TOWNS.forEach(function (t) { var v = lv(res, 'flow', [w, t]); if (v > 1e-6) flows.push(T(w) + ' → ' + T(t) + ' ' + num(v)); }); });
    return 'Open ' + b(open.join(' and ')) + '. Total ' + b(num(res.solve.obj) + ' k€/year') + ' = rent ' + num(fixed) + ' k€/year + haulage ' + num(res.solve.obj - fixed) + ' k€/year.' +
      '<br>Deliveries (pallets per week): ' + flows.join(', ') + '.';
  }
  function pathStory(res, ov) {
    var at = 'hafen', path = ['hafen'], cost = [], guard = 0;
    while (at !== 'falken' && guard++ < 12) {
      var nx = null;
      ROADS.forEach(function (a) { if (a[0] === at && lv(res, 'drive', [a[0], a[1]]) > 0.5) nx = a; });
      if (!nx) break; path.push(nx[1]); var key = nx[0] + '.' + nx[1], c = ov && ov[key] !== undefined ? ov[key] : nx[2]; cost.push(c < 0 ? '(' + c + ')' : c); at = nx[1];
    }
    return 'Drive ' + b(path.map(T).join(' → ')) + ': ' + cost.join(' + ') + ' = ' + b(eur(res.solve.obj)) + '.';
  }

  var GUIDE = {
    G1: {
      mode: 'ido',
      story: {
        q: 'Which pallets go on the truck to earn the most money? (Episode 1, now written for AURA.)',
        data: ['Truck: <b>5 pallet spaces</b> and <b>9 t</b> of payload free.', 'Light pallet: <b>1 t</b>, pays <b>€20</b>. Heavy pallet: <b>3 t</b>, pays <b>€30</b>.', '<code>light</code>, <code>heavy</code> = number of pallets of each kind. <code>profit</code> = euros earned.', 'The scalars <code>places</code> = 5 and <code>tonnes</code> = 9 are already declared.'],
        write: ['Follow AURA\'s walkthrough (I do): one statement at a time.', 'Type the three definitions <code>earn..</code>, <code>spaces..</code>, <code>payload..</code>.', 'Add the solve and display lines, then Run.']
      },
      math: [['max profit = 20·light + 30·heavy', 'earn..  profit =E= 20*light + 30*heavy ;', 'euros; =E= means "="'], ['light + heavy ≤ 5', 'spaces..  light + heavy =L= places ;', 'pallet spaces; =L= means "≤"'], ['1·light + 3·heavy ≤ 9', 'payload..  light + 3*heavy =L= tonnes ;', 'tonnes'], ['light, heavy ≥ 0', 'positive variables light, heavy ;', 'no negative pallets'], ['profit free', 'variable profit ;', 'the goal variable is always a plain (free) variable'], ['max', 'solve truck maximizing profit using lp ;', 'direction + goal variable + solver type']],
      listing: [['---- 12 VARIABLE light.L = 3.000', 'take 3 light pallets (.L = level = chosen value)'], ['**** OBJECTIVE VALUE 120.000', 'profit = €120']],
      walk: [
        { code: 'scalars places /5/, tonnes /9/ ;', math: 'b = (5, 9)', say: 'A scalar is a single named number. Writing places instead of 5 means the rule still reads correctly when the truck changes.' },
        { code: 'positive variables light, heavy ;', math: 'light, heavy ≥ 0', say: 'The decisions: how many light and heavy pallets. "positive" forbids negative pallets.' },
        { code: 'variable profit  euro earned tonight ;', math: 'profit (free)', say: 'profit will hold the euros earned. The goal variable is ALWAYS a plain "variable", never "positive". The words after the name are just a description.' },
        { code: 'equations earn, spaces, payload ;', math: '(names only)', say: 'Equations come in two steps. Step 1: announce their names. Nothing is said yet about what they contain.' },
        { code: 'earn..     profit =E= 20*light + 30*heavy ;', math: 'profit = 20·light + 30·heavy', say: 'Step 2: define. Name, two dots, then the formula. =E= means "=". 20 and 30 are € per pallet.', ask: 'Predict: with light = 3 and heavy = 2, what is profit in €?', ans: 120, why: '20 × 3 + 30 × 2 = 60 + 60 = €120.' },
        { code: 'spaces..   light + heavy =L= places ;', math: 'light + heavy ≤ 5', say: 'Each pallet takes one space, and there are at most 5.', ask: 'Which relation does "at most" need: =E=, =L= or =G=?', ans: '=l=', why: '"At most 5" is ≤, and ≤ is written =L= (L = less or equal).' },
        { code: 'payload..  light + 3*heavy =L= tonnes ;', math: '1·light + 3·heavy ≤ 9', say: 'Tonnes used: 1 t per light pallet, 3 t per heavy pallet, at most 9 t. Multiplication needs the * sign.', ask: 'Type the coefficient of heavy (tonnes per heavy pallet).', ans: 3, why: 'One heavy pallet weighs 3 t, so heavy pallets weigh 3·heavy tonnes.' },
        { code: 'model truck /all/ ;', math: '(the model)', say: 'Bundle the equations into a model called truck. /all/ = every equation declared so far.' },
        { code: 'solve truck maximizing profit using lp ;', math: 'max profit', say: 'Solve: which model, which direction, which variable is the goal, which solver type (lp: continuous variables).' },
        { code: 'display profit.l, light.l, heavy.l ;', math: 'profit*, light*, heavy*', say: 'Print the results. .l = level = the value the solver chose.' }
      ],
      quiz: null,
      interpret: function (res) { return truckStory([lv(res, 'light'), lv(res, 'heavy')], mg(res, 'spaces'), mg(res, 'payload'), 'spaces.m and payload.m; add them to the display to see them'); },
      recap: { why: 'The LP optimum sits at a corner where both limits are tight; the solver checks corners exactly like your drawing in Episode 1.', drill: 'Typical task: write declarations, definitions, model, solve and display without a template.', pitfall: 'Forgetting the two dots (Error 36) or writing = instead of =E= (Error 37).' }
    },
    G2: {
      mode: 'wedo',
      story: {
        q: 'Same truck, same answer, but written so it works for any number of pallet kinds and limits.',
        data: ['Set <code>k</code> = pallet kinds: light, heavy.  Set <code>r</code> = truck limits: space, weight.', '<code>cap(r)</code> = 5 spaces, 9 t.  <code>pay(k)</code> = €20, €30 per pallet.', '<code>use(r,k)</code> = what one pallet needs: space 1 and 1; weight 1 t and 3 t.'],
        write: ['Fill each ___ in the punch card (the prompts below tell you what goes where).', 'Keep every number in the data; none inside the equations.', 'Run: expect €120 again.']
      },
      math: [['k ∈ {light, heavy}, r ∈ {space, weight}', 'set k /light, heavy/  r /space, weight/ ;', 'index sets with named elements'], ['cap_r, pay_k', 'parameter pay(k) /light 20, heavy 30/ ;', 'one number per element'], ['use_rk', 'use(r,k) /space.light 1, …, weight.heavy 3/', 'row.column value'], ['max profit = Σ_k pay_k·load_k', 'earn..  profit =E= sum(k, pay(k)*load(k)) ;', 'Σ_k ↔ sum(k, …)'], ['Σ_k use_rk·load_k ≤ cap_r  ∀ r', 'limit(r)..  sum(k, use(r,k)*load(k)) =L= cap(r) ;', '∀ r ↔ the domain (r) after the name']],
      listing: [['---- EQUATION limit.M  space 15.000, weight 5.000', 'label, then value: one space is worth €15, one tonne €5'], ['---- VARIABLE load.L  light 3.000, heavy 2.000', '3 light pallets, 2 heavy pallets']],
      blanks: ['Set k: the second pallet kind (one word).', 'pay for heavy: euros per heavy pallet.', 'cap for weight: the free payload in tonnes.', 'use(weight, heavy): how many tonnes does one heavy pallet weigh?', 'The name of the goal variable used in earn.. .', 'Which equations belong to the model? One word means "all of them".', 'Direction of the solve: do we want profit as high or as low as possible?'],
      interpret: function (res) { return truckStory([lv(res, 'load', ['light']), lv(res, 'load', ['heavy'])], mg(res, 'limit', ['space']), mg(res, 'limit', ['weight']), "limit.m('space') per space, limit.m('weight') per tonne"); },
      recap: { why: 'One indexed rule limit(r) produces one constraint per element of r, so new data needs no new equations.', drill: 'Good models keep sets, data and rules apart.', pitfall: 'Typing 20 or 30 inside earn.. instead of pay(k): the model breaks as soon as the data changes.' }
    },
    G3: {
      story: {
        q: 'How much is one extra pallet space worth, and one extra tonne? Vane wants a price.',
        data: ['The G2 truck: 5 spaces, 9 t; light €20, heavy €30 per pallet.', '<code>use(r,k)</code> as a table: rows = limits (space, weight), columns = pallet kinds (light, heavy).', '<code>limit.M(r)</code> = shadow price: extra € per extra unit of <code>cap(r)</code>. In Episode 2 these were the simplex multipliers.'],
        write: ['Replace the list-form use(r,k) by a table.', 'Add limit.m to the display.', 'Run and read the marginals (€ per space, € per tonne).']
      },
      math: [['A = [1 1; 1 3]', 'table use(r,k)\n          light  heavy\nspace       1      1\nweight      1      3 ;', 'row label r, column label k'], ['π_r = ∂profit / ∂cap_r', 'display limit.m ;', 'marginal = shadow price']],
      listing: [['---- EQUATION limit.M  space 15.000, weight 5.000', '+1 space adds €15; +1 tonne adds €5'], ["cap('weight') = 10 → OBJECTIVE VALUE 125.000", 'confirms it: 120 + 5']],
      quiz: { q: 'Vane rents you one extra tonne for €4. Type how many € that tonne adds to the profit.', a: 5, unit: '€', why: "limit.m('weight') = 5: profit rises from €120 to €125, so paying €4 gains €1. A space would be worth €15." },
      interpret: function (res) { return truckStory([lv(res, 'load', ['light']), lv(res, 'load', ['heavy'])], mg(res, 'limit', ['space']), mg(res, 'limit', ['weight']), 'limit.m') + '<br>So pay Vane at most €15 for a space and €5 for a tonne (valid for small changes, while both limits stay full).'; },
      recap: { why: 'The marginal of a constraint is its simplex multiplier: the change in the goal per unit more on its right-hand side.', drill: 'Typical question: "interpret limit.m": give the number, its unit (€ per tonne) and "per extra unit of capacity".', pitfall: 'Reading .m of a limit that is not full as valuable: it is 0 because capacity is left over.' }
    },
    G4: {
      story: {
        q: 'AURA\'s own truck model does not compile. Make it run and give €120 again.',
        data: ['The G3 truck: 5 spaces, 9 t; light €20, heavy €30 per pallet.', 'Five planted mistakes. After each Run, AURA\'s translation names the line and what to change.'],
        write: ['Run and read only the FIRST error.', 'Fix the line AURA points to (often the line before the $ marker).', 'Run again until no errors are left and profit = €120.']
      },
      math: [['max profit = Σ_k pay_k·load_k', 'earn..  profit =E= sum(k, pay(k)*load(k)) ;', 'needs .. and =E='], ['Σ_k use_rk·load_k ≤ cap_r  ∀ r', 'limit(r)..  sum(k, use(r,k)*load(k)) =L= cap(r) ;', 'needs the domain (r)']],
      listing: [['*** Error 96 in aura.gms line 6', 'error number + the line where GAMS noticed it'], ['****  $96', 'the $ sits under the spot where reading failed'], ['--- Compilation errors: 5', 'fix the first one first; later ones often follow from it']],
      interpret: function (res) { return truckStory([lv(res, 'load', ['light']), lv(res, 'load', ['heavy'])], mg(res, 'limit', ['space']), mg(res, 'limit', ['weight']), 'limit.m'); },
      recap: { why: 'GAMS reports where it got confused, which is often one line after the real mistake.', drill: 'Common errors: 409/96 missing ;, 36 missing .., 37 = instead of =E=, 148/149 domain, 143 suffix.', pitfall: 'Fixing the fifth error first: it often disappears once the first is fixed.' }
    },
    G5: {
      story: {
        q: 'How many crates should each depot send to each town so every order arrives at the lowest freight cost?',
        data: ['Depots <code>d</code> and stock in crates: Hafenstadt (hafen) 420, Mühlbrück (muehl) 380, Kranzfeld (kranz) 300.', 'Towns <code>m</code> and orders in crates: Ostmoor 180, Lindgrund 260, Seehalde 210, Birkenweil 150, Tannwiese 240.', '<code>eur(d,m)</code> = freight in € per crate, e.g. hafen → ostmoor €1.20.', '<code>ship(d,m)</code> = crates from d to m.  <code>bill</code> = total freight in €.'],
        write: ['Declare ship(d,m) (positive) and bill (free).', 'Declare and define freight, out(d), arrive(m).', 'Model, solve minimizing, display. Expect €1,516.']
      },
      math: [['min bill = Σ_d Σ_m eur_dm·ship_dm', 'freight..  bill =E= sum((d,m), eur(d,m)*ship(d,m)) ;', 'two indices: sum((d,m), …)'], ['Σ_m ship_dm ≤ stock_d  ∀ d', 'out(d)..  sum(m, ship(d,m)) =L= stock(d) ;', 'no depot ships more than it holds'], ['Σ_d ship_dm ≥ order_m  ∀ m', 'arrive(m)..  sum(d, ship(d,m)) =G= order(m) ;', '≥ is =G='], ['ship_dm ≥ 0', 'positive variable ship(d,m) ;', 'crates']],
      listing: [['---- VARIABLE ship.L (table)', 'rows = depot, columns = town, value = crates; blank = 0'], ['arrive.M  ostmoor 1.200', 'one more crate for Ostmoor costs €1.20 more']],
      quiz: { q: 'Before you code: type the total of all orders in crates. (The depots hold 1,100 crates. Is that enough?)', a: 1040, unit: 'crates', why: '180 + 260 + 210 + 150 + 240 = 1,040 crates ≤ 1,100, so a plan exists and 60 crates stay at a depot.' },
      interpret: function (res) { return transportStory(res, 'crates'); },
      recap: { why: 'The LP fills the cheapest routes until a depot runs dry; the MODI potentials from Episode 4 are exactly these marginals.', drill: 'Transport model: stock rows ≤, order rows ≥, minimise Σ cost × flow.', pitfall: 'Writing the order rows with =L=: the cheapest plan is then to ship nothing (bill = 0).' }
    },
    G6: {
      story: {
        q: 'Same network, but the prices come from kilometres, and three wishes must be kept. What do the wishes cost?',
        data: ['<code>km(d,m)</code> = road distance in km, e.g. hafen → seehalde 270 km.', '<code>fee</code> = €0.40 loading per crate; <code>perkm</code> = €0.01 per crate and km. So eur(d,m) = fee + km × perkm in € per crate.', 'Wish 1: Seehalde gets nothing from Kranzfeld. Wish 2: Tannwiese gets at least 100 crates from Hafenstadt. Wish 3: Ostmoor gets exactly 50 crates from Mühlbrück.'],
        write: ['One assignment computes all 15 prices eur(d,m).', 'Add the bounds .up (wish 1), .lo (wish 2), .fx (wish 3) before the solve.', 'Run: €1,778 with wishes 1–2, €1,924 with all three.']
      },
      math: [['eur_dm = fee + km_dm · perkm', 'eur(d,m) = fee + km(d,m)*perkm ;', 'runs over every (d,m) pair'], ['ship_kranz,seehalde ≤ 0', "ship.up('kranz','seehalde') = 0 ;", 'upper bound'], ['ship_hafen,tannwiese ≥ 100', "ship.lo('hafen','tannwiese') = 100 ;", 'lower bound'], ['ship_muehl,ostmoor = 50', "ship.fx('muehl','ostmoor') = 50 ;", 'fixed value']],
      listing: [["ship.L hafen.tannwiese = 100.000", 'the wish is exactly binding'], ['**** OBJECTIVE VALUE 1924.000', 'total freight in €']],
      quiz: { q: "Type eur('hafen','seehalde'): the price in € per crate for Hafenstadt → Seehalde (270 km).", a: 3.1, unit: '€ per crate', why: '€0.40 + 270 km × €0.01 = €3.10 per crate, the same price as in the G5 table.' },
      interpret: function (res) { var F = res.solve.obj; return 'Total freight ' + b(eur(F)) + '. Without wishes the plan costs €1,516, so the wishes cost ' + b(eur(F - 1516)) + ' per delivery round.' + '<br>Wish 1 alone: €1,654 (+€138). Wishes 1 + 2: €1,778 (+€124 more). The Ostmoor contract adds the last +€146.' + '<br>Check: Kranzfeld → Seehalde ' + num(lv(res, 'ship', ['kranz', 'seehalde'])) + ' crates, Hafenstadt → Tannwiese ' + num(lv(res, 'ship', ['hafen', 'tannwiese'])) + ' crates, Mühlbrück → Ostmoor ' + num(lv(res, 'ship', ['muehl', 'ostmoor'])) + ' crates.'; },
      recap: { why: 'A bound shrinks the feasible region, so the optimum can only stay the same or get worse.', drill: 'Know .lo / .up / .fx and that they go between the declaration and the solve.', pitfall: "Unquoted labels: ship.up(kranz,seehalde) is read as set names, not as the labels 'kranz','seehalde'." }
    },
    G7: {
      story: {
        q: 'Which contracts go on the night train wagon, as whole contracts only, to earn the most?',
        data: ['Contracts k1–k6: revenue <code>gain(c)</code> in k€ = 24, 30, 36, 14, 21, 17.', 'Weight <code>tons(c)</code> in tonnes = 7, 9, 12, 5, 8, 6.', 'Wagon payload <code>wagon</code> = 20 t; at most <code>slots</code> = 3 contracts.', '<code>take(c)</code> = 1 if contract c is accepted, 0 if rejected.'],
        write: ['Run the starter: it accepts a fraction (66 k€).', 'Make take(c) binary.', 'Solve using mip. Expect 61 k€.']
      },
      math: [['take_c ∈ {0, 1}', 'binary variable take(c) ;', 'accept or reject'], ['max worth = Σ_c gain_c·take_c', 'income..  worth =E= sum(c, gain(c)*take(c)) ;', 'revenue in k€'], ['Σ_c tons_c·take_c ≤ 20', 'payload..  sum(c, tons(c)*take(c)) =L= wagon ;', 'tonnes'], ['Σ_c take_c ≤ 3', 'shunt..  sum(c, take(c)) =L= slots ;', 'number of contracts'], ['integer model', 'solve … maximizing worth using mip ;', 'lp + binary = Error 65']],
      listing: [['TYPE MIP … 6 discrete', 'the model has binary variables'], ['---- VARIABLE take.L  k2 1.000, k4 1.000, k6 1.000', 'accepted contracts; missing labels = 0 = rejected'], ['.M in a MIP', 'not a shadow price: ignore it here']],
      quiz: { q: 'Type the total weight of contracts k2 + k4 + k6 in tonnes.', a: 20, unit: 't', why: '9 + 5 + 6 = 20 t: exactly the wagon payload, with 3 contracts = slots.' },
      interpret: function (res) {
        var acc = [], tw = 0, tr = [];
        ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'].forEach(function (c) { if (lv(res, 'take', [c]) > 0.5) { acc.push(c); tw += WAGON.tons[c]; tr.push(WAGON.gain[c]); } });
        return 'Accept ' + b(acc.join(', ')) + ': ' + tw + ' t of 20 t, ' + acc.length + ' of 3 slots, revenue ' + tr.join(' + ') + ' = ' + b(num(res.solve.obj) + ' k€') + '.' +
          '<br>The LP promised 66 k€ by loading k1, k2 and a third of k3. Whole contracts cost ' + num(66 - res.solve.obj) + ' k€ of that promise, and rounding the LP plan (k1 + k2 + k3 = 28 t) would not even fit.';
      },
      recap: { why: 'The LP relaxation drops integrality, so for a max problem it is an upper bound on the MIP, the bound you used in Episode 3\'s Branch & Bound.', drill: 'Binary decision → binary variable + using mip; expect a question on Error 65.', pitfall: 'Keeping using lp (Error 65), or rounding the LP answer by hand, which can be infeasible.' }
    },
    G8: {
      story: {
        q: 'Which depot sites should Kranich open, and which site supplies which branch, at the lowest cost per year?',
        data: ['Sites <code>w</code>: Nordhof, Südkai, Westrand. Rent <code>rent(w)</code> = 90, 140, 110 k€/year if opened.', 'Capacity <code>room(w)</code> = 30, 40, 25 pallets per week.  Need <code>need(b)</code>: Ostmoor 12, Lindgrund 9, Seehalde 14, Birkenweil 8, Tannwiese 11 pallets per week.', '<code>haul(w,b)</code> = k€/year to supply one pallet per week from w to b.', '<code>open(w)</code> = 1 if site w opens. <code>flow(w,b)</code> = pallets per week. <code>bigM</code> = 100 (more than any flow).'],
        write: ['Define totalcost.. (rent + haulage).', 'Define capacity(w), supply(b), onlyifopen(w,b).', 'Model, solve minimizing yearly using mip, display. Expect 362 k€/year.']
      },
      math: [['min Σ_w rent_w·open_w + Σ_w Σ_b haul_wb·flow_wb', 'totalcost..  yearly =E= sum(w, rent(w)*open(w)) + sum((w,b), haul(w,b)*flow(w,b)) ;', 'rent + haulage'], ['Σ_b flow_wb ≤ room_w  ∀ w', 'capacity(w)..  sum(b, flow(w,b)) =L= room(w) ;', 'site capacity'], ['Σ_w flow_wb ≥ need_b  ∀ b', 'supply(b)..  sum(w, flow(w,b)) =G= need(b) ;', 'branch need'], ['flow_wb ≤ M·open_w  ∀ w, b', 'onlyifopen(w,b)..  flow(w,b) =L= bigM*open(w) ;', 'a closed site ships 0'], ['open_w ∈ {0, 1}', 'binary variable open(w) ;', 'open or not']],
      listing: [['---- VARIABLE open.L  nordhof 1.000, westrand 1.000', 'Nordhof and Westrand open; Südkai missing = 0 = closed'], ['---- VARIABLE flow.L (table)', 'rows = site, columns = branch, pallets per week; blank = 0']],
      quiz: { q: 'Type the rent in k€/year if only Nordhof and Westrand open.', a: 200, unit: 'k€/year', why: '90 + 110 = 200 k€/year; Südkai\'s 140 k€/year is saved.' },
      interpret: function (res) { return sitesStory(res) + '<br>Südkai stays closed: its 140 k€/year rent is more than the haulage it would save (Nordhof + Südkai would cost 366 k€/year). Vane\'s "open all three" is pure waste.'; },
      recap: { why: 'Big-M ties flow to the binary: open(w) = 0 forces every flow(w,b) to 0, open(w) = 1 makes the bound harmless.', drill: 'Capacitated facility location with Big-M is a standard modelling task.', pitfall: 'A bigM smaller than the possible flow cuts off good plans; a huge one weakens the relaxation.' }
    },
    G10: {
      story: {
        q: 'What is the cheapest route from the Hafenstadt depot to the Falkenrode hub?',
        data: ['Junctions <code>n</code>: hafen (start), moor, brueck, faehre, kai, wald, falken (goal).', 'Road costs <code>toll(n,nn)</code> in € (fuel + tolls): hafen→moor 4, hafen→brueck 6, moor→brueck 3, moor→faehre 8, moor→wald 9, brueck→faehre 5, brueck→kai 7, faehre→kai −3 (ferry refund), faehre→wald 4, kai→falken 5, wald→falken 6.', '<code>drive(n,nn)</code> = 1 if the truck takes that road.'],
        write: ['Define trip.. as a sum over the road set road(n,nn).', 'Define balance(n): out − in = +1 at the start, −1 at the goal, 0 elsewhere.', 'Solve minimizing using mip. Expect €13.']
      },
      math: [['min Σ_(n,nn)∈A toll·drive', 'trip..  euros =E= sum(road(n,nn), toll(n,nn)*drive(n,nn)) ;', 'real roads only'], ['Σ out − Σ in = b_n  ∀ n', 'balance(n)..  sum(nn$road(n,nn), drive(n,nn)) - sum(nn$road(nn,n), drive(nn,n)) =E= 1$start(n) - 1$goal(n) ;', 'out − in'], ['b_n = 1 (start), −1 (goal), 0 else', '1$start(n) - 1$goal(n)', '1$start(n) = 1 if n is in start, else 0']],
      listing: [['---- VARIABLE drive.L (table)', 'rows = from junction, columns = to junction; 1 = road used'], ['**** OBJECTIVE VALUE 13.000', 'trip cost in €']],
      quiz: { q: 'Type the cost in € of the route hafen → moor → wald → falken.', a: 19, unit: '€', why: '4 + 9 + 6 = €19. Keep it in mind: the model will find a cheaper one.' },
      interpret: function (res) { return pathStory(res) + '<br>The ferry refund on Fährhaus → Kaistraße (−€3) makes the detour via the ferry cheaper than Brückendorf → Kaistraße directly (€7).'; },
      recap: { why: 'Flow balance pushes one truck from start to goal; the cheapest such flow is the shortest path, even with a negative road.', drill: 'Shortest path as a binary LP with alias, a road set and $.', pitfall: 'sum(n, …) inside balance(n): Error 125. Use the alias nn.' }
    },
    G13: {
      story: {
        q: 'Write the full model from the paper brief alone.',
        data: ['All data and units are in the brief below.'],
        write: ['Sets and data first, then variables (goal variable free).', 'Equations: declare, then define with ..', 'Model, solve, display. Compile early, fix the first error first.']
      },
      math: [['max / min z', 'solve mdl minimizing z using lp ;', 'or maximizing; mip with binaries'], ['Σ_k', 'sum(k, …)', 'two indices: sum((d,m), …)'], ['∀ r', 'name(r)..', 'one row per element'], ['≤  =  ≥', '=L=  =E=  =G=', 'relations']],
      listing: [['**** MODEL STATUS 1 Optimal', 'you have a solution to read']],
      interpretVariant: [function (res) { return transportStory(res, 'crates'); }, function (res) { return sitesStory(res); }, function (res) { return pathStory(res, { 'faehre.kai': 0, 'wald.falken': 2 }); }],
      recap: { why: 'Every model is the same skeleton: data, variables, equations, model, solve, display.', drill: 'Aim to write a full model in about 45 minutes.', pitfall: 'Declaring the goal variable as positive (Error 301 here) or forgetting mip for binaries.' }
    },
    SANDBOX: {
      story: { q: 'Free practice: test any idea.', data: ['The starter is the G3 truck: 5 spaces, 9 t, light €20 and heavy €30 per pallet.'], write: ['Change something.', 'Run.', 'Read the listing and AURA\'s notes.'] },
      math: [['Σ_k pay_k·load_k', 'sum(k, pay(k)*load(k))', ''], ['≤ / = / ≥', '=L= / =E= / =G=', '']],
      listing: []
    }
  };
  lessons.forEach(function (l) { var gd = GUIDE[l.id]; if (gd) for (var k in gd) if (gd.hasOwnProperty(k)) l[k] = gd[k]; });

  var LISTING_BASE = [
    ['**** SOLVER STATUS 1 Normal Completion', 'the solver finished without a crash'],
    ['**** MODEL STATUS 1 Optimal', 'a best plan was found. 4 Infeasible = no plan meets all constraints; 3 Unbounded = objective grows forever (forgot positive?); 8 Integer Solution = MIP plan'],
    ['**** OBJECTIVE VALUE 120.000', 'the optimal value of the objective variable, in its unit (€, k€/year …)'],
    ['---- 9 VARIABLE load.L', '9 = line of the display statement. .L = level = optimal value of the variable'],
    ['---- 9 EQUATION limit.M', '.M = marginal = shadow price: change in the objective per +1 unit of that constraint\'s right-hand side (e.g. € per tonne). 0 = capacity left over'],
    ['light 3.000,  heavy 2.000', 'indexed output: label, then value. In 2-D tables: rows = first index, columns = second; blank or missing = 0'],
    ['*** Error 96 … line 5   ****  $96', 'compile error: the $ marks where GAMS got stuck; the real mistake is often on the line before']
  ];
  function stripComments(src) {
    var out = [], inText = false;
    String(src).split('\n').forEach(function (ln) {
      if (/^\$ontext/i.test(ln)) { inText = true; return; }
      if (/^\$offtext/i.test(ln)) { inText = false; return; }
      if (inText || ln.charAt(0) === '*') return;
      out.push(ln);
    });
    return out.join('\n');
  }
  function eqBodies(src) { // parts after '..' of every equation definition
    return stripComments(src).split(';').filter(function (s) { return s.indexOf('..') >= 0; })
      .map(function (s) { return s.slice(s.indexOf('..') + 2); });
  }
  function near(a, b, tol) { return Math.abs(a - b) <= (tol || 1e-6) * Math.max(1, Math.abs(b)); }
  function fmt(v) { return v === undefined || v === null || isNaN(v) ? '—' : String(Math.round(v * 1e6) / 1e6); }
  function lab(idx) { return idx.length ? "('" + idx.join("','") + "')" : ''; }

  function evalChecks(checks, src, res) {
    var compiled = !!res && res.errors && res.errors.length === 0;
    var solved = compiled && res.solve && res.solve.status === 'optimal';
    var clean = stripComments(src || '');
    return (checks || []).map(function (c) {
      var r = { label: c.label || '', pass: false, detail: '' };
      if (c.t === 'noerr') { r.label = r.label || 'Compiles and runs without errors'; r.pass = !!(res && res.ok && compiled); r.detail = res && res.errors && res.errors.length ? res.errors.length + ' error(s)' : ''; }
      else if (c.t === 'obj') {
        r.label = r.label || 'Objective value = ' + c.v;
        var o = solved ? res.solve.obj : null;
        r.pass = o !== null && near(o, c.v, c.tol); r.detail = solved ? 'AURA got ' + fmt(o) : (res && res.solve ? 'model status: ' + res.solve.status : 'no solve yet');
      } else if (c.t === 'level' || c.t === 'marg') {
        var fn = c.t === 'level' ? GAMS.level : GAMS.marginal, got = solved ? fn(res, c.sym, c.idx) : undefined;
        r.label = r.label || c.sym + (c.t === 'level' ? '.l' : '.m') + lab(c.idx) + ' = ' + c.v;
        r.pass = got !== undefined && (c.op === 'ge' ? got >= c.v - 1e-6 : c.op === 'le' ? got <= c.v + 1e-6 : near(got, c.v, c.tol));
        r.detail = solved ? (got === undefined ? 'symbol ' + c.sym + ' not found' : 'got ' + fmt(got)) : 'needs an optimal solve';
      } else if (c.t === 'levels') {
        var bad = [];
        if (solved) c.list.forEach(function (p) { var g = GAMS.level(res, c.sym, p[0]); if (g === undefined || !near(g, p[1])) bad.push(c.sym + lab(p[0]) + ' = ' + fmt(g) + ' (want ' + p[1] + ')'); });
        r.pass = solved && bad.length === 0; r.detail = solved ? bad.slice(0, 2).join('; ') : 'needs an optimal solve';
      } else if (c.t === 're') { r.pass = c.re.test(clean); }
      else if (c.t === 'nore') { r.pass = !c.re.test(clean); }
      else if (c.t === 'nolit') {
        var hits = [];
        eqBodies(src).forEach(function (b) { var m = b.replace(/'[^']*'|"[^"]*"/g, '').match(/(^|[^A-Za-z0-9_.])\d+(\.\d+)?/g); if (m) hits = hits.concat(m.map(function (s) { return s.replace(/^[^\d]/, ''); })); });
        r.pass = compiled && hits.length === 0; r.detail = hits.length ? 'found ' + hits.slice(0, 4).join(', ') : '';
      }
      return r;
    });
  }
  function checksFor(lesson, rec) {
    if (lesson.variants) return lesson.variants[(rec && rec.variant) || 0].checks;
    return lesson.checks;
  }
  function gamsCheck(lesson, src, res, variant) {
    var ch = lesson.variants ? lesson.variants[variant || 0].checks : lesson.checks;
    return evalChecks(ch, src, res);
  }

  // ------------------------------------------------------------------ friendly error translations
  var TRANSLATE = {
    2: 'I expected a name here. Labels like hafen or seehalde must be quoted when used as constants: ship.up(\'kranz\',\'seehalde\').',
    8: 'A bracket is not closed. Count the ( and ) in this line, sums need one each.',
    36: 'An equation definition needs two dots after its name: write  name..  left =E= right ;',
    37: 'Inside equations "=" is not allowed. Use =E= (equal), =L= (less or equal) or =G= (greater or equal).',
    65: 'This model has binary or integer variables, so it must be solved "using mip", not "using lp".',
    66: 'A symbol is used in the model but never received values. Did you declare a parameter without its /data/?',
    71: 'An equation was declared but never defined with "..". Every declared equation needs a definition (often this follows from an earlier error).',
    96: 'You probably forgot a ; at the end of the previous declaration. I read the next keyword as part of it.',
    97: 'Explanatory text cannot start with $, = or "..". Most often the ; on the previous line is missing.',
    120: 'I do not know this set. Declare it, or add an alias(i,j) if you need a second name for the same set.',
    125: 'This index is already controlled, for example sum(i, …) inside an equation that is declared over (i). Use the alias (j) or drop the sum.',
    140: 'Unknown symbol: you use a name that was never declared. Check the spelling or declare it first.',
    141: 'This symbol has no values yet. Variables have levels only after a solve; parameters need data.',
    143: 'After a solve, variables need a suffix in display: write load.L (level) or limit.M (marginal).',
    148: 'Wrong number of indices: the symbol is used with more or fewer indices than declared. An equation that uses i must be declared as name(i)..',
    149: 'An index here is not controlled. Put it in the equation domain, e.g. con(i).., or inside a sum.',
    160: 'A single label is expected here. Quote it: \'hafen\'.',
    170: 'This element is not in the set. Check spelling, and use a decimal point (5.5), not a comma (5,5).',
    184: 'This name already exists. GAMS ignores case, so C and c are the same symbol.',
    191: 'A quote is opened but not closed on this line.',
    256: 'The solve statement could not be analysed. Look at the error just before it.',
    257: 'I did not try the solve because of earlier errors. Fix the first error first.',
    300: 'Two variables are multiplied. I can only solve linear models (LP/MIP).',
    301: 'The objective must be a single free variable: declare it with "variable F ;", not as positive or indexed.',
    409: 'You probably forgot a ; on the line before the marker, so I could not find where the next statement starts.'
  };
  // Concrete "change line N from … to …" suggestion for the first error. Returns {line, before, after, note} or null.
  function fixFor(e, errs, src) {
    var L = String(src).split('\n'), n = e.line, t = n ? (L[n - 1] || '') : '', tt = t.trim(), r = null;
    function prevCode(k) { for (var p = k - 1; p >= 1; p--) { var s = (L[p - 1] || '').trim(); if (s && s.charAt(0) !== '*') return p; } return 0; }
    if (e.code === 96 || e.code === 409 || e.code === 97) {
      var p = prevCode(n), ps = p ? L[p - 1].replace(/\s+$/, '') : '';
      if (p && !/;\s*$/.test(ps)) r = { line: p, before: ps.trim(), after: ps.trim() + ' ;', note: 'Line ' + p + ' never ended, so line ' + n + ' was read as part of it. Add ; at the end of line ' + p + '.' };
    } else if (e.code === 36) {
      var m = tt.match(/^([A-Za-z_]\w*(?:\([^)]*\))?)\s+(?!\.\.)(.*)$/);
      if (m && tt.indexOf('..') < 0) { var rest = m[2].replace(/(^|[^=<>:$])=(?![=EeLlGg]=?)/, '$1=E='); r = { line: n, before: tt, after: m[1] + '..  ' + rest, note: 'Put two dots after the equation name' + (rest !== m[2] ? ' and write =E= instead of =' : '') + '.' }; }
    } else if (e.code === 37) {
      var a37 = tt.replace(/(\s)=(\s)/, '$1=E=$2'); if (a37 !== tt) r = { line: n, before: tt, after: a37, note: 'Replace = by =E= (or =L= / =G= if it is a limit).' };
    } else if (e.code === 148 || e.code === 149) {
      var me = tt.match(/^([A-Za-z_]\w*)\s*\.\./), idx = e.code === 149 ? e.sym : '';
      if (!idx) errs.forEach(function (o) { if (o.code === 149 && o.line === n && o.sym) idx = o.sym; });
      if (me && idx) r = { line: n, before: tt, after: tt.replace(/^([A-Za-z_]\w*)\s*\.\./, '$1(' + idx + ')..'), note: 'The equation uses ' + idx + ' outside a sum, so it needs the domain (' + idx + '): one row per element.' + (new RegExp('\\b' + me[1] + '\\s*\\(', 'i').test(L.filter(function (s) { return s.indexOf('..') < 0; }).join('\n')) ? ' (The declaration already has it.)' : ' Declare it as ' + me[1] + '(' + idx + ') too.') };
    } else if (e.code === 143 && e.sym) {
      var a143 = tt.replace(new RegExp('\\b' + e.sym + '\\b(?!\\s*\\.)', 'i'), e.sym + '.L'); if (a143 !== tt) r = { line: n, before: tt, after: a143, note: 'Add the suffix .L (level) to ' + e.sym + '.' };
    } else if (e.code === 65) {
      var sl = 0; L.forEach(function (s, k) { if (/using\s+lp\b/i.test(s)) sl = k + 1; });
      if (sl) r = { line: sl, before: L[sl - 1].trim(), after: L[sl - 1].trim().replace(/using\s+lp\b/i, 'using mip'), note: 'Binary variables need a MIP solver.' };
    } else if (e.code === 140 && e.sym) {
      r = { line: n, before: tt, after: '', note: '"' + e.sym + '" is not declared above line ' + n + '. Check its spelling, or declare it before this line.' };
    } else if (e.code === 120 && e.sym) {
      r = { line: n, before: tt, after: '', note: 'Set "' + e.sym + '" is unknown. If it is a second name for an existing set, add  alias(i,' + e.sym + ') ;  before line ' + n + '.' };
    } else if (e.code === 125 && e.sym) {
      r = { line: n, before: tt, after: '', note: e.sym + ' is already fixed by the equation domain. Sum over the alias instead (e.g. sum(j, …)).' };
    }
    return r;
  }
  function blankAt(src, L) {
    var lines = String(src).split('\n'), k = 0;
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].charAt(0) === '*') continue;
      if (lines[i].indexOf('___') >= 0) return { line: i + 1, text: lines[i].trim(), prompt: (L.blanks && L.blanks[k]) || 'Replace ___ by the right value.', k: k };
      k += (lines[i].match(/___/g) || []).length;
    }
    return null;
  }

  var MOOD_LINES = {
    ok: ['MODEL UNDERSTOOD. I FEEL… FEASIBLE.', 'THANK YOU. I CAN READ MY OWN PLANS NOW.', 'CHECKS PASSED. CONFIDENCE 100 %. NOT 112. JUST 100.'],
    fail: ['IT COMPILES. BUT THE NUMBERS DISAGREE WITH THE REFERENCE.', 'SOLVED, BUT NOT THE PLAN GRETA NEEDS.']
  };

  // ------------------------------------------------------------------ episode links
  var EP_FALLBACK = { 1: 'Five Spaces, Nine Tons', 2: 'The Price of Sabotage', 3: 'Half a Truck', 4: 'Bread Before Dawn', 6: 'Ping-Pong Gateway', 9: 'Mila\'s Clock' };
  function epTitle(n) { try { if (window.Content && Content.episodes[n]) return Content.episodes[n].title; } catch (e) {} return EP_FALLBACK[n] || ''; }
  function epLabel(n) { return 'Episode ' + n + ' · ' + epTitle(n); }
  // keep the debrief's "Machine Room ticket unlocked: …" line in step with the current ticket titles
  try {
    if (typeof window !== 'undefined' && window.Content && Content.episodes) Object.keys(Content.episodes).forEach(function (k) {
      var e = Content.episodes[k]; if (!e || !e.unlocksGams) return;
      e.unlocksGams = String(e.unlocksGams).split('·').map(function (p) { var m = p.trim().match(/^(G\d+)\b/), l = m && byIdRaw(m[1]); return l ? l.id + ' ' + l.title : p.trim(); }).join(' · ');
    });
  } catch (e) {}
  function byIdRaw(id) { for (var i = 0; i < lessons.length; i++) if (lessons[i].id === id) return lessons[i]; return null; }

  // ------------------------------------------------------------------ UI
  function unlocked(l) {
    var st = G.state, u = l.unlock || {};
    if (u.always) return true;
    if (u.ep !== undefined) return !!(st.done && st.done[u.ep]);
    if (u.gams) return !!(st.gams && st.gams[u.gams] && st.gams[u.gams].done);
    return false;
  }
  function lockText(l) {
    var u = l.unlock || {};
    if (u.ep !== undefined) return 'Finish ' + epLabel(u.ep) + ' first';
    if (u.gams) return 'Finish ticket ' + u.gams + ' first';
    return 'Locked';
  }
  function rec(id) { var gm = G.state.gams = G.state.gams || {}; if (!gm[id] || typeof gm[id] !== 'object') gm[id] = {}; return gm[id]; }
  function md(s) { return G.esc(s).replace(/`([^`]+)`/g, '<code>$1</code>'); }
  function byId(id) { return byIdRaw(id); }
  function narrow() { try { return window.matchMedia('(max-width:600px)').matches; } catch (e) { return false; } }

  var STYLE = '.mr2{flex:1;display:flex;flex-direction:column;gap:12px;padding:12px max(1.5vw,12px) 20px;background:var(--night);min-width:0}' +
    '.mr-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.mr-top svg{width:46px;flex:none}.mr-top h2{margin:0;color:var(--paper);font-size:22px;white-space:nowrap}' +
    '.mr-say{font-family:"IBM Plex Mono",monospace;color:var(--teal);font-size:14px}.mr-top .mr-say{flex:1 1 240px}' +
    '.mr-strip{display:flex;flex-wrap:wrap;gap:6px}.mr-chip{font:14px/1.15 Oswald,sans-serif;padding:5px 9px;border:2px solid #000;border-radius:4px;background:var(--paper);color:var(--ink);cursor:pointer;display:flex;gap:6px;align-items:baseline;white-space:nowrap;min-height:32px}' +
    '.mr-chip .mr-ep{font:11px "IBM Plex Mono",monospace;color:var(--slate)}.mr-chip .st{font-size:13px}.mr-chip.done{background:#cfe8c9}.mr-chip.on{background:var(--teal);box-shadow:3px 3px 0 #000}' +
    '.mr-chip[disabled]{background:#7d8a8e;color:#1b1b1e;cursor:not-allowed;opacity:.8}' +
    '.mr-intro{background:var(--paper);color:var(--ink);border:3px solid #000;border-radius:8px;box-shadow:5px 5px 0 #000;padding:10px 14px;display:grid;grid-template-columns:1.1fr 1.2fr 1fr auto;gap:8px 18px;align-items:start;font-size:14px;line-height:1.4}' +
    '.mr-intro h4{margin:0 0 3px;font:500 15px Oswald,sans-serif;letter-spacing:.03em;text-transform:uppercase}.mr-intro p{margin:0 0 4px}.mr-intro ol,.mr-intro ul{margin:0;padding-left:1.2em}.mr-intro li{margin:1px 0}' +
    '.mr-intro ul{list-style:none;padding:0}.mr-intro code{background:#fff;padding:0 3px}' +
    '.mr-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:16px;align-items:start}' +
    '.mr-left{position:sticky;top:8px;max-height:calc(100vh - 16px);overflow:auto;padding:12px 14px}.mr-right{display:flex;flex-direction:column;gap:10px;min-width:0}' +
    '.mr-left>summary{cursor:pointer;list-style:none}.mr-left>summary::-webkit-details-marker{display:none}.mr-left>summary h3{margin:2px 0 6px;font-size:21px}' +
    '.mr-left>summary .tw{float:right;font:13px "IBM Plex Mono",monospace;color:var(--slate)}.mr-left[open]>summary .tw .c{display:none}.mr-left:not([open])>summary .tw .o{display:none}' +
    '.mr-tags{display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center}.mr-tags .tag{margin:0;font-size:13px;padding:1px 8px}' +
    '.mr-hook{margin:0 0 4px;font-size:14.5px;line-height:1.4}.mr-hook b{font-family:Oswald,sans-serif;font-weight:500}' +
    '.mr-ref{background:#fff;border:1px solid var(--paper-d);padding:8px;font-size:13px;white-space:pre;overflow-x:auto;margin:6px 0}' +
    '.mr-cons{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch}.mr-cons .console{flex:2 1 300px;margin-top:0;min-height:120px;max-height:330px}.mr-tr{flex:1 1 220px;padding:12px}' +
    '.mr-checks{list-style:none;margin:0;padding:0}.mr-checks li{padding:3px 0;border-bottom:1px dashed var(--paper-d);font-size:14.5px}' +
    '.mr-checks .y{color:#3f8f4f;font-weight:700}.mr-checks .n{color:var(--tomato);font-weight:700}.mr-checks small{color:var(--slate);display:block;margin-left:1.6em}' +
    '.mr-gut{overflow:hidden}.mr-title{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}.mr-title h2{color:var(--paper);margin:0;font-size:20px}' +
    '.mr2 .editor{min-height:0}.mr2 textarea.code{min-height:260px;height:44vh}' +
    '.mr-left code{background:#fff;padding:0 3px;border-radius:2px;font-size:.92em}.mr-timer{font-family:"IBM Plex Mono",monospace}' +
    '.mr-q{margin:6px 0;padding:6px 10px;background:#fff;border-left:5px solid var(--teal);border-radius:3px}.mr-q h4{margin:5px 0 2px;font-family:Oswald,sans-serif;font-weight:500;font-size:14px;letter-spacing:.03em;text-transform:uppercase}' +
    '.mr-q p,.mr-q ul,.mr-q ol{margin:2px 0 4px;font-size:14.5px}.mr-q ul,.mr-q ol{padding-left:1.3em}' +
    '.mr-det{margin:8px 0;background:#fff;border:1px solid var(--paper-d);border-radius:3px;padding:3px 10px;color:var(--ink)}.mr-det summary{cursor:pointer;font-family:Oswald,sans-serif;font-size:16px;padding:4px 0}' +
    '.mr-right>.mr-det{background:var(--paper)}' +
    '.mr-map{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:2px 10px;font-size:14px;margin:4px 0 6px}.mr-map .h{font-weight:700;border-bottom:2px solid var(--ink)}' +
    '.mr-map .m{font-family:"Cambria Math","STIX Two Math",Georgia,serif;font-size:15px}.mr-map code,.mr-lst code{font-family:"IBM Plex Mono",monospace;white-space:pre-wrap;word-break:break-word;font-size:13px;background:#f3efe4;padding:1px 3px}' +
    '.mr-map .n{grid-column:1/-1;color:var(--slate);font-size:13px;border-bottom:1px dashed var(--paper-d);padding-bottom:3px}' +
    '.mr-lst{list-style:none;padding:0;margin:4px 0}.mr-lst li{padding:4px 0;border-bottom:1px dashed var(--paper-d);font-size:14px}.mr-lst li code{display:block;margin-bottom:2px}' +
    '.mr-walk{margin:8px 0;padding:8px 10px;background:#fff;border:2px solid var(--ink);border-radius:4px}.mr-wcode{background:#0d1418;color:#cfe;font-family:"IBM Plex Mono",monospace;font-size:12.5px;padding:6px 8px;border-radius:3px;overflow-x:auto;white-space:pre}' +
    '.mr-wcode .cur{background:var(--teal);color:#0d1418}.mr-wcode .fut{color:#4a5a60}.mr-wbox{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0;font-size:14.5px}.mr-wbox>div{flex:1 1 200px}' +
    '.mr-in{font-family:"IBM Plex Mono",monospace;font-size:15px;width:8em;padding:4px 6px;border:2px solid var(--ink);border-radius:3px}.mr-blanks{margin:4px 0;padding-left:1.4em;font-size:14.5px}.mr-blanks li{margin:2px 0}' +
    '.mr-fix{background:#fff;color:var(--ink);padding:6px 8px;border-radius:3px;margin:6px 0;font-size:14px}.mr-fix code{display:block;font-family:"IBM Plex Mono",monospace;white-space:pre-wrap;word-break:break-word}' +
    '.mr-fix .was{color:var(--tomato);text-decoration:line-through}.mr-fix .now{color:#2d7a3c;font-weight:700}.mr-res{color:var(--ink);padding:12px 14px}.mr-res p{margin:4px 0;font-size:15px}' +
    '.mr-tr p{font-size:14.5px}.mr-tr .mr-head{display:flex;gap:10px;align-items:center}.mr-tr .mr-head svg{width:56px;flex:none}.mr-chk{padding:10px 14px}' +
    '@media (max-width:1100px){.mr-intro{grid-template-columns:1fr 1fr}.mr-intro .x{grid-column:1/-1}}' +
    '@media (max-width:900px){.mr-grid{grid-template-columns:minmax(0,1fr)}.mr-left{position:static;max-height:none;overflow:visible}.mr2 textarea.code{height:auto;min-height:260px}}' +
    '.mr-qs{margin:0;font-size:14.5px}.mr-left[open] .mr-qs{display:none}.mr-sel{display:none;align-items:center;gap:8px;color:var(--paper);font:15px Oswald,sans-serif}.mr-sel select{flex:1;min-width:0;font:15px "IBM Plex Sans",sans-serif;padding:8px;border:2px solid #000;border-radius:4px;background:var(--paper);color:var(--ink)}.mr-phone{display:none}.mr-chip{flex:none}' +
    '@media (max-width:600px){.mr-strip{display:none}.mr-sel{display:flex}.mr-map-eps ul{display:none}.mr-phone{display:block}.mr-intro{gap:4px}.mr-chip .tt,.mr-chip .mr-ep{display:none}.mr-chip.on .tt{display:inline}' +
    '.mr-intro{grid-template-columns:1fr}.mr-top .mr-say{display:none}.mr-map{grid-template-columns:1fr}.mr-map .h:nth-child(2){display:none}.mr-map .m{margin-top:4px}.mr-left{padding:10px}}';

  var current = null, saveTimer = null, clock = null, visited = {}, openState = {};
  function isOpen(L, key, dflt) { var k = L.id + ':' + key; return openState[k] !== undefined ? openState[k] : !!dflt; }

  function pickDefault() {
    var i, l;
    for (i = 0; i < lessons.length; i++) { l = lessons[i]; if (!l.sandbox && unlocked(l) && !rec(l.id).done) return l.id; }
    if (current && byId(current) && unlocked(byId(current))) return current;
    for (i = 0; i < lessons.length; i++) { l = lessons[i]; if (!l.sandbox && unlocked(l)) return l.id; }
    return 'SANDBOX';
  }
  function screen(root) {
    if (!document.getElementById('mr-style')) { var s = document.createElement('style'); s.id = 'mr-style'; s.textContent = STYLE; document.head.appendChild(s); }
    var cur = current && byId(current);
    if (!cur || !unlocked(cur) || rec(cur.id).done || cur.sandbox) current = pickDefault();
    render(root);
  }

  function modeTag(L) {
    if (L.sandbox) return '';
    var m = L.drill ? 'You do · timed' : L.mode === 'ido' ? 'I do · AURA shows each line' : L.mode === 'wedo' ? 'We do · fill the blanks' : 'You do · on your own';
    return '<span class="tag teal">' + m + '</span>';
  }
  function introHtml(open) {
    var any = lessons.some(function (l) { return !l.sandbox && unlocked(l); });
    var groups = [], seen = {};
    lessons.forEach(function (l) { if (l.ep && !seen[l.ep]) { seen[l.ep] = []; groups.push(l.ep); } if (l.ep) seen[l.ep].push(l.id); });
    if (!open) return '';
    return '<section class="mr-intro" id="mr-intro" aria-label="About the Machine Room">' +
      '<div><h4>What is this room?</h4><p>AURA, the mainframe NULLPUNKT leased to Kranich, can follow a plan but cannot <i>make</i> one. You teach it <b>GAMS</b>: the modelling language real planners use to hand a model to a solver.</p></div>' +
      '<div class="mr-map-eps"><h4>Each ticket re-uses an episode</h4><p class="mr-phone">Each ticket re-uses a model you solved by hand in an episode; the ticket list shows which one.</p><ul>' + groups.map(function (n) { return '<li><b>' + seen[n].join(', ') + '</b> ← ' + G.esc(epLabel(n)) + '</li>'; }).join('') +
      '<li><b>G13</b> mixes them under time pressure; the <b>Sandbox</b> is free practice.</li></ul>' + (any ? '' : '<p><b>No ticket unlocked yet:</b> play Episode 1 on the Pinboard. Meanwhile, try the Sandbox.</p>') + '</div>' +
      '<div><h4>How a ticket works</h4><ol><li>Read the brief (left).</li><li>Write or complete the code (right).</li><li>Press <b>Run</b>: AURA compiles and solves.</li><li>Read the listing in the black console.</li><li>Auto-checks all green → Greta pays €300.</li></ol></div>' +
      '<div class="x"><button class="btn small" id="mr-gotit">Got it</button></div></section>';
  }
  function stripHtml() {
    return '<nav class="mr-strip" aria-label="Tickets">' + lessons.map(function (l) {
      var un = unlocked(l), r = G.state.gams && G.state.gams[l.id], dn = r && r.done;
      var st = !un ? '🔒' : dn ? '✓' : l.sandbox ? '' : '•';
      return '<button class="mr-chip' + (l.id === current ? ' on' : dn ? ' done' : '') + '" data-t="' + l.id + '"' + (un ? '' : ' disabled') +
        ' title="' + G.esc((l.sandbox ? '' : l.id + ' · ') + l.title + (l.ep ? ' (re-uses ' + epLabel(l.ep) + ')' : '') + (un ? (dn ? ' · done' : '') : ' · ' + lockText(l))) + '"' + (l.id === current ? ' aria-current="true"' : '') + '>' +
        '<b>' + G.esc(l.sandbox ? 'Sandbox' : l.id) + '</b>' + (l.sandbox ? '' : '<span class="tt">' + G.esc(l.title) + '</span>') +
        (l.ep ? '<span class="mr-ep">Ep ' + l.ep + '</span>' : '') + (st ? '<span class="st" aria-label="' + (!un ? 'locked' : dn ? 'done' : 'open') + '">' + st + '</span>' : '') + '</button>';
    }).join('') + '</nav>' +
      '<label class="mr-sel"><span>Ticket</span><select id="mr-sel" aria-label="Choose a ticket">' + lessons.map(function (l) {
        var un = unlocked(l), r = G.state.gams && G.state.gams[l.id], dn = r && r.done;
        return '<option value="' + l.id + '"' + (l.id === current ? ' selected' : '') + (un ? '' : ' disabled') + '>' + (!un ? '🔒 ' : dn ? '✓ ' : '') +
          G.esc((l.sandbox ? '' : l.id + ' · ') + l.title + (l.ep ? ' (Ep ' + l.ep + ')' : '')) + '</option>';
      }).join('') + '</select></label>';
  }
  function storyHtml(L, V) {
    var S = L.story; if (!S) return '';
    var data = V ? [G.esc(V.brief)] : S.data;
    return '<div class="mr-q"><h4>The question</h4><p>' + S.q + '</p><h4>The data (with units)</h4><ul>' + data.map(function (d) { return '<li>' + d + '</li>'; }).join('') +
      '</ul><h4>What you\'ll write</h4><ol>' + S.write.map(function (d) { return '<li>' + d + '</li>'; }).join('') + '</ol></div>';
  }
  function det(L, key, title, body, dflt) { return '<details class="mr-det" data-k="' + key + '"' + (isOpen(L, key, dflt) ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>'; }
  function mapHtml(L) {
    if (!L.math || !L.math.length) return '';
    return det(L, 'map', 'Math ↔ GAMS: how each line is written', '<p style="margin:4px 0;font-size:14px">Left: the model as on paper. Right: the same thing as a GAMS statement.</p><div class="mr-map"><div class="h">Math</div><div class="h">GAMS</div>' +
      L.math.map(function (r) { return '<div class="m">' + G.esc(r[0]) + '</div><div><code>' + G.esc(r[1]) + '</code></div>' + (r[2] ? '<div class="n">' + G.esc(r[2]) + '</div>' : ''); }).join('') + '</div>', false);
  }
  function listingHtml(L) {
    var rows = LISTING_BASE.concat(L.listing || []);
    return det(L, 'lst', 'How to read the listing (the black console)', '<ul class="mr-lst">' + rows.map(function (r, k) {
      return (k === LISTING_BASE.length ? '<li><b>In this ticket:</b></li>' : '') + '<li><code>' + G.esc(r[0]) + '</code>' + G.esc(r[1]) + '</li>';
    }).join('') + '</ul>', false);
  }
  function quizHtml(L, R) {
    if (!L.quiz) return '';
    var done = R.quiz;
    return '<div class="mr-q" id="mr-quiz"><h4>Check your understanding</h4><p>' + G.esc(L.quiz.q) + '</p><div class="row" style="gap:6px;align-items:center">' +
      '<input class="mr-in" id="mr-qin" inputmode="decimal" aria-label="Your answer in ' + G.esc(L.quiz.unit) + '"' + (done ? ' value="' + G.esc(String(L.quiz.a)) + '"' : '') + '> <span>' + G.esc(L.quiz.unit) + '</span>' +
      '<button class="btn small" id="mr-qbtn">Check</button></div><div class="fb' + (done ? ' good' : '') + '" id="mr-qfb" style="margin-top:6px">' + (done ? 'Right. ' + G.esc(L.quiz.why) : '') + '</div></div>';
  }
  function walkHtml(L, R) {
    var W = L.walk, k = Math.min(R.wt || 0, W.length), fin = k >= W.length, st = W[Math.min(k, W.length - 1)];
    var code = W.map(function (w, i) { return '<div class="' + (i === k ? 'cur' : i > k ? 'fut' : '') + '">' + (i + 1) + '  ' + G.esc(i > k && !fin ? '…' : w.code) + '</div>'; }).join('');
    var body = fin ? '<p style="font-size:14.5px;margin:6px 0"><b>Walkthrough done.</b> Now write it yourself: the editor already holds the scalars, the variables, the equation names and the model line. Type the three definitions, the solve and the display, then press Run.</p>' :
      '<div class="mr-wbox"><div><b>Math:</b> <span style="font-family:Cambria Math,Georgia,serif">' + G.esc(st.math) + '</span><p style="margin:4px 0">' + G.esc(st.say) + '</p></div>' +
      (st.ask && !(R.wa && R.wa[k]) ? '<div><b>Your turn:</b> ' + G.esc(st.ask) + '<div class="row" style="gap:6px;margin-top:4px"><input class="mr-in" id="mr-win" aria-label="Your answer"><button class="btn small" id="mr-wchk">Check</button></div><div class="fb" id="mr-wfb"></div></div>' :
        st.ask ? '<div class="fb good" style="margin-top:0">' + G.esc(st.why) + '</div>' : '') + '</div>';
    var locked = !fin && st.ask && !(R.wa && R.wa[k]);
    return '<div class="mr-walk" id="mr-walk"><span class="tag">I do · AURA explains line ' + Math.min(k + 1, W.length) + ' of ' + W.length + '</span>' +
      '<div class="mr-wcode" aria-label="Model so far">' + code + '</div>' + body +
      '<div class="row" style="gap:6px">' + (k > 0 ? '<button class="btn small ghost" id="mr-wback">Back</button>' : '') +
      (!fin ? '<button class="btn small" id="mr-wnext"' + (locked ? ' disabled title="Answer the question first"' : '') + '>' + (k === W.length - 1 ? 'Finish' : 'Next line') + '</button>' : '<button class="btn small ghost" id="mr-wagain">Replay walkthrough</button>') + '</div></div>';
  }
  function wedoHtml(L) {
    var lines = L.starter.split('\n'), k = 0, items = [];
    lines.forEach(function (ln, i) { if (ln.charAt(0) !== '*' && ln.indexOf('___') >= 0) { items.push('<li><b>Line ' + (i + 1) + ':</b> ' + G.esc(L.blanks[k] || '') + '</li>'); k++; } });
    return '<div class="mr-walk" id="mr-wedo"><span class="tag">We do · fill the ' + items.length + ' blanks ___</span><p style="margin:4px 0 2px;font-size:14.5px">The rules are already on the card: the same ones you wrote in G1, now over sets. Fill each blank from the data above:</p><ol class="mr-blanks">' + items.join('') + '</ol><p class="muted" style="margin:0;font-size:13.5px">Run any time: AURA names the first blank still open.</p></div>';
  }

  function render(root) {
    var L = byId(current), R = rec(L.id);
    if (L.variants && R.variant === undefined) { R.variant = Math.floor(Math.random() * L.variants.length); R.start = Date.now(); G.save(); }
    if (R.code === undefined) R.code = L.starter;
    var V = L.variants ? L.variants[R.variant] : null;
    var gm = G.state.gams || {}, introOpen = !gm._intro;

    var hookHtml = L.hook.map(function (h) {
      var nm = (window.Art && Art.names && Art.names[h[0]]) || h[0];
      return '<p class="mr-hook"><b>' + G.esc(String(nm).split(' · ')[0]) + ':</b> ' + G.esc(h[1]) + '</p>';
    }).join('');

    var shown = R.hints || 0, fails = R.fails || 0, canSol = !L.sandbox && !L.drill && fails >= 3;
    var briefOpen = !(narrow() && (R.code !== L.starter || R.done));
    var brief = '<details class="panel mr-left" id="mr-brief"' + (briefOpen ? ' open' : '') + '><summary>' +
      '<span class="tw"><span class="o">hide brief ▴</span><span class="c">show brief ▾</span></span>' +
      '<div class="mr-tags"><span class="tag">' + (L.sandbox ? 'Practice card' : 'Ticket ' + G.esc(L.id)) + '</span>' + (R.done ? '<span class="tag teal">✓ Done</span>' : '') + modeTag(L) + '</div>' +
      '<h3>' + G.esc(L.title) + (V ? ' · ' + G.esc(V.name) : '') + '</h3>' +
      (L.ep ? '<p class="muted" style="margin:0 0 6px;font-size:14px">Re-uses the model you solved by hand in <b>' + G.esc(epLabel(L.ep)) + '</b>.</p>' : '') + (L.story ? '<p class="mr-qs"><b>The question:</b> ' + L.story.q + '</p>' : '') + '</summary>' +
      hookHtml + storyHtml(L, V) +
      (L.mode === 'ido' && L.walk ? walkHtml(L, R) : L.mode === 'wedo' && L.blanks ? wedoHtml(L) : '') +
      '<p style="font-size:14.5px;margin:6px 0"><b>Goal:</b> ' + md(L.goal) + '</p>' + quizHtml(L, R) +
      (V ? '<p class="mono">Time: <span class="mr-timer" id="mr-timer">00:00</span> / 45:00 <button class="btn small ghost" id="mr-reroll">New challenge paper</button></p>' : '') +
      '<div id="mr-hints">' + L.hints.slice(0, shown).map(function (h, k) { return '<div class="fb" style="margin-top:6px">Hint ' + (k + 1) + ': ' + md(h) + '</div>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:8px;gap:6px">' +
      (shown < L.hints.length ? '<button class="btn small ghost" id="mr-hint">Show hint (' + (shown + 1) + '/' + L.hints.length + ')</button>' : '') +
      (L.sandbox || L.drill ? '' : '<button class="btn small ghost" id="mr-sol"' + (canSol ? '' : ' disabled') + '>' + (canSol ? 'Show reference solution' : 'Reference solution after 3 failed runs (' + Math.min(fails, 3) + '/3)') + '</button>') +
      '</div><div id="mr-solbox"></div>' + mapHtml(L) +
      det(L, 'ref', 'Reference card (syntax reminders)', '<pre class="mr-ref">' + G.esc(L.ref) + '</pre>', false) +
      '<div class="mr-tags" style="margin-top:6px">' + L.concepts.map(function (c) { return '<span class="tag teal">' + G.esc(c) + '</span>'; }).join('') + '</div></details>';

    root.innerHTML = G.bar() + '<main class="mr2">' +
      '<div class="mr-top"><svg viewBox="0 0 300 340" aria-hidden="true">' + Art.bust('aura', R.done ? 'smile' : 'neutral') + '</svg><h2>The Machine Room</h2>' +
      '<span class="mr-say">TEACH ME GAMS, ONE PUNCH CARD AT A TIME.</span>' +
      '<button class="btn small ghost" id="mr-about" aria-expanded="' + introOpen + '">' + (introOpen ? 'Hide intro' : 'What is this room?') + '</button></div>' +
      introHtml(introOpen) + stripHtml() +
      '<div class="mr-grid">' + brief +
      '<section class="mr-right" aria-label="Editor and console">' +
      '<div class="mr-title"><h2>' + G.esc(L.sandbox ? 'Sandbox' : L.id + ' · ' + L.title) + '</h2><div class="row" style="gap:6px">' +
      '<button class="btn" id="mr-run">Run ▸</button><button class="btn ghost" id="mr-reset">Reset to starter</button></div></div>' +
      '<div class="editor"><div class="gutter mr-gut" id="mr-gut" aria-hidden="true"></div>' +
      '<textarea class="code" id="mr-code" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="GAMS code editor. Tab inserts spaces, Escape then Tab leaves the editor, Ctrl+Enter runs."></textarea></div>' +
      '<p class="muted" style="margin:0;font-size:13px">Ctrl+Enter runs · Tab inserts 4 spaces · Esc, then Tab leaves the editor</p>' +
      '<div class="mr-cons"><div class="console" id="mr-out" role="log" aria-live="polite"><span class="muted">AURA is waiting for a punch card. Press Run.</span></div>' +
      '<div class="panel dark mr-tr" id="mr-tr"><span class="tag teal">AURA translation</span><p class="mr-say" style="margin:0">PLAIN-LANGUAGE NOTES APPEAR HERE AFTER A RUN.</p></div></div>' +
      '<div class="panel mr-res" id="mr-res" hidden></div>' +
      (L.sandbox ? '' : '<div class="panel mr-chk"><span class="tag">Auto-checks</span><ul class="mr-checks" id="mr-checks">' + checkList(evalChecks(checksFor(L, R), '', null), true) + '</ul></div>') +
      listingHtml(L) +
      '</section></div></main>';
    G.wireBar(root);
    wire(root, L, R);
  }

  function checkList(rs, fresh) {
    return rs.map(function (r) {
      return '<li><span class="' + (fresh ? 'muted' : r.pass ? 'y' : 'n') + '">' + (fresh ? '○' : r.pass ? '✓' : '✗') + '</span> ' + G.esc(r.label) +
        (!fresh && !r.pass && r.detail ? '<small>' + G.esc(r.detail) + '</small>' : '') + '</li>';
    }).join('');
  }

  function wire(root, L, R) {
    var ta = root.querySelector('#mr-code'), gut = root.querySelector('#mr-gut'), escMode = false;
    ta.value = R.code;
    function lines() { var n = ta.value.split('\n').length, s = ''; for (var i = 1; i <= n; i++) s += i + '\n'; gut.textContent = s + '\n\n'; gut.scrollTop = ta.scrollTop; }
    lines();
    ta.addEventListener('scroll', function () { gut.scrollTop = ta.scrollTop; });
    ta.addEventListener('input', function () {
      lines(); R.code = ta.value;
      clearTimeout(saveTimer); saveTimer = setTimeout(G.save, 700);
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { escMode = true; return; }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); return; }
      if (e.key === 'Tab' && !escMode && !e.shiftKey) {
        e.preventDefault();
        var a = ta.selectionStart, bb = ta.selectionEnd;
        ta.value = ta.value.slice(0, a) + '    ' + ta.value.slice(bb);
        ta.selectionStart = ta.selectionEnd = a + 4;
        ta.dispatchEvent(new Event('input'));
        return;
      }
      escMode = false;
    });

    var sel = root.querySelector('#mr-sel');
    if (sel) sel.onchange = function () { R.code = ta.value; G.save(); visited[L.id] = true; current = sel.value; render(root); };
    root.querySelectorAll('[data-t]').forEach(function (bt) {
      bt.onclick = function () { R.code = ta.value; G.save(); visited[L.id] = true; current = bt.getAttribute('data-t'); render(root); };
    });
    var ab = root.querySelector('#mr-about'), gi = root.querySelector('#mr-gotit');
    var setIntro = function (seen) { G.state.gams = G.state.gams || {}; G.state.gams._intro = seen; R.code = ta.value; G.save(); render(root); };
    if (ab) ab.onclick = function () { setIntro(!(G.state.gams && G.state.gams._intro) ? true : false); };
    if (gi) gi.onclick = function () { setIntro(true); };
    root.querySelectorAll('details.mr-det').forEach(function (d) { d.addEventListener('toggle', function () { openState[L.id + ':' + d.getAttribute('data-k')] = d.open; }); });
    function parseAns(v) { return parseFloat(String(v).replace(/[€\s]/g, '').replace(',', '.')); }
    var qb = root.querySelector('#mr-qbtn');
    if (qb) {
      var qin = root.querySelector('#mr-qin'), qfb = root.querySelector('#mr-qfb');
      var qcheck = function () {
        var v = parseAns(qin.value), Q = L.quiz;
        if (isNaN(v)) { qfb.className = 'fb bad'; qfb.textContent = 'Type a number (in ' + Q.unit + ').'; return; }
        if (Math.abs(v - Q.a) < 1e-6 * Math.max(1, Math.abs(Q.a)) + 1e-9) { R.quiz = true; G.save(); qfb.className = 'fb good'; qfb.textContent = 'Right. ' + Q.why; }
        else { qfb.className = 'fb bad'; qfb.textContent = 'Not ' + qin.value + ' ' + Q.unit + '. Work it out from the data in the brief, step by step, and try again.'; }
      };
      qb.onclick = qcheck; qin.addEventListener('keydown', function (e) { if (e.key === 'Enter') qcheck(); });
    }
    var wn = root.querySelector('#mr-wnext'), wbk = root.querySelector('#mr-wback'), wag = root.querySelector('#mr-wagain'), wck = root.querySelector('#mr-wchk');
    var keepCode = function () { R.code = ta.value; G.save(); };
    var keepScroll = function (fn) { var br = root.querySelector('#mr-brief'), y = br ? br.scrollTop : 0, wy = window.scrollY; fn(); var b2 = root.querySelector('#mr-brief'); if (b2) b2.scrollTop = y; window.scrollTo(0, wy); };
    if (wn) wn.onclick = function () { keepCode(); R.wt = (R.wt || 0) + 1; keepScroll(function () { render(root); }); var w = root.querySelector('#mr-wnext') || root.querySelector('#mr-wagain'); if (w) w.focus({ preventScroll: true }); };
    if (wbk) wbk.onclick = function () { keepCode(); R.wt = Math.max(0, (R.wt || 0) - 1); keepScroll(function () { render(root); }); };
    if (wag) wag.onclick = function () { keepCode(); R.wt = 0; keepScroll(function () { render(root); }); };
    if (wck) {
      var win = root.querySelector('#mr-win'), wfb = root.querySelector('#mr-wfb');
      var wcheck = function () {
        var st = L.walk[R.wt || 0], raw = String(win.value).trim().toLowerCase().replace(/\s+/g, ''), ok;
        ok = typeof st.ans === 'number' ? Math.abs(parseAns(raw) - st.ans) < 1e-9 : raw === st.ans;
        if (ok) { R.wa = R.wa || {}; R.wa[R.wt || 0] = true; keepCode(); keepScroll(function () { render(root); }); var w = root.querySelector('#mr-wnext'); if (w) w.focus({ preventScroll: true }); }
        else { wfb.className = 'fb bad'; wfb.textContent = typeof st.ans === 'number' ? 'Not quite. Use the numbers in the brief: € per pallet, tonnes per pallet.' : 'Not quite. =E= is "equal", =L= is "less or equal", =G= is "greater or equal". Which one means "at most"?'; }
      };
      wck.onclick = wcheck; win.addEventListener('keydown', function (e) { if (e.key === 'Enter') wcheck(); });
    }
    root.querySelector('#mr-run').onclick = run;
    var rb = root.querySelector('#mr-reset'), armed = false;
    rb.onclick = function () {
      if (ta.value !== L.starter && !armed) { armed = true; rb.textContent = 'Click again to discard your code'; setTimeout(function () { armed = false; rb.textContent = 'Reset to starter'; }, 3000); return; }
      armed = false; rb.textContent = 'Reset to starter';
      ta.value = R.code = L.starter; lines(); G.save(); ta.focus();
    };
    var hb = root.querySelector('#mr-hint');
    if (hb) hb.onclick = function () { R.hints = (R.hints || 0) + 1; R.code = ta.value; G.save(); keepScroll(function () { render(root); }); };
    var sb = root.querySelector('#mr-sol');
    if (sb) sb.onclick = function () {
      if ((R.fails || 0) < 3) return;
      root.querySelector('#mr-solbox').innerHTML = '<p class="muted" style="margin:10px 0 0">Reference solution (read it, then type it in your own words):</p><pre class="mr-ref">' + G.esc(L.solution) + '</pre>';
    };
    var rr = root.querySelector('#mr-reroll');
    if (rr) rr.onclick = function () {
      R.variant = (R.variant + 1 + Math.floor(Math.random() * (L.variants.length - 1))) % L.variants.length;
      R.start = Date.now(); R.code = ta.value; G.save(); render(root);
    };
    if (clock) clearInterval(clock);
    var tm = root.querySelector('#mr-timer');
    if (tm) {
      var tick = function () {
        if (!document.body.contains(tm)) { clearInterval(clock); return; }
        var s = Math.floor((Date.now() - (R.start || Date.now())) / 1000), m = Math.floor(s / 60);
        tm.textContent = (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
        tm.style.color = m >= 45 ? 'var(--tomato)' : '';
      };
      tick(); clock = setInterval(tick, 1000);
    }

    function run() {
      var src = ta.value, out = root.querySelector('#mr-out'), tr = root.querySelector('#mr-tr'), res;
      R.code = src; clearTimeout(saveTimer);
      try { res = GAMS.run(src); }
      catch (ex) { res = { ok: false, out: [{ c: 'err', s: '*** AURA internal fault: ' + (ex && ex.message ? ex.message : String(ex)) }], errors: [{ code: 0, line: 0, msg: 'internal' }], syms: {}, solve: null }; }
      out.innerHTML = '';
      (res.out || []).forEach(function (o) { var d = document.createElement('div'); if (o.c) d.className = o.c; d.textContent = o.s; out.appendChild(d); });
      out.scrollTop = 0;
      var resBox = root.querySelector('#mr-res'); resBox.hidden = true; resBox.innerHTML = '';
      var blank = blankAt(src, L);
      if (blank) {
        tr.innerHTML = '<span class="tag red">AURA translation · blank ___ left</span><p class="mono" style="margin:4px 0">Line ' + blank.line + ': <code>' + G.esc(blank.text) + '</code></p>' +
          '<p>Replace ___ on line ' + blank.line + '. ' + G.esc(blank.prompt) + '</p>';
      } else if (res.errors && res.errors.length) {
        var e = res.errors[0];
        for (var k = 0; k < res.errors.length; k++) if (res.errors[k].line && (!e.line || res.errors[k].line < e.line)) e = res.errors[k];
        var srcLine = e.line ? (src.split('\n')[e.line - 1] || '') : '', fx = fixFor(e, res.errors, src);
        tr.innerHTML = '<span class="tag red">AURA translation · Error ' + G.esc(e.code) + '</span>' +
          (e.line ? '<p class="mono" style="margin:4px 0">GAMS stopped at line ' + G.esc(e.line) + ': <code>' + G.esc(srcLine.trim()) + '</code></p>' : '') +
          (fx ? '<div class="mr-fix"><b>Change line ' + fx.line + ':</b>' + (fx.after ? '<code class="was">' + G.esc(fx.before) + '</code><code class="now">' + G.esc(fx.after) + '</code>' : '') + G.esc(fx.note) + '</div>' : '') +
          '<p>' + G.esc(TRANSLATE[e.code] || (e.code === 0 ? 'Something inside me broke while reading this card. Please report it, then simplify the line.' : 'Read the GAMS message in the listing; the first error is the important one.')) + '</p>' +
          (res.errors.length > 1 ? '<p class="muted" style="margin:0">' + (res.errors.length - 1) + ' more error(s). They often vanish once this one is fixed.</p>' : '');
      } else if (res.solve && res.solve.status !== 'optimal') {
        var st = String(res.solve.status);
        tr.innerHTML = '<span class="tag red">AURA translation · ' + G.esc(st) + '</span><p>' + G.esc(/infeas/i.test(st) ? 'No plan satisfies all constraints. Check the directions (=L= vs =G=) and whether supply covers demand.' : /unbound/i.test(st) ? 'The objective can grow forever. Did you forget "positive" on a variable, or maximise where you should minimise?' : 'The solver did not finish normally.') + '</p>';
      } else if (!res.solve) {
        tr.innerHTML = '<span class="tag teal">AURA translation</span><p>Compiled cleanly, but there was no solve statement. Add  solve … using lp ;</p>';
      }
      if (L.sandbox) { if (!res.errors.length && res.solve && res.solve.status === 'optimal') tr.innerHTML = '<span class="tag teal">AURA</span><p class="mr-say">SOLVED. OBJECTIVE ' + G.esc(fmt(res.solve.obj)) + '.</p><p style="margin:4px 0 0">MODEL STATUS 1 Optimal: the goal variable reached ' + G.esc(fmt(res.solve.obj)) + ' (in its unit, e.g. €). Read .L for the plan and .M for shadow prices.</p>'; G.save(); return; }

      var rs = evalChecks(checksFor(L, R), src, res), all = rs.length > 0 && rs.every(function (r) { return r.pass; });
      root.querySelector('#mr-checks').innerHTML = checkList(rs, false);
      if (all) {
        var first = !R.done;
        R.done = true;
        if (first) G.state.cash += 300;
        G.save();
        G.toast(first ? 'Ticket ' + L.id + ' solved · +€300' : 'Ticket ' + L.id + ' solved again');
        var ifn = L.interpretVariant ? L.interpretVariant[R.variant || 0] : L.interpret, story = '';
        try { story = ifn ? ifn(res) : ''; } catch (ex) { story = ''; }
        var nxt = null; for (var q = 0; q < lessons.length; q++) if (!lessons[q].sandbox && unlocked(lessons[q]) && !rec(lessons[q].id).done) { nxt = lessons[q]; break; }
        resBox.innerHTML = '<span class="tag teal">What the result means</span>' + (story ? '<p>' + story + '</p>' : '') +
          (L.recap ? '<h3 style="margin:10px 0 2px;font-size:17px">Recap</h3><p><b>Why it works:</b> ' + G.esc(L.recap.why) + '</p><p><b>Typical exercise:</b> ' + G.esc(L.recap.drill) + '</p><p><b>Classic pitfall:</b> ' + G.esc(L.recap.pitfall) + '</p>' : '') +
          (nxt ? '<div class="row" style="margin-top:8px"><button class="btn small" data-t="' + nxt.id + '">Next ticket: ' + G.esc(nxt.id + ' · ' + nxt.title) + ' ▸</button></div>' : '');
        resBox.hidden = false;
        tr.innerHTML = '<span class="tag teal">AURA</span><div class="mr-head"><svg viewBox="0 0 300 340" aria-hidden="true">' + Art.bust('aura', 'smile') + '</svg><p class="mr-say" style="margin:0">' +
          G.esc(MOOD_LINES.ok[Math.floor(Math.random() * MOOD_LINES.ok.length)]) + (first ? ' GRETA WIRED €300.' : '') + '</p></div>';
        var finish = function () {
          root.querySelectorAll('#mr-res [data-t]').forEach(function (bt) { bt.onclick = function () { R.code = ta.value; G.save(); visited[L.id] = true; current = bt.getAttribute('data-t'); render(root); }; });
          var rb2 = root.querySelector('#mr-res'); if (rb2 && rb2.scrollIntoView) rb2.scrollIntoView({ block: 'nearest' });
        };
        if (first) {
          var keep = ta.value, outH = out.innerHTML, trH = tr.innerHTML, resH = resBox.innerHTML, cy = window.scrollY;
          setTimeout(function () {
            if (!document.body.contains(ta)) return;
            R.code = keep; render(root);
            root.querySelector('#mr-out').innerHTML = outH; root.querySelector('#mr-tr').innerHTML = trH;
            var c2 = root.querySelector('#mr-checks'); if (c2) c2.innerHTML = checkList(rs, false);
            var r2 = root.querySelector('#mr-res'); r2.innerHTML = resH; r2.hidden = false;
            window.scrollTo(0, cy); finish();
          }, 0);
        } else finish();
      } else {
        R.fails = (R.fails || 0) + 1;
        G.save();
        if (!res.errors.length && res.solve && res.solve.status === 'optimal') {
          var bad = rs.filter(function (r) { return !r.pass; })[0];
          tr.innerHTML = '<span class="tag">AURA</span><p class="mr-say">' + G.esc(MOOD_LINES.fail[R.fails % MOOD_LINES.fail.length]) + '</p><p>First failing check: ' + G.esc(bad.label) + (bad.detail ? ' (' + G.esc(bad.detail) + ')' : '') + '</p>';
        }
        var solBtn = root.querySelector('#mr-sol');
        if (narrow() && tr.scrollIntoView) { var ed = root.querySelector('.editor'); (ed || tr).scrollIntoView({ block: 'start' }); }
        if (solBtn && !L.drill) { var ok3 = R.fails >= 3; solBtn.disabled = !ok3; solBtn.textContent = ok3 ? 'Show reference solution' : 'Reference solution after 3 failed runs (' + R.fails + '/3)'; }
      }
    }
  }

  G.gamsLessons = lessons;
  G.gamsCheck = gamsCheck;
  G.gamsStrip = stripComments;
  G.screens.machine = screen;
})();
