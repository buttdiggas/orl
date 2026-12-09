/* ROCK CANDY — content/memes.js: parody gags (desert-crime-drama nods in our own words) and when they fire.
   Pure data plus tiny deterministic helpers; no DOM, no sim numbers. Rule: gags live in story beats and flavour,
   never inside the learning numbers. Where a gag touches a number (Saul's offer), the number comes from the
   player's own report (shadow prices) and the gag only supplies the wording.
   Our parody cast only: Saul Goodman (fine-print lawyer), Noa (radio), Ben (mentor), Tuco Salamanca (rival), Agent Hank Schrader. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.content = RC.content || {};
RC.content.memes = (function () {
  /* ---- Tuco in a lawn chair: the END WEEK loading screen (explains the simultaneous resolve while you wait) ---- */
  var lawnChair = {
    title: 'Tuco is waiting.',
    lines: [
      'Tuco pulls up a lawn chair. Every crew\'s plan meets the same market at the same moment. Nobody gets to go second.',
      'Tuco opens a cooler labelled MORE. Prices, shares and heat are being settled for everybody at once.',
      'Tuco has been waiting since Tuesday, and he hates waiting. The Professor is solving the best plan for the market that actually showed up.'
    ]
  };

  /* ---- the cook desk call to action ---- */
  var cookCta = [
    { you: 'Ben, we need to cook.', ben: 'We need to lock a plan. Then we cook.' },
    { you: 'Ben. We need to cook.', ben: 'You need a binding constraint. You have three. Pick wisely, then cook.' },
    { you: 'Ben, seriously, we need to cook.', ben: 'Model first. The stove isn\'t going anywhere. It\'s bolted to a truck.' }
  ];

  /* ---- pizza on the roof (week 2 playback, Buy step) ---- */
  var pizza = {
    week: 2,
    alt: 'A whole pizza flies in from off-screen and lands flat on the roof of the Freezer.',
    noa: 'Breaking news from the wash: somebody threw a whole pizza onto the roof of the Freezer. Uncut. Still warm. Rough week for somebody. No rush.',
    ben: 'Right goods, wrong node. A delivery that lands where nobody buys is pure cost. That is why the transport model has one column per town, and none for roofs.'
  };

  /* ---- "say my brand": your share of buyers in one town × candy crosses a threshold ---- */
  var brand = {
    share: 0.45,
    stamp: 'SAY MY BRAND.',
    text: function (town, product, pct) { return town + ' knows your ' + product + ': ' + pct + ' of the buyers bought yours. Share is not profit, though: check the margin on the Books step.'; }
  };

  /* ---- tooltips ---- */
  var tooltips = {
    freezer: 'The Freezer. I am the one who cooks.',
    tubeMan: 'Wacky waving inflatable tube man. Unpaid intern.',
    lady: 'Lady Lolli, Saul\'s inflatable mascot. Holds up a lollipop. Holds up traffic.'
  };

  /* ---- Saul's toast on minor warnings (riff, not a quote) ---- */
  var saulToast = [
    'It\'s all fine, man. Minor warning. I\'ve seen worse. I\'ve billed worse.',
    'It\'s all fine, man. A warning is just a constraint that hasn\'t lawyered up yet.',
    'It\'s all fine, man. Read the warning anyway. I\'d charge you to read it.'
  ];

  /* ---- heat jumped a band: shake + red flash, then Hank's line ---- */
  var heatJump = [
    'New band, new page. Agent Hank Schrader just turned to a fresh sheet with your name at the top.',
    'Agent Hank Schrader underlined something. Twice. Heat climbs from where you sell loud and drive watched roads.'
  ];

  /* ---- crystal confetti when the plan reaches ≥ 98 % of the hindsight optimum ---- */
  var confetti = {
    min: 0.98,
    text: 'Ben, quietly: "Ninety-eight percent of the optimum. On real data. I have something in my eye. It\'s sugar."'
  };

  /* ---- Saul's constraint relief: loosen one limit for a fee; the player compares the fee with π·Δ ---- */
  var RELIEF = {
    stoveH: { delta: 5, unit: 'stove hours', one: 'stove hour', pitch: 'five more stove hours. My cousin runs a zoning office. He also runs a hot-dog cart. Same hours.' },
    labourH: { delta: 5, unit: 'labour hours', one: 'labour hour', pitch: 'five more labour hours. My nephew. He\'s between careers. He\'s always between careers.' },
    SUG: { delta: 10, unit: 'kg of sugar', one: 'kg of sugar', pitch: 'ten more kilos of sugar, ration-card-adjacent. The card is adjacent. The sugar is real.' },
    CS: { delta: 10, unit: 'kg of corn syrup', one: 'kg of corn syrup', pitch: 'ten more kilos of corn syrup, with a permit that is mostly a permit.' },
    tank: { delta: 1, unit: 'crystal tank', one: 'tank', pitch: 'one more crystal tank. Used. Lightly. By a guy. Don\'t ask which guy.' },
    FC: { delta: 5, unit: 'kg of flavour kit', one: 'kg of flavour kit', pitch: 'five more kilos of flavour kit. Grape. Everything is grape now.' }
  };
  var FEE_FACTOR = [0.45, 1.4, 0.5, 1.25, 0.4, 1.5];   // fee = factor × π × Δ, deterministic by week; kept far from the worth: π × Δ overstates a big Δ (the dual holds only within its range)
  /** shadow: {key: cents per unit} from the report. → offer or null. Deterministic: the binding row with the largest π·Δ;
      if nothing binds, Saul sells relief on a slack row (the lesson: π = 0, so any fee is too much). */
  function saulOffer(shadow, week) {
    var keys = Object.keys(shadow || {}).filter(function (k) { return RELIEF[k]; }).sort();
    if (!keys.length) return null;
    var best = null;
    keys.forEach(function (k) { var w = (shadow[k] || 0) * RELIEF[k].delta; if (w > 0 && (!best || w > best.worth)) best = { key: k, worth: w }; });
    var wk = Math.abs(week | 0), slack = !best;
    if (slack) best = { key: keys[wk % keys.length], worth: 0 };
    var r = RELIEF[best.key], pi = shadow[best.key] || 0;
    var fee = slack ? 2500 + 500 * (wk % 4) : Math.max(100, Math.round(FEE_FACTOR[wk % FEE_FACTOR.length] * best.worth / 100) * 100);
    return { key: best.key, delta: r.delta, unit: r.unit, one: r.one, pitch: r.pitch, pi: pi, worth: best.worth, fee: fee, take: fee < best.worth, slack: slack };
  }
  var saulVerdict = {
    rightTake: 'Correct. The fee is below what the extra capacity is worth to you (π × Δ). Saul shakes your hand and checks his watch is still there.',
    rightPass: 'Correct. The fee is more than the extra capacity is worth (π × Δ). Saul: "Respect. I\'d have taken my money too."',
    wrongTake: 'Saul thanks you warmly. The fee is more than the extra capacity earns you (π × Δ). You paid for the tube man\'s dry cleaning.',
    wrongPass: 'You left money on the table. The fee is below π × Δ, so the relief pays for itself. Saul is sad. Saul is often sad.',
    caveat: 'A shadow price holds only for a small change (while the same rows stay binding), so π × Δ is an estimate for a big Δ.'
  };

  function pick(arr, week) { return arr[Math.abs(week | 0) % arr.length]; }

  return { lawnChair: lawnChair, cookCta: cookCta, pizza: pizza, brand: brand, tooltips: tooltips, saulToast: saulToast,
    heatJump: heatJump, confetti: confetti, relief: RELIEF, saulOffer: saulOffer, saulVerdict: saulVerdict, pick: pick };
})();
if (typeof module !== 'undefined') module.exports = RC.content.memes;
