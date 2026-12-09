/* ROCK CANDY — ui/postmortem.js: the weekly post-mortem (cannot be skipped; teaching rule §5.3/§5.4).
 * P&L waterfall (HTML rows), sales table with share, your profit vs the hindsight optimum on the same revealed
 * demand with the gap per layer and teaching texts, shadow prices, heat breakdown. Every number opens a <details>
 * with the formula that produced it. A required one-line "explain your plan" closes the case.
 *
 * mount(root, vm, cmd) → {update(vm), unmount()}
 *
 * VM (PostmortemVM)
 * {
 *   week: 3,
 *   report: Report,                 // exactly the frozen Report shape (CONTRACTS_M0 §3) for the human player
 *   names: {N1:'Dulce Springs', HC:'Hard candy', BR:'Blue rock candy', ...},   // id → label (optional)
 *   cashBefore: cents | null,       // for the cash formula (optional)
 *   fixedLines: [{label:'Freezer truck', cents:30000}] | null,   // breakdown of costs.fixed (optional)
 *   buyLines:   [{item:'SUG', src:'legal', q:dag, price:cents}] | null,  // breakdown of costs.ingredients (optional; else report.decisions.plan.buy)
 *   shipLines:  [{from,to,p,q:dag, cpk:cents per kg, km}] | null,   // breakdown of costs.transport (optional; lane cost = q × cpk)
 *   markets: {N1:{HC:{total:dag, Q:dag, sellers:[{pid,sold}]}}} | null,  // realised market per town×product: total = Σ sold by ALL sellers (spill-over incl.)
 *   rival: null | {name:'Tuco', profit:cents}   // name from RC.content.cast,           // rival's result this week (optional)
 *   prompt: 'Which constraint binds, and what is it worth?',      // the explain prompt for this week
 *   explain: '',                    // text already saved (prefills the box)
 *   minChars: 12,                   // required length before the case can be closed
 *   acked: false
 * }
 * Intents: cmd('explain', text) then cmd('ack-report')   (both on the single "Close the case" button)
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.postmortem = (function () {
  var LAYER = {
    cook: { title: 'Cook · product mix', teach: 'The best mix puts each batch where it earns the most per unit of the binding resource. Look at the row with the highest shadow price: every batch that uses it must pay at least that price back.' },
    ship: { title: 'Ship · transport', teach: 'Kilos sent to the wrong town, or left at the kitchen while a town ran dry. In MODI terms every empty cell with f = u + v − c > 0 is money left on the road.' },
    price: { title: 'Price · territory', teach: 'Too high and the street dealer and the rival take your buyers; too low and you give margin away. Raise the price while the margin you gain on the kg you still sell beats the margin you lose on the kg that walk away. With limited stock, the best price is where demand just meets the stock you delivered.' }
  };
  var SHADOW = {
    SUG: { unit: 'kg sugar', why: 'one more kg of sugar' }, CS: { unit: 'kg corn syrup', why: 'one more kg of corn syrup' }, FC: { unit: 'kg flavour', why: 'one more kg of flavour' },
    stoveH: { unit: 'stove hour', why: 'one more stove hour' }, labourH: { unit: 'crew hour', why: 'one more crew hour (after wages)' }, tank: { unit: 'tank', why: 'one more crystallisation tank (its batch sells next week)' }
  };

  function mount(root, vm, cmd) {
    var U = RC.ui.util, esc = U.esc, cur = vm, draft = vm.explain || '', saulAns = null;
    function nm(id) { return (cur.names && cur.names[id]) || id; }
    function mny(c) { return U.money(c); }

    function waterfall(r) {
      var c = r.costs || {}, d = c.detail, steps;
      if (d) {   // sim B: costs.ingredients = purchases + production, costs.fixed = fixed + interest
        steps = [{ k: 'Revenue', v: r.revenue || 0, f: revF(r) },
          { k: 'Purchases', v: -(d.purchases || 0), f: buyF(r, d.purchases) },
          { k: 'Production', v: -(d.production || 0), f: 'production = Σ<sub>p</sub> batches<sub>p</sub> × (stove h × energy + labour h × wage) + packaging per kg made = ' + mny(d.production || 0) + '.' },
          { k: 'Transport', v: -(c.transport || 0), f: shipF() },
          { k: 'Fixed', v: -(d.fixed || 0), f: fixedF(d.fixed) }];
        if (d.interest) steps.push({ k: 'Interest', v: -d.interest, f: 'interest = 10% per week on negative cash, rounded up = ' + mny(d.interest) + '.' });
        if (d.other) steps.push({ k: 'Other', v: -d.other, f: 'other costs = ' + mny(d.other) + '.' });
      } else {
        steps = [{ k: 'Revenue', v: r.revenue || 0, f: revF(r) },
          { k: 'Ingredients', v: -(c.ingredients || 0), f: buyF(r) },
          { k: 'Transport', v: -(c.transport || 0), f: shipF() },
          { k: 'Fixed', v: -(c.fixed || 0), f: fixedF() }];
        var other = (c.total || 0) - (c.ingredients || 0) - (c.transport || 0) - (c.fixed || 0);
        if (other) steps.push({ k: 'Other', v: -other, f: 'costs.total − ingredients − transport − fixed = ' + mny(other) + '.' });
      }
      var run = 0, lo = 0, hi = 0;
      steps.forEach(function (s) { s.a = run; run += s.v; s.b = run; lo = Math.min(lo, run, s.a); hi = Math.max(hi, run, s.a); });
      var profit = r.profit !== undefined ? r.profit : run;
      lo = Math.min(lo, profit); hi = Math.max(hi, profit);
      var span = (hi - lo) || 1;
      function pos(x) { return ((x - lo) / span * 100); }
      var h = '<div class="rc-wf" role="table" aria-label="Profit and loss waterfall"><div class="rc-wf-axis" style="left:' + pos(0).toFixed(1) + '%" aria-hidden="true"></div>';
      steps.forEach(function (s) {
        var l = Math.min(pos(s.a), pos(s.b)), w = Math.abs(pos(s.b) - pos(s.a));
        h += '<div class="rc-wf-r" role="row"><span class="rc-wf-k" role="rowheader">' + esc(s.k) + '</span>' +
          '<span class="rc-wf-bar" role="cell" aria-hidden="true"><i class="' + (s.v < 0 ? 'neg' : 'pos') + '" style="left:' + l.toFixed(1) + '%;width:' + Math.max(w, 0.6).toFixed(1) + '%"></i></span>' +
          '<span class="rc-wf-v mono ' + (s.v < 0 ? 'neg' : '') + '" role="cell">' + U.fx(U.money(s.v, { sign: true }), s.f) + '</span></div>';
      });
      var l2 = Math.min(pos(0), pos(profit)), w2 = Math.abs(pos(profit) - pos(0));
      h += '<div class="rc-wf-r is-total" role="row"><span class="rc-wf-k" role="rowheader">Profit</span><span class="rc-wf-bar" role="cell" aria-hidden="true"><i class="' + (profit < 0 ? 'neg' : 'tot') + '" style="left:' + l2.toFixed(1) + '%;width:' + Math.max(w2, 0.6).toFixed(1) + '%"></i></span>' +
        '<span class="rc-wf-v mono ' + (profit < 0 ? 'neg' : '') + '" role="cell"><b>' + U.fx(U.money(profit, { paren: true }), 'profit = revenue − costs.total = ' + mny(r.revenue || 0) + ' − ' + mny(c.total || 0) + ' = ' + U.money(profit) + '.') + '</b></span></div>';
      h += '<div class="rc-wf-r is-cash" role="row"><span class="rc-wf-k" role="rowheader">Cash after</span><span class="rc-wf-bar" role="cell"></span><span class="rc-wf-v mono" role="cell">' +
        U.fx(U.money(r.cashAfter), cur.cashBefore !== undefined && cur.cashBefore !== null ? 'cash after = cash before + profit = ' + mny(cur.cashBefore) + ' + (' + U.money(profit) + ') = ' + mny(r.cashAfter) + '.' : 'cash after = cash at the start of the week + profit.') + '</span></div></div>';
      return h;
    }
    function revF(r) {
      var terms = [];
      Object.keys(r.sold || {}).sort().forEach(function (j) {
        Object.keys(r.sold[j]).sort().forEach(function (p) { var s = r.sold[j][p]; if (s && s.q) terms.push(U.kgNum(s.q) + ' kg × ' + U.price(s.price) + ' (' + esc(p) + ', ' + esc(nm(j)) + ')'); });
      });
      return 'revenue = Σ<sub>territory, product</sub> sold kg × price per kg' + (terms.length ? '<br>= ' + terms.join(' + ') + '<br>= ' + mny(r.revenue) : '. Nothing sold.') + '';
    }
    function buyF(r, amt) {
      var lines = cur.buyLines || ((r.decisions && r.decisions.plan && r.decisions.plan.buy) || []);
      var t = lines.filter(function (b) { return b.q; }).map(function (b) { return U.kgNum(b.q) + ' kg ' + esc(b.item) + ' (' + esc(b.src) + ')' + (b.price !== undefined ? ' × ' + U.price(b.price) : ''); });
      return (amt !== undefined ? 'purchases' : 'ingredients') + ' = Σ<sub>item, source</sub> kg bought × price per kg' + (t.length ? '<br>= ' + t.join(' + ') : '') + '<br>= ' + mny(amt !== undefined ? amt : ((r.costs || {}).ingredients || 0));
    }
    function shipF() {
      var lanes = cur.shipLines || ((((cur.report || {}).transport || {}).lanes || []).map(function (l) { return { from: l.from, to: l.to, p: l.p || '', q: l.q, cost: l.cost, km: l.km, runs: l.runs }; }));
      var t = lanes.filter(function (s) { return s.q; }).map(function (s) { return U.kgNum(s.q) + ' kg ' + esc(s.p) + ' ' + esc(nm(s.from)) + '→' + esc(nm(s.to)) + (s.cpk !== undefined ? ' × ' + U.price(s.cpk) + (s.km ? ' (' + s.km + ' km × 10¢)' : '') : s.cost !== undefined ? ': ' + mny(s.cost) : ''); });
      return 'transport = Σ<sub>relations</sub> kg × c<sub>ij</sub>, with c<sub>ij</sub> = 10¢ per kg per road km (the cost in each tableau cell)' + (t.length ? '<br>= ' + t.join(' + ') : '') + '<br>= ' + mny(((cur.report || {}).costs || {}).transport || 0);
    }
    function fixedF(amt) {
      var t = (cur.fixedLines || []).map(function (f) { return esc(f.label) + ' ' + mny(f.cents); });
      return 'fixed = Σ weekly fixed cost of kitchens and vehicles' + (t.length ? '<br>= ' + t.join(' + ') : '') + '<br>= ' + mny(amt !== undefined ? amt : (((cur.report || {}).costs || {}).fixed || 0));
    }

    function mk(j, p) { return ((cur.markets || {})[j] || {})[p] || null; }
    function who(pid) { return pid === 'p0' ? 'you' : pid === 'npc' ? 'street dealer' : ((cur.rival && pid === 'p1') ? cur.rival.name : pid); }
    // Market kg = every kg the buyers in this town actually bought this week: Σ sold over ALL sellers (you, rivals, the street dealer),
    // spill-over included, so it is never below any one seller's sold kg (vm.markets from the week's market events).
    function marketCell(j, p, s) {
      var m = mk(j, p);
      if (!m) return '<span class="muted">—</span>';
      var parts = m.sellers.filter(function (x) { return x.sold > 0; }).map(function (x) { return esc(who(x.pid)) + ' ' + U.kgNum(x.sold); });
      return U.fx(U.kgNum(m.total), 'Market kg = kg bought by all buyers in this town this week = Σ<sub>all sellers</sub> sold (spill-over included)' +
        (parts.length ? '<br>= ' + parts.join(' + ') : '') + ' = ' + U.kgNum(m.total) + ' kg.' +
        '<br>Buyers wanted Q = ' + U.kgNum(m.Q) + ' kg at these prices' + (m.Q - m.total >= 1 ? ' (' + U.kgNum(m.Q - m.total) + ' kg unmet: sellers ran out)' : '') +
        '. Q = D0 · season · event · (P̄ / P0)<sup>−ε</sup> · (1 + θ·(q̄ − 0.75)), P̄ and q̄ = share-weighted price and quality of all sellers.', { cls: 'sm' });
    }
    function salesTable(r) {
      var rows = '', tq = 0, trev = 0;
      Object.keys(r.sold || {}).sort().forEach(function (j) {
        Object.keys(r.sold[j]).sort().forEach(function (p) {
          var s = r.sold[j][p] || {}, rev = s.revenue !== undefined ? s.revenue : Math.round((s.q || 0) * (s.price || 0) / 100), sh = s.share || 0, un = ((r.unsold || {})[j] || {})[p] || 0;
          tq += s.q || 0; trev += rev;
          rows += '<tr><th scope="row">' + esc(nm(j)) + '</th><td>' + esc(p) + '</td><td class="num">' + marketCell(j, p, s) + '</td>' +
            '<td class="num">' + U.fx(U.kgNum(s.q || 0), 'sold = min(your demand + spill-over, the stock you delivered). Your demand = your logit share × Q = ' + U.pct(sh) + ' × ' + U.kgNum(mk(j, p) ? mk(j, p).Q : 0) + ' kg = ' + U.kgNum(s.demand || 0) + ' kg; buyers that a sold-out seller turns away spill over (60%) to the others.', { cls: 'sm' }) + (un ? '<br><span class="muted small">unsold ' + U.kgNum(un) + '</span>' : '') + '</td>' +
            '<td class="num">' + U.price(s.price || 0) + '</td>' +
            '<td class="rc-share">' + U.fx('<span class="rc-sbar"><i style="width:' + Math.min(100, sh * 100).toFixed(1) + '%"></i></span> ' + U.pct(sh), 'Logit share: U = −β·ln(P / P0) + γ·(q − 0.75) + ρ·(R − 0.9) + b, share = e<sup>U</sup> / Σ<sub>sellers + street dealer</sub> e<sup>U</sup>. Lower price, higher quality, reliability (R) and brand (b) raise it.', { cls: 'sm' }) + '</td>' +
            '<td class="num">' + U.fx(mny(rev), U.kgNum(s.q || 0) + ' kg × ' + U.price(s.price || 0) + ' = ' + mny(rev), { cls: 'sm' }) + '</td></tr>';
        });
      });
      if (!rows) rows = '<tr><td colspan="7" class="muted">Nothing was offered for sale this week.</td></tr>';
      return '<div class="scroll"><table class="tb rc-sales"><caption class="sr-only">Sales by territory and product</caption><thead><tr><th scope="col">Territory</th><th scope="col">Product</th><th scope="col">Market kg</th><th scope="col">Sold kg</th><th scope="col">Price/kg</th><th scope="col">Your share</th><th scope="col">Revenue</th></tr></thead><tbody>' +
        rows + '</tbody><tfoot><tr><th scope="row">Total</th><td></td><td></td><td class="num"><b>' + U.kgNum(tq) + '</b></td><td></td><td></td><td class="num"><b>' + mny(trev) + '</b></td></tr></tfoot></table></div>';
    }

    function gapSection(r) {
      var hs = r.hindsight || {}, opt = hs.profit, mine = r.profit || 0, gap = hs.gap !== undefined ? hs.gap : (opt !== undefined ? opt - mine : null);
      var hasV = typeof hs.optValue === 'number' && typeof hs.playerValue === 'number';
      var frac = hasV ? (hs.optValue > 0 ? Math.max(0, hs.playerValue) / hs.optValue : null) : (opt > 0 ? Math.max(0, mine) / opt : null);
      var optTip = 'The best plan found by playing candidate plans through <b>this week\'s real market</b> (the same simulation as your books, the rival\'s real plan): prices from 0.5 to 2 × the usual price, shipping, and cook mixes around the best one. ' +
        'This is the cash profit that plan really earns' + (hs.stockValue !== undefined ? ', plus ' + mny(hs.stockValue) + ' of stock it leaves for next week' : '') + '. You could not know this market in advance: it is the yardstick, not the target.';
      var gapTip = hasV ? 'gap = (best profit + stock value) − (your profit + stock value) = (' + mny(opt) + ' + ' + mny(hs.stockValue || 0) + ') − (' + U.money(hs.playerProfit !== undefined ? hs.playerProfit : mine) + ' + ' + mny(hs.playerStock || 0) + ') = ' + mny(gap) +
        '. Stock counts at next week\'s worth (blue rock in the tank at 60 % of its usual price, hard candy and ingredients at what they would cost to replace), because blue rock cooked now sells next week.' : 'gap = optimum − your profit.';
      if (hs.gapPct !== undefined) gapTip += ' gap % = gap / value of the best plan = ' + U.pct(hs.gapPct / 100) + '.';
      var h = '<div class="rc-gap-head">' +
        '<div class="rc-kpi"><span class="rc-lab">Your profit</span><b class="mono">' + U.fx(U.money(mine), 'From the waterfall: revenue − costs.') + '</b></div>' +
        '<div class="rc-kpi"><span class="rc-lab">Best plan found</span><b class="mono">' + U.fx(opt === undefined ? '—' : U.money(opt), optTip) + '</b></div>' +
        '<div class="rc-kpi"><span class="rc-lab">Gap</span><b class="mono neg">' + U.fx(gap === null ? '—' : U.money(gap), gapTip) + '</b></div>' +
        (cur.rival ? '<div class="rc-kpi"><span class="rc-lab">' + esc(cur.rival.name) + '’s profit (rival)</span><b class="mono">' + U.money(cur.rival.profit) + '</b></div>' : '') + '</div>';
      if (frac !== null) {
        h += '<div class="rc-bullet" role="img" aria-label="You reached ' + U.pct(frac) + ' of the best plan"><span class="rc-bullet-bar"><i style="width:' + Math.min(100, frac * 100).toFixed(1) + '%"></i><b style="left:100%"></b></span><span class="mono">' + U.pct(frac) + ' of best</span></div><p class="rc-how"><b>How to read:</b> the black bar is your result (profit + stock value), the red tick is the best plan found (100%). Below: how much each decision layer cost you.</p>';
      }
      var ex = hs.explain || [];
      h += '<div class="rc-layers">' + (ex.length ? ex.map(function (e) {
        var L = LAYER[e.layer] || { title: e.layer, teach: '' };
        return '<article class="rc-layer"><header><span class="tag ' + (e.loss > 0 ? 'red' : 'teal') + '">' + esc(L.title) + '</span><b class="mono ' + (e.loss > 0 ? 'neg' : '') + '">' +
          U.fx(e.loss > 0 ? U.money(-e.loss) : U.money(0), 'Layers are measured one after the other on the same market: first only your prices change (price), then also your shipping (ship), then everything including the cook (cook). A layer\'s loss is what its step adds, so the three losses add up exactly to the gap.', { cls: 'sm' }) + '</b></header>' +
          '<p>' + esc(e.text || '') + '</p><p class="rc-teach">' + esc(L.teach) + '</p></article>';
      }).join('') : '<p class="muted">No layer breakdown this week.</p>') + '</div>';
      return h;
    }

    function shadowSection(r) {
      var sp = r.shadow || {}, keys = Object.keys(sp), mp = cur.marginal || {};
      if (!keys.length) return '<p class="muted">No shadow prices (the mix LP was not solvable at your prices).</p>';
      return '<ul class="rc-shadow">' + keys.map(function (k) {
        var d = SHADOW[k] || { unit: k, why: 'one more unit of ' + k }, val = sp[k] || 0, m = mp[k];
        if (val > 0 && m && Math.abs(val - m.price) <= 1) {
          return '<li>' + U.chip(val, d.unit, 'Equals the price at ' + m.name + '.') + ' <span class="small"><b>= purchase price</b>: buying from ' + esc(m.name) + ' was still open, so one more kg in stock only saves what it costs to buy. Not a bottleneck.</span>' +
            U.fx('<span class="small">why?</span>', 'Buying is part of the cook LP. While a seller still has stock, one more kg on the shelf replaces one kg bought, so the dual of the balance row is the marginal purchase price. Only when every seller is capped (border closed) does the dual show what a kg earns in candy.', { cls: 'sm inl' }) + '</li>';
        }
        return '<li>' + U.chip(val, d.unit, (val > 0 ? capFirst(d.why) + ' would have added ' + U.money(val, { cents: true }) + ' in your model.' : capFirst(d.why) + ' is worth nothing: the row had slack.')) +
          ' <span class="small">' + (val > 0 ? '<b>binding</b>: worth up to ' + U.money(val, { cents: true }) + ' for ' + esc(d.why) + '.' : 'slack: more would not help.') + '</span>' +
          U.fx('<span class="small">why?</span>', 'Shadow price π = the dual value of the row in the cook LP at your prices and forecast: ∂(optimal profit) / ∂(right-hand side). Valid only while the basis stays the same (a small change).', { cls: 'sm inl' }) + '</li>';
      }).join('') + '</ul>';
    }
    function capFirst(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    /* Saul's constraint relief (parody beat, content/memes.js): loosen one row by Δ for a fee. Practice only, no effect on the books.
       The player compares the fee with π × Δ from the shadow prices above; the verdict appears after the choice. */
    function saulSection(r) {
      var M = RC.content && RC.content.memes, o = M && M.saulOffer ? M.saulOffer(r.shadow, cur.week || r.week) : null, A = RC.ui.art;
      if (!o) return '';
      var V = M.saulVerdict, verdict = '';
      if (saulAns) {
        var right = (saulAns === 'take') === o.take;
        verdict = '<div class="fb ' + (right ? 'good' : 'bad') + '" role="status"><p>' + esc(right ? (o.take ? V.rightTake : V.rightPass) : (saulAns === 'take' ? V.wrongTake : V.wrongPass)) + '</p>' +
          '<p class="mono small">worth = π × Δ = ' + U.money(o.pi, { cents: true }) + ' per ' + esc(o.one) + ' × ' + o.delta + ' = ' + U.money(o.worth, { cents: true }) + ' · fee = ' + U.money(o.fee, { cents: true }) + ' → ' + (o.take ? 'take it' : 'pass') + '</p>' +
          '<p class="small muted">' + esc(V.caveat) + '</p></div>';
      }
      return '<section class="panel rc-pm-pete"><h2 class="h3">Better call Saul? · constraint relief</h2>' +
        '<div class="rc-saul">' + (A && A.has && A.has('saul') ? A.bust('saul', 'smug') : '') + '<div>' +
        '<p class="rc-saul-q">“For ' + U.money(o.fee, { cents: true }) + ', I get you ' + esc(o.pitch) + '”</p>' +
        '<p class="rc-how"><b>How to decide:</b> your shadow price for one ' + esc(o.one) + ' this week is <b class="mono">' + U.money(o.pi, { cents: true }) + '</b> (see Shadow prices). Saul adds <b>' + o.delta + ' ' + esc(o.unit) + '</b>. Take the deal only if his fee is less than what those extra units would earn. Practice only: this week’s books are closed.</p>' +
        '<div class="row"><button type="button" class="btn small" data-saul="take"' + (saulAns ? ' aria-disabled="true"' : '') + '>Take the deal</button><button type="button" class="btn small ghost" data-saul="pass"' + (saulAns ? ' aria-disabled="true"' : '') + '>Pass</button></div>' +
        verdict + '</div></div></section>';
    }
    function effects() {   // one-shot parody/VFX beats for this week's report
      var V = RC.ui.vfx, M = RC.content && RC.content.memes, r = cur.report || {}, hs = r.hindsight || {}, wk = cur.week || r.week || 0;
      if (!V || !M || cur.acked) return;
      var frac = hs.profit > 0 ? Math.max(0, r.profit || 0) / hs.profit : null;
      if (frac !== null && frac >= M.confetti.min && V.once('confetti:' + wk)) { V.confetti(); V.toast({ who: 'ben', mood: 'smile', text: M.confetti.text, key: 'conf:' + wk }); }
      else if ((r.warnings || []).length) V.toast({ who: 'saul', mood: 'smile', text: M.pick(M.saulToast, wk), key: 'warn:' + wk });
    }

    function heatSection(r) {
      var ht = r.heat || {}, parts = ht.parts || {}, b0 = U.heatBand(ht.before || 0), b1 = U.heatBand(ht.after || 0);
      var keys = ['cook', 'ship', 'sell', 'facility'], tot = 0;
      keys.forEach(function (k) { tot += parts[k] || 0; });
      var mx = Math.max(1, tot);
      var h = '<p class="rc-heat-l mono">' + U.fx(b0.val + '/100 <span class="tag" style="background:' + b0.color + '">' + b0.word + '</span> → ' + b1.val + '/100 <span class="tag" style="background:' + b1.color + (b1.i >= 3 ? ';color:#f3e9d2' : '') + '">' + b1.word + '</span>',
        'heat after = clamp(0, 100, 0.70 × heat before + inflow) = 0.70 × ' + b0.val + ' + ' + (tot / 10).toFixed(1) + ' → ' + b1.val + '. Heat decays 30% a week; the inflow is the sum of the parts below.') + '</p>';
      h += '<div class="rc-heat-parts">' + keys.map(function (k) {
        var v = parts[k] || 0, fx = { cook: 'buying: +0.5 heat per 100 kg of black-market sugar (kitchen activity itself adds none)', ship: 'routes: Σ loaded arcs h<sub>a</sub> × vehicle factor', sell: 'sales: Σ η<sub>p</sub> × m<sub>j</sub> × kg sold', facility: 'facility: weekly heat of each kitchen (1.0, +0.1 per week at the same spot, at most 2.0)' }[k];
        return '<div class="rc-hp"><span class="rc-hp-k">' + k + '</span><span class="rc-hp-bar"><i style="width:' + (v / mx * 100).toFixed(1) + '%"></i></span><span class="mono">' + U.fx('+' + (v / 10).toFixed(1) + ' heat', fx, { cls: 'sm' }) + '</span></div>';
      }).join('') + '</div>';
      return h;
    }

    function misc(r) {
      var pr = r.produced || {}, h = '<p class="small">Produced: ' + Object.keys(pr).map(function (p) { return esc(nm(p)) + ' ' + U.kg(pr[p]); }).join(' · ') + '</p>';
      if ((r.warnings || []).length) h += '<ul class="rc-warn">' + r.warnings.map(function (w) { return '<li>' + U.icon('warn') + ' ' + esc(typeof w === 'string' ? w : (w.text || JSON.stringify(w))) + '</li>'; }).join('') + '</ul>';
      return h;
    }

    function render() {
      var r = cur.report || {}, min = cur.minChars || 12, ok = draft.trim().length >= min;
      U.keepFocus(root, function () {
        root.innerHTML = '<div class="rc-pm">' +
          '<section class="panel rc-pm-head"><span class="tag red">Case file · week ' + (cur.week || r.week || '') + '</span><h2>Post-mortem</h2>' +
          '<p class="muted">What you did against the best plan for the market that actually showed up. Click any number (ƒ) to see its formula.</p>' + gapSection(r) + '</section>' +
          '<section class="panel rc-pm-pl"><h2 class="h3">Profit &amp; loss</h2><p class="rc-how"><b>How to read:</b> money in dollars this week. Each bar starts where the one above ended: green adds money, red hatched takes it away, the yellow bar is what is left (profit).</p>' + waterfall(r) + misc(r) + '</section>' +
          '<section class="panel rc-pm-shadow"><h2 class="h3">Shadow prices</h2><p class="rc-how"><b>How to read:</b> in the model of your plan (the forecast, not the real market): what one more unit of a resource (kg of sugar, stove hour, tank) would have added to the best profit of that model, in dollars. $0.00 = you had some left over; a value equal to a purchase price means you could simply have bought more.</p>' + shadowSection(r) + '</section>' +
          saulSection(r) + '<section class="panel rc-pm-sales"><h2 class="h3">Sales</h2><p class="rc-how"><b>How to read:</b> one row per town and candy. market kg = what all buyers in that town bought this week, from every seller (you, rivals, the street dealer); sold kg = your part of it (your share of the buyers, plus buyers a sold-out rival turned away, minus what you could not deliver); share = your slice of the buyers; price in $ per kg.</p>' + salesTable(r) + '</section>' +
          '<section class="panel rc-pm-heat"><h2 class="h3">Heat (SEA attention, 0–100)</h2><p class="rc-how"><b>How to read:</b> heat at the start → end of the week (out of 100), then what added heat this week. Higher bands bring SEA sweeps and raids later in the season.</p>' + heatSection(r) + '</section>' +
          '<section class="panel rc-pm-explain"><h2 class="h3"><label for="pm-ex">Explain your plan in one line</label></h2>' +
          '<p class="muted">' + esc(cur.prompt || 'Which constraint bound this week, and what was it worth?') + '</p>' +
          '<textarea id="pm-ex" data-fk="pm-ex" rows="2" maxlength="280" aria-describedby="pm-ex-n" placeholder="e.g. Both tanks were full (shadow price $969 each), so blue rock was the limit; sugar only cost its $7 smuggler price.">' + esc(draft) + '</textarea>' +
          '<div class="row"><span id="pm-ex-n" class="small muted" aria-live="polite">' + (ok ? 'Ready.' : 'At least ' + min + ' characters (' + draft.trim().length + ' so far).') + '</span>' +
          '<button type="button" class="btn stamp" data-act="ack"' + (ok && !cur.acked ? '' : ' aria-disabled="true"') + '>' + (cur.acked ? 'Case closed ✓' : 'Close the case ▶') + '</button></div></section></div>';
      });
    }
    var offs = [
      U.on(root, 'input', '#pm-ex', function (e, t) {
        draft = t.value;
        var min = cur.minChars || 12, ok = draft.trim().length >= min, b = root.querySelector('[data-act=ack]'), n = root.querySelector('#pm-ex-n');
        if (b && !cur.acked) { if (ok) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); }
        if (n) n.textContent = ok ? 'Ready.' : 'At least ' + min + ' characters (' + draft.trim().length + ' so far).';
      }),
      U.on(root, 'click', '[data-saul]', function (e, b) { if (saulAns) return; saulAns = b.getAttribute('data-saul'); render(); }),
      U.on(root, 'click', '[data-act=ack]', function (e, b) {
        if (b.getAttribute('aria-disabled') === 'true') { var t = root.querySelector('#pm-ex'); if (t) t.focus(); return; }
        cmd('explain', draft.trim());
        cmd('ack-report');
      })];
    render(); effects();
    return { update: function (v) { var wk = cur.week; cur = v; if (v.week !== wk) saulAns = null; if (v.explain && !draft) draft = v.explain; render(); effects(); }, unmount: function () { offs.forEach(function (f) { f(); }); root.innerHTML = ''; } };
  }
  return { mount: mount, LAYER: LAYER };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.postmortem;
