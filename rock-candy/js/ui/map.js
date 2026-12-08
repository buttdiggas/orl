/* ROCK CANDY — ui/map.js: top-down SVG map of Mesa Dulce county (nodes, road arcs, kitchen, hub, flows overlay, heat zones).
 *
 * mount(root, vm, cmd) → {update(vm), unmount()}      // full map panel with layer toggles and a list view
 * svg(vm, o)          → string                         // just the SVG (embedded by the ship desk); o.id = unique prefix
 *
 * VM (MapVM):
 * {
 *   county:  {nodes:[{id,name,x,y,role,territory,m}], arcs:[{a,b,km,min,heat,type?}]} | null,  // null → RC.content.county
 *   focus:   ['N1','N3','N4','N5','N11','N12'] | null,  // nodes in play this scenario; others drawn faded (null = all)
 *   kitchens:[{node:'N5', label:'Freezer truck'}],     // ◆ markers
 *   hubs:    [{node:'N11', label:'Truck-stop hub'}],    // ■ markers
 *   flows:   [{from:'N5', to:'N1', p:'HC'|'BR', q:dag}],// overlay; line width = 2 + 6·q/max(q), labelled in kg
 *   heat:    {N1: 0..1000} | null,                     // per-node heat (tenths) → hatched chili halo, band word in list view
 *   badges:  {N1: 'HC 40 kg · BR 12 kg'} | null,       // short text under a node label
 *   rivals:  {N1: true} | null,                        // rival present → orange ■ pin (player slot 2)
 *   sel:     'N1' | null,                              // selected node
 *   layers:  {arcs:true, flows:true, heat:true, labels:true} | null,
 *   title:   'Mesa Dulce County' | null
 * }
 * Intents: cmd('select-node', nodeId) ; cmd('map-layer', {layer, on})  (layer toggles are also kept locally)
 * Keyboard: Tab into the map, arrows jump to the nearest node in that direction, Enter/Space selects.
 * Coordinates: county km grid 100 × 80, origin south-west (y up) → SVG y is flipped.
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.map = (function () {
  var seq = 0;
  var PCOL = { HC: '#f2b705', BR: '#4fc3e8' };
  function X(x) { return 70 + x * 8.6; }
  function Y(y) { return 40 + (80 - y) * 8.6; }
  function county(vm) { return vm.county || (RC.content && RC.content.county) || { nodes: [], arcs: [] }; }
  function arcType(a) {
    if (a.type) return a.type;
    var sp = a.min ? a.km / (a.min / 60) : 60, h = a.heat > 5 ? a.heat / 10 : a.heat;
    if (h >= 2) return 'CP';
    if (sp >= 80) return 'HW';
    if (sp >= 50) return 'BACK';
    if (sp >= 38) return 'CITY';
    return 'TRACK';
  }
  function ROAD(t) {
    return { HW: { w: 9, c: '#4a4540', dash: '' }, CP: { w: 9, c: '#4a4540', dash: '' }, CITY: { w: 7, c: '#6d655a', dash: '' },
      BACK: { w: 5, c: '#8a7a5c', dash: '' }, TRACK: { w: 4, c: '#9c7b4f', dash: '7 6' } }[t] || { w: 5, c: '#8a7a5c', dash: '' };
  }

  function svg(vm, o) {
    var U = RC.ui.util, esc = U.esc;
    o = o || {};
    var id = o.id || ('m' + (++seq));
    var C = county(vm), byId = {};
    C.nodes.forEach(function (n) { byId[n.id] = n; });
    var L = vm.layers || {}, lay = function (k) { return L[k] !== false; };
    var focus = vm.focus ? vm.focus.reduce(function (a, k) { a[k] = 1; return a; }, {}) : null;
    var kit = {}, hub = {};
    (vm.kitchens || []).forEach(function (k) { kit[k.node] = k; });
    (vm.hubs || []).forEach(function (h) { hub[h.node] = h; });
    var vb = '0 0 1000 780';
    if ((vm.crop || o.crop) && vm.focus) {
      var fx = [], fy = [];
      vm.focus.forEach(function (k) { if (byId[k]) { fx.push(X(byId[k].x)); fy.push(Y(byId[k].y)); } });
      if (fx.length) {
        var x0 = Math.min.apply(null, fx) - 110, x1 = Math.max.apply(null, fx) + 110, y0 = Math.min.apply(null, fy) - 70, y1 = Math.max.apply(null, fy) + 100;
        var w = x1 - x0, hh = y1 - y0, want = w * 0.78;
        if (hh < want) { y0 -= (want - hh) / 2; hh = want; } else { var ww = hh / 0.78; x0 -= (ww - w) / 2; w = ww; }
        vb = Math.round(x0) + ' ' + Math.round(y0) + ' ' + Math.round(w) + ' ' + Math.round(hh);
      }
    }
    var s = '<svg class="rc-map-svg" viewBox="' + vb + '" role="img" aria-label="' + esc(vm.title || 'Mesa Dulce County map') + '. Use the list view for the same data as a table." preserveAspectRatio="xMidYMid meet">' +
      '<defs><pattern id="' + id + '-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#c8402a" opacity=".22"/><path d="M0 0V10" stroke="#a8321f" stroke-width="3.5"/></pattern>' +
      '<marker id="' + id + '-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill="#1a1612"/></marker></defs>';
    // terrain (decorative)
    s += '<g aria-hidden="true"><rect x="-500" y="-500" width="2000" height="1780" fill="#e8c170"/>' +
      '<path d="M0 560 Q180 520 320 580 T640 560 T1000 590 V780 H0Z" fill="#d9ab5c"/>' +
      '<path d="M430 0 Q400 140 455 260 T420 520 T470 780" fill="none" stroke="#9fb3b8" stroke-width="16" stroke-linecap="round" opacity=".7"/>' +
      '<path d="M430 0 Q400 140 455 260 T420 520 T470 780" fill="none" stroke="#c9d6d6" stroke-width="5" stroke-dasharray="2 14" stroke-linecap="round"/>' +
      '<g stroke="#1a1612" stroke-width="3" stroke-linejoin="round"><path d="M720 120 L742 84 L812 84 L834 120Z" fill="#b8572f"/><path d="M720 120H834V132H720Z" fill="#8c3f22"/>' +
      '<path d="M110 560 L126 530 L180 530 L196 560Z" fill="#b8572f"/><path d="M110 560H196V570H110Z" fill="#8c3f22"/>' +
      '<path d="M860 640 L872 616 L920 616 L934 640Z" fill="#b8572f"/><path d="M860 640H934V648H860Z" fill="#8c3f22"/></g>' +
      '<g fill="none" stroke="#3d5a2a" stroke-width="5" stroke-linecap="round"><path d="M620 450v-26M620 440h-8v-8M620 436h8v-10"/><path d="M250 250v-22M250 242h-7v-7M250 238h7v-9"/><path d="M900 300v-22M900 292h-7v-7"/></g></g>';
    // arcs
    if (lay('arcs')) {
      s += '<g class="rc-map-arcs" aria-hidden="true">';
      C.arcs.forEach(function (a) {
        var p = byId[a.a], q = byId[a.b];
        if (!p || !q) return;
        var t = arcType(a), r = ROAD(t), faded = focus && !(focus[a.a] && focus[a.b]);
        var d = 'M' + X(p.x) + ' ' + Y(p.y) + 'L' + X(q.x) + ' ' + Y(q.y);
        s += '<g opacity="' + (faded ? '.35' : '1') + '"><path d="' + d + '" stroke="#1a1612" stroke-width="' + (r.w + 4) + '" stroke-linecap="round"/>' +
          '<path d="' + d + '" stroke="' + r.c + '" stroke-width="' + r.w + '" stroke-linecap="round"' + (r.dash ? ' stroke-dasharray="' + r.dash + '"' : '') + '/>' +
          (t === 'HW' || t === 'CP' ? '<path d="' + d + '" stroke="#f2b705" stroke-width="1.6" stroke-dasharray="8 7"/>' : '');
        if (t === 'CP') {
          var mx = (X(p.x) + X(q.x)) / 2, my = (Y(p.y) + Y(q.y)) / 2;
          s += '<g transform="translate(' + mx + ' ' + my + ')"><path d="M-9-11h18l-4 22h-10Z" fill="#e07b1f" stroke="#1a1612" stroke-width="2.5"/><path d="M-6-3h12" stroke="#f3e9d2" stroke-width="3"/></g>';
        }
        if (lay('labels') && !faded && !o.compact) {
          var lx = (X(p.x) + X(q.x)) / 2, ly = (Y(p.y) + Y(q.y)) / 2 + (t === 'CP' ? 22 : 0);
          s += '<g transform="translate(' + lx.toFixed(0) + ' ' + ly.toFixed(0) + ')"><rect x="-23" y="-10" width="46" height="20" rx="10" fill="#f3e9d2" stroke="#1a1612" stroke-width="1.5"/><text text-anchor="middle" y="5" font-size="13" fill="#1a1612">' + (a.km | 0) + ' km</text></g>';
        }
        s += '</g>';
      });
      s += '</g>';
    }
    // heat halos
    if (lay('heat') && vm.heat) {
      s += '<g aria-hidden="true">';
      C.nodes.forEach(function (n) {
        var h = vm.heat[n.id];
        if (!h || h < 200) return;
        var r = 34 + (h / 1000) * 40;
        s += '<circle cx="' + X(n.x) + '" cy="' + Y(n.y) + '" r="' + r.toFixed(0) + '" fill="url(#' + id + '-hatch)" stroke="#a8321f" stroke-width="3" stroke-dasharray="6 5"/>';
      });
      s += '</g>';
    }
    // flows
    var flows = (vm.flows || []).filter(function (f) { return f.q > 0 && byId[f.from] && byId[f.to] && f.from !== f.to; });
    if (lay('flows') && flows.length) {
      var mq = Math.max.apply(null, flows.map(function (f) { return f.q; }));
      s += '<g class="rc-map-flows" aria-hidden="true">';
      flows.forEach(function (f, k) {
        var p = byId[f.from], q = byId[f.to], x1 = X(p.x), y1 = Y(p.y), x2 = X(q.x), y2 = Y(q.y);
        var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy) || 1, bend = (f.p === 'BR' ? -1 : 1) * Math.min(60, len * 0.18);
        var cx = (x1 + x2) / 2 - dy / len * bend, cy = (y1 + y2) / 2 + dx / len * bend;
        // shorten ends so arrows stop at the node ring
        var sh = 22 / len, ax = x1 + (cx - x1) * sh * 2, ay = y1 + (cy - y1) * sh * 2, bx = x2 + (cx - x2) * sh * 2, by = y2 + (cy - y2) * sh * 2;
        var d = 'M' + ax.toFixed(1) + ' ' + ay.toFixed(1) + 'Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + bx.toFixed(1) + ' ' + by.toFixed(1);
        var w = 2 + 6 * f.q / mq;
        s += '<path d="' + d + '" fill="none" stroke="#1a1612" stroke-width="' + (w + 4).toFixed(1) + '" stroke-linecap="round" marker-end="url(#' + id + '-arr)"/>' +
          '<path d="' + d + '" fill="none" stroke="' + (PCOL[f.p] || '#f3e9d2') + '" stroke-width="' + w.toFixed(1) + '" stroke-linecap="round"/>';
        var lx = 0.25 * ax + 0.5 * cx + 0.25 * bx, ly = 0.25 * ay + 0.5 * cy + 0.25 * by, txt = f.p + ' ' + U.kgNum(f.q);
        var tw = txt.length * 9.2 + 16;
        s += '<g transform="translate(' + lx.toFixed(0) + ' ' + ly.toFixed(0) + ')"><rect x="' + (-tw / 2).toFixed(0) + '" y="-13" width="' + tw.toFixed(0) + '" height="26" rx="4" fill="' + (PCOL[f.p] || '#f3e9d2') + '" stroke="#1a1612" stroke-width="2"/>' +
          '<text text-anchor="middle" y="6" font-size="15.5" font-weight="600" fill="#1a1612">' + esc(txt) + '</text></g>';
      });
      s += '</g>';
    }
    // nodes
    var order = C.nodes.slice().sort(function (a, b) { return a.x - b.x || b.y - a.y; });
    s += '<g class="rc-map-nodes">';
    order.forEach(function (n) {
      var x = X(n.x), y = Y(n.y), faded = focus && !focus[n.id], sel = vm.sel === n.id;
      var shape, label = n.name || n.id, kind = kit[n.id] ? 'kitchen' : hub[n.id] ? 'hub' : n.territory ? 'territory' : 'site';
      if (kind === 'kitchen') shape = '<path d="M0-22 22 0 0 22-22 0Z" fill="#f2b705" stroke="#1a1612" stroke-width="4"/><path d="M-7-3h14v6a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4Z" fill="#b8572f" stroke="#1a1612" stroke-width="2"/>';
      else if (kind === 'hub') shape = '<rect x="-17" y="-17" width="34" height="34" fill="#1f6f6b" stroke="#1a1612" stroke-width="4"/><path d="M-9-9h18v18h-18Z M-9-9 9 9M9-9-9 9" fill="none" stroke="#f3e9d2" stroke-width="2"/>';
      else if (kind === 'territory') shape = '<circle r="17" fill="#f3e9d2" stroke="#1a1612" stroke-width="4"/><path d="M-9 6V-2h5v-5h8v5h5v8Z" fill="#7a6f5c" stroke="#1a1612" stroke-width="1.5"/>';
      else shape = '<circle r="9" fill="#b9ad94" stroke="#1a1612" stroke-width="3"/>';
      var desc = label + ', ' + kind + (vm.badges && vm.badges[n.id] ? ', ' + vm.badges[n.id] : '') + (vm.heat && vm.heat[n.id] ? ', heat ' + U.heatBand(vm.heat[n.id]).word : '');
      s += '<g class="rc-node' + (sel ? ' is-sel' : '') + (faded ? ' is-faded' : '') + '" data-node="' + esc(n.id) + '" data-x="' + x.toFixed(0) + '" data-y="' + y.toFixed(0) + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"' +
        (faded || o.static ? ' aria-hidden="true"' : ' tabindex="-1" role="button" aria-pressed="' + sel + '" aria-label="' + esc(desc) + '"') + ' opacity="' + (faded ? '.45' : '1') + '">' +
        (sel ? '<circle r="30" fill="none" stroke="#1f6f6b" stroke-width="5" stroke-dasharray="5 4"/>' : '') + shape;
      if (vm.rivals && vm.rivals[n.id]) s += '<g transform="translate(18 -20)"><rect x="-7" y="-7" width="14" height="14" fill="#E69F00" stroke="#1a1612" stroke-width="2.5"/></g>';
      if (lay('labels')) {
        var lw = Math.max(label.length * 10.5 + 18, 44), b = vm.badges && vm.badges[n.id];
        s += '<g transform="translate(0 ' + (kind === 'site' ? 24 : 36) + ')"><rect x="' + (-lw / 2).toFixed(0) + '" y="-14" width="' + lw.toFixed(0) + '" height="28" rx="3" fill="' + (faded ? '#e6d9bc' : '#f3e9d2') + '" stroke="#1a1612" stroke-width="2"/>' +
          '<text text-anchor="middle" y="6" font-size="18" font-weight="700" fill="#1a1612" font-family="Barlow,\'IBM Plex Sans\',system-ui,sans-serif">' + esc(label) + '</text></g>';
        if (b && !faded) {
          var bw = b.length * 8.6 + 16;
          s += '<g transform="translate(0 66)"><rect x="' + (-bw / 2).toFixed(0) + '" y="-11" width="' + bw.toFixed(0) + '" height="22" rx="11" fill="#1a1612"/><text text-anchor="middle" y="5" font-size="14.5" fill="#f3e9d2">' + esc(b) + '</text></g>';
        }
      }
      s += '</g>';
    });
    s += '</g></svg>';
    return s;
  }

  function listView(vm) {
    var U = RC.ui.util, esc = U.esc, C = county(vm);
    var focus = vm.focus ? vm.focus.reduce(function (a, k) { a[k] = 1; return a; }, {}) : null;
    var nodes = C.nodes.filter(function (n) { return !focus || focus[n.id]; });
    var h = '<table class="tb tb-list"><caption>Nodes</caption><thead><tr><th scope="col">Node</th><th scope="col">Role</th><th scope="col">Info</th><th scope="col">Heat</th></tr></thead><tbody>';
    nodes.forEach(function (n) {
      h += '<tr><th scope="row">' + esc(n.name || n.id) + ' <span class="muted">' + esc(n.id) + '</span></th><td>' + esc(n.territory ? 'territory' : (n.role || '')) + '</td><td>' + esc((vm.badges && vm.badges[n.id]) || '') + '</td><td>' + (vm.heat && vm.heat[n.id] !== undefined ? U.heatBand(vm.heat[n.id]).word : '—') + '</td></tr>';
    });
    h += '</tbody></table>';
    var fl = (vm.flows || []).filter(function (f) { return f.q > 0; });
    if (fl.length) {
      var nm = function (id) { var n = C.nodes.filter(function (x) { return x.id === id; })[0]; return n ? (n.name || id) : id; };
      h += '<table class="tb tb-list"><caption>Flows</caption><thead><tr><th scope="col">From</th><th scope="col">To</th><th scope="col">Product</th><th scope="col">kg</th></tr></thead><tbody>' +
        fl.map(function (f) { return '<tr><td>' + esc(nm(f.from)) + '</td><td>' + esc(nm(f.to)) + '</td><td>' + esc(f.p) + '</td><td class="num">' + U.kgNum(f.q) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    return h;
  }

  /* Keyboard + click behaviour for any container holding a map svg. Returns off(). */
  function bind(root, onSelect) {
    var U = RC.ui.util;
    function nodes() { return Array.prototype.slice.call(root.querySelectorAll('.rc-node[role=button]')); }
    function roving() {
      var ns = nodes(); if (!ns.length) return;
      var cur = ns.filter(function (n) { return n.classList.contains('is-sel'); })[0] || ns[0];
      ns.forEach(function (n) { n.setAttribute('tabindex', n === cur ? '0' : '-1'); });
    }
    roving();
    var offs = [
      U.on(root, 'click', '.rc-node[role=button]', function (e, n) { onSelect(n.dataset.node); }),
      U.on(root, 'keydown', '.rc-node[role=button]', function (e, n) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(n.dataset.node); return; }
        var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!dir) return;
        e.preventDefault();
        var x0 = +n.dataset.x, y0 = +n.dataset.y, best = null, bd = Infinity;
        nodes().forEach(function (m) {
          if (m === n) return;
          var dx = +m.dataset.x - x0, dy = +m.dataset.y - y0, along = dx * dir[0] + dy * dir[1];
          if (along <= 0) return;
          var off = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]), d = along + 2 * off;
          if (d < bd) { bd = d; best = m; }
        });
        if (best) { nodes().forEach(function (m) { m.setAttribute('tabindex', '-1'); }); best.setAttribute('tabindex', '0'); best.focus(); }
      })];
    return { off: function () { offs.forEach(function (f) { f(); }); }, roving: roving };
  }

  function mount(root, vm, cmd) {
    var U = RC.ui.util, cur = vm, layers = {}, uid = 'map' + (++seq);
    function lv() { var l = {}, k; for (k in (cur.layers || {})) l[k] = cur.layers[k]; for (k in layers) l[k] = layers[k]; return l; }
    function render() {
      var L = lv(), v = Object.assign({}, cur, { layers: L });
      var tg = ['flows', 'heat', 'labels'].map(function (k) {
        return '<label class="rc-tog"><input type="checkbox" data-layer="' + k + '" data-fk="lay-' + k + '"' + (L[k] !== false ? ' checked' : '') + '> ' + k + '</label>';
      }).join('');
      U.keepFocus(root, function () {
        root.innerHTML = '<section class="panel rc-map" aria-label="County map">' +
          '<div class="rc-map-head"><h2 class="h3">' + U.esc(cur.title || 'Mesa Dulce County') + '</h2><div class="rc-map-tg" role="group" aria-label="Map layers">' + tg + '</div></div>' +
          '<div class="rc-map-fig">' + svg(v, { id: uid }) + '</div>' +
          '<div class="rc-map-key" aria-hidden="true"><span><i class="k-kit"></i>kitchen</span><span><i class="k-hub"></i>hub</span><span><i class="k-ter"></i>territory</span><span><i class="k-cp"></i>SEA checkpoint</span><span><i class="k-hc"></i>HC flow</span><span><i class="k-br"></i>BR flow</span></div>' +
          '<p class="rc-how"><b>How to read:</b> ◆ kitchen, ■ hub, ● town you can sell in, small dots = other places; lines are roads with their length in km; dashed = desert track; orange cone = SEA checkpoint; coloured arrows = planned shipments in kg; red hatched ring = high SEA heat.</p>' +
          '<details class="rc-listview"><summary>List view (table)</summary>' + listView(v) + '</details></section>';
      });
      b.roving();
    }
    var b = bind(root, function (id) { cmd('select-node', id); });
    var offT = U.on(root, 'change', '[data-layer]', function (e, inp) { layers[inp.dataset.layer] = inp.checked; cmd('map-layer', { layer: inp.dataset.layer, on: inp.checked }); render(); });
    render();
    return { update: function (v) { cur = v; render(); }, unmount: function () { b.off(); offT(); root.innerHTML = ''; } };
  }

  return { mount: mount, svg: svg, bind: bind, listView: listView, X: X, Y: Y };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.map;
