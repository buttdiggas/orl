/* ROCK CANDY — Notebook: the player's GAMS script for the cook desk (owner: learning agent).
   Editor with line numbers, Tab = 4 spaces (Esc then Tab leaves the editor), Ctrl+Enter runs.

   RC.ui.notebook.mount(root, vm, cmd) → { update(vm), unmount() }
   vm = {
     desk:      'cook',                       // only desk in M0
     src:       string | null,                // saved script; null/undefined → RC.gams.templates.cook (or vm.template)
     template:  string?,                      // optional override of the starter
     prelude:   string?,                      // optional: the generated `$include week` data, shown read-only
     running:   bool?,                        // show a busy state on Run
     output:    [ {c:'err'|'ok'|'', s:string} | string ] | null,    // listing lines from RC.gams.bridge.run().out
     errors:    [ {code:int, line:int, msg:string} ],               // bridge errors (first is explained in plain language)
     warnings:  [ string ],
     status:    'optimal'|'infeasible'|'unbounded'|'limit'|… ,       // solve status if a solve ran
     obj:       number?,                      // objective value ($) if solved
     fragment:  { cook:[{k,p,batches}], buy:[{item,src,q:dag}] } | null,   // what the script would cook/buy
     canApply:  bool?,                        // default: true when fragment present and no errors
     applied:   bool?                         // the fragment is this week's cook plan
   }
   Also accepted (controller shape): vm.result = { ok, out, errors, warnings, fragment, solve:{status,obj}, prelude } instead of the flat fields;
   errors may be plain strings, out may be one string.
   cmd('notebook-edit', {src})  (debounced on typing, and right before every run)
   cmd('notebook-run', src)     cmd('notebook-apply')
   See design/VM_M0_learning.md. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};

RC.ui.notebook = (function () {
  'use strict';

  function esc(s) {
    if (RC.ui.esc) return RC.ui.esc(s);
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function kg(d) { return (Math.round(+d) / 100).toFixed(1); }
  function dollars(x) { var n = +x; return isFinite(n) ? '$' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : String(x); }

  var FALLBACK =
    '* cook.gms — your cook plan for this week.\n' +
    '* (The starter template is not loaded yet; this is a bare skeleton.)\n' +
    '* $include week  provides the sets and parameters of this week.\n\n' +
    '* 1. Variables: batches per product, purchases per ingredient and source\n\n' +
    '* 2. Objective: forecast revenue minus ingredient cost (a FREE variable)\n\n' +
    '* 3. Equations: stove, crew, tanks, sugar ration, ingredient balances (incl. syrup)\n\n' +
    '* 4. model ... /all/ ;  solve ... maximizing ... using mip ;\n\n' +
    '* 5. display the objective and the batches (.L) and the shadow prices (.M)\n';

  var NAMES = { HC: 'Hard candy', BR: 'Blue rock candy', SUG: 'Sugar', CS: 'Corn syrup', FC: 'Flavour kit', SYR: 'BR syrup' };
  var SRC = { legal: 'legal ration', smugA: 'Smuggler A', grocery: 'grocery' };

  var CSS =
    '.nb-root{--nb-ink:var(--ink,#1a1612);--nb-bone:var(--bone,#f3e9d2);--nb-sun:var(--sun,#f2b705);--nb-teal:var(--teal,#1f6f6b);--nb-tealD:var(--teal-d,#0e3b3d);' +
    '--nb-night:var(--night,#141a2e);--nb-chili:var(--chili,#c8402a);--nb-crystal:var(--crystal,#4fc3e8);--nb-moon:var(--moon,#b9ad94);' +
    'font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:var(--nb-bone);background:var(--nb-night);padding:16px;border-radius:10px;line-height:1.45}' +
    '.nb-root h2,.nb-root h3{font-family:"Big Shoulders Display",Oswald,Impact,"Arial Narrow",sans-serif;font-weight:800;letter-spacing:.02em;text-transform:uppercase;line-height:1.05;margin:0 0 6px}' +
    '.nb-root h2{font-size:1.75rem;color:var(--nb-sun)}.nb-root h3{font-size:1.05rem;color:var(--nb-bone)}' +
    '.nb-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}@media(max-width:900px){.nb-grid{grid-template-columns:minmax(0,1fr)}}' +
    '.nb-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px}' +
    '.nb-file{font:600 14px "IBM Plex Mono",Consolas,monospace;background:var(--nb-bone);color:var(--nb-ink);border:2px solid var(--nb-ink);border-bottom:none;border-radius:6px 6px 0 0;padding:4px 12px;display:inline-block}' +
    '.nb-ed{display:flex;background:#fffaf0;border:3px solid var(--nb-ink);border-radius:0 6px 6px 6px;height:clamp(340px,58vh,620px);overflow:hidden;box-shadow:5px 5px 0 rgba(0,0,0,.45)}' +
    '.nb-gut{flex:0 0 auto;min-width:3.2em;padding:10px 8px 10px 6px;text-align:right;font:14px/1.6 "IBM Plex Mono",ui-monospace,Consolas,monospace;color:#8a7f6a;background:#efe3c6;border-right:2px solid #d8c9a6;overflow:hidden;white-space:pre;user-select:none}' +
    '.nb-gut .e{color:#fff;background:var(--nb-chili);border-radius:3px;padding:0 3px}' +
    '.nb-code{flex:1;border:0;outline:0;resize:none;padding:10px 12px;font:14px/1.6 "IBM Plex Mono",ui-monospace,Consolas,monospace;color:var(--nb-ink);background:transparent;white-space:pre;overflow:auto;tab-size:4}' +
    '.nb-ed:focus-within{outline:3px solid var(--nb-crystal);outline-offset:2px}' +
    '.nb-hint{color:var(--nb-moon);font-size:13.5px;margin:6px 0 0}' +
    '.nb-btn{font:800 16px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.04em;text-transform:uppercase;background:var(--nb-sun);color:var(--nb-ink);border:2px solid var(--nb-ink);border-radius:6px;padding:8px 16px;cursor:pointer;box-shadow:4px 4px 0 #000}' +
    '.nb-btn:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #000}.nb-btn[disabled]{opacity:.5;cursor:not-allowed;transform:none}' +
    '.nb-btn.ghost{background:transparent;color:var(--nb-bone);border-color:var(--nb-moon);box-shadow:none}.nb-btn:focus-visible{outline:3px solid var(--nb-crystal);outline-offset:2px}' +
    '.nb-con{background:#0b0f1c;border:2px solid #000;border-radius:6px;padding:10px 12px;font:13.5px/1.5 "IBM Plex Mono",ui-monospace,Consolas,monospace;max-height:240px;overflow:auto;white-space:pre-wrap;color:#d9d2c0}' +
    '.nb-con .err{color:#ff8a6b}.nb-con .ok{color:#8fe3b0}.nb-con .muted{color:var(--nb-moon)}' +
    '.nb-panel{background:var(--nb-tealD);border:2px solid rgba(243,233,210,.25);border-radius:8px;padding:10px 12px;margin-top:12px}' +
    '.nb-panel.bad{border-color:#ff8a6b}.nb-panel.good{border-color:#8fc06a}' +
    '.nb-tag{display:inline-block;font:600 12px "IBM Plex Mono",Consolas,monospace;background:var(--nb-bone);color:var(--nb-ink);border-radius:4px;padding:1px 7px;margin-bottom:6px}' +
    '.nb-tag.red{background:var(--nb-chili);color:#fff}.nb-tag.teal{background:var(--nb-crystal);color:var(--nb-ink)}' +
    '.nb-panel code{font-family:"IBM Plex Mono",Consolas,monospace;background:rgba(0,0,0,.3);padding:0 4px;border-radius:3px}' +
    '.nb-say{font:600 16px Caveat,"Comic Sans MS",cursive;color:var(--nb-sun);margin:4px 0 0}' +
    '.nb-frag{width:100%;border-collapse:collapse;font:14px "IBM Plex Mono",Consolas,monospace;font-variant-numeric:tabular-nums;background:var(--nb-bone);color:var(--nb-ink);margin:6px 0}' +
    '.nb-frag th,.nb-frag td{border:1.5px solid var(--nb-ink);padding:3px 8px;text-align:left}.nb-frag td.n{text-align:right}.nb-frag th{background:#e6cf9a}' +
    '.nb-root details{margin-top:12px}.nb-root summary{cursor:pointer;color:var(--nb-moon)}' +
    '.nb-pre{font:12.5px/1.5 "IBM Plex Mono",Consolas,monospace;background:#0b0f1c;color:#d9d2c0;padding:8px 10px;border-radius:6px;max-height:220px;overflow:auto;white-space:pre}' +
    '.nb-muted{color:var(--nb-moon);font-size:14px}';

  function injectCss() {
    if (typeof document === 'undefined' || document.getElementById('nb-style')) return;
    var st = document.createElement('style');
    st.id = 'nb-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function template(vm) {
    if (vm && typeof vm.template === 'string' && vm.template) return vm.template;
    var t = RC.gams && RC.gams.templates && RC.gams.templates.cook;
    if (typeof t === 'function') { try { t = t(); } catch (e) { t = null; } }
    return typeof t === 'string' && t ? t : FALLBACK;
  }

  function lineOf(o) {
    if (o === null || o === undefined) return { c: '', s: '' };
    if (typeof o === 'string') return { c: /^\*\*\*|error/i.test(o) ? 'err' : '', s: o };
    return { c: o.c || o.cls || o['class'] || '', s: o.s !== undefined ? o.s : (o.text !== undefined ? o.text : String(o.msg || '')) };
  }

  function firstError(errors) {
    var e = errors[0];
    for (var k = 1; k < errors.length; k++) if (errors[k].line && (!e.line || errors[k].line < e.line)) e = errors[k];
    return e;
  }

  function explainStatus(st) {
    st = String(st || '');
    if (/infeas/i.test(st)) return 'No plan satisfies every row. Check the directions (=L= for capacities), the ration bound, and that the balances put purchases and syrup on the supply side.';
    if (/unbound/i.test(st)) return 'The objective can grow forever: a variable is missing "positive", a capacity row is missing, or you maximise a cost.';
    if (/limit|time/i.test(st)) return 'The solver stopped at its budget. The plan shown is the best found so far; a tighter model (fewer integer variables) solves faster.';
    return 'The solver did not finish normally (' + st + ').';
  }

  // Accept the flat shape above or the controller's {result:{ok,out,errors,warnings,fragment,solve,prelude}}.
  function norm(vm) {
    vm = vm || {};
    var r = vm.result, o = {};
    for (var k in vm) o[k] = vm[k];
    if (r && vm.output === undefined) {
      o.output = r.out; o.errors = r.errors; o.warnings = r.warnings; o.fragment = r.ok === false ? null : (r.fragment || null);
      if (r.solve) { o.status = r.solve.status; o.obj = r.solve.obj; }
      if (r.prelude && !o.prelude) o.prelude = r.prelude;
    }
    if (typeof o.output === 'string') o.output = o.output ? o.output.split('\n') : [];
    o.errors = (o.errors || []).map(function (e) { return typeof e === 'string' ? { code: 0, line: 0, msg: e } : e; });
    return o;
  }

  function mount(root, vm, cmd) {
    injectCss();
    vm = norm(vm);
    cmd = cmd || function () {};
    var S = { vm: vm, src: (typeof vm.src === 'string' && vm.src) ? vm.src : template(vm), lastVmSrc: vm.src, saveT: null, escMode: false };

    root.innerHTML = '<div class="nb-root"><div class="nb-grid">' +
      '<section aria-label="Editor"><div class="nb-bar"><div><h2>The Notebook</h2>' +
      '<p class="nb-muted" style="margin:0">Your GAMS runs on this week\'s data. It solves your model — not the world.</p>' +
      '<p class="nb-muted nb-how" style="margin:4px 0 0;font-style:italic">How to read this: fill in the TODO lines (units: kg, hours, $ per kg, $ per batch), press Run; the listing shows what the solver did, the green box below says in plain words what the plan would cook, and only “Use as this week’s cook plan” changes your desk.</p></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="nb-btn" id="nb-run">Run ▸</button><button class="nb-btn ghost" id="nb-reset">Reset to template</button></div></div>' +
      '<span class="nb-file">cook.gms</span><div class="nb-ed"><div class="nb-gut" id="nb-gut" aria-hidden="true"></div>' +
      '<textarea class="nb-code" id="nb-code" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="GAMS code editor. Tab inserts 4 spaces; press Escape then Tab to leave. Ctrl+Enter runs."></textarea></div>' +
      '<p class="nb-hint">Ctrl+Enter runs · Tab inserts 4 spaces · Esc, then Tab leaves the editor · <code>$include week</code> brings in this week\'s sets and parameters</p>' +
      '<div id="nb-data"></div></section>' +
      '<section aria-label="Output"><h3>Listing</h3><div class="nb-con" id="nb-out" role="log" aria-live="polite"></div>' +
      '<div class="nb-panel" id="nb-tr"></div><div class="nb-panel" id="nb-frag"></div></section>' +
      '</div></div>';

    var ta = root.querySelector('#nb-code'), gut = root.querySelector('#nb-gut');
    ta.value = S.src;

    function errLines() {
      var m = {};
      (S.vm.errors || []).forEach(function (e) { if (e && e.line) m[e.line] = true; });
      return m;
    }
    function gutter() {
      var n = ta.value.split('\n').length, em = errLines(), h = '';
      for (var i = 1; i <= n; i++) h += (em[i] ? '<span class="e">' + i + '</span>' : i) + '\n';
      gut.innerHTML = h + '\n\n';
      gut.scrollTop = ta.scrollTop;
    }
    function save() {
      clearTimeout(S.saveT);
      S.saveT = setTimeout(function () { cmd('notebook-edit', { src: ta.value }); }, 600);
    }
    function run() {
      S.src = ta.value;
      clearTimeout(S.saveT);
      root.querySelector('#nb-out').innerHTML = '<span class="muted">Compiling…</span>';
      cmd('notebook-edit', { src: ta.value });
      cmd('notebook-run', ta.value);
    }

    ta.addEventListener('scroll', function () { gut.scrollTop = ta.scrollTop; });
    ta.addEventListener('input', function () { S.src = ta.value; gutter(); save(); });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { S.escMode = true; return; }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); return; }
      if (e.key === 'Tab' && !S.escMode && !e.shiftKey && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        var a = ta.selectionStart, b = ta.selectionEnd;
        ta.value = ta.value.slice(0, a) + '    ' + ta.value.slice(b);
        ta.selectionStart = ta.selectionEnd = a + 4;
        S.src = ta.value; gutter(); save();
        return;
      }
      S.escMode = false;
    });
    root.querySelector('#nb-run').onclick = run;
    var rb = root.querySelector('#nb-reset'), armed = false, armT = null;
    rb.onclick = function () {
      var tpl = template(S.vm);
      if (ta.value !== tpl && !armed) {
        armed = true; rb.textContent = 'Click again to discard your code';
        armT = setTimeout(function () { armed = false; rb.textContent = 'Reset to template'; }, 3000);
        return;
      }
      clearTimeout(armT); armed = false; rb.textContent = 'Reset to template';
      ta.value = S.src = tpl; gutter(); save(); ta.focus();
    };

    function renderOut() {
      var v = S.vm, out = root.querySelector('#nb-out');
      var lines = v.output;
      if (v.running) { out.innerHTML = '<span class="muted">Compiling…</span>'; }
      else if (!lines || !lines.length) {
        out.innerHTML = '<span class="muted">The kitchen computer is waiting. Press Run (Ctrl+Enter).</span>';
      } else {
        out.innerHTML = '';
        lines.forEach(function (o) {
          var l = lineOf(o), d = document.createElement('div');
          if (l.c) d.className = l.c;
          d.textContent = l.s;
          out.appendChild(d);
        });
        out.scrollTop = 0;
      }
      root.querySelector('#nb-run').disabled = !!v.running;
    }

    function renderExplain() {
      var v = S.vm, tr = root.querySelector('#nb-tr'), L = RC.content && RC.content.lessons, errs = v.errors || [];
      var src = ta.value;
      tr.className = 'nb-panel';
      if (errs.length) {
        var e = firstError(errs), code = e.code, srcLine = e.line ? (src.split('\n')[e.line - 1] || '') : '';
        var plain = (L && L.gamsErrors && L.gamsErrors[code]) || (e.msg ? 'GAMS says: ' + e.msg + '. Read the first error; later ones often follow from it.' : 'Read the first error in the listing; later ones often follow from it.');
        tr.className = 'nb-panel bad';
        if (!code && e.msg && /infeasible|unbounded|not solved/i.test(e.msg)) plain = explainStatus(e.msg) + ' (' + e.msg + ')';
        tr.innerHTML = '<span class="nb-tag red">In plain words' + (code ? ' · Error ' + esc(code) : '') + (e.where ? ' · ' + esc(e.where) : '') + '</span>' +
          (e.line ? '<p style="margin:4px 0">Line ' + esc(e.line) + ': <code>' + esc(srcLine.trim()) + '</code></p>' : '') +
          '<p style="margin:4px 0">' + esc(plain) + '</p>' +
          (e.msg && L && L.gamsErrors && L.gamsErrors[code] ? '<p class="nb-muted" style="margin:0">GAMS: ' + esc(e.msg) + '</p>' : '') +
          (errs.length > 1 ? '<p class="nb-muted" style="margin:4px 0 0">' + (errs.length - 1) + ' more error(s). They often vanish once this one is fixed.</p>' : '') +
          '<p class="nb-muted" style="margin:4px 0 0">If the script fails at the Monday tick, last week\'s plan is re-used and repaired — nothing explodes.</p>';
      } else if (v.status && !/optimal|integer|ok/i.test(String(v.status))) {
        tr.className = 'nb-panel bad';
        tr.innerHTML = '<span class="nb-tag red">In plain words · ' + esc(v.status) + '</span><p style="margin:4px 0">' + esc(explainStatus(v.status)) + '</p>';
      } else if (v.output && v.output.length && !v.fragment) {
        tr.innerHTML = '<span class="nb-tag teal">In plain words</span><p style="margin:4px 0">Compiled cleanly, but no cook plan came out. Did you <code>solve</code> the model, and do the batch variables carry the names the week data expects?</p>';
      } else if (v.fragment) {
        tr.className = 'nb-panel good';
        tr.innerHTML = '<span class="nb-tag teal">Solved</span><p style="margin:4px 0">' + (v.obj !== undefined && v.obj !== null ? 'Objective ' + esc(dollars(v.obj)) + ' — what your model thinks the week is worth. ' : '') +
          'The post-mortem will compare it with what the market actually pays.</p>' +
          '<p class="nb-say">Ben: "A model that compiles is not yet a model that is right. I love the compiler. I just do not believe it."</p>';
      } else {
        tr.innerHTML = '<span class="nb-tag">In plain words</span><p class="nb-muted" style="margin:4px 0">After a run, errors and solver messages are explained here.</p>';
      }
      if (v.warnings && v.warnings.length) {
        tr.innerHTML += '<ul style="margin:6px 0 0;padding-left:18px">' + v.warnings.map(function (w) { return '<li>' + esc(typeof w === 'string' ? w : (w.text || w.msg || JSON.stringify(w))) + '</li>'; }).join('') + '</ul>';
      }
    }

    function renderFrag() {
      var v = S.vm, box = root.querySelector('#nb-frag'), f = v.fragment;
      if (!f) { box.innerHTML = '<h3>What the script would cook</h3><p class="nb-muted" style="margin:0">Run the script to preview its plan.</p>'; return; }
      var cook = (f.cook || []).filter(function (c) { return c && c.batches; });
      var buy = (f.buy || []).filter(function (b) { return b && b.q; });
      var h = '<h3>What the script would cook</h3>';
      h += cook.length ? '<table class="nb-frag"><tr><th>Kitchen</th><th>Product</th><th>Batches</th></tr>' + cook.map(function (c) {
        return '<tr><td>' + esc(c.k) + '</td><td>' + esc(NAMES[c.p] || c.p) + '</td><td class="n">' + esc(c.batches) + '</td></tr>';
      }).join('') + '</table>' : '<p class="nb-muted">No batches: the script cooks nothing this week.</p>';
      if (buy.length) h += '<table class="nb-frag"><tr><th>Buy</th><th>From</th><th>kg</th></tr>' + buy.map(function (b) {
        return '<tr><td>' + esc(NAMES[b.item] || b.item) + '</td><td>' + esc(SRC[b.src] || b.src) + '</td><td class="n">' + esc(kg(b.q)) + '</td></tr>';
      }).join('') + '</table>';
      var can = v.canApply !== undefined ? !!v.canApply : !(v.errors && v.errors.length);
      h += v.applied ? '<p><span class="nb-tag teal">This is this week\'s cook plan</span></p>' :
        '<button class="nb-btn" id="nb-apply"' + (can ? '' : ' disabled') + '>Use as this week\'s cook plan</button>' +
        (can ? '' : '<p class="nb-muted" style="margin:6px 0 0">Fix the errors above before using this plan.</p>');
      box.innerHTML = h;
      var ap = box.querySelector('#nb-apply');
      if (ap) ap.onclick = function () { cmd('notebook-apply'); };
    }

    function renderData() {
      var d = root.querySelector('#nb-data');
      d.innerHTML = S.vm.prelude ? '<details><summary>This week\'s data (<code>$include week</code>, read-only)</summary><pre class="nb-pre"></pre></details>' : '';
      if (S.vm.prelude) d.querySelector('pre').textContent = S.vm.prelude;
    }

    function renderAll() { gutter(); renderOut(); renderExplain(); renderFrag(); renderData(); }
    renderAll();

    return {
      update: function (v) {
        v = norm(v);
        S.vm = v;
        if (typeof v.src === 'string' && v.src && v.src !== S.lastVmSrc && v.src !== ta.value) { ta.value = S.src = v.src; gutter(); }
        S.lastVmSrc = v.src;
        renderAll();
      },
      unmount: function () { clearTimeout(S.saveT); root.innerHTML = ''; }
    };
  }

  return { mount: mount, template: template };
})();

if (typeof module !== 'undefined') module.exports = RC.ui.notebook;
