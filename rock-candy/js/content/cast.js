/* ROCK CANDY — cast, M0 scripts, Noa's weekly radio bulletins (weeks 1–3), post-mortem reactions.
   Pure data plus tiny deterministic helpers. No sim numbers live here (catalogue/county own those).
   A line is {who, mood, text, bg}. who ∈ people ids, or 'you' (the player's origin; resolved by ui/dialogue).
   Tokens in text: {you} = player name, {N1} {N3} {N4} {N5} {N11} {N12} = node names (county.js if loaded, else fallbacks). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.content = RC.content || {};
RC.content.cast = (function () {
  var people = {
    chemist: { name: 'Walter', short: 'Walter', tagline: 'the chemistry teacher who measures everything', origin: true, role: 'The Chemistry Teacher',
      bio: 'Twenty years teaching high-school chemistry until the Act cut the candy-science club and then his job. Pressed shirt, reading glasses, a candy thermometer clipped like a pen. Weighs every gram twice and writes it on the board.',
      line: 'Hard crack is 150 degrees. Not "about" 150. Chemistry is precision, and precision pays.' },
    trucker: { name: 'Jesse', short: 'Jesse', tagline: 'the driver who knows every back road', origin: true, role: 'The Driver',
      bio: 'Delivered sugar sacks for a bakery until the freight ban parked his van. Hoodie, beanie, a phone full of hand-drawn shortcuts, and every dirt track in the county memorised by the pothole.',
      line: 'Yo, the short road has a pothole at mile nine. I\'m taking the back way. The candy gets there in one piece, okay?' },
    agent: { name: 'Lydia', short: 'Lydia', tagline: 'the logistics manager who picks every site', origin: true, role: 'The Logistics Manager',
      bio: 'Ran warehouses for a freight company the Act gutted. Neat grey suit, a tablet of floor plans, a ring of keys to buildings nobody uses. Knows what every empty diner, barn and depot costs to open, to the dollar.',
      line: 'An empty diner is not an empty diner. It is a kitchen, a loading dock and a fixed cost. I choose the site. Then we talk.' },
    bookkeeper: { name: 'Skyler', short: 'Skyler', tagline: 'the bookkeeper who rounds nothing', origin: true, role: 'The Bookkeeper',
      bio: 'Kept the books for a car wash and a honey co-op, saw what the black market earns, and did the maths to the last cent. Calm voice, sharp pencil, a ledger nobody else is allowed to touch.',
      line: 'It balances. To the cent. I round nothing, and that is exactly why nobody asks questions.' },
    ben: { name: 'Ben', short: 'Ben', tagline: 'the tech lover who hates tech', role: 'Mentor',
      bio: 'Twenty, Israeli-American, five foot four if you let him round up. Grew up behind the counter of his grandpa\'s shop, Ben\'s Confectionery (est. 1958), the first the SEA padlocked. Loves a good solver and a shadow price, trusts no box he cannot open, insults his graphing calculator daily. Will not cook. Will teach.',
      line: 'Sugar is honest. It burns at the same temperature for everyone. Machines aren\'t, until you can read their working.' },
    tuco: { name: 'Tuco Salamanca', short: 'Tuco', tagline: 'more is more', role: 'Rival kingpin',
      bio: 'Runs a tire shop on Highway 41 and a crew that is mostly cousins. Loud, jumpy, gold on every finger. Greedy: cooks the best-margin product until something runs out, then wants more of it. Never reads past page one.',
      line: 'Why cook ten when you can cook twenty, ese? More is more!' },
    hank: { name: 'Agent Hank Schrader', short: 'Hank', tagline: 'who reads every receipt', role: 'Sugar Enforcement Administration',
      bio: 'SEA agent in Mesa Dulce, big laugh, bigger notebook. Tan windbreaker, a legal pad of hand-drawn networks, a shoebox of receipts he has actually read. Jokes like a neighbour, files like a machine.',
      line: 'Everybody thinks their route is clever. Routes are just habits with a receipt.' },
    noa: { name: 'Noa', short: 'Noa', tagline: 'the chiller', role: 'KMDX 1340 AM, all night',
      bio: 'A slow, warm voice on the AM dial. Reads listener "dedications" that are market news in a thin disguise, and has never once sounded in a hurry. Nobody has seen her.',
      line: 'This is KMDX 1340, coming to you from the bottom of the night, where the stars are free and nothing else is. No rush.' },
    saul: { name: 'Saul Goodman', short: 'Saul', tagline: 'the fine-print lawyer', role: 'Attorney at law (ask)',
      bio: 'Strip-mall lawyer on Highway 41, between a laundromat he owns a piece of and a nail salon he owes money to. Loud suit, a tube man out front, and a late-night TV ad nobody asked for. Sells "constraint relief": one limit loosened, for one fee.',
      line: 'Is it legal? Define legal. Actually, don\'t. I bill by the definition.' }
  };
  var origins = ['chemist', 'trucker', 'agent', 'bookkeeper'];
  var nodeFallback = { N1: 'Dulce Springs', N3: 'Alcott', N4: 'Las Brasas', N5: 'the wash', N11: 'Saguaro Junction', N12: 'Santa Rosalia' };

  function L(who, mood, bg, text) { return { who: who, mood: mood, bg: bg, text: text }; }

  /* ---- opening (week 1, plays once; story beat: skip disabled on first view) ---- */
  var opening = [
    L('noa', 'neutral', 'radio', 'Noa here, the chiller, KMDX 1340. It\'s May in Mesa Dulce, and it\'s been five months since anybody in this county had a birthday cake. Deep breath.'),
    L('noa', 'cold', 'desert', 'For the new arrivals: the Sweetener Control Act made refined sugar contraband. Forty kilos a week on a ration card. Not one gram more. No point getting worked up about it.'),
    L('noa', 'neutral', 'confectionery', 'Over in Santa Rosalía, the SEA padlocked Ben\'s Confectionery first. Fifty years of taffy. Ben still sweeps the step, and still argues with the cash register.'),
    '{VIGNETTE}',
    L('you', 'neutral', 'freezer_ext', 'An ice-cream truck in a dry wash. The jingle plays one note flat. Somebody chalked "ASK ABOUT THE BLUE" on the board. We call her the Freezer.'),
    L('ben', 'neutral', 'freezer_int', 'Ben. The tech lover who hates tech. So you\'re the ones who bought Frosty Joe\'s truck. Cool. Sit. Don\'t touch the stove yet.'),
    L('ben', 'neutral', 'freezer_int', 'Thirty stove hours. Forty hours of hands. Two crystal jars. Ration sugar, then the border run when that\'s gone. That\'s your whole kitchen. I counted twice.'),
    L('ben', 'smile', 'freezer_int', 'See the labels on the jars? Su for sucrose, Gl for glucose, Rc for rock candy. My own periodic table of candy. My calculator says it isn\'t funny. My calculator has no taste buds.'),
    L('ben', 'worried', 'freezer_int', 'Hard candy is quick and cheap. Blue rock candy pays way more, but it sits in a jar for seven days. Cook it this week, sell it next week.'),
    L('ben', 'smile', 'freezer_int', 'You don\'t have a business problem. You have a geometry problem. The fun kind. Before you sell anything, decide what you cook.'),
    L('ben', 'neutral', 'hq', 'So we start at the model desk, not the stove. Name what you can decide. Write what it earns. Write what it eats: sugar, hours, jars.'),
    L('ben', 'smile', 'hq', 'Later there\'s a solver. It\'s beautiful. You don\'t touch it until you could do its job by hand. Black boxes are for people who like surprises.'),
    L('ben', 'smile', 'hq', 'Try this: write one batch variable for each candy, then one limit for the sugar. When the desk accepts your model, the stove is yours.'),
    L('tuco', 'smug', 'desert', 'Tuco Salamanca. More is more! Heard there\'s a new truck in my wash. I got a tire shop, ten cousins, and next year I got twenty.'),
    L('tuco', 'angry', 'desert', 'You go draw your little charts, professor. I\'ll be dumping hard candy on {N4} by the sack before your syrup boils.'),
    L('noa', 'neutral', 'radio', 'And a word from our friends at the Sugar Enforcement Administration. Agent Hank Schrader, who reads every receipt, has a statement. He always has a statement.'),
    L('hank', 'cold', 'sea_office', 'No checkpoints this month. Budget. But I write down who sells where, and how much. Every kilo leaves a receipt, and I read them all. For fun.'),
    L('hank', 'smug', 'sea_office', 'People call it heat. I call it a page with your name on it. Sell loud downtown, you get a long page. My partner Gomez does the stapling.'),
    L('noa', 'smile', 'radio', 'That\'s your county, night owls. Sugar\'s scarce, the nights are long, and somebody\'s jingle is flat. Nobody panic. Stay tuned.')
  ];
  var vignettes = {
    chemist: [L('you', 'worried', 'desert', '{you}, the chemistry teacher who measures everything. Twenty years of lab reports. They gave me a cardboard box, a parking validation, and a thermometer I never returned.')],
    trucker: [L('you', 'sweat', 'desert', '{you}, the driver who knows every back road. They towed the van at dawn and left me the keychain. Guy can\'t haul sugar, he hauls whatever\'s left, yo.')],
    agent: [L('you', 'smug', 'desert', '{you}, the logistics manager who picks every site. Empty diner, empty motel, empty depot. Forty keys, forty fixed costs. Honestly? A spreadsheet waiting to happen.')],
    bookkeeper: [L('you', 'sweat', 'desert', '{you}, the bookkeeper who rounds nothing. The car wash balanced to the cent. The black market\'s numbers didn\'t need balancing. They needed a bigger column.')]
  };
  var scripts = { opening: opening };

  /* ---- Noa's bulletins, weeks 1–3: flavour + how to read that week's public forecast ---- */
  var radio = {
    1: { title: 'Cold Start', lines: [
      L('noa', 'neutral', 'radio', 'KMDX 1340, coming to you from the bottom of the night, where the stars are free and nothing else is. Pull up a chair.'),
      L('noa', 'smile', 'radio', 'Week one. Wind out of the south, smells like burnt sugar. Somebody in {N5} is learning what hard crack means. Happens to the best of us.'),
      L('noa', 'neutral', 'radio', 'The public forecast: {N1} buys the most, and the SEA lives there. {N4} buys hard candy by the sack. {N3} likes it blue. {N12} goes to bed early.'),
      L('noa', 'cold', 'radio', 'Those forecast curves on the ship desk assume nobody else moves their price. This week that\'s almost true. Enjoy it while it lasts.'),
      L('noa', 'neutral', 'radio', 'Agent Hank Schrader tells this station his office is "still unpacking." He said it while filing gas receipts by date.')
    ] },
    2: { title: 'What Is Sugar Worth?', lines: [
      L('noa', 'neutral', 'radio', 'Week two. The ration line at the grocery went round the block twice. Forty kilos, three dollars, not one gram more. Bring a book.'),
      L('noa', 'smile', 'radio', 'Down at the border run, a lady sells all the sugar you want at a flat price. The question is what one more kilo is worth to you.'),
      L('noa', 'neutral', 'radio', 'And now a word from a sponsor this station did not choose and cannot afford to refuse.'),
      L('saul', 'smile', 'saul_ad', 'Sugar trouble? Stove too small? Agent with a clipboard? Don\'t panic. Better call Saul!'),
      L('saul', 'smug', 'saul_ad', 'Constraint relief! I loosen one limit for you. Five more stove hours, ten more kilos. One low fee. Is it legal? Define legal. Actually, don\'t. I bill by the definition.'),
      L('saul', 'neutral', 'saul_office', 'The fine print, which I am legally required to mumble: compare my fee with your shadow price times the extra units. Fee bigger? Don\'t call. Fee smaller? Call. Either way, call.'),
      L('noa', 'smile', 'radio', 'That was Saul Goodman. His office is the one with the inflatable tube man out front. The tube man has better references. Saul\'s offer shows up in your post-mortem. No rush.'),
      L('noa', 'neutral', 'radio', 'Tonight\'s forecast carries everybody\'s prices from last week. Tuco read yours. A man like that answers fast, cheap, and in bulk.'),
      L('noa', 'cold', 'radio', 'Agent Hank Schrader, on the record: "Heat isn\'t a raid. Heat is my notebook. Sell loud in {N1} and your page gets long."')
    ] },
    3: { title: 'Patience in a Jar', lines: [
      L('noa', 'neutral', 'radio', 'Week three. Blue rock candy has been on the street for a week now, and folks in {N3} are talking in whispers.'),
      L('noa', 'smile', 'radio', 'Remember: what goes in the jar this week sells next week. A tank is seven days of patience you pay for up front. Patience I can recommend.'),
      L('noa', 'neutral', 'radio', 'The forecast is a promise only if your rivals keep still. Tuco never keeps still. Check the gap in your post-mortem, not your gut.'),
      L('noa', 'worried', 'radio', '"I\'ve started sorting receipts by town," says Agent Hank Schrader. "The busy towns go to the top of the page." Drive easy, night owls.'),
      L('noa', 'smile', 'radio', 'Top of the charts this week: a crew that delivers on time. In this county, that\'s practically a miracle.')
    ] }
  };

  /* ---- Tuco's weekly taunt (optional flavour for shell/postmortem) ---- */
  var taunts = {
    1: L('tuco', 'smug', 'desert', 'Saw your truck. Cute. I\'m buying two just to park next to it.'),
    2: L('tuco', 'smug', 'desert', 'I cook the best seller till the sugar runs out. Then I buy more. Then more. That\'s the whole secret, ese.'),
    3: L('tuco', 'angry', 'desert', 'Who\'s been selling under me in {N4}? I\'ll find out. Then I sell twice as much as them, and louder.')
  };

  /* ---- post-mortem reactions keyed by gap to the hindsight optimum (gapPct, 0..100+) ---- */
  var reactions = [
    { max: 0.5, key: 'optimal', lines: [
      [L('ben', 'smile', 'hq', 'Same number as the optimum. By hand. The solver agrees with you and I\'m weirdly emotional about it. Don\'t tell it I said that.'), L('tuco', 'angry', 'desert', 'Huh. Your fancy charts worked. So I cook more. Way more.')],
      [L('ben', 'smile', 'hq', 'Nothing left on the table. Write down what you did. Next week the county changes the problem on you anyway.'), L('hank', 'smug', 'sea_office', 'Efficient. I like efficient. Your receipts are gonna be real tidy.')] ] },
    { max: 5, key: 'tight', lines: [
      [L('ben', 'smile', 'hq', 'A few dollars on the board. Even I leave crumbs. Find the one decision that cost them.'), L('tuco', 'neutral', 'desert', 'Close ain\'t winning, ese. Winning is having more.')],
      [L('ben', 'neutral', 'hq', 'Good. Look at the layer with the biggest loss. That\'s where the next lesson lives.'), L('noa', 'smile', 'radio', 'A crew in the wash nearly hit the mark. Nearly is a fine word in Mesa Dulce. Nothing to lose sleep over.')] ] },
    { max: 15, key: 'close', lines: [
      [L('ben', 'neutral', 'hq', 'Close, not there. Same market, same sugar, and the model found more. Fix one thing next week, not three.'), L('tuco', 'smug', 'desert', 'Told you. Charts are for people who like losing slow. I like winning big.')],
      [L('ben', 'worried', 'hq', 'Read the shadow prices before the profit. Best thing a machine ever printed, and I\'ve owned a lot of machines. They show which limit you misjudged.'), L('noa', 'neutral', 'radio', 'Somebody left money in the wash this week. The coyotes thank you.')] ] },
    { max: 35, key: 'loose', lines: [
      [L('ben', 'worried', 'hq', 'The pot was bigger than you cooked for. Ask the sugar what one more kilo would have earned.'), L('tuco', 'smug', 'desert', 'More is more. Works every time, ese.')],
      [L('ben', 'worried', 'hq', 'You guessed a little and it cost a lot. Back to the model desk. Then the stove.'), L('hank', 'cold', 'sea_office', 'Sloppy weeks make messy receipts. I read messy receipts first.')] ] },
    { max: Infinity, key: 'wide', lines: [
      [L('ben', 'cold', 'hq', 'You guessed. Guessing is expensive. Tomorrow: model desk, then stove. No arguments. I\'ve heard them all, mostly from my calculator.'), L('tuco', 'smug', 'desert', 'Pleasure doing business in your territory, ese. All of it.')],
      [L('ben', 'cold', 'hq', 'Half the money stayed on the table. Compare your plan to the optimum line by line. Out loud.'), L('noa', 'worried', 'radio', 'A truck in the wash ran hot and came home light. Rough night, friends. Shake it off.')] ] }
  ];

  /* ---- helpers ---- */
  function nodeName(id) {
    var c = RC.content.county;
    if (c && c.nodes) for (var i = 0; i < c.nodes.length; i++) if (c.nodes[i].id === id && c.nodes[i].name) return c.nodes[i].name;
    return nodeFallback[id] || id;
  }
  function fill(text, ctx) {
    ctx = ctx || {};
    return String(text).replace(/\{(\w+)\}/g, function (all, k) {
      if (k === 'you') return ctx.you || 'you';
      if (/^N\d+$/.test(k)) return (ctx.names && ctx.names[k]) || nodeName(k);
      return all;
    });
  }
  function copy(lines, ctx) { return lines.map(function (l) { return { who: l.who, mood: l.mood, bg: l.bg, text: fill(l.text, ctx) }; }); }
  function script(id, origin, ctx) { // → lines with the origin vignette spliced in
    var src = scripts[id] || [], out = [];
    src.forEach(function (l) { if (l === '{VIGNETTE}') out = out.concat(vignettes[origin] || vignettes.chemist); else out.push(l); });
    return copy(out, ctx);
  }
  function bulletin(week, ctx) { var b = radio[week]; return b ? copy(b.lines, ctx) : []; }
  function reaction(gapPct, week, ctx) { // deterministic: tier by gap, variant by week parity
    var g = (gapPct == null || isNaN(gapPct)) ? 0 : Math.max(0, gapPct), t = reactions[reactions.length - 1];
    for (var i = 0; i < reactions.length; i++) if (g <= reactions[i].max) { t = reactions[i]; break; }
    var v = t.lines[Math.abs(week | 0) % t.lines.length];
    return { key: t.key, lines: copy(v, ctx) };
  }
  function name(who, origin) { var p = people[who === 'you' ? origin : who]; return p ? p.name : String(who); }

  return { people: people, origins: origins, scripts: scripts, vignettes: vignettes, radio: radio, taunts: taunts, reactions: reactions,
    script: script, bulletin: bulletin, reaction: reaction, name: name, fill: fill, nodeName: nodeName };
})();
if (typeof module !== 'undefined') module.exports = RC.content.cast;
