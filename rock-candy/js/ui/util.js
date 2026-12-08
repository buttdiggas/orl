/* ROCK CANDY — ui/util.js: shared UI helpers (escaping, formatting, steppers, meters, formula <details>, focus keeping).
 * Pure helpers: string builders + tiny DOM utilities. Never reads sim state.
 *
 *   RC.ui.util.esc(s)                 → HTML-escaped string (also aliased as RC.ui.esc)
 *   RC.ui.util.money(cents, o)        → "$1,234" (o.cents → "$1,234.56", o.sign → "+$12", o.paren → "($12)" for negatives)
 *   RC.ui.util.price(cents)           → "$3.00"  (always 2 decimals; prices per kg)
 *   RC.ui.util.kg(dag)                → "12.5 kg"   kgNum(dag) → "12.5"
 *   RC.ui.util.pct(x, d)              → "96.6%"  (x is a fraction 0..1; never rounds up across a boundary)
 *   RC.ui.util.heatBand(heat)         → {i:0..4, word:'QUIET'|..., color, val:'12.3'}   heat = int tenths 0..1000
 *   RC.ui.util.stepper(o)             → HTML of a role=spinbutton stepper (see bindSteppers)
 *   RC.ui.util.bindSteppers(root, fn) → wires every .rc-step under root; fn(key, value) on change
 *   RC.ui.util.meter(o)               → HTML of a capacity meter row (colour + icon + word)
 *   RC.ui.util.fx(valueHtml, formulaHtml, o) → <details> number with its formula (teaching rule §5.4)
 *   RC.ui.util.on(root, ev, sel, fn)  → delegated listener; returns an off() function
 *   RC.ui.util.keepFocus(root, renderFn) → re-render while keeping the focused [data-fk] element + caret
 *   RC.ui.util.icon(id)               → small inline SVG icon (ok, warn, stop, lock, truck, pan, crate, eye)
 *   RC.ui.util.candy(p, size)         → product icon SVG (uses RC.ui.art.candy if present, else built-in)
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.util = (function () {
  var U = {};

  U.esc = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  U.group = group;

  U.money = function (cents, o) {
    o = o || {};
    if (cents === null || cents === undefined || isNaN(cents)) return '—';
    var neg = cents < 0, a = Math.abs(cents), s;
    if (o.cents) s = '$' + group(Math.floor(a / 100)) + '.' + ('0' + (Math.round(a) % 100)).slice(-2);
    else s = '$' + group(Math.round(a / 100));
    if (neg && o.paren) return '(' + s + ')';
    if (neg) return '−' + s;
    if (o.sign && cents > 0) return '+' + s;
    return s;
  };
  U.price = function (cents) { return U.money(cents, { cents: true }); };
  U.kgNum = function (dag) {
    if (dag === null || dag === undefined || isNaN(dag)) return '—';
    var v = Math.round(dag / 10) / 10;
    var neg = v < 0; v = Math.abs(v);
    var s = group(Math.floor(v)) + '.' + Math.round((v - Math.floor(v)) * 10);
    return (neg ? '−' : '') + s;
  };
  U.kg = function (dag) { return U.kgNum(dag) + ' kg'; };
  U.pct = function (x, d) {
    if (x === null || x === undefined || isNaN(x)) return '—';
    d = d === undefined ? 1 : d;
    var f = Math.pow(10, d), v = Math.floor(x * 100 * f + 1e-9) / f; // floor: 96.66 → 96.6, never rounds up
    return v.toFixed(d) + '%';
  };

  var BANDS = [
    { word: 'QUIET', color: '#f6e7b0' }, { word: 'CHATTER', color: '#f2b705' }, { word: 'SWEEP', color: '#e07b1f' },
    { word: 'MANHUNT', color: '#c8402a' }, { word: 'RAID', color: '#7a1d12' }];
  U.BANDS = BANDS;
  U.heatBand = function (heat) {
    var h = Math.max(0, Math.min(1000, heat | 0)), i = Math.min(4, Math.floor(h / 200));
    return { i: i, word: BANDS[i].word, color: BANDS[i].color, val: (h / 10).toFixed(1) };
  };

  /* Stepper. o = {key, value, min, max, step (default 1), big (PgUp step, default 5*step), label, fmt:'int'|'kg'|'price', unit, disabled}
   * value/min/max/step are in the model unit (int batches, dag, cents). The text box shows the display unit
   * (kg with one decimal for 'kg', dollars with 2 decimals for 'price'). */
  function toDisp(v, fmt) { return fmt === 'kg' ? (Math.round(v / 10) / 10).toFixed(1) : fmt === 'price' ? (v / 100).toFixed(2) : String(v); }
  function fromDisp(s, fmt) {
    var x = parseFloat(String(s).replace(/[$,\s]/g, ''));
    if (isNaN(x)) return null;
    return fmt === 'kg' ? Math.round(x * 100) : fmt === 'price' ? Math.round(x * 100) : Math.round(x);
  }
  U.stepper = function (o) {
    var step = o.step || 1, min = o.min === undefined ? 0 : o.min, max = o.max === undefined || o.max === null ? '' : o.max;
    var dis = o.disabled ? ' disabled' : '';
    return '<div class="rc-step" data-key="' + U.esc(o.key) + '" data-min="' + min + '" data-max="' + max + '" data-step="' + step +
      '" data-big="' + (o.big || step * 5) + '" data-fmt="' + (o.fmt || 'int') + '" data-val="' + o.value + '">' +
      '<button type="button" class="rc-step-b" data-d="-1" aria-label="decrease ' + U.esc(o.label) + '" tabindex="-1"' + dis + '>−</button>' +
      '<input type="text" inputmode="decimal" role="spinbutton" data-fk="st-' + U.esc(o.key) + '" aria-label="' + U.esc(o.label) +
      '" aria-valuenow="' + o.value + '" aria-valuemin="' + min + '"' + (max !== '' ? ' aria-valuemax="' + max + '"' : '') +
      ' value="' + U.esc(toDisp(o.value, o.fmt)) + '"' + dis + '>' +
      (o.unit ? '<span class="rc-step-u">' + U.esc(o.unit) + '</span>' : '') +
      '<button type="button" class="rc-step-b" data-d="1" aria-label="increase ' + U.esc(o.label) + '" tabindex="-1"' + dis + '>+</button></div>';
  };
  U.bindSteppers = function (root, fn) {
    function clampV(el, v) {
      var min = parseFloat(el.dataset.min), max = el.dataset.max === '' ? Infinity : parseFloat(el.dataset.max);
      return Math.max(min, Math.min(max, v));
    }
    function set(el, v) {
      v = clampV(el, v);
      if (v === parseFloat(el.dataset.val)) { el.querySelector('input').value = toDisp(v, el.dataset.fmt); return; }
      el.dataset.val = v;
      el.querySelector('input').value = toDisp(v, el.dataset.fmt);
      fn(el.dataset.key, v);
    }
    var offs = [
      U.on(root, 'click', '.rc-step-b', function (e, b) {
        var el = b.closest('.rc-step'), st = parseFloat(el.dataset.step) * (e.shiftKey ? 5 : 1);
        set(el, parseFloat(el.dataset.val) + st * (+b.dataset.d));
      }),
      U.on(root, 'keydown', '.rc-step input', function (e, inp) {
        var el = inp.closest('.rc-step'), st = parseFloat(el.dataset.step), big = parseFloat(el.dataset.big), v = parseFloat(el.dataset.val), nv = null;
        if (e.key === 'ArrowUp') nv = v + (e.shiftKey ? big : st);
        else if (e.key === 'ArrowDown') nv = v - (e.shiftKey ? big : st);
        else if (e.key === 'PageUp') nv = v + big;
        else if (e.key === 'PageDown') nv = v - big;
        else if (e.key === 'Home') nv = parseFloat(el.dataset.min);
        else if (e.key === 'End' && el.dataset.max !== '') nv = parseFloat(el.dataset.max);
        else if (e.key === 'Enter') { var p = fromDisp(inp.value, el.dataset.fmt); if (p !== null) set(el, p); e.preventDefault(); return; }
        if (nv !== null) { e.preventDefault(); set(el, nv); }
      }),
      U.on(root, 'change', '.rc-step input', function (e, inp) {
        var el = inp.closest('.rc-step'), p = fromDisp(inp.value, el.dataset.fmt);
        if (p === null) inp.value = toDisp(parseFloat(el.dataset.val), el.dataset.fmt); else set(el, p);
      })];
    return function () { offs.forEach(function (f) { f(); }); };
  };

  /* Meter row. o = {label, used, cap, unit, fmtUsed (string), fmtCap (string), shadow (string html, optional), note}
   * status: over (✕ OVER), binding (⛔ BINDING, used ≥ cap with cap>0), ok (✓ slack). */
  U.meter = function (o) {
    var cap = o.cap, used = o.used, frac = cap > 0 ? used / cap : (used > 0 ? 2 : 0);
    var st = used > cap + 1e-9 ? 'over' : (cap > 0 && used >= cap - 1e-9 ? 'bind' : 'ok');
    var word = st === 'over' ? U.icon('stop') + ' OVER' : st === 'bind' ? U.icon('warn') + ' BINDING' : U.icon('ok') + ' slack';
    var w = Math.max(0, Math.min(100, frac * 100));
    return '<div class="rc-meter is-' + st + '" role="group" aria-label="' + U.esc(o.label) + ': ' + U.esc(o.fmtUsed) + ' of ' + U.esc(o.fmtCap) + ', ' + (st === 'over' ? 'over capacity' : st === 'bind' ? 'binding' : 'slack') + '">' +
      '<div class="rc-meter-h"><span class="rc-meter-l">' + U.esc(o.label) + '</span><span class="rc-meter-v mono">' + U.esc(o.fmtUsed) + ' / ' + U.esc(o.fmtCap) + (o.unit ? ' ' + U.esc(o.unit) : '') + '</span>' +
      '<span class="rc-meter-s">' + word + '</span></div>' +
      '<div class="rc-meter-bar" aria-hidden="true"><i style="width:' + w.toFixed(1) + '%"></i>' + (frac > 1 ? '<b style="left:' + (100 / frac).toFixed(1) + '%"></b>' : '') + '</div>' +
      (o.shadow || o.note ? '<div class="rc-meter-x">' + (o.shadow || '') + (o.note ? '<span class="muted">' + U.esc(o.note) + '</span>' : '') + '</div>' : '') + '</div>';
  };

  /* Shadow-price chip: value cents per unit, unit word, explain sentence (plain text). */
  U.chip = function (valueCents, unitLabel, explain) {
    return '<span class="rc-chip" tabindex="0" title="' + U.esc(explain || '') + '"><b>' + U.money(valueCents, { cents: true, sign: true }) + '</b> / ' + U.esc(unitLabel) +
      (explain ? '<span class="rc-chip-tip" role="tooltip">' + U.esc(explain) + '</span>' : '') + '</span>';
  };

  /* A number with its formula. valueHtml and formulaHtml are trusted HTML built by the caller from escaped parts. */
  U.fx = function (valueHtml, formulaHtml, o) {
    o = o || {};
    return '<details class="rc-fx' + (o.cls ? ' ' + o.cls : '') + '"><summary><span class="rc-fx-v">' + valueHtml + '</span><span class="rc-fx-q" aria-hidden="true">ƒ</span><span class="sr-only"> show formula</span></summary>' +
      '<div class="rc-fx-b">' + formulaHtml + '</div></details>';
  };

  U.on = function (root, ev, sel, fn) {
    var h = function (e) {
      var t = e.target && e.target.closest ? e.target.closest(sel) : null;
      if (t && root.contains(t)) fn(e, t);
    };
    root.addEventListener(ev, h);
    return function () { root.removeEventListener(ev, h); };
  };

  U.keepFocus = function (root, render) {
    var a = typeof document !== 'undefined' ? document.activeElement : null, key = null, s = null, e = null;
    if (a && root.contains(a) && a.dataset && a.dataset.fk) {
      key = a.dataset.fk;
      try { s = a.selectionStart; e = a.selectionEnd; } catch (x) { /* not a text input */ }
    }
    var sy = root.scrollTop, open = [];
    Array.prototype.forEach.call(root.querySelectorAll('details'), function (d, i) { if (d.open) open.push(i); });
    render();
    root.scrollTop = sy;
    var ds = root.querySelectorAll('details');
    open.forEach(function (i) { if (ds[i]) ds[i].open = true; });
    if (key) {
      var n = root.querySelector('[data-fk="' + key.replace(/"/g, '\\"') + '"]');
      if (n) { n.focus({ preventScroll: true }); try { if (s !== null) n.setSelectionRange(s, e); } catch (x) { /* ignore */ } }
    }
  };

  var ICONS = {
    ok: '<path d="M4 12.5 9.5 18 20 6.5" fill="none" stroke-width="3"/>',
    warn: '<path d="M12 3 22 20H2Z" fill="#f2b705"/><path d="M12 9v5M12 16.5v.5" stroke-width="2.6"/>',
    stop: '<path d="M8 2h8l6 6v8l-6 6H8l-6-6V8Z" fill="#c8402a"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="#f3e9d2" stroke-width="2.6"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2" fill="#f3e9d2"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none"/>',
    truck: '<path d="M2 6h12v10H2Z M14 9h4l3 4v3h-7Z" fill="#f3e9d2"/><circle cx="6" cy="18" r="2" fill="#1a1612"/><circle cx="17" cy="18" r="2" fill="#1a1612"/>',
    pan: '<path d="M3 11h14v4a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z M17 12h5" fill="#b8572f"/><path d="M7 8c0-2 2-2 2-4M11 8c0-2 2-2 2-4" fill="none"/>',
    crate: '<path d="M3 6h18v14H3Z" fill="#e8c170"/><path d="M3 6l18 14M21 6 3 20" fill="none" stroke-width="1.6"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" fill="#f3e9d2"/><circle cx="12" cy="12" r="3" fill="#1a1612"/>',
    radio: '<rect x="3" y="8" width="18" height="13" rx="2" fill="#1f6f6b"/><path d="M7 8 17 3" fill="none"/><circle cx="9" cy="14.5" r="2.5" fill="#f3e9d2"/>'
  };
  U.icon = function (id) {
    return '<svg class="rc-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g stroke="#1a1612" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + (ICONS[id] || '') + '</g></svg>';
  };

  U.candy = function (p, size) {
    size = size || 40;
    if (RC.ui.art && typeof RC.ui.art.candy === 'function') {
      try { var s = RC.ui.art.candy(p, size); if (s) return s; } catch (x) { /* fall back */ }
    }
    var g;
    if (p === 'BR') g = '<path d="M32 61V20" stroke-width="7"/><path d="M32 61V20" stroke="#e8c170" stroke-width="3"/><path d="M22 12 32 5l10 7 3 16-4 16-9 5-9-5-4-16Z" fill="#4fc3e8" stroke-width="3"/><path d="M32 5v44M22 12l10 10 10-10M19 28l13 6 13-6" fill="none" stroke-width="1.5" opacity=".6"/><path d="M24 15l5-3-2 14Z" fill="#e6f8ff" stroke="none"/>';
    else g = '<path d="M14 32 3 22v20Z M50 32l11-10v20Z" fill="#f3e9d2" stroke-width="3"/><circle cx="32" cy="32" r="18" fill="#f2b705" stroke-width="3"/><path d="M20 26 38 46" stroke="#c8402a" stroke-width="4"/><path d="M24 22a12 12 0 0 1 8-3" fill="none" stroke="#fff" stroke-width="3"/>';
    return '<svg class="rc-candy" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" role="img" aria-label="' + (p === 'BR' ? 'Blue rock candy' : 'Hard candy') + '"><g stroke="#1a1612" stroke-linejoin="round" stroke-linecap="round">' + g + '</g></svg>';
  };

  return U;
})();
RC.ui.esc = RC.ui.esc || RC.ui.util.esc;
if (typeof module !== 'undefined') module.exports = RC.ui.util;
