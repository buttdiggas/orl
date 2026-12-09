/* ROCK CANDY — ui/playback.js: week resolution playback (02_art_ui §3.10). RC.ui.playback.mount(root, vm, cmd) → {update(vm), unmount()}
 *   vm = { screen:'playback', week, steps:[{id,title,lines,node?,flows?}], step, map:MapVM, post, seats:[{pid,name,origin}] }
 *   Data: vm.post (= controller S.post {week, reports:{pid:Report}, events, stateBefore}) when present; otherwise it reads
 *   RC.app.controller.current().session().post (same object). Without either it falls back to vm.steps as plain cards.
 *   Intents: cmd('playback-done') when the player opens the report (the step index is kept locally, not in the controller).
 * Steps: purchases → kitchen → road (mini county map, vans drive their runs: the one purposeful animation, skippable)
 *   → markets (per territory: kg bought, your share vs the rival vs the street dealer, $/kg) → heat → the books → 'Open the report'.
 * Every number states its unit; every panel has a one-line "How to read this". Keys: ← → step, Esc skips the animation.
 * Under prefers-reduced-motion the vans are drawn at their destination (no movement). Scoped <style id="rc-pb-style">. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.playback = (function () {
  'use strict';
  var YOU = '#0072B2', RIV = '#E69F00', NPC = '#7a6f5c';
  var CSS = '' +
    '.rc-pb{max-width:1180px;margin:0 auto;padding:10px 12px 30px;font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:#1a1612}' +
    '.rc-pb .top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-bottom:10px}' +
    '.rc-pb .wk{font:800 clamp(24px,3.2vw,34px)/1 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin:0;flex:1 1 auto}' +
    '.rc-pb .wk small{display:block;font:600 13px Barlow,sans-serif;letter-spacing:0;text-transform:none;color:#3b342a;margin-top:4px}' +
    '.rc-pb ol.pips{list-style:none;display:flex;gap:4px;margin:0;padding:0;flex-wrap:wrap}' +
    '.rc-pb .pip{font:600 13px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.03em;border:2px solid #1a1612;background:#f3e9d2;color:#1a1612;padding:4px 8px;cursor:pointer;min-height:32px}' +
    '.rc-pb .pip.seen{background:#e8c170}.rc-pb .pip[aria-current="step"]{background:#1a1612;color:#f2b705}' +
    '.rc-pb .pip:focus-visible,.rc-pb button:focus-visible{outline:3px solid #1f6f6b;outline-offset:2px}' +
    '.rc-pb .panel{background:#f3e9d2;border:3px solid #1a1612;box-shadow:6px 6px 0 #1a1612;padding:14px 18px 16px;min-height:300px}' +
    '.rc-pb h2{font:800 26px/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.03em;text-transform:uppercase;margin:0 0 2px;outline:none}' +
    '.rc-pb .how{font-size:13.5px;color:#4a4235;font-style:italic;margin:0 0 12px}' +
    '.rc-pb .lede{font-size:16px;margin:0 0 12px;max-width:80ch}' +
    '.rc-pb table{border-collapse:collapse;width:100%;font-size:14.5px}' +
    '.rc-pb th,.rc-pb td{border-bottom:1px solid rgba(26,22,18,.18);padding:6px 8px;text-align:left;vertical-align:middle}' +
    '.rc-pb thead th{font:600 12.5px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4a4235;border-bottom:2px solid #1a1612}' +
    '.rc-pb td.n,.rc-pb th.n{text-align:right;font-family:"IBM Plex Mono",Consolas,monospace;font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '.rc-pb tfoot td{border-top:2px solid #1a1612;border-bottom:0;font-weight:600}' +
    '.rc-pb .tl{display:inline-flex;align-items:center;gap:8px}.rc-pb .tl svg{width:36px;height:36px;flex:none}' +
    '.rc-pb .row2{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:18px;align-items:start}' +
    '.rc-pb .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:14px}' +
    '.rc-pb .card{border:2px solid #1a1612;background:#fffaf0;padding:10px 12px}' +
    '.rc-pb .card h3{font:800 19px/1.1 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.03em;text-transform:uppercase;margin:0 0 6px;display:flex;align-items:center;gap:8px}' +
    '.rc-pb .card h3 svg{width:30px;height:30px}' +
    '.rc-pb .big{font:600 26px/1.1 "IBM Plex Mono",Consolas,monospace;font-variant-numeric:tabular-nums}' +
    '.rc-pb .unit{font:400 13px Barlow,sans-serif;color:#4a4235}' +
    '.rc-pb .meter{margin:8px 0}.rc-pb .meter .lab{display:flex;justify-content:space-between;gap:8px;font-size:13.5px}' +
    '.rc-pb .meter .bar{height:14px;border:2px solid #1a1612;background:#fff;margin-top:3px;position:relative}.rc-pb .meter .fill{position:absolute;inset:0 auto 0 0;background:#1f6f6b}' +
    '.rc-pb .meter.full .fill{background:#c8402a}' +
    '.rc-pb .map{position:relative;border:3px solid #1a1612;background:#e8c170;overflow:hidden}' +
    '.rc-pb .map>svg{display:block;width:100%;height:auto}.rc-pb .map>svg.ov{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}' +
    '.rc-pb .anim{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:8px 0 0;font-size:14px}' +
    '.rc-pb .odo{font:600 18px "IBM Plex Mono",Consolas,monospace;background:#1a1612;color:#f2b705;padding:2px 8px;font-variant-numeric:tabular-nums}' +
    '.rc-pb .mk{display:grid;gap:6px;margin-top:6px}' +
    '.rc-pb .prod{border-top:1px dashed rgba(26,22,18,.35);padding-top:8px;margin-top:8px}.rc-pb .prod:first-of-type{border-top:0;margin-top:0;padding-top:0}' +
    '.rc-pb .prodh{display:flex;align-items:center;gap:6px;font-weight:600;font-size:15px}.rc-pb .prodh svg{width:24px;height:24px}' +
    '.rc-pb .qline{font-size:13.5px;margin:2px 0 4px}' +
    '.rc-pb .sbar{display:flex;height:24px;border:2px solid #1a1612;background:#fff;overflow:hidden}' +
    '.rc-pb .sbar span{display:flex;align-items:center;justify-content:center;font:600 12px "IBM Plex Mono",monospace;color:#fff;white-space:nowrap;overflow:hidden;min-width:0}' +
    '.rc-pb .sbar .s-p0{background:' + YOU + '}.rc-pb .sbar .s-p1{background:' + RIV + ';color:#1a1612}.rc-pb .sbar .s-npc{background:repeating-linear-gradient(45deg,#b9ad94 0 5px,#d8ccb0 5px 10px);color:#1a1612}' +
    '.rc-pb .sw{display:inline-block;width:12px;height:12px;border:2px solid #1a1612;margin-right:5px;vertical-align:-1px}' +
    '.rc-pb .sw.p0{background:' + YOU + ';border-radius:50%}.rc-pb .sw.p1{background:' + RIV + '}.rc-pb .sw.npc{background:#c9bc9f;transform:rotate(45deg) scale(.85)}' +
    '.rc-pb tr.me td,.rc-pb tr.me th{font-weight:600}' +
    '.rc-pb .mt{font-size:13px}.rc-pb .mt td,.rc-pb .mt th{padding:3px 5px}.rc-pb .mt th[scope=row]{white-space:nowrap}' +
    '.rc-pb .heat{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}' +
    '.rc-pb .ramp{position:relative;height:26px;border:2px solid #1a1612;background:linear-gradient(90deg,#f6e7b0 0 20%,#f2b705 20% 40%,#e07b1f 40% 60%,#c8402a 60% 80%,#7a1d12 80%)}' +
    '.rc-pb .ramp i{position:absolute;top:-6px;bottom:-6px;width:4px;background:#1a1612}.rc-pb .ramp i.b{background:#fff;border:1px solid #1a1612}' +
    '.rc-pb .bands{display:grid;grid-template-columns:repeat(5,1fr);font:600 11px "Barlow Condensed",sans-serif;letter-spacing:.05em;margin-top:3px;text-align:center}' +
    '.rc-pb .neg{color:#a8321f}.rc-pb .pos{color:#3d5a2a}' +
    '.rc-pb .say{margin:12px 0 0;padding:8px 12px;border-left:4px solid #1f6f6b;background:#fffaf0;font-size:15px}.rc-pb .say b{font:800 15px "Big Shoulders Display",Oswald,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin-right:6px}' +
    '.rc-pb .nav{display:flex;gap:10px;justify-content:space-between;align-items:center;margin-top:14px;flex-wrap:wrap}' +
    '.rc-pb button.b{font:800 18px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;border:3px solid #1a1612;background:#f2b705;color:#1a1612;padding:9px 18px;box-shadow:4px 4px 0 #1a1612;cursor:pointer;min-height:46px}' +
    '.rc-pb button.b.ghost{background:#f3e9d2}.rc-pb button.b.sm{font-size:14px;padding:4px 10px;min-height:34px;box-shadow:2px 2px 0 #1a1612}' +
    '.rc-pb button.b[disabled]{opacity:.4;cursor:not-allowed;box-shadow:none}.rc-pb button.b:active{transform:translate(3px,3px);box-shadow:none}' +
    '.rc-pb .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}' +
    '.rc-pb .empty{font-size:15px;color:#4a4235}' +
    '.rc-pb .gag{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:12px 16px;align-items:center;margin-top:14px;border-top:2px dashed #b9ad94;padding-top:12px}.rc-pb .gag svg{display:block;width:100%;height:auto;border:3px solid #1a1612}' +
    '.rc-pb .brand{display:flex;gap:12px;align-items:center;margin:0 0 12px}.rc-pb .brand b{flex:none;font:800 22px/1 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;color:#a8321f;border:4px solid #a8321f;padding:6px 10px;transform:rotate(-4deg);background:#f3e9d2}' +
    '@media (max-width:900px){.rc-pb .row2,.rc-pb .heat,.rc-pb .gag{grid-template-columns:minmax(0,1fr)}}' +
    '@media (max-width:560px){.rc-pb{padding:8px 6px 24px}.rc-pb .panel{padding:10px 10px 12px}.rc-pb h2{font-size:22px}.rc-pb table{font-size:13px}' +
    '.rc-pb th,.rc-pb td{padding:5px 4px}.rc-pb .pip{padding:3px 6px;font-size:12px}.rc-pb .nav button.b{flex:1}.rc-pb .tl svg{width:28px;height:28px}.rc-pb .hide-s{display:none}}';

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('rc-pb-style')) return;
    var s = document.createElement('style'); s.id = 'rc-pb-style'; s.textContent = CSS; document.head.appendChild(s);
  }
  // ---------- formatting ----------
  function U() { return (RC.ui && RC.ui.util) || {}; }
  function esc(s) { return U().esc ? U().esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function grp(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function usd(c) { c = Math.round(+c || 0); var a = Math.abs(c); return (c < 0 ? '−' : '') + '$' + grp(Math.floor(a / 100)) + '.' + ('0' + a % 100).slice(-2); }
  function usd0(c) { c = Math.round(+c || 0); return (c < 0 ? '−' : '') + '$' + grp(Math.round(Math.abs(c) / 100)); }
  function perKg(c) { return usd(c) + '/kg'; }
  function kgs(dag) { return (Math.round((+dag || 0) / 10) / 10).toFixed(1); }   // same rounding as RC.ui.util.kgNum (post-mortem)
  function kg(dag) { return kgs(dag) + ' kg'; }
  function pct(x) { return (Math.round((+x || 0) * 1000) / 10).toFixed(1) + ' %'; }
  function heatPts(t) { return ((+t || 0) / 10).toFixed(1); }
  function band(t) { var p = (+t || 0) / 10; return p < 20 ? 'QUIET' : p < 40 ? 'CHATTER' : p < 60 ? 'SWEEP' : p < 80 ? 'MANHUNT' : 'RAID'; }

  // ---------- content lookups (all names from content, never hardcoded) ----------
  function rules() { try { return RC.sim.rules.get(1) || {}; } catch (e) { return {}; } }
  function cat() { return (RC.content && RC.content.catalogue) || { products: [], ingredients: [] }; }
  function county() { return (RC.content && RC.content.county) || { nodes: [], arcs: [] }; }
  function nodeOf(id) { var a = county().nodes || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function nodeName(id) { var n = nodeOf(id); return (n && n.name) || id; }
  function prod(id) { var a = cat().products || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, name: id }; }
  function ing(id) { var a = cat().ingredients || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, name: id, sources: [] }; }
  var ING_FB = { SUG: 'Sugar', CS: 'Corn syrup', FC: 'Flavour & colour kit', SYR: 'Mother syrup' };
  var SRC_FB = { legal: 'Legal ration', smugA: 'Smuggler', grocery: 'Grocery' };
  function ingName(id) { var i = ing(id); return (i && i.name && i.name !== id) ? i.name : (ING_FB[id] || id); }
  function srcName(item, src) { var ss = ing(item).sources || []; for (var i = 0; i < ss.length; i++) if ((ss[i].src || ss[i].id) === src && ss[i].name) return ss[i].name; return SRC_FB[src] || src; }
  function srcPrice(item, src) {
    var b = rules().buy && rules().buy[item] && rules().buy[item][src]; if (b && b.price !== undefined) return b.price;
    var ss = ing(item).sources || []; for (var i = 0; i < ss.length; i++) if ((ss[i].src || ss[i].id) === src && ss[i].price !== undefined) return ss[i].price;
    return ing(item).price || 0;
  }
  function art() { return (RC.ui && RC.ui.art) || null; }
  function memes() { return (RC.content && RC.content.memes) || null; }
  function vfx() { return (RC.ui && RC.ui.vfx) || null; }
  function tile(id, sz) { var A = art(); try { return A && A.tile ? A.tile(id, sz || 36) : ''; } catch (e) { return ''; } }
  function candy(id, sz) { var A = art(); try { return A && A.candy ? A.candy(id, sz || 28) : ''; } catch (e) { return ''; } }
  function ctl() { var c = RC.app && RC.app.controller; return c && c.current ? c.current() : null; }
  function session() { var c = ctl(); try { return c && c.session ? c.session() : null; } catch (e) { return null; } }
  function postOf(vm) { if (vm && vm.post && vm.post.reports) return vm.post; var S = session(); return (S && S.post) || null; }
  var vmSeats = null;   // set from vm.seats on mount/update (the controller passes them; session() is only a fallback)
  function seats() { if (vmSeats && vmSeats.length) return vmSeats; var S = session(); return (S && S.season && S.season.log && S.season.log.setup && S.season.log.setup.seats) || []; }
  function seatName(pid) {
    var s = seats(); for (var i = 0; i < s.length; i++) if (s[i].pid === pid) return s[i].name;
    if (pid === 'p0') return 'You';
    var P = (RC.content && RC.content.cast && RC.content.cast.people) || {}, r = P.tuco || P.buck; return r ? r.name : 'Rival';
  }
  function shortName(pid) { var n = seatName(pid); return n.split(' ')[0]; }
  function whoLabel(pid) { return pid === 'p0' ? 'You' : pid === 'npc' ? 'Street dealer' : shortName(pid); }
  function origin0() { var s = seats(); return (s[0] && s[0].origin) || 'chemist'; }

  // ---------- step builders: each returns {id, label, title, how, html, after?} ----------
  function stepBuy(me, post) {
    var plan = (me.decisions && me.decisions.plan) || {}, rows = (plan.buy || []).filter(function (b) { return b.q > 0; }), tot = 0;
    var body = rows.length ? '<table><thead><tr><th>Ingredient</th><th>Seller</th><th class="n">Bought</th><th class="n">Price</th><th class="n">Cost</th></tr></thead><tbody>' +
      rows.map(function (b) { var pr = srcPrice(b.item, b.src), c = Math.round(b.q * pr / 100); tot += c;
        return '<tr><td><span class="tl">' + tile(b.item, 36) + esc(ingName(b.item)) + '</span></td><td>' + esc(srcName(b.item, b.src)) + (b.src === 'smugA' ? ' <span class="hide-s unit">(black market)</span>' : '') + '</td>' +
          '<td class="n">' + kg(b.q) + '</td><td class="n">' + perKg(pr) + '</td><td class="n">' + usd(c) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td colspan="4">Total paid for ingredients</td><td class="n">' + usd(((me.costs || {}).detail || {}).purchases !== undefined ? me.costs.detail.purchases : tot) + '</td></tr></tfoot></table>'
      : '<p class="empty">You bought no ingredients this week; the kitchen cooked from stock.</p>';
    var smug = rows.filter(function (b) { return b.src === 'smugA'; }).reduce(function (a, b) { return a + b.q; }, 0);
    var M = memes(), gag = '';
    if (M && M.pizza && post.week === M.pizza.week && art() && art().gag) {   // parody beat: goods delivered to the wrong node
      try { gag = '<div class="gag">' + art().gag('pizza', { animate: !!(vfx() && vfx().on()) }) + '<div><p class="say"><b>Noa</b>' + esc(M.pizza.noa) + '</p><p class="say"><b>Ben</b>' + esc(M.pizza.ben) + '</p></div></div>'; } catch (e) { gag = ''; }
    }
    return { id: 'buy', label: 'Buy', title: 'Purchases', how: 'How to read this: one row per order you placed; cost ($) = kg bought × price ($ per kg).',
      html: '<p class="lede">Monday morning: the orders from your cook plan arrive at the Freezer.' + (smug ? ' The ' + kg(smug) + ' of black-market sugar adds a little heat (see the Heat step).' : '') + '</p>' + body + gag };
  }
  function stepCook(me, post) {
    var plan = (me.decisions && me.decisions.plan) || {}, R = rules(), K = (R.kitchens && R.kitchens.FREEZER) || { stoveH: 30, labourH: 40, tanks: 2, name: 'The Freezer' };
    var produced = me.produced || {}, stove = 0, lab = 0, brB = 0, wk = post.week;
    var by = {}; (plan.cook || []).forEach(function (c) { by[c.p] = (by[c.p] || 0) + c.batches; });
    var ids = Object.keys(by).filter(function (p) { return by[p] > 0; }).sort(function (a, b) { return a === 'HC' ? -1 : b === 'HC' ? 1 : a < b ? -1 : 1; });
    var rows = ids.map(function (p) {
      var P = prod(p), n = by[p]; stove += n * (P.stoveH || 0); lab += n * (P.labourH || 0); if (P.tankDays) brB += n;
      return '<tr><td><span class="tl">' + candy(p, 32) + esc(P.name || p) + '</span></td><td class="n">' + n + '</td><td class="n">' + kg(produced[p] || n * (P.yield || 0)) + '</td>' +
        '<td>' + (P.tankDays ? 'In the tanks for ' + P.tankDays + ' days, sellable week ' + (wk + 1) : 'Ready to ship this week') + '</td></tr>';
    }).join('');
    // Tanks cooked in week w-1 are emptied into kitchen stock when that week closes (sim/resolve), so they show up here as
    // last week's produced tank products; any tank still in stateBefore with ready <= this week is counted as well.
    var p0B = (post.stateBefore && post.stateBefore.players && post.stateBefore.players.p0) || {};
    var released = (p0B.tanks || []).filter(function (t) { return t.ready <= wk; }).reduce(function (a, t) { return a + (t.qty || 0); }, 0);
    var hist = (post.stateBefore && post.stateBefore.history) || [], prevRep = hist.length ? ((hist[hist.length - 1].reports || {}).p0 || {}) : {};
    Object.keys((prevRep.produced) || {}).forEach(function (p) { if (prod(p).tankDays) released += prevRep.produced[p] || 0; });
    function meter(lbl, used, cap, unit) { var f = cap ? Math.min(1, used / cap) : 0;
      return '<div class="meter' + (used >= cap && cap ? ' full' : '') + '"><div class="lab"><span>' + esc(lbl) + '</span><span class="n">' + used + ' of ' + cap + ' ' + unit + (used >= cap && cap ? ' · FULL' : '') + '</span></div>' +
        '<div class="bar" role="img" aria-label="' + esc(lbl + ': ' + used + ' of ' + cap + ' ' + unit) + '"><div class="fill" style="width:' + (f * 100).toFixed(1) + '%"></div></div></div>'; }
    var det = (me.costs && me.costs.detail) || {};
    var body = ids.length ? '<div class="row2"><div><table><thead><tr><th>Product</th><th class="n">Batches</th><th class="n">Made</th><th>When it can be sold</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        (produced.SYR ? '<p class="qline"><span class="tl">' + tile('SYR', 28) + '<span>By-product: <strong>' + kg(produced.SYR) + '</strong> mother syrup, which replaces corn syrup 1 : 1 next time.</span></span></p>' : '') +
        (released ? '<p class="qline">Released from last week\'s tanks: <strong>' + kg(released) + '</strong> blue rock candy, now ready to sell.</p>' : '') +
        '<p class="qline">Cooking cost (energy, packaging, wages): <strong>' + usd(det.production || 0) + '</strong>.</p></div>' +
      '<div><p class="how" style="margin-bottom:4px">Capacity used this week (the limits in your cook LP):</p>' +
        meter('Stove time', stove, K.stoveH, 'hours') + meter('Crew labour', lab, K.labourH, 'hours') + meter('Crystallisation tanks', brB, K.tanks, 'tanks') +
        '<p class="qline unit">A FULL bar is a binding constraint: one more unit of it would have let you cook more. Its value is the shadow price in the report.</p></div></div>'
      : '<p class="empty">The stove stayed cold: no batches were cooked this week.</p>' + (released ? '<p class="qline">Released from the tanks: ' + kg(released) + ' blue rock candy.</p>' : '');
    return { id: 'cook', label: 'Cook', title: 'The kitchen', how: 'How to read this: batches you cooked, kilograms (kg) they made, and how much of each kitchen limit they used.', html: body };
  }
  function lanesOf(me) {
    var plan = (me.decisions && me.decisions.plan) || {}, lanes = ((me.transport && me.transport.lanes) || []).map(function (l) { return JSON.parse(JSON.stringify(l)); });
    lanes.forEach(function (l) { l.parts = (plan.ship || []).filter(function (s) { return s.from === l.from && s.to === l.to && s.q > 0; }); });
    return lanes;
  }
  function polyOf(from, to) {
    var M = RC.ui.map, C = county(), byId = {}; (C.nodes || []).forEach(function (n) { byId[n.id] = n; });
    var pts = [], pa = null;
    try { pa = RC.sim.logistics.path(from, to); } catch (e) { pa = null; }
    var cur = from; if (byId[cur]) pts.push([M.X(byId[cur].x), M.Y(byId[cur].y)]);
    if (pa && pa.arcs && pa.arcs.length) pa.arcs.forEach(function (ai) { var a = C.arcs[ai]; cur = a.a === cur ? a.b : a.a; if (byId[cur]) pts.push([M.X(byId[cur].x), M.Y(byId[cur].y)]); });
    else if (byId[to]) pts.push([M.X(byId[to].x), M.Y(byId[to].y)]);
    return pts;
  }
  function stepShip(me, post, vm) {
    var lanes = lanesOf(me), cap = 0;
    try { cap = RC.sim.logistics.params().vanCapDag; } catch (e) { cap = 0; }
    var runs = 0, driven = 0, cost = 0;
    lanes.forEach(function (l) { runs += l.runs || 0; driven += 2 * (l.km || 0) * (l.runs || 0); cost += l.cost || 0; });
    var mapHtml = '', vb = null;
    if (RC.ui.map && RC.ui.map.svg && lanes.length) {
      var mv = JSON.parse(JSON.stringify(vm.map || {})); mv.crop = true; mv.sel = null; mv.badges = null; mv.title = 'Mesa Dulce County: this week\'s van runs';
      mv.flows = []; lanes.forEach(function (l) { l.parts.forEach(function (p) { mv.flows.push({ from: p.from, to: p.to, p: p.p, q: p.q }); }); });
      try { mapHtml = RC.ui.map.svg(mv, { id: 'rcpbmap', static: true }); var m = /viewBox="([^"]+)"/.exec(mapHtml); vb = m ? m[1] : null; } catch (e) { mapHtml = ''; }
    }
    var table = lanes.length ? '<table><thead><tr><th>Relation</th><th class="n">Load</th><th class="n">¢ per kg</th><th class="n">Van runs</th><th class="n">Freight</th></tr></thead><tbody>' +
      lanes.map(function (l) {
        var cpk = l.cpk !== undefined ? l.cpk : (l.q ? Math.round(l.cost * 100 / l.q) : 0);
        return '<tr><td>' + esc(nodeName(l.from)) + ' → ' + esc(nodeName(l.to)) + '<br><span class="unit">' + l.parts.map(function (p) { return esc(p.p) + ' ' + kg(p.q); }).join(', ') + '</span></td>' +
          '<td class="n">' + kg(l.q) + '</td><td class="n">' + cpk + '¢<br><span class="unit">' + l.km + ' km × 10¢</span></td><td class="n">' + (l.runs || 0) + '<br><span class="unit">' + grp(2 * (l.km || 0) * (l.runs || 0)) + ' km driven</span></td><td class="n">' + usd(l.cost) + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td colspan="3">Total</td><td class="n">' + runs + '</td><td class="n">' + usd(cost) + '</td></tr></tfoot></table>' +
      '<p class="qline unit">Freight = kg × cost per kg, and cost per kg = 10¢ × road km: the same number as in your tableau cell. One van run carries up to ' + (cap ? kg(cap) : 'one van load') + '; the runs only matter for heat on the roads.</p>'
      : '<p class="empty">No van left the wash this week: nothing was shipped, so nothing could be sold in town except stock already there.</p>';
    var html = lanes.length ? '<div class="row2"><div><div class="map" data-map>' + mapHtml + (vb ? '<svg class="ov" viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true" data-ov></svg>' : '') + '</div>' +
        '<div class="anim"><span>Van km driven: <span class="odo" data-odo aria-hidden="true">0 km</span></span><span class="sr" aria-live="polite" data-odo-sr>' + grp(driven) + ' km driven in total</span>' +
        '<button type="button" class="b sm ghost" data-a="replay">Replay</button><button type="button" class="b sm ghost" data-a="skipanim">Skip animation</button></div></div>' +
        '<div>' + table + '</div></div>' : table;
    return { id: 'ship', label: 'Ship', title: 'On the road', how: 'How to read this: each van run on the map is one round trip from the Freezer; the line width is the kg carried, the labels give product and kg.',
      html: html, anim: lanes.length && vb ? { lanes: lanes, driven: driven } : null };
  }
  function stepMarket(me, post) {
    var ev = (post.events || []).filter(function (e) { return e && e.type === 'market'; });
    var terr = []; ev.forEach(function (e) { if (terr.indexOf(e.node) < 0) terr.push(e.node); });
    var order = rules().territories || []; terr.sort(function (a, b) { var i = order.indexOf(a), j = order.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    var rev = 0; Object.keys(me.sold || {}).forEach(function (n) { Object.keys(me.sold[n]).forEach(function (p) { rev += me.sold[n][p].revenue || 0; }); });
    var cards = terr.map(function (n) {
      var inner = ev.filter(function (e) { return e.node === n; }).map(function (e) {
        var rows = (e.rows || []).slice().sort(function (a, b) { var o = { p0: 0, p1: 1, npc: 9 }; return (o[a.pid] !== undefined ? o[a.pid] : 5) - (o[b.pid] !== undefined ? o[b.pid] : 5); });
        var tot = rows.reduce(function (a, r) { return a + (r.sold || 0); }, 0);
        var bar = tot ? '<div class="sbar" role="img" aria-label="' + esc('Kilograms sold in ' + nodeName(n) + ', ' + (prod(e.p).name || e.p) + ': ' + rows.map(function (r) { return whoLabel(r.pid) + ' ' + pct(r.sold / tot); }).join(', ')) + '">' +
          rows.map(function (r) { var w = r.sold / tot; return w > 0 ? '<span class="s-' + (r.pid === 'p0' || r.pid === 'p1' ? r.pid : 'npc') + '" style="width:' + (w * 100).toFixed(2) + '%">' + (w >= 0.16 ? Math.round(w * 100) + '%' : '') + '</span>' : ''; }).join('') + '</div>' : '';
        var tb = '<table class="mt"><thead><tr><th>Seller</th><th class="n">Price</th><th class="n">Sold</th><th class="n">Share</th></tr></thead><tbody>' +
          rows.map(function (r) { var k = r.pid === 'p0' || r.pid === 'p1' ? r.pid : 'npc';
            return '<tr' + (r.pid === 'p0' ? ' class="me"' : '') + '><th scope="row"><span class="sw ' + k + '" aria-hidden="true"></span>' + esc(whoLabel(r.pid)) + '</th><td class="n">' + perKg(r.price) + '</td><td class="n">' + kg(r.sold) + '</td><td class="n">' + (tot ? pct(r.sold / tot) : '—') + '</td></tr>'; }).join('') +
          '</tbody></table>';
        var mine = rows.filter(function (r) { return r.pid === 'p0'; })[0];
        return '<div class="prod"><div class="prodh">' + candy(e.p, 24) + esc(prod(e.p).name || e.p) + '</div>' +
          '<p class="qline">Buyers wanted <strong>' + kg(e.Q !== undefined ? e.Q : tot) + '</strong> at these prices' + (e.potential ? ' (' + kg(e.potential) + ' at the usual price)' : '') + (e.Pbar ? ', average price ' + perKg(e.Pbar) : '') + '; buyers bought <strong>' + kg(tot) + '</strong> from all sellers together (= Market kg in the report)' + ((e.Q || 0) - tot >= 100 ? ', so ' + kg(e.Q - tot) + ' of demand went unmet' : '') + '.</p>' +
          bar + tb + (mine ? '' : '<p class="qline unit">You had none of this product on sale here.</p>') + '</div>';
      }).join('');
      var r0 = 0; Object.keys((me.sold || {})[n] || {}).forEach(function (p) { r0 += me.sold[n][p].revenue || 0; });
      return '<div class="card"><h3>' + esc(nodeName(n)) + '</h3><p class="qline">Your takings here: <strong>' + usd(r0) + '</strong></p><div class="mk">' + inner + '</div></div>';
    }).join('');
    return { id: 'market', label: 'Markets', title: 'Market day in ' + terr.length + ' towns', how: 'How to read this: per town and product, the bar splits the kilograms sold between you (blue ●), ' + esc(shortName('p1')) + ' (orange ■) and the street dealer (hatched ◆); share = your kg ÷ all kg sold.',
      html: brandStamp(ev) + (cards ? '<p class="lede">Your revenue this week: <strong>' + usd(rev) + '</strong> (kg sold × your price, summed over towns). Unsold kg stay in town for next week.</p><div class="cards">' + cards + '</div>' : '<p class="empty">No market data for this week.</p>') };
  }
  function brandStamp(ev) {   // parody beat: your share of the buyers in one town × candy crosses memes.brand.share
    var M = memes(), best = null; if (!M || !M.brand) return '';
    ev.forEach(function (e) { var rows = e.rows || [], tot = rows.reduce(function (a, r) { return a + (r.sold || 0); }, 0), mine = rows.filter(function (r) { return r.pid === 'p0'; })[0];
      if (tot > 0 && mine && mine.sold / tot >= M.brand.share && (!best || mine.sold / tot > best.f)) best = { f: mine.sold / tot, n: e.node, p: e.p }; });
    return best ? '<div class="brand" role="note"><b>' + esc(M.brand.stamp) + '</b><span>' + esc(M.brand.text(nodeName(best.n), (prod(best.p).name || best.p).toLowerCase(), pct(best.f))) + '</span></div>' : '';
  }
  function stepHeat(me, post) {
    var h = me.heat || {}, parts = h.parts || {}, b = h.before || 0, a = h.after || 0, d = a - b;
    var NAMES = { cook: 'Black-market sugar bought', ship: 'Van runs on watched roads', sell: 'Street sales', facility: 'The Freezer parked in one place' };
    var keys = ['cook', 'ship', 'sell', 'facility'].concat(Object.keys(parts).filter(function (k) { return ['cook', 'ship', 'sell', 'facility'].indexOf(k) < 0; }));
    var rows = keys.filter(function (k) { return parts[k]; }).map(function (k) { return '<tr><td>' + esc(NAMES[k] || k) + '</td><td class="n">+' + heatPts(parts[k]) + '</td></tr>'; }).join('');
    var sumParts = keys.reduce(function (s, k) { return s + (parts[k] || 0); }, 0), decay = a - b - sumParts;
    if (decay && Math.abs(decay) >= 1) rows += '<tr><td>Cooling off since last week</td><td class="n">' + (decay > 0 ? '+' : '−') + heatPts(Math.abs(decay)) + '</td></tr>';
    var html = '<div class="heat"><div>' +
      '<p class="big">' + heatPts(b) + ' → ' + heatPts(a) + ' <span class="unit">points of 100</span></p>' +
      '<p class="qline">Band: <strong>' + band(b) + '</strong> → <strong>' + band(a) + '</strong> (' + (d >= 0 ? '+' : '−') + heatPts(Math.abs(d)) + ' points this week)</p>' +
      '<div class="ramp" role="img" aria-label="' + esc('Heat moved from ' + heatPts(b) + ' to ' + heatPts(a) + ' of 100, band ' + band(a)) + '"><i class="b" style="left:calc(' + Math.min(100, b / 10) + '% - 2px)"></i><i style="left:calc(' + Math.min(100, a / 10) + '% - 2px)"></i></div>' +
      '<div class="bands" aria-hidden="true"><span>QUIET</span><span>CHATTER</span><span>SWEEP</span><span>MANHUNT</span><span>RAID</span></div>' +
      '<p class="qline unit">White tick = before, black tick = after. Raids are switched off in this test season; heat is shown so you can see what drives it.</p></div>' +
      '<div><table><thead><tr><th>Where this week\'s heat came from</th><th class="n">Points</th></tr></thead><tbody>' + (rows || '<tr><td colspan="2">Nothing added this week.</td></tr>') + '</tbody></table></div></div>';
    var jump = band(a) !== band(b) && a > b, M = memes(), wk = (post && post.week) || '';
    if (jump && M && M.heatJump) html = '<p class="say"><b>Agent Hank Schrader</b>' + esc(M.pick(M.heatJump, wk)) + '</p>' + html;
    return { id: 'heat', label: 'Heat', title: 'Heat', how: 'How to read this: heat is how much attention the sugar agents pay you, 0 to 100 points; each row is one cause added this week.', html: html,
      fx: jump ? function (root) { var V = vfx(); if (V && V.once('heatjump:' + wk + ':' + a)) { V.shake(root.querySelector('.panel')); V.flash(); } } : null };
  }
  function stepBooks(me, post) {
    var c = me.costs || {}, d = c.detail || {}, cb = post.stateBefore && post.stateBefore.players && post.stateBefore.players.p0 ? post.stateBefore.players.p0.cash : null;
    function line(lbl, v, sign, note) { return '<tr><td>' + esc(lbl) + (note ? '<br><span class="unit">' + esc(note) + '</span>' : '') + '</td><td class="n ' + (sign < 0 ? 'neg' : '') + '">' + (sign < 0 ? '−' + usd(v).replace('−', '') : usd(v)) + '</td></tr>'; }
    var t = '<table><tbody>' + line('Revenue', me.revenue || 0, 1, 'kg sold × price, all towns') +
      line('Ingredients bought', d.purchases !== undefined ? d.purchases : (c.ingredients || 0), -1) +
      (d.production !== undefined ? line('Cooking (energy, packaging, wages)', d.production, -1) : '') +
      line('Freight', c.transport || 0, -1, 'kg × 10¢ per km on each relation') + line('Fixed upkeep' + (d.interest ? ' and loan interest' : ''), c.fixed || 0, -1, 'paid every week, cook or not') +
      '</tbody><tfoot><tr><td>Profit this week</td><td class="n ' + ((me.profit || 0) < 0 ? 'neg' : 'pos') + '">' + usd(me.profit || 0) + '</td></tr></tfoot></table>';
    var say = '', cast = RC.content && RC.content.cast;
    if (cast && cast.reaction && me.hindsight && me.hindsight.gapPct !== undefined) {
      try { cast.reaction(me.hindsight.gapPct, post.week, { you: seatName('p0') }).lines.forEach(function (l) { say += '<p class="say"><b>' + esc(cast.name ? cast.name(l.who, origin0()) : l.who) + '</b>' + esc(cast.fill ? cast.fill(l.text, { you: seatName('p0') }) : l.text) + '</p>'; }); } catch (e) { say = ''; }
    }
    var html = '<div class="row2"><div>' + t + '</div><div>' +
      (cb !== null ? '<p class="qline">Cash in the coffee tin</p><p class="big">' + usd0(cb) + ' → ' + usd0(me.cashAfter) + '</p>' : '<p class="big">' + usd0(me.cashAfter) + '</p>') +
      (post.reports && post.reports.p1 ? '<p class="qline">' + esc(seatName('p1')) + '\'s profit this week: <strong>' + usd(post.reports.p1.profit || 0) + '</strong></p>' : '') +
      say + '<p class="qline">Next: the report shows the best plan on this same market and where your plan lost money.</p></div></div>';
    return { id: 'books', label: 'Books', title: 'The books', how: 'How to read this: profit ($) = revenue minus every cost this week; negative amounts are costs.', html: html };
  }
  function buildSteps(vm) {
    var post = postOf(vm), me = post && post.reports && post.reports.p0;
    if (!me) {
      return (vm.steps || []).map(function (s) { return { id: s.id, label: s.title, title: s.title, how: 'How to read this: a summary line per event this week.', html: (s.lines || []).map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') }; });
    }
    return [stepBuy(me, post), stepCook(me, post), stepShip(me, post, vm), stepMarket(me, post), stepHeat(me, post), stepBooks(me, post)];
  }

  // ---------- the van animation (one purposeful motion: vans drive their runs, the odometer counts km) ----------
  function reduced() { var V = vfx(); if (V && !V.on()) return true; try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function animate(root, anim, instant) {
    var ov = root.querySelector('[data-ov]'), odo = root.querySelector('[data-odo]');
    if (!ov || !anim) return function () {};
    var paths = anim.lanes.map(function (l) {
      var pts = polyOf(l.from, l.to), segs = [], len = 0;
      for (var i = 1; i < pts.length; i++) { var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], s = Math.sqrt(dx * dx + dy * dy); segs.push(s); len += s; }
      var col = l.parts.some(function (p) { return p.p === 'BR'; }) && !l.parts.some(function (p) { return p.p === 'HC'; }) ? '#4fc3e8' : '#f2b705';
      return { pts: pts, segs: segs, len: len, l: l, col: col };
    });
    var van = function (k, c) { return '<g data-v="' + k + '"><rect x="-17" y="-11" width="34" height="22" rx="4" fill="' + c + '" stroke="#1a1612" stroke-width="3.5"/><rect x="5" y="-7" width="9" height="7" fill="#e6f8ff" stroke="#1a1612" stroke-width="2"/><circle cx="-9" cy="12" r="4" fill="#1a1612"/><circle cx="9" cy="12" r="4" fill="#1a1612"/></g>'; };
    ov.innerHTML = paths.map(function (p, k) {   // trail: the road behind each van is drawn as it drives (stroke-dashoffset)
      return '<polyline data-tr="' + k + '" points="' + p.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '" fill="none" stroke="' + p.col + '" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".55" stroke-dasharray="' + p.len.toFixed(1) + '" stroke-dashoffset="' + p.len.toFixed(1) + '"/>';
    }).join('') + paths.map(function (p, k) { return van(k, p.col) + '<g data-t="' + k + '" opacity="0"></g>'; }).join('');
    function at(p, f) {
      var d = f * p.len, i = 0; if (!p.segs.length) return p.pts[0] || [0, 0];
      while (i < p.segs.length - 1 && d > p.segs[i]) { d -= p.segs[i]; i++; }
      var t = p.segs[i] ? Math.min(1, d / p.segs[i]) : 1, a = p.pts[i], b = p.pts[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    var vbY = +((ov.getAttribute('viewBox') || '0 0').split(/\s+/)[1]) || 0;
    var DUR = 2200, t0 = null, raf = null, done = false;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var f = instant ? 1 : Math.min(1, (ts - t0) / DUR), e = 1 - Math.pow(1 - f, 3);
      paths.forEach(function (p, k) {
        var tr = ov.querySelector('[data-tr="' + k + '"]'); if (tr) tr.setAttribute('stroke-dashoffset', (p.len * (1 - e)).toFixed(1));
        var xy = at(p, e), g = ov.querySelector('[data-v="' + k + '"]'); if (g) g.setAttribute('transform', 'translate(' + xy[0].toFixed(1) + ' ' + (xy[1] - 34).toFixed(1) + ')');
        var tg = ov.querySelector('[data-t="' + k + '"]');
        if (tg && f >= 1 && tg.getAttribute('opacity') === '0') {
          var end = p.pts[p.pts.length - 1] || [0, 0], txt = p.l.runs + (p.l.runs === 1 ? ' run · ' : ' runs · ') + grp(2 * p.l.km * p.l.runs) + ' km', w = txt.length * 9 + 18;
          tg.setAttribute('opacity', '1');
          tg.innerHTML = '<g transform="translate(' + end[0].toFixed(0) + ' ' + (end[1] - 70 < vbY + 20 ? end[1] + 78 : end[1] - 70).toFixed(0) + ')"><rect x="' + (-w / 2) + '" y="-14" width="' + w + '" height="26" rx="4" fill="#1a1612"/><text text-anchor="middle" y="5" font-size="15" font-weight="600" fill="#f2b705" font-family="IBM Plex Mono,Consolas,monospace">' + esc(txt) + '</text></g>';
        }
      });
      if (odo) odo.textContent = grp(Math.round(anim.driven * e)) + ' km';
      if (f < 1) raf = requestAnimationFrame(frame); else done = true;
    }
    raf = requestAnimationFrame(frame);
    return function finish() { if (done) return; instant = true; if (raf) cancelAnimationFrame(raf); raf = null; frame(performance.now()); };
  }

  // ---------- mount ----------
  function mount(root, vm, cmd) {
    ensureStyle();
    vmSeats = vm.seats || null;
    var cur = vm, steps = buildSteps(vm), i = 0, seen = {}, stopAnim = function () {};
    function draw(focus) {
      stopAnim();
      var s = steps[i] || { title: '', how: '', html: '' }, last = i >= steps.length - 1;
      seen[i] = true;
      root.innerHTML = '<section class="rc-pb" aria-labelledby="rc-pb-h">' +
        '<div class="top"><p class="wk">Week ' + esc(cur.week || '') + ': what happened<small>Step ' + (i + 1) + ' of ' + steps.length + '. Your plan met the market; here is each part, in order.</small></p>' +
          '<ol class="pips" aria-label="Playback steps">' + steps.map(function (x, k) { return '<li><button type="button" class="pip' + (seen[k] ? ' seen' : '') + '" data-go="' + k + '"' + (k === i ? ' aria-current="step"' : '') + '>' + (k + 1) + '. ' + esc(x.label) + '</button></li>'; }).join('') + '</ol>' +
          '<button type="button" class="b sm ghost" data-a="done">Skip to the report ⏭</button></div>' +
        '<div class="panel"><h2 id="rc-pb-h" tabindex="-1">' + esc(s.title) + '</h2><p class="how">' + s.how + '</p>' + s.html + '</div>' +
        '<div class="nav"><button type="button" class="b ghost" data-a="back"' + (i === 0 ? ' disabled' : '') + '>◀ Back</button>' +
          (last ? '<button type="button" class="b" data-a="done">Open the report ▶</button>' : '<button type="button" class="b" data-a="next">Next: ' + esc(steps[i + 1].label) + ' ▶</button>') + '</div>' +
        '<p class="sr" aria-live="polite">Step ' + (i + 1) + ' of ' + steps.length + ': ' + esc(s.title) + '</p></section>';
      if (s.anim) stopAnim = animate(root, s.anim, reduced());
      if (s.fx) { try { s.fx(root); } catch (e) { /* effects are optional */ } }
      if (focus) { var hh = root.querySelector('#rc-pb-h'); if (hh) try { hh.focus({ preventScroll: false }); } catch (e) { /* */ } }
    }
    function go(k) { k = Math.max(0, Math.min(steps.length - 1, k)); if (k === i) return; i = k; draw(true); var top = root.querySelector('.rc-pb'); if (top && top.scrollIntoView && window.innerWidth < 720) top.scrollIntoView({ block: 'start' }); }
    function onClick(e) {
      var b = e.target.closest && e.target.closest('button'); if (!b || !root.contains(b) || b.disabled) return;
      var a = b.getAttribute('data-a'), g = b.getAttribute('data-go');
      if (g !== null) go(+g);
      else if (a === 'next') go(i + 1);
      else if (a === 'back') go(i - 1);
      else if (a === 'skipanim') stopAnim();
      else if (a === 'replay') { stopAnim(); var s = steps[i]; if (s.anim) stopAnim = animate(root, s.anim, false); }
      else if (a === 'done') { stopAnim(); cmd('playback-done'); }
    }
    function onKey(e) {
      var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); if (i < steps.length - 1) go(i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      else if (e.key === 'Escape') stopAnim();
    }
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    draw(false);
    return {
      update: function (v) { var wk = cur.week; cur = v; vmSeats = v.seats || vmSeats; if (v.week !== wk) { steps = buildSteps(v); i = 0; seen = {}; draw(false); } },
      unmount: function () { stopAnim(); root.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); root.innerHTML = ''; }
    };
  }
  return { mount: mount, buildSteps: buildSteps };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.playback;
