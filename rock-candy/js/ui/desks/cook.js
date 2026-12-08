/* ROCK CANDY — ui/desks/cook.js: the Cook desk (product mix by hand: batch steppers, ingredient buying,
 * live feasibility per constraint row, candy thermometer, forecast; LP solve + shadow-price chips once unlocked).
 *
 * mount(root, vm, cmd) → {update(vm), unmount()}
 * rows(vm) → [{id,label,unit,used,cap,fmt}]   the feasibility rows this desk derives from the VM (exported for tests)
 *
 * VM (CookVM). Quantities in dag (10 g), money in cents, hours as plain numbers.
 * {
 *   week: 3,
 *   locked: null | {why:'Formulate the cook LP on the Model Desk first.', label:'Open the Model Desk', nav:'modeldesk'},
 *   kitchen: {id:'K1', name:'Freezer truck', node:'N5', nodeName:'Desert Wash', stoveH:30, labourH:40, tanks:2, tanksBusy:0, q:700},
 *   cash: 1000000,                                   // cents available for ingredients
 *   products: [{
 *     id:'HC', name:'Hard candy', batches:0,         // current plan (integer)
 *     recipe:{SUG:1000, CS:400, FC:6},               // dag per batch
 *     stoveH:1.5, labourH:2, tank:0,                 // per batch; tank = tanks occupied per batch (BR: 1)
 *     yield:1250, byproduct:{SYR:600} | null,        // dag per batch
 *     price:3200,                                    // planned/forecast sale price, cents per kg
 *     sellWeek:3,                                    // first week it can be sold (BR: week+1)
 *     stage:{name:'hard crack', c:150},              // target cook stage for the thermometer
 *     stock:0                                        // finished goods already at the kitchen (dag), info only
 *   }],
 *   ingredients: [{
 *     id:'SUG', name:'Sugar', stock:0,               // dag on hand at the kitchen
 *     substitutes: null | 'CS',                      // SYR: counts 1:1 towards the CS row; has no sources
 *     sources:[{src:'legal', label:'Legal ration', price:300, q:0, max:4000|null}]   // price cents/kg, q planned dag
 *   }],
 *   unlocks: {solveMix:false},
 *   lp: null | {status:'optimal'|'infeasible'|'limit', obj:cents, cook:{HC:3,BR:2},
 *               shadow:[{row:'stoveH', label:'stove hour', value:cents, note:'valid up to 34 h'}]},  // row ids as rows() below
 *   done: false,                                     // the cook plan is marked ready
 *   msg: null | {kind:'good'|'bad'|'', text:'…'}      // one-line consequence from the controller
 * }
 * Row ids: ingredient ids (SUG, CS, FC; SYR folds into CS), 'stoveH', 'labourH', 'tank', 'cash'.
 * Intents: cmd('cook-set',{k,p,batches}) ; cmd('buy-set',{item,src,q}) ; cmd('solve-mix') ; cmd('apply-mix') ;
 *          cmd('cook-done') ; cmd('nav', vm.locked.nav)
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.cook = (function () {
  var STAGES = [
    { name: 'thread', lo: 106, hi: 112 }, { name: 'soft ball', lo: 112, hi: 116 }, { name: 'firm ball', lo: 118, hi: 120 },
    { name: 'hard ball', lo: 121, hi: 130 }, { name: 'soft crack', lo: 132, hi: 143 }, { name: 'hard crack', lo: 146, hi: 154 },
    { name: 'caramel', lo: 160, hi: 177 }];

  function num(x) { return Math.round(x * 100) / 100; }
  function hrs(x) { return String(num(x)); }
  function ctaQuip(v) {   // parody beat (content/memes.js): the call to action, answered by the mentor with the lesson
    var M = RC.content && RC.content.memes, q = M && M.cookCta ? M.pick(M.cookCta, v.week || 1) : null, E = RC.ui.util.esc;
    return q && !v.done ? '<p class="rc-quip"><span>“' + E(q.you) + '”</span> <b>Ben:</b> “' + E(q.ben) + '”</p>' : '';
  }

  function rows(vm) {
    var U = RC.ui.util, out = [], P = vm.products || [], I = vm.ingredients || [];
    var subs = {}, spend = 0;
    I.forEach(function (ing) { if (ing.substitutes) subs[ing.substitutes] = (subs[ing.substitutes] || []).concat([ing]); });
    I.forEach(function (ing) {
      (ing.sources || []).forEach(function (s) { spend += Math.round((s.q || 0) * s.price / 100); });
      if (ing.substitutes) return;
      var need = 0, have = ing.stock || 0, label = ing.name || ing.id;
      P.forEach(function (p) { need += (p.batches || 0) * ((p.recipe || {})[ing.id] || 0); });
      (ing.sources || []).forEach(function (s) { have += s.q || 0; });
      (subs[ing.id] || []).forEach(function (sub) {
        have += sub.stock || 0;
        P.forEach(function (p) { have += (p.batches || 0) * ((p.byproduct || {})[sub.id] || 0); });
        label += ' (+ ' + (sub.name || sub.id) + ')';
      });
      out.push({ id: ing.id, label: label, unit: 'kg', used: need, cap: have, fmtUsed: U.kgNum(need), fmtCap: U.kgNum(have) });
    });
    var k = vm.kitchen || {}, st = 0, lb = 0, tk = 0;
    P.forEach(function (p) { st += (p.batches || 0) * (p.stoveH || 0); lb += (p.batches || 0) * (p.labourH || 0); tk += (p.batches || 0) * (p.tank || 0); });
    out.push({ id: 'stoveH', label: 'Stove hours', unit: 'h', used: num(st), cap: k.stoveH || 0, fmtUsed: hrs(st), fmtCap: hrs(k.stoveH || 0) });
    out.push({ id: 'labourH', label: 'Labour hours', unit: 'h', used: num(lb), cap: k.labourH || 0, fmtUsed: hrs(lb), fmtCap: hrs(k.labourH || 0) });
    var free = (k.tanks || 0) - (k.tanksBusy || 0);
    out.push({ id: 'tank', label: 'Crystal tanks (7 days)', unit: 'tanks', used: tk, cap: free, fmtUsed: String(tk), fmtCap: String(free) });
    out.push({ id: 'cash', label: 'Cash for ingredients', unit: '', used: spend, cap: vm.cash || 0, fmtUsed: U.money(spend), fmtCap: U.money(vm.cash || 0) });
    return out;
  }

  function thermo(vm) {
    var P = vm.products || [], T0 = 95, T1 = 180, top = 22, bot = 330;
    function y(t) { return bot - (t - T0) / (T1 - T0) * (bot - top); }
    var active = P.filter(function (p) { return p.batches > 0 && p.stage; });
    var lvl = active.length ? Math.max.apply(null, active.map(function (p) { return p.stage.c; })) : 25;
    var s = '<svg class="rc-thermo" viewBox="0 0 290 380" role="img" aria-label="Candy thermometer. ' +
      RC.ui.util.esc(P.map(function (p) { return p.name + ' cooks to ' + (p.stage ? p.stage.name + ' ' + p.stage.c + ' °C' : '?'); }).join('; ')) + '">';
    s += '<g stroke="#1a1612" stroke-width="3" stroke-linejoin="round">';
    s += '<rect x="44" y="10" width="34" height="336" rx="17" fill="#e6f8ff"/>';
    STAGES.forEach(function (st, i) {
      s += '<rect x="80" y="' + y(st.hi).toFixed(0) + '" width="12" height="' + Math.max(3, y(st.lo) - y(st.hi)).toFixed(0) + '" fill="' + (i % 2 ? '#b8572f' : '#e8c170') + '" stroke-width="1.5"/>';
    });
    var my = lvl > T0 ? y(lvl) : bot;
    s += '<rect class="rc-merc" x="54" y="' + my.toFixed(0) + '" width="14" height="' + (bot + 14 - my).toFixed(0) + '" fill="#c8402a" stroke="none"/>';
    s += '<circle cx="61" cy="350" r="24" fill="#c8402a"/><path d="M52 342a10 10 0 0 1 8-6" stroke="#f3e9d2" fill="none"/></g>';
    for (var t = 100; t <= 180; t += 10) s += '<path d="M44 ' + y(t).toFixed(0) + 'h-8" stroke="#1a1612" stroke-width="2"/><text x="32" y="' + (y(t) + 4).toFixed(0) + '" text-anchor="end" font-size="13" fill="#1a1612">' + t + '</text>';
    STAGES.forEach(function (st) {
      s += '<text x="98" y="' + ((y(st.lo) + y(st.hi)) / 2 + 4).toFixed(0) + '" font-size="13" fill="#1a1612" font-family="Barlow,system-ui,sans-serif">' + st.name + '</text>';
    });
    P.forEach(function (p, i) {
      if (!p.stage) return;
      var yy = y(p.stage.c), on = p.batches > 0;
      s += '<g transform="translate(222 ' + yy.toFixed(0) + ')" opacity="' + (on ? 1 : .5) + '"><path d="M-14 0 -4 -9H58V9H-4Z" fill="' + (p.id === 'BR' ? '#4fc3e8' : '#f2b705') + '" stroke="#1a1612" stroke-width="2.5"/>' +
        '<text x="22" y="5" text-anchor="middle" font-size="12" font-weight="700" fill="#1a1612">' + RC.ui.util.esc(p.id) + ' ' + p.stage.c + '°</text></g>';
    });
    s += '<text x="61" y="376" text-anchor="middle" font-size="11" fill="#1a1612">°C</text></svg>';
    return s;
  }

  function mount(root, vm, cmd) {
    var U = RC.ui.util, esc = U.esc, cur = vm;
    function render() {
      var v = cur;
      if (v.locked) {
        root.innerHTML = '<section class="panel rc-locked">' + U.icon('lock') + '<h2>Cook desk locked</h2><p>' + esc(v.locked.why) + '</p>' +
          (v.locked.nav ? '<button type="button" class="btn" data-nav="' + esc(v.locked.nav) + '">' + esc(v.locked.label || 'Go') + ' ▶</button>' : '') + '</section>';
        return;
      }
      var R = rows(v), shadow = {};
      ((v.lp && v.lp.shadow) || []).forEach(function (sp) { shadow[sp.row] = sp; });
      var k = v.kitchen || {};
      var rev = 0, revLater = 0, cost = 0, kgNow = 0;
      (v.products || []).forEach(function (p) {
        var r = Math.round((p.batches || 0) * (p.yield || 0) * (p.price || 0) / 100);
        if (p.sellWeek && p.sellWeek > v.week) revLater += r; else rev += r;
        kgNow += (p.batches || 0) * (p.yield || 0);
      });
      (v.ingredients || []).forEach(function (ing) { (ing.sources || []).forEach(function (s) { cost += Math.round((s.q || 0) * s.price / 100); }); });
      var infeasible = R.filter(function (r) { return r.used > r.cap + 1e-9; });

      // products
      var prod = (v.products || []).map(function (p) {
        var rc = Object.keys(p.recipe || {}).map(function (r) { var q = p.recipe[r]; return esc(r) + ' ' + (q < 100 ? (q / 100).toFixed(2) : U.kgNum(q)); }).join(' · ');
        var later = p.sellWeek && p.sellWeek > v.week;
        return '<div class="rc-prod">' + U.candy(p.id, 48) +
          '<div class="rc-prod-b"><h3>' + esc(p.name) + ' <span class="mono muted">' + esc(p.id) + '</span></h3>' +
          '<p class="rc-prod-r mono">per batch: ' + rc + ' kg → <b>' + U.kgNum(p.yield) + ' kg</b>' + (p.byproduct && p.byproduct.SYR ? ' + ' + U.kgNum(p.byproduct.SYR) + ' kg syrup' : '') +
          ' · ' + hrs(p.stoveH) + ' stove h · ' + hrs(p.labourH) + ' labour h' + (p.tank ? ' · 1 tank × 7 days' : '') + '</p>' +
          '<p class="rc-prod-s">Planned price <b class="mono">' + U.price(p.price || 0) + '/kg</b>. ' + (p.stage ? 'Cook to <b>' + esc(p.stage.name) + '</b> (' + p.stage.c + ' °C). ' : '') + (later ? '<span class="tag teal">sellable week ' + p.sellWeek + '</span>' : '<span class="tag">sells this week</span>') +
          (p.stock ? ' <span class="muted">already made: ' + U.kg(p.stock) + '</span>' : '') + '</p></div>' +
          '<div class="rc-prod-c"><span class="rc-lab">Batches</span>' + U.stepper({ key: 'cook:' + p.id, value: p.batches || 0, min: 0, max: p.max === undefined ? null : p.max, label: p.name + ' batches' }) + '</div></div>';
      }).join('');

      // ingredients
      var ing = (v.ingredients || []).map(function (g) {
        if (g.substitutes) {
          return '<div class="rc-ing is-sub"><div class="rc-ing-h"><b>' + esc(g.name || g.id) + '</b> <span class="mono muted">' + esc(g.id) + '</span><span class="muted">by-product, replaces ' + esc(g.substitutes) + ' 1:1 · on hand ' + U.kg(g.stock || 0) + '</span></div></div>';
        }
        return '<div class="rc-ing"><div class="rc-ing-h"><b>' + esc(g.name || g.id) + '</b> <span class="mono muted">' + esc(g.id) + '</span><span class="muted">on hand ' + U.kg(g.stock || 0) + '</span></div>' +
          (g.sources || []).map(function (s) {
            return '<div class="rc-src"><span class="rc-src-l">' + esc(s.label || s.src) + ' <span class="mono">' + U.price(s.price) + '/kg</span>' + (s.max !== null && s.max !== undefined ? ' <span class="muted">max ' + U.kg(s.max) + '</span>' : '') + '</span>' +
              U.stepper({ key: 'buy:' + g.id + ':' + s.src, value: s.q || 0, min: 0, max: s.max === undefined ? null : s.max, step: 100, big: 1000, fmt: 'kg', unit: 'kg', label: (g.name || g.id) + ' from ' + (s.label || s.src) + ' in kg' }) +
              '<span class="rc-src-c mono">' + U.money(Math.round((s.q || 0) * s.price / 100)) + '</span></div>';
          }).join('') + '</div>';
      }).join('');

      // meters
      var met = R.map(function (r) {
        var sp = shadow[r.id];
        return U.meter({ label: r.label, used: r.used, cap: r.cap, fmtUsed: r.fmtUsed, fmtCap: r.fmtCap, unit: r.unit,
          shadow: sp ? U.chip(sp.value, sp.label || r.unit, 'One more ' + (sp.label || r.unit) + ' would add ' + U.money(sp.value, { cents: true }) + ' to the optimal profit' + (sp.note ? ' (' + sp.note + ')' : '') + '.') : '' });
      }).join('');

      // LP panel
      var lp = '';
      if (v.unlocks && v.unlocks.solveMix) {
        lp = '<div class="rc-lp"><div class="row"><button type="button" class="btn dark" data-act="solve-mix">Solve LP ▸</button>' + (v.lp && v.lp.status === 'optimal' ? '<button type="button" class="btn small ghost" data-act="apply-mix">Use LP batches</button>' : '') + '</div>';
        if (v.lp) {
          lp += '<p class="mono">status <b>' + esc(v.lp.status) + '</b>' + (v.lp.obj !== undefined ? ' · optimum ' + U.money(v.lp.obj) : '') +
            (v.lp.cook ? ' · ' + Object.keys(v.lp.cook).map(function (p) { return esc(p) + ' = ' + v.lp.cook[p]; }).join(', ') : '') + '</p>';
          if ((v.lp.shadow || []).length) lp += '<p class="rc-chips"><span class="rc-lab">Shadow prices (binding rows):</span> ' + v.lp.shadow.map(function (sp) {
            return U.chip(sp.value, sp.label || sp.row, 'One more ' + (sp.label || sp.row) + ' would add ' + U.money(sp.value, { cents: true }) + ' to the optimal profit' + (sp.note ? ' (' + sp.note + ')' : '') + '.');
          }).join(' ') + '</p>';
        }
        lp += '</div>';
      } else {
        lp = '<p class="rc-note">' + U.icon('lock') + ' <b>Solve LP</b> unlocks once you have cooked one week by hand and closed its post-mortem. Work the meters: a row at its limit is <b>binding</b>.</p>';
      }

      var fc = '<div class="rc-fc">' +
        '<div><span class="rc-lab">Forecast revenue this week</span><b class="mono">' + U.fx(U.money(rev), 'Σ<sub>p sold now</sub> batches<sub>p</sub> × yield<sub>p</sub> (kg) × planned price<sub>p</sub> ($/kg). Assumes every kg sells; the market decides.') + '</b></div>' +
        (revLater ? '<div><span class="rc-lab">Rock candy, sells next week</span><b class="mono">' + U.fx(U.money(revLater), 'BR crystallises 7 days in a tank: batches × yield × price, booked from week ' + (v.week + 1) + '.') + '</b></div>' : '') +
        '<div><span class="rc-lab">Ingredients bought</span><b class="mono neg">' + U.fx(U.money(-cost), 'Σ<sub>item, source</sub> kg × price ($/kg).') + '</b></div>' +
        '<div><span class="rc-lab">Candy made</span><b class="mono">' + U.kg(kgNow) + '</b></div></div>';

      var cta = '<div class="rc-cta">' + (infeasible.length ? '<p class="rc-bad" role="status">' + U.icon('stop') + ' Not feasible: ' + infeasible.map(function (r) { return esc(r.label); }).join(', ') + ' over the limit.</p>' :
        '<p class="rc-good" role="status">' + U.icon('ok') + ' Feasible plan.</p>') + ctaQuip(v) +
        '<div class="row"><button type="button" class="btn small ghost" data-act="fill">Buy the shortfall</button>' +
        '<button type="button" class="btn stamp" data-act="cook-done"' + (infeasible.length ? ' aria-disabled="true"' : '') + '>' + (v.done ? 'Cook plan ✓' : 'Lock cook plan ▶') + '</button></div>' +
        (v.msg && v.msg.text ? '<div class="fb ' + esc(v.msg.kind || '') + '" role="status">' + esc(v.msg.text) + '</div>' : '') + '</div>';

      U.keepFocus(root, function () {
        root.innerHTML = '<div class="rc-desk rc-cook">' +
          '<section class="panel rc-kitchen" aria-labelledby="ck-h"><span class="tag">Cook · week ' + (v.week || '') + '</span>' +
          '<h2 id="ck-h">' + esc(k.name || 'Kitchen') + '</h2><p class="muted">Parked at ' + esc(k.nodeName || k.node || '') + ' · ' + hrs(k.stoveH || 0) + ' stove h · ' + hrs(k.labourH || 0) + ' labour h · ' + (k.tanks || 0) + ' crystal tanks · candy quality ' + ((k.q || 0) / 10).toFixed(0) + '% (higher sells better)</p>' +
          '<p class="rc-how"><b>How to read:</b> the thermometer shows the target cook temperature (°C) of each candy; set whole batches per product on the right.</p><div class="rc-kit-g"><div class="rc-thermo-w">' + thermo(v) + '</div><div class="rc-prods">' + prod + '</div></div>' + fc + '</section>' +
          '<section class="panel rc-pantry" aria-labelledby="pn-h"><h2 id="pn-h" class="h3">Pantry · buy ingredients</h2><p class="rc-how"><b>How to read:</b> kg to buy from each source at its $ per kg price; the right column is what that costs.</p>' + ing +
          '<h2 class="h3">Capacity · used / available</h2><p class="rc-how"><b>How to read:</b> each bar = what this plan uses / what you have this week. ⚠ binding = exactly at the limit (that resource decides your profit); ✕ over = the plan is impossible, cut batches or buy more.</p><div class="rc-meters">' + met + '</div>' + lp + cta + '</section></div>';
      });
    }
    var offS = U.bindSteppers(root, function (key, val) {
      var p = key.split(':');
      if (p[0] === 'cook') cmd('cook-set', { k: (cur.kitchen || {}).id || 'K1', p: p[1], batches: val });
      else if (p[0] === 'buy') cmd('buy-set', { item: p[1], src: p[2], q: val });
    });
    var offC = U.on(root, 'click', '[data-act],[data-nav]', function (e, b) {
      if (b.dataset.nav) return cmd('nav', b.dataset.nav);
      if (b.getAttribute('aria-disabled') === 'true') return;
      var a = b.dataset.act;
      if (a === 'fill') {
        // add each ingredient's shortfall to its cheapest source with room left (arithmetic, not optimisation)
        rows(cur).forEach(function (r) {
          var g = (cur.ingredients || []).filter(function (x) { return x.id === r.id; })[0];
          if (!g || r.used <= r.cap) return;
          var short = r.used - r.cap;
          (g.sources || []).slice().sort(function (a1, b1) { return a1.price - b1.price; }).forEach(function (s) {
            if (short <= 0) return;
            var room = s.max === null || s.max === undefined ? Infinity : s.max - (s.q || 0), add = Math.min(room, Math.ceil(short / 10) * 10);
            if (add > 0) { cmd('buy-set', { item: g.id, src: s.src, q: (s.q || 0) + add }); short -= add; }
          });
        });
      } else cmd(a);
    });
    render();
    return { update: function (v) { cur = v; render(); }, unmount: function () { offS(); offC(); root.innerHTML = ''; } };
  }

  return { mount: mount, rows: rows, STAGES: STAGES };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.cook;
