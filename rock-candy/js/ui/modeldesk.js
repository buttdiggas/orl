/* ROCK CANDY — Model Desk (owner: learning agent). The player FORMULATES the model from cards before the desk unlocks.
   "The Professor solves your model, not the world." Wrong cards are classic textbook mistakes with diagnostic feedback.

   RC.ui.modeldesk.mount(root, vm, cmd) → { update(vm), unmount() }
   vm = {
     desk:  'cook' | 'ship',                 // desk to show first (tabs allow switching)
     done:  { cook:bool, ship:bool },        // already signed: the desk opens with the finished model + "practise again"
     week:  int,                             // optional, shown in the header
     data:  {                                // optional: this week's numbers for the cook sheet legend
       prices: { HC:cents/kg, BR:cents/kg }, demand: { HC:dag, BR:dag },
       stock:  { SUG:dag, CS:dag, FC:dag, SYR:dag, HC:dag, BR:dag },
       cost:   { SUG_legal:cents/kg, SUG_smugA:cents/kg, CS:cents/kg, FC:cents/kg } },
     ship:  {                                // optional: tableau for the ship sheet (else a km sketch from N5)
       supply: [{ id, name?, q:dag }], demand: [{ id, name?, q:dag }], cost: [[cents/kg]] (rows × demand cols) }
   }
   Also accepted (controller shape): done:boolean (applies to vm.desk); view:PlayerView (legend via RC.gams.bridge.cookData).
   cmd('model-done', { desk:'cook'|'ship', ok:true, mistakes:[{ slot, card, tag }], model:{ slotId:[cardId] } })   // on "Sign the model"
   Card data: RC.content.lessons.desks (js/content/lessons.js). Full VM notes: design/VM_M0_learning.md. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};

RC.ui.modeldesk = (function () {
  'use strict';

  function esc(s) {
    if (RC.ui.esc) return RC.ui.esc(s);
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // lesson markup → HTML: escape first, then x_{sub} / x^{sup}. Only used on static lesson text.
  function fmt(s) {
    return esc(s).replace(/_\{((?:[^{}]|\{[^{}]*\})*)\}/g, '<sub>$1</sub>').replace(/\^\{((?:[^{}]|\{[^{}]*\})*)\}/g, '<sup>$1</sup>');
  }
  function money(c) { return '$' + (Math.round(+c) / 100).toFixed(2); }
  function kg(d) { return (Math.round(+d) / 100).toFixed(1) + ' kg'; }

  var CSS =
    '.md-root{--md-ink:var(--ink,#1a1612);--md-bone:var(--bone,#f3e9d2);--md-sun:var(--sun,#f2b705);--md-teal:var(--teal,#1f6f6b);--md-tealD:var(--teal-d,#0e3b3d);' +
    '--md-night:var(--night,#141a2e);--md-chili:var(--chili-t,#a8321f);--md-cactus:var(--cactus,#3d5a2a);--md-crystal:var(--crystal,#4fc3e8);--md-moon:var(--moon,#b9ad94);' +
    'font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:var(--md-bone);background:var(--md-night);padding:16px;border-radius:10px;line-height:1.45}' +
    '.md-root h2,.md-root h3{font-family:"Big Shoulders Display",Oswald,Impact,"Arial Narrow",sans-serif;font-weight:800;letter-spacing:.02em;text-transform:uppercase;line-height:1.05;margin:0 0 6px}' +
    '.md-root h2{font-size:1.75rem;color:var(--md-sun)}.md-root h3{font-size:1.1rem}' +
    '.md-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}' +
    '.md-tab{font:600 15px Barlow,system-ui,sans-serif;background:transparent;color:var(--md-bone);border:2px solid var(--md-moon);border-radius:6px;padding:6px 12px;cursor:pointer}' +
    '.md-tab[aria-selected=true]{background:var(--md-sun);color:var(--md-ink);border-color:var(--md-ink);box-shadow:3px 3px 0 var(--md-ink)}' +
    '.md-chip{display:inline-block;font:600 12px "IBM Plex Mono",Consolas,monospace;border:1.5px solid currentColor;border-radius:999px;padding:0 7px;margin-left:6px}' +
    '.md-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:16px;align-items:start}' +
    '@media(max-width:900px){.md-grid{grid-template-columns:minmax(0,1fr)}.md-paper{position:static}}' +
    '.md-paper{background:var(--md-bone);color:var(--md-ink);border:3px solid var(--md-ink);border-radius:8px;padding:14px 16px;box-shadow:5px 5px 0 rgba(0,0,0,.45);position:sticky;top:8px}' +
    '.md-paper h3{color:var(--md-tealD)}' +
    '.md-say{border-left:4px solid var(--md-teal);padding:2px 0 2px 10px;margin:0 0 10px;font-size:15px}' +
    '.md-say b{font-family:"Big Shoulders Display",Oswald,sans-serif;letter-spacing:.03em;text-transform:uppercase}' +
    '.md-sheet{font:15px/1.75 "IBM Plex Mono",ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;background:#fffaf0;border:2px solid var(--md-ink);border-radius:6px;padding:10px 12px;overflow-x:auto;' +
    'background-image:repeating-linear-gradient(transparent 0 25px,rgba(31,111,107,.13) 25px 26px)}' +
    '.md-ln{display:grid;grid-template-columns:7.2em minmax(0,1fr);gap:8px;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.md-lab{color:var(--md-teal);font-weight:600}.md-ph{color:#8a7f6a;font-style:italic}.md-new{animation:mdIn .2s cubic-bezier(.2,.8,.2,1)}' +
    '@keyframes mdIn{from{background:rgba(242,183,5,.45)}to{background:transparent}}' +
    '@media(prefers-reduced-motion:reduce){.md-new{animation:none}}' +
    '.md-sheet sub,.md-slot sub,.md-fb sub,.md-tbl sub{font-size:.72em}' +
    '.md-legend{margin-top:10px;font:13px/1.5 "IBM Plex Mono",Consolas,monospace;color:#4a4236}' +
    '.md-legend b{color:var(--md-ink)}' +
    '.md-tbl{display:block;max-width:100%;overflow-x:auto;border-collapse:collapse;margin-top:10px;font:13px "IBM Plex Mono",Consolas,monospace;font-variant-numeric:tabular-nums}' +
    '.md-tbl th,.md-tbl td{border:1.5px solid var(--md-ink);padding:3px 8px;text-align:right}.md-tbl th{background:#e6cf9a}.md-tbl .md-dum{background:#dff3ee}' +
    '.md-prog{height:8px;background:rgba(243,233,210,.15);border-radius:4px;overflow:hidden;margin:4px 0 12px}.md-prog i{display:block;height:100%;background:var(--md-sun)}' +
    '.md-slot{background:var(--md-tealD);border:2px solid rgba(243,233,210,.25);border-radius:8px;padding:10px 12px;margin-bottom:10px}' +
    '.md-slot.cur{border-color:var(--md-sun)}.md-slot.ok{opacity:.92;border-color:var(--md-cactus)}' +
    '.md-slot h3{color:var(--md-bone);font:600 16px/1.35 Barlow,"IBM Plex Sans",system-ui,sans-serif;text-transform:none;letter-spacing:0}.md-slot h3 small{font-family:Barlow,sans-serif;text-transform:none;letter-spacing:0;color:var(--md-moon);font-weight:400}' +
    '.md-opts{display:flex;flex-direction:column;gap:6px}' +
    '.md-card{font:14.5px/1.4 "IBM Plex Mono",ui-monospace,Consolas,monospace;text-align:left;background:var(--md-bone);color:var(--md-ink);border:2px solid var(--md-ink);border-radius:6px;padding:7px 10px;cursor:pointer;box-shadow:3px 3px 0 #000}' +
    '.md-card:hover:not([disabled]){background:#fff6dd}.md-card:focus-visible,.md-tab:focus-visible,.md-btn:focus-visible{outline:3px solid var(--md-crystal);outline-offset:2px}' +
    '.md-card[aria-pressed=true]{background:var(--md-sun)}' +
    '.md-card.no{background:#e9d6cf;color:var(--md-chili);text-decoration:line-through;box-shadow:none}' +
    '.md-card.yes{background:#dfe9d3;border-color:var(--md-cactus);box-shadow:none}' +
    '.md-card[disabled]{cursor:default}' +
    '.md-fb{margin-top:8px;padding:8px 10px;border-radius:6px;font-size:14.5px}' +
    '.md-fb.good{background:rgba(61,90,42,.35);border-left:4px solid #8fc06a}.md-fb.bad{background:rgba(168,50,31,.3);border-left:4px solid #ff8a6b}' +
    '.md-fb p{margin:2px 0}' +
    '.md-btn{font:800 16px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.04em;text-transform:uppercase;background:var(--md-sun);color:var(--md-ink);border:2px solid var(--md-ink);border-radius:6px;padding:8px 16px;cursor:pointer;box-shadow:4px 4px 0 #000}' +
    '.md-btn:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #000}.md-btn.ghost{background:transparent;color:var(--md-bone);border-color:var(--md-moon);box-shadow:none}' +
    '.md-btn.small{font-size:14px;padding:5px 12px}' +
    '.md-done{background:var(--md-bone);color:var(--md-ink);border:3px solid var(--md-ink);border-radius:8px;padding:12px 14px;margin-top:6px}' +
    '.md-done .md-stamp{display:inline-block;font:22px "Special Elite","Courier New",monospace;color:var(--md-chili);border:3px solid var(--md-chili);padding:0 8px;transform:rotate(-4deg);margin-bottom:6px}' +
    '.md-done .row{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}.md-done .md-btn.ghost{color:var(--md-ink);border-color:var(--md-ink)}' +
    '.md-muted{color:var(--md-moon);font-size:14px}';

  function injectCss() {
    if (typeof document === 'undefined' || document.getElementById('md-style')) return;
    var st = document.createElement('style');
    st.id = 'md-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // vm.done may be {cook,ship} or a boolean that applies to vm.desk (controller shape).
  function isDone(v, id) {
    if (!v) return false;
    if (typeof v.done === 'boolean') return v.done && (v.desk || 'cook') === id;
    return !!(v.done && v.done[id]);
  }
  function lessons() { return (RC.content && RC.content.lessons) || null; }
  // Σb > Σa in this week's tableau (vm.ship, kg) → the ship desk asks for a dummy ROW, else a dummy column
  function shortWeek(vm) {
    var t = vm && vm.ship; if (!t || !t.supply || !t.demand) return false;
    var a = 0, b = 0; t.supply.forEach(function (r) { a += r.q || 0; }); t.demand.forEach(function (r) { b += r.q || 0; });
    return b > a;
  }

  // Lines of the model sheet for one desk given the per-slot completion state.
  function sheetRows(D, done) {
    var rows = [];
    D.slots.forEach(function (s) {
      if (!done[s.id]) { rows.push({ lab: s.head, html: fmt(s.ph.replace(/^\S.*?\s{2,}|^\s+/, '')), ph: true, slot: s.id }); return; }
      var ok = s.cards.filter(function (c) { return c.ok; });
      ok.forEach(function (c, k) {
        var lab = k === 0 ? s.head : '';
        rows.push({ lab: lab, html: fmt(c.line || c.text), slot: s.id });
      });
    });
    return rows;
  }

  function mount(root, vm, cmd) {
    injectCss();
    vm = vm || {};
    cmd = cmd || function () {};
    var L = lessons();
    function deskOf(id) { return id === 'ship' && L && L.shipDesk ? L.shipDesk(shortWeek(S.vm)) : L.desks[id]; }
    var S = { desk: vm.desk === 'ship' ? 'ship' : 'cook', vm: vm, sess: {} };

    function sess(id) {
      if (!S.sess[id]) {
        var signed = isDone(S.vm, id);
        var st = { done: {}, chosen: {}, wrong: {}, fb: {}, mistakes: [], signed: signed, fresh: null };
        if (signed && L) deskOf(id).slots.forEach(function (s) { st.done[s.id] = true; });
        S.sess[id] = st;
      }
      return S.sess[id];
    }

    function render() {
      if (!L) { root.innerHTML = '<div class="md-root"><h2>Model Desk</h2><p>Lesson data (js/content/lessons.js) is not loaded.</p></div>'; return; }
      var D = deskOf(S.desk), st = sess(S.desk);
      var nDone = D.slots.filter(function (s) { return st.done[s.id]; }).length, all = nDone === D.slots.length;
      var cur = null;
      for (var i = 0; i < D.slots.length; i++) if (!st.done[D.slots[i].id]) { cur = D.slots[i].id; break; }

      var tabs = ['cook', 'ship'].map(function (id) {
        var t = sess(id), ok = t.signed;
        return '<button class="md-tab" role="tab" data-tab="' + id + '" aria-selected="' + (id === S.desk) + '">' +
          (id === 'cook' ? 'Cook model' : 'Transport model') + (ok ? '<span class="md-chip">signed</span>' : '') + '</button>';
      }).join('');

      var rows = sheetRows(D, st.done).map(function (r) {
        return '<div class="md-ln' + (st.fresh === r.slot ? ' md-new' : '') + '"><span class="md-lab">' + esc(r.lab) + '</span><span class="' + (r.ph ? 'md-ph' : '') + '">' + r.html + '</span></div>';
      }).join('');
      var head = D.sets.concat(D.params).map(function (l, k) {
        return '<div class="md-ln"><span class="md-lab">' + (k === 0 ? 'Sets' : k === D.sets.length ? 'Data' : '') + '</span><span>' + fmt(l) + '</span></div>';
      }).join('');

      var slots = D.slots.map(function (s) {
        var isDone = !!st.done[s.id], chosen = st.chosen[s.id], wrong = st.wrong[s.id] || {};
        var cards = s.cards.map(function (c) {
          var cls = 'md-card', pressed = '', dis = isDone ? ' disabled' : '';
          if (isDone && c.ok) cls += ' yes';
          else if (wrong[c.id]) cls += ' no';
          if (s.kind === 'many' && !isDone) pressed = ' aria-pressed="' + ((chosen || []).indexOf(c.id) >= 0) + '"';
          if (isDone && !c.ok) return '';
          return '<button class="' + cls + '" data-slot="' + s.id + '" data-card="' + c.id + '"' + pressed + dis + '>' + fmt(c.text) + '</button>';
        }).join('');
        var fb = st.fb[s.id];
        return '<div class="md-slot' + (isDone ? ' ok' : '') + (s.id === cur ? ' cur' : '') + '" id="md-slot-' + s.id + '">' +
          '<h3>' + (isDone ? '✓ ' : '') + fmt(s.q) + (s.kind === 'many' && !isDone ? ' <small>(select all that belong, then check)</small>' : '') + '</h3>' +
          '<div class="md-opts" role="group" aria-label="' + esc(s.head) + '">' + cards + '</div>' +
          (s.kind === 'many' && !isDone ? '<div style="margin-top:8px"><button class="md-btn small" data-check="' + s.id + '">Check rows</button></div>' : '') +
          (fb ? '<div class="md-fb ' + fb.cls + '" role="status" aria-live="polite">' + fb.html + '</div>' : '') + '</div>';
      }).join('');

      var doneBox = '';
      if (all) {
        doneBox = '<div class="md-done" role="status"><span class="md-stamp">' + (st.signed ? 'SIGNED' : 'MODEL OK') + '</span>' +
          '<p style="margin:4px 0">' + fmt(D.done) + '</p>' +
          (st.mistakes.length ? '<p class="md-muted" style="color:#4a4236">Cards you tried first: ' + st.mistakes.length + '. They go into your Logbook as pitfall cards.</p>' : '') +
          '<div class="row">' + (st.signed ? '<button class="md-btn ghost small" data-act="again">Practise again</button>' :
            '<button class="md-btn" data-act="sign">Sign the model ▸</button>') +
          (S.desk === 'cook' && !sess('ship').signed ? '<button class="md-btn ghost small" data-tab="ship">Next: transport model</button>' : '') +
          '</div></div>';
      }

      root.innerHTML = '<div class="md-root">' +
        '<div class="md-tabs" role="tablist" aria-label="Model Desk">' + tabs + '</div>' +
        '<div class="md-grid"><section class="md-paper" aria-label="Model sheet">' +
        '<h3>' + esc(D.title) + (S.vm.week ? ' · week ' + esc(S.vm.week) : '') + '</h3>' +
        '<p class="md-say"><b>' + esc(D.mentor) + ':</b> ' + fmt(D.brief) + '</p>' +
        '<div class="md-sheet" aria-live="polite">' + head + '<div style="height:6px"></div>' + rows + '</div>' +
        legend() + '</section>' +
        '<section aria-label="Cards"><h2>Model Desk</h2><p class="md-muted" style="margin:0">The Professor solves your model, not the world. ' + nDone + ' / ' + D.slots.length + ' parts written.</p>' +
        '<p class="md-muted md-how" style="margin:4px 0 0;font-style:italic">How to read this: each box is one part of the model. Pick the card(s) that belong, press Check; the sheet on the left fills in with what you chose. Units: kg, hours, $ per kg, batches.</p>' +
        '<div class="md-prog" aria-hidden="true"><i style="width:' + Math.round(100 * nDone / D.slots.length) + '%"></i></div>' +
        slots + doneBox + '</section></div></div>';
      st.fresh = null;
      wire();
    }

    function legend() {
      if (S.desk === 'cook') {
        var d = S.vm.data || fromView(S.vm.view);
        if (!d) return '<div class="md-legend">This week\'s π̂, D̂, c and I arrive from the market report when the week opens.</div>';
        var parts = [];
        ['HC', 'BR'].forEach(function (p) {
          if (d.prices && d.prices[p] !== undefined) parts.push('π̂<sub>' + p + '</sub> = ' + esc(money(d.prices[p])) + '/kg');
          if (d.demand && d.demand[p] !== undefined) parts.push('D̂<sub>' + p + '</sub> = ' + esc(kg(d.demand[p])));
        });
        if (d.cost) [['SUG_legal', 'SUG,legal'], ['SUG_smugA', 'SUG,smugA'], ['CS', 'CS'], ['FC', 'FC']].forEach(function (k) {
          if (d.cost[k[0]]) parts.push('c<sub>' + k[1] + '</sub> = ' + esc(money(d.cost[k[0]])));
        });
        if (d.stock) ['SUG', 'CS', 'FC', 'SYR'].forEach(function (r) { if (d.stock[r]) parts.push('I<sub>' + r + '</sub> = ' + esc(kg(d.stock[r]))); });
        return parts.length ? '<div class="md-legend"><b>This week</b> · ' + parts.join(' · ') + '</div>' : '';
      }
      return tableau();
    }

    // derive the legend from the PlayerView via RC.gams.bridge.cookData (kg, $) when the controller gives no vm.data
    function fromView(view) {
      if (!view || !(RC.gams && RC.gams.bridge && RC.gams.bridge.cookData)) return null;
      var c;
      try { c = RC.gams.bridge.cookData(view); } catch (e) { return null; }
      if (!c) return null;
      var x100 = function (o) { var r = {}; for (var k in o) r[k] = Math.round(o[k] * 100); return r; };
      return { prices: x100(c.price || {}), demand: x100(c.dem || {}), stock: x100(c.stock || {}),
        cost: { SUG_legal: Math.round((c.rationPrice || 0) * 100), SUG_smugA: Math.round(((c.cost || {}).SUG || 0) * 100), CS: Math.round(((c.cost || {}).CS || 0) * 100), FC: Math.round(((c.cost || {}).FC || 0) * 100) } };
    }

    function tableau() {
      var t = S.vm.ship, st = sess('ship'), dummy = !!st.done.tdum;
      var sup, dem, cost, unit;
      if (t && t.supply && t.demand && t.cost) {
        sup = t.supply.map(function (r) { return { id: r.name || r.id, q: kg(r.q).replace(' kg', '') }; });
        dem = t.demand.map(function (r) { return { id: r.name || r.id, q: kg(r.q).replace(' kg', '') }; });
        cost = t.cost.map(function (row) { return row.map(function (c) { return (Math.round(c) / 100).toFixed(2); }); });
        unit = 'c<sub>ij</sub> in $/kg · a, b in kg';
      } else {
        sup = [{ id: 'N5 FREEZER', q: 'a<sub>1</sub>' }];
        dem = [{ id: 'N1', q: 'b<sub>N1</sub>' }, { id: 'N3', q: 'b<sub>N3</sub>' }, { id: 'N4', q: 'b<sub>N4</sub>' }, { id: 'N12', q: 'b<sub>N12</sub>' }];
        cost = [['47', '63', '27', '52']];
        unit = 'road km from the kitchen at Copper Flats (cost per kg grows with km)';
      }
      var dRow = dummy && shortWeek(S.vm); if (dRow) dummy = false;
      var h = '<table class="md-tbl" aria-label="Transport tableau"><tr><th></th>' + dem.map(function (d) { return '<th>' + esc(d.id) + '</th>'; }).join('') +
        (dummy ? '<th class="md-dum">dummy</th>' : '') + '<th>a<sub>i</sub></th></tr>';
      sup.forEach(function (s, i) {
        h += '<tr><th>' + esc(s.id) + '</th>' + (cost[i] || []).map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') +
          (dummy ? '<td class="md-dum">0</td>' : '') + '<td>' + (/</.test(s.q) ? s.q : esc(s.q)) + '</td></tr>';
      });
      if (dRow) h += '<tr><th class="md-dum">dummy</th>' + dem.map(function () { return '<td class="md-dum">0</td>'; }).join('') + '<td class="md-dum">Σb−Σa</td></tr>';
      h += '<tr><th>b<sub>j</sub></th>' + dem.map(function (d) { return '<td>' + (/</.test(d.q) ? d.q : esc(d.q)) + '</td>'; }).join('') +
        (dummy ? '<td class="md-dum">Σa−Σb</td>' : '') + '<td></td></tr></table>';
      return h + '<div class="md-legend">' + unit + '</div>';
    }

    function feedback(slotId, cls, html) { sess(S.desk).fb[slotId] = { cls: cls, html: html }; }
    function slotOf(id) { return deskOf(S.desk).slots.filter(function (s) { return s.id === id; })[0]; }
    function note(st, s, c) {
      if (st.mistakes.some(function (m) { return m.card === c.id; })) return;
      st.mistakes.push({ slot: s.id, card: c.id, tag: c.tag || null });
    }

    function pick(slotId, cardId) {
      var st = sess(S.desk), s = slotOf(slotId), c = s.cards.filter(function (x) { return x.id === cardId; })[0];
      if (!c || st.done[slotId]) return;
      if (s.kind === 'many') {
        var a = st.chosen[slotId] = st.chosen[slotId] || [], p = a.indexOf(cardId);
        if (p >= 0) a.splice(p, 1); else a.push(cardId);
        st.fb[slotId] = null;
        render(); focus('[data-slot="' + slotId + '"][data-card="' + cardId + '"]');
        return;
      }
      if (c.ok) { st.done[slotId] = true; st.chosen[slotId] = cardId; st.fresh = slotId; feedback(slotId, 'good', '<p>' + fmt(c.why) + '</p>'); }
      else { (st.wrong[slotId] = st.wrong[slotId] || {})[cardId] = true; note(st, s, c); feedback(slotId, 'bad', '<p>' + fmt(c.why) + '</p>'); }
      render(); focusNext(slotId);
    }

    function check(slotId) {
      var st = sess(S.desk), s = slotOf(slotId), a = st.chosen[slotId] || [], msgs = [];
      s.cards.forEach(function (c) {
        var sel = a.indexOf(c.id) >= 0;
        if (sel && !c.ok) { msgs.push('<p>✗ <b>' + fmt(c.text) + '</b>: ' + fmt(c.why) + '</p>'); note(st, s, c); (st.wrong[slotId] = st.wrong[slotId] || {})[c.id] = true; }
      });
      var missing = s.cards.filter(function (c) { return c.ok && a.indexOf(c.id) < 0; });
      if (!msgs.length && missing.length) msgs.push('<p>Still missing a row: ' + fmt(missing[0].miss) + (missing.length > 1 ? ' <i>(' + (missing.length - 1) + ' more)</i>' : '') + '</p>');
      if (msgs.length) {
        st.chosen[slotId] = a.filter(function (id) { return !(st.wrong[slotId] || {})[id]; });
        feedback(slotId, 'bad', msgs.join(''));
      } else {
        st.done[slotId] = true; st.fresh = slotId;
        feedback(slotId, 'good', '<p>' + fmt(s.good || 'Exactly these rows: each one a single resource, in its own unit, pointing the right way.') + '</p>');
      }
      render(); focusNext(slotId);
    }

    function focus(sel) { var el = root.querySelector(sel); if (el && el.focus) el.focus(); }
    function focusNext(slotId) {
      var st = sess(S.desk);
      if (!st.done[slotId]) { focus('#md-slot-' + slotId + ' button:not([disabled])'); return; }
      var nx = deskOf(S.desk).slots.filter(function (s) { return !st.done[s.id]; })[0];
      if (nx) focus('#md-slot-' + nx.id + ' button'); else focus('[data-act]');
    }

    function wire() {
      Array.prototype.forEach.call(root.querySelectorAll('[data-card]'), function (b) {
        b.onclick = function () { pick(b.getAttribute('data-slot'), b.getAttribute('data-card')); };
      });
      Array.prototype.forEach.call(root.querySelectorAll('[data-check]'), function (b) { b.onclick = function () { check(b.getAttribute('data-check')); }; });
      Array.prototype.forEach.call(root.querySelectorAll('[data-tab]'), function (b) {
        b.onclick = function () { S.desk = b.getAttribute('data-tab'); render(); focus('[data-tab="' + S.desk + '"]'); };
      });
      var sg = root.querySelector('[data-act="sign"]');
      if (sg) sg.onclick = function () {
        var st = sess(S.desk);
        st.signed = true;
        render();
        var model = {};
        deskOf(S.desk).slots.forEach(function (s) { model[s.id] = s.cards.filter(function (c) { return c.ok; }).map(function (c) { return c.id; }); });
        cmd('model-done', { desk: S.desk, ok: true, mistakes: st.mistakes.slice(), model: model });
      };
      var ag = root.querySelector('[data-act="again"]');
      if (ag) ag.onclick = function () {
        S.sess[S.desk] = { done: {}, chosen: {}, wrong: {}, fb: {}, mistakes: [], signed: false, fresh: null, practice: true };
        render(); focusNext('');
      };
    }

    render();
    return {
      update: function (v) {
        v = v || {};
        var prev = S.vm; S.vm = v;
        ['cook', 'ship'].forEach(function (id) { if (S.sess[id] && isDone(v, id) && !S.sess[id].practice) S.sess[id].signed = true; });
        if (v.desk && v.desk !== prev.desk && (v.desk === 'cook' || v.desk === 'ship')) S.desk = v.desk;
        render();
      },
      unmount: function () { root.innerHTML = ''; }
    };
  }

  return { mount: mount, fmt: fmt, sheetRows: sheetRows };
})();

if (typeof module !== 'undefined') module.exports = RC.ui.modeldesk;
