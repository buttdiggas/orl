/* ROCK CANDY: GAMS bridge (design/06_tech.md §1.5). Builds the week's data prelude from a PlayerView,
   injects it on the player's `$include week` line (line numbers unchanged), runs the forked interpreter
   under limits, validates the solve, reads the output variable over the GAME's labels and turns it into
   a Plan fragment, repaired against the true data (edited data in the script only produces warnings).
   API: RC.gams.bridge.run('cook', view, userSrc, opts?) → {ok, out, errors, fragment, warnings, solve, prelude}
   opts: {timeLimitMs (2000), nodeLimit (1000), state, pid (if given and RC.sim.plan.repair exists, it is applied)} */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.gams = RC.gams || {};
RC.gams.bridge = (function () {
  function GAMS() {
    if (RC.gams.interpreter) return RC.gams.interpreter;
    if (typeof require !== 'undefined') return require('./interpreter.js');
    throw new Error('GAMS interpreter not loaded');
  }
  function TPL() {
    if (RC.gams.templates) return RC.gams.templates;
    if (typeof require !== 'undefined') return require('./templates.js');
    throw new Error('GAMS templates not loaded');
  }
  var MAX_BYTES = 20000, MAX_LINES = 400, INCLUDE_RE = /^\$include\s+week\b.*$/i;

  function num2(v) { v = +v; if (!isFinite(v)) v = 0; var r = Math.round(v * 100) / 100; return String(r === 0 ? 0 : r); }
  function pick() { for (var i = 0; i < arguments.length; i++) if (arguments[i] !== undefined && arguments[i] !== null && !(typeof arguments[i] === 'number' && !isFinite(arguments[i]))) return arguments[i]; return undefined; }
  function get(o, path) { for (var i = 0; i < path.length; i++) { if (o === undefined || o === null) return undefined; o = o[path[i]]; } return o; }

  // ---------- cook data from a PlayerView (all in kg / h / $) ----------
  // The data come from RC.models.mix.cookData(view, plan): the SAME block the Professor's LP is built from (draft prices,
  // the shared demand-cap rule, purchase caps), so a correct GAMS model and the Professor agree. Without the models:
  // view.cookData (sim/state, same rule at last week's prices); otherwise best effort from view + catalogue + rules.
  function cookData(view, opts) {
    view = view || {}; opts = opts || {};
    if (RC.models && RC.models.mix && RC.models.mix.cookData && (view.me || view.players)) {
      var md = safe(function () { return RC.models.mix.cookData(view, opts.plan || null, opts.pid ? { pid: opts.pid } : undefined); });
      if (md) { var o = {}; Object.keys(md).forEach(function (k) { if (k !== 'int') o[k] = md[k]; }); return normCook(o); }
    }
    if (view.cookData) return normCook(view.cookData);
    var cat = view.catalogue || (RC.content && RC.content.catalogue) || {};
    var rules = view.rules || (RC.sim && RC.sim.rules && RC.sim.rules.get ? safe(function () { return RC.sim.rules.get(1); }) : null) || {};
    var prods = {}; (cat.products || []).forEach(function (pr) { prods[pr.id] = pr; });
    var ings = {}; (cat.ingredients || []).forEach(function (ig) { ings[ig.id] = ig; });
    var me = view.me || view.player || view;
    var kit = (me.kitchens || [])[0] || { id: 'K1', kind: 'FREEZER', node: 'N5' };
    var kr = get(rules, ['kitchens', kit.kind]) || get(rules, ['kitchen', kit.kind]) || {};
    var inv = get(me, ['inv', kit.node]) || {};
    var week = view.week || 0;
    var busy = (me.tanks || []).filter(function (t) { return t && (t.ready === undefined || t.ready > week); }).length;
    var fc = view.forecast || {};
    var d = { a: {}, yield: {}, byp: {}, stove: {}, labour: {}, tank: {}, opc: {}, price: {}, dem: {}, cost: {}, stock: {} };
    var energy = pick(get(rules, ['stoveCost']), get(rules, ['energyPerStoveH']), 600) / 100, wage = pick(get(rules, ['wage']), get(rules, ['wagePerLabourH']), 2500) / 100;
    ['HC', 'BR'].forEach(function (p) {
      var pr = prods[p] || {}, rec = pr.recipe || (p === 'HC' ? { SUG: 1000, CS: 400, FC: 6 } : { SUG: 2000, FC: 2 }); // 03 §1.1 fallback
      ['SUG', 'CS', 'FC', 'SYR'].forEach(function (r) { d.a[r + '.' + p] = (rec[r] || 0) / 100; });
      d.yield[p] = pick(pr.yield, p === 'HC' ? 1250 : 1200) / 100;
      d.byp[p] = pick(pr.byproduct && pr.byproduct.SYR, p === 'BR' ? 600 : 0) / 100;
      d.stove[p] = pick(pr.stoveH, p === 'HC' ? 1.5 : 2);
      d.labour[p] = pick(pr.labourH, p === 'HC' ? 2 : 1);
      d.tank[p] = (pr.tankDays || (p === 'BR' && !prods[p] ? 7 : 0)) > 0 ? 1 : 0;
      d.opc[p] = d.stove[p] * energy + d.labour[p] * wage;
      d.price[p] = pick(get(fc, ['price', p]), pr.P0, 0) / 100;
      d.dem[p] = pick(get(fc, ['dem', p]), get(fc, ['demand', p]), 0) / 100;
    });
    ['SUG', 'CS', 'FC', 'SYR'].forEach(function (r) {
      var ig = ings[r] || {}, srcs = ig.sources || [], smug = null;
      srcs.forEach(function (s) { if (s && (s.id === 'smugA' || s.src === 'smugA')) smug = s; });
      d.cost[r] = r === 'SYR' ? 0 : pick(r === 'SUG' && smug ? smug.price : undefined, get(rules, ['smugA', 'price']), ig.price, 0) / 100;
      d.stock[r] = (inv[r] || 0) / 100;
    });
    var kcap = { stove: pick(kr.stoveH, 30), labour: pick(kr.labourH, 40), tanks: pick(kr.tanks, 2) };
    d.cap = { SUG: 800, CS: 60, FC: 10000, SYR: 0 };   // 03 §1.2 fallback (Smuggler A, grocery CS)
    d.capStove = kcap.stove; d.capLabour = kcap.labour; d.tanks = Math.max(0, kcap.tanks - busy);
    d.ration = pick(get(rules, ['ration', 'kg']), get(rules, ['rationKg']), 40);
    d.rationPrice = pick(get(rules, ['ration', 'price']), get(rules, ['rationPrice']), 300) / 100;
    return normCook(d);
  }
  function safe(f) { try { return f(); } catch (e) { return null; } }
  function normCook(d) {
    var o = {}; Object.keys(d).forEach(function (k) { if (k !== 'int') o[k] = d[k]; });
    TPL().cookSymbols.params.forEach(function (ps) { o[ps.name] = o[ps.name] || {}; });
    TPL().cookSymbols.scalars.forEach(function (ss) { o[ss.name] = +o[ss.name] || 0; });
    return o;
  }

  // ---------- prelude (one physical line) ----------
  function prelude(desk, data) {
    if (desk !== 'cook') throw new Error('desk not supported in M0: ' + desk);
    var S = TPL().cookSymbols, parts = [];
    S.sets.forEach(function (s) { parts.push('Set ' + s.name + ' /' + s.labels.join(',') + '/'); });
    var labels = {}; S.sets.forEach(function (s) { labels[s.name] = s.labels; });
    S.params.forEach(function (ps) {
      var tuples = [];
      (function rec(k, acc) {
        if (k === ps.dom.length) { var key = acc.join('.'); tuples.push(key + ' ' + num2(data[ps.name][key] || 0)); return; }
        labels[ps.dom[k]].forEach(function (l) { rec(k + 1, acc.concat([l])); });
      })(0, []);
      parts.push('Parameter ' + ps.name + '(' + ps.dom.join(',') + ') /' + tuples.join(', ') + '/');
    });
    S.scalars.forEach(function (ss) { parts.push('Scalar ' + ss.name + ' /' + num2(data[ss.name]) + '/'); });
    return parts.join('; ') + ';';
  }

  function inject(src, line) {
    var lines = String(src).replace(/\r/g, '').split('\n'), at = -1;
    for (var i = 0; i < lines.length; i++) if (INCLUDE_RE.test(lines[i].trim())) { at = i; break; }
    if (at >= 0) { lines[at] = line; return { src: lines.join('\n'), offset: 0, line: at + 1 }; }
    return { src: line + '\n' + lines.join('\n'), offset: 1, line: 1 };
  }

  function fail(res, errors, warnings, extra) {
    var r = { ok: false, out: res ? res.out : [], errors: errors, fragment: null, warnings: warnings || [], solve: res ? res.solve : null };
    if (extra) Object.keys(extra).forEach(function (k) { r[k] = extra[k]; });
    return r;
  }
  function E(code, msg, line) { return { code: code, line: line || 0, col: 1, msg: msg, sym: '' }; }

  // ---------- main ----------
  function run(deskId, view, userSrc, opts) {
    opts = opts || {};
    var warnings = [];
    if (deskId !== 'cook') return fail(null, [E(0, 'Desk "' + deskId + '" has no script support yet (M0: cook only).')]);
    var src = userSrc === undefined || userSrc === null ? '' : String(userSrc);
    if (src.length > MAX_BYTES || src.split('\n').length > MAX_LINES) return fail(null, [E(0, 'Script too long (max 20 KB and 400 lines).')]);
    var data = cookData(view, opts), pre = prelude('cook', data), inj = inject(src, pre);
    var res = GAMS().run(inj.src, { nodeLimit: opts.nodeLimit || 1000, timeLimitMs: opts.timeLimitMs || 2000 });
    var base = { prelude: pre, includeLine: inj.offset ? 0 : inj.line };
    // map error lines back when the prelude was prepended (offset 1). Line 0 = inside the injected data.
    var errs = (res.errors || []).map(function (e) {
      var c = {}; for (var k in e) c[k] = e[k];
      if (inj.offset) c.line = Math.max(0, e.line - inj.offset);
      if (c.line === (inj.offset ? 0 : inj.line)) c.where = 'week data';
      return c;
    });
    if (!res.ok) return fail(res, errs, warnings, base);
    if (!res.solve) return fail(res, [E(256, 'No Solve statement: the game needs "Solve <model> using mip maximizing <obj>;" to read batches.L.')], warnings, base);
    var st = res.solve.status;
    if (st === 'limit' && res.solve.obj !== null) warnings.push('Solver stopped at its node limit: best plan found, not proven optimal.');
    else if (st !== 'optimal') return fail(res, [E(0, 'Model ' + (st === 'infeasible' ? 'infeasible' : st === 'unbounded' ? 'unbounded' : 'not solved (' + st + ')') + ': no plan to read. Check your constraints.')], warnings, base);
    var S = TPL().cookSymbols, sym = res.syms[S.output.name];
    if (!sym || sym.kind !== 'var') return fail(res, [E(66, 'Required output variable "batches(p)" is not declared: the game reads batches.L.')], warnings, base);
    if ((sym.dims || 0) !== 1) return fail(res, [E(148, 'Output variable "batches" must be indexed over p: batches(p).')], warnings, base);
    // tampered data check (player reassigned an injected symbol) → warn only
    S.params.forEach(function (ps) {
      var s = res.syms[ps.name.toLowerCase()]; if (!s || s.kind !== 'param') return;
      var changed = Object.keys(data[ps.name]).some(function (k) { var v = s.data[k.toLowerCase().split('.').join('\u0001')] || 0; return Math.abs(v - (+num2(data[ps.name][k]))) > 1e-6; });
      if (changed) warnings.push('Your script changed the week data "' + ps.name + '": the plan is checked against the real numbers.');
    });
    S.scalars.forEach(function (ss) {
      var s = res.syms[ss.name.toLowerCase()]; if (!s || s.kind !== 'param') return;
      if (Math.abs((s.data[''] || 0) - (+num2(data[ss.name]))) > 1e-6) warnings.push('Your script changed the week data "' + ss.name + '": the plan is checked against the real numbers.');
    });
    var G = GAMS(), fragment = { cook: [] };
    function lv(name, labs) { var v = G.level(res, name, labs); v = +v; if (!isFinite(v) || v < 1e-6) return 0; return v; }
    S.sets[0].labels.forEach(function (p) {
      var raw = lv('batches', [p]), b = Math.floor(raw + 1e-6);
      if (raw - b > 1e-6) warnings.push('batches.L(' + p + ') = ' + (Math.round(raw * 1000) / 1000) + ' is not whole: rounded down to ' + b + '.');
      if (b > 0) fragment.cook.push({ k: 'K1', p: p, batches: b });
    });
    var hasBuy = res.syms.buy && res.syms.buy.kind === 'var', hasLegal = res.syms.legal && res.syms.legal.kind === 'var';
    if (hasBuy || hasLegal) {
      fragment.buy = [];
      if (hasLegal) { var lq = Math.floor(Math.min(lv('legal', []), data.ration) * 100 + 1e-6); if (lq > 0) fragment.buy.push({ item: 'SUG', src: 'legal', q: lq }); }
      if (hasBuy) ['SUG', 'CS', 'FC'].forEach(function (r) {
        var q = Math.floor(lv('buy', [r]) * 100 + 1e-6); if (q > 0) fragment.buy.push({ item: r, src: r === 'SUG' ? 'smugA' : 'grocery', q: q });
      });
    }
    repairCook(fragment, data, warnings);
    if (opts.state && opts.pid && RC.sim && RC.sim.plan && RC.sim.plan.repair) {
      var full = RC.sim.plan.empty ? RC.sim.plan.empty(opts.state, opts.pid) : { v: 1, buy: [], cook: [], ship: [], price: {}, notes: '' };
      full.cook = fragment.cook; if (fragment.buy) full.buy = fragment.buy; full.src = 'gams';
      var rp = RC.sim.plan.repair(opts.state, opts.pid, full);
      fragment.cook = rp.plan.cook; if (fragment.buy) fragment.buy = rp.plan.buy;
      warnings = warnings.concat(rp.warnings || []);
    }
    return { ok: true, out: res.out, errors: [], fragment: fragment, warnings: warnings, solve: res.solve, prelude: pre, includeLine: base.includeLine };
  }

  // clamp batches to the TRUE capacities (stove, labour, tanks) and raw materials incl. what is bought
  function repairCook(fr, d, warnings) {
    function used(key) { var t = 0; fr.cook.forEach(function (c) { t += (d[key][c.p] || 0) * c.batches; }); return t; }
    function cut(label, key, cap) {
      var guard = 0;
      while (used(key) > cap + 1e-9 && guard++ < 1000) {
        // remove one batch from the product using most of this resource (ties: table order, last first)
        var best = null; fr.cook.forEach(function (c) { if (c.batches > 0 && (d[key][c.p] || 0) > 0 && (!best || d[key][c.p] >= d[key][best.p])) best = c; });
        if (!best) break; best.batches--; warnings.push('Script plan needs more ' + label + ' than you have: cut one ' + best.p + ' batch.');
      }
    }
    cut('stove hours', 'stove', d.capStove); cut('labour hours', 'labour', d.capLabour); cut('crystallisation tanks', 'tank', d.tanks);
    // raw materials: available = stock + bought (+ ration for SUG; SYR made counts for CS)
    var bought = { SUG: 0, CS: 0, FC: 0 }; (fr.buy || []).forEach(function (b) { bought[b.item] = (bought[b.item] || 0) + b.q / 100; });
    var guard = 0;
    for (;;) {
      var short = null;
      ['SUG', 'CS', 'FC'].forEach(function (r) {
        var need = 0, have = (d.stock[r] || 0) + (bought[r] || 0) + (!fr.buy && r === 'SUG' ? d.ration : 0);
        fr.cook.forEach(function (c) { need += (d.a[r + '.' + c.p] || 0) * c.batches; });
        if (r === 'CS') { have += d.stock.SYR || 0; fr.cook.forEach(function (c) { have += (d.byp[c.p] || 0) * c.batches; }); }
        if (!fr.buy) return; // no shopping list in the script: buying is left to the buy desk / auto-buy
        if (need > have + 1e-6 && !short) short = r;
      });
      if (!short || guard++ > 1000) break;
      var best = null; fr.cook.forEach(function (c) { if (c.batches > 0 && (d.a[short + '.' + c.p] || 0) > 0) best = c; });
      if (!best) break; best.batches--; warnings.push('Script buys too little ' + short + ' for its batches: cut one ' + best.p + ' batch.');
    }
    fr.cook = fr.cook.filter(function (c) { return c.batches > 0; });
  }

  return { run: run, cookData: cookData, prelude: prelude, inject: inject };
})();
if (typeof module !== 'undefined') module.exports = RC.gams.bridge;
