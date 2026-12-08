/* ROCK CANDY — ui/shell.js: the app frame. Top bar (crew, week, cash, heat radio scanner, nav tabs),
 * a stage element where the controller mounts the active screen, and a bottom tab bar on phones (<720px).
 *
 * mount(root, vm, cmd) → {update(vm), unmount(), stage:HTMLElement}
 *   The shell never re-renders `stage`; mount the active screen into handle.stage (or root.querySelector('.rc-stage')).
 *
 * VM (ShellVM):
 * {
 *   crew:    'Blue Sky Confections',         // operation name (player-entered: escaped)
 *   player:  'Walter' | null,                  // optional second line
 *   week:    3,  weeks: 12 | null,           // season length optional
 *   cash:    1234500,                        // cents
 *   cashDelta: -12000 | null,                // cents vs last week (optional)
 *   heat:    235,                            // int tenths 0..1000  (23.5 / 100)
 *   heatDelta: 40 | null,                    // tenths vs last week (optional)
 *   chatter: 'units seen near Las Brasas…' | null,   // one scanner line (optional)
 *   tab:     'hq'|'cook'|'ship'|'notebook'|'report', // active tab
 *   tabs:    [{id:'hq', label:'HQ', done:false, locked:false, alert:false, why:''}] | null,  // optional; default = the 5 tabs
 *   end:     {enabled:true, label:'END WEEK', why:'Cook plan missing'} | null,   // END WEEK stamp button (hidden if null)
 *   reportPending: false,                    // true → Report tab gets a ! badge
 *   mode: 'game' | 'title'                   // 'title' → only the wordmark (no week/cash/heat/tabs before a season exists)
 * }
 * Intents: cmd('nav', tabId) ; cmd('end-week')
 * Keys (outside text fields): H hq, 1 cook, 2 ship, N notebook, R report, Ctrl+Enter = END WEEK (if enabled).
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.shell = (function () {
  var DEFAULT_TABS = [
    { id: 'hq', label: 'HQ' }, { id: 'cook', label: 'Cook' }, { id: 'ship', label: 'Ship' },
    { id: 'notebook', label: 'Notebook' }, { id: 'report', label: 'Report' }];
  var TAB_ICON = { hq: 'eye', cook: 'pan', ship: 'truck', notebook: 'crate', report: 'radio' };

  var BAND_TXT = ['Quiet', 'Chatter', 'Sweep', 'Manhunt', 'Raid'];
  function scanner(vm) {
    var U = RC.ui.util, b = U.heatBand(vm.heat || 0), seg = '', word = BAND_TXT[b.i], whole = Math.round((vm.heat || 0) / 10);
    for (var i = 0; i < 5; i++) seg += '<i class="' + (i <= b.i && (vm.heat || 0) > 0 ? 'on' : '') + '" style="' + (i <= b.i && (vm.heat || 0) > 0 ? 'background:' + U.BANDS[i].color : '') + '"></i>';
    var d = vm.heatDelta ? ' <span class="rc-scan-d">' + (vm.heatDelta > 0 ? '+' : '−') + Math.abs(vm.heatDelta / 10).toFixed(1) + ' this week</span>' : '';
    var bands = BAND_TXT.map(function (w, k) { return '<li' + (k === b.i ? ' class="is-on"' : '') + '><i style="background:' + U.BANDS[k].color + '"></i>' + (k * 20) + '–' + (k * 20 + 20) + ' ' + w + '</li>'; }).join('');
    return '<details class="rc-scan"><summary aria-label="SEA heat ' + whole + ' out of 100, ' + word + '. Show what heat means.">' +
      '<span class="rc-scan-seg" aria-hidden="true">' + seg + '</span>' +
      '<span class="rc-scan-w">SEA heat <b class="mono">' + whole + ' / 100</b> · ' + word + d + '</span><span class="rc-scan-q" aria-hidden="true">?</span></summary>' +
      '<div class="rc-scan-pop"><p><b>Heat</b> = how much attention the Sugar Enforcement Administration pays to your crew, 0 to 100.</p>' +
      '<p><b>Raises it:</b> kg sold (more in busy towns), loaded trips on watched roads (checkpoints the most), the kitchen staying parked in one place, black-market sugar.</p>' +
      '<p><b>Lowers it:</b> 30% of it fades every week.</p><p><b>What it does:</b> higher bands bring SEA sweeps and raids (no raids in this first version, the meter is a warning).</p>' +
      '<ul class="rc-scan-bands">' + bands + '</ul>' + (vm.chatter ? '<p class="mono small">Police radio: “' + U.esc(vm.chatter) + '”</p>' : '') + '</div></details>';
  }

  function tabsHtml(vm, cls) {
    var U = RC.ui.util, tabs = vm.tabs || DEFAULT_TABS;
    return '<nav class="' + cls + '" aria-label="Desks">' + tabs.map(function (t) {
      var alert = t.alert || (t.id === 'report' && vm.reportPending);
      return '<button type="button" class="rc-tab' + (t.id === vm.tab ? ' is-on' : '') + (t.locked ? ' is-locked' : '') + '" data-tab="' + U.esc(t.id) + '"' +
        (t.id === vm.tab ? ' aria-current="page"' : '') + (t.locked ? ' aria-disabled="true" title="' + U.esc(t.why || 'Locked') + '"' : '') + '>' +
        U.icon(t.locked ? 'lock' : (TAB_ICON[t.id] || 'crate')) + '<span>' + U.esc(t.label) + '</span>' +
        (t.done ? '<span class="rc-tab-ok" aria-label="done">✓</span>' : '') + (alert ? '<span class="rc-tab-alert" aria-label="needs attention">!</span>' : '') + '</button>';
    }).join('') + '</nav>';
  }

  function fxBtn() { var V = RC.ui.vfx; return V && V.toggleHtml ? V.toggleHtml() : ''; }   // Reduce effects switch (ui/vfx.js)
  function isTitle(vm) { return !!vm && (vm.mode === 'title' || vm.stats === false); }   // stats:false (pre-season) = title mode

  function barHtml(vm) {
    var U = RC.ui.util;
    if (isTitle(vm)) return '<div class="rc-bar-in"><div class="rc-logo"><span class="rc-logo-t"><b>ROCK CANDY</b><small>Mesa Dulce County, 2009</small></span></div>' + fxBtn() + '</div>';
    var wk = 'WEEK ' + (vm.week || 0) + (vm.weeks ? '/' + vm.weeks : '');
    var cd = vm.cashDelta ? '<span class="rc-delta ' + (vm.cashDelta < 0 ? 'neg' : 'pos') + '">' + (vm.cashDelta < 0 ? '▼ ' : '▲ ') + U.money(vm.cashDelta, { sign: true }) + '</span>' : '';
    var end = vm.end ? '<button type="button" class="btn stamp rc-end" data-end="1"' + (vm.end.enabled ? '' : ' aria-disabled="true"') +
      ' title="' + U.esc(vm.end.enabled ? 'Resolve the week (Ctrl+Enter)' : (vm.end.why || '')) + '">' + U.esc(vm.end.label || 'END WEEK') + ' ▶</button>' : '';
    return '<div class="rc-bar-in">' +
      '<div class="rc-logo"><svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1a1612" stroke-width="3" stroke-linejoin="round"><path d="M22 12 32 5l10 7 3 16-4 16-9 5-9-5-4-16Z" fill="#4fc3e8"/><path d="M24 15l5-3-2 14Z" fill="#e6f8ff" stroke="none"/></g></svg>' +
      '<span class="rc-logo-t"><b>' + U.esc(vm.crew || 'ROCK CANDY') + '</b>' + (vm.player ? '<small>' + U.esc(vm.player) + '</small>' : '') + '</span></div>' +
      '<div class="rc-stat rc-stat-wk mono" aria-label="' + wk + '">' + wk + '</div>' +
      '<div class="rc-stat mono" aria-label="cash ' + U.money(vm.cash) + '"><span class="rc-stat-k">CASH</span> <b>' + U.money(vm.cash) + '</b>' + cd + '</div>' +
      scanner(vm) + tabsHtml(vm, 'rc-tabs rc-tabs-top') + end + fxBtn() + '</div>' +
      (vm.end && !vm.end.enabled && vm.end.why ? '<div class="rc-bar-why">' + U.icon('warn') + ' ' + U.esc(vm.end.why) + '</div>' : '');
  }

  function mount(root, vm, cmd) {
    root.classList.add('rc-shell');
    root.innerHTML = '<a class="sr-only sr-focusable" href="#rc-stage">Skip to desk</a><header class="rc-bar" role="banner"></header>' +
      '<main class="rc-stage" id="rc-stage" tabindex="-1"></main><footer class="rc-bottom"></footer>';
    var bar = root.querySelector('.rc-bar'), bottom = root.querySelector('.rc-bottom'), stage = root.querySelector('.rc-stage');
    var cur = vm;
    function render() {
      root.classList.toggle('is-title', isTitle(cur));
      var wasOpen = !!bar.querySelector('details.rc-scan[open]');
      bar.innerHTML = barHtml(cur);
      if (wasOpen) { var dd = bar.querySelector('details.rc-scan'); if (dd) dd.open = true; }
      bottom.innerHTML = isTitle(cur) ? '' : tabsHtml(cur, 'rc-tabs rc-tabs-bottom') + (cur.end ? '<button type="button" class="btn stamp rc-end rc-end-m" data-end="1"' + (cur.end.enabled ? '' : ' aria-disabled="true"') + '>' + RC.ui.util.esc(cur.end.label || 'END WEEK') + ' ▶</button>' : '');
    }
    function click(e) {
      var t = e.target.closest('[data-tab],[data-end],[data-fx]');
      if (!t || !root.contains(t) || stage.contains(t)) return;
      if (t.dataset.fx) { if (RC.ui.vfx) RC.ui.vfx.toggle(); render(); var nb = bar.querySelector('[data-fx]'); if (nb) nb.focus(); return; }
      if (t.dataset.tab) {
        if (t.getAttribute('aria-disabled') === 'true') return;
        cmd('nav', t.dataset.tab);
      } else if (t.dataset.end) {
        if (t.getAttribute('aria-disabled') === 'true') return;
        cmd('end-week');
      }
    }
    function key(e) {
      var a = document.activeElement, typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
      if (!isTitle(cur) && e.key === 'Enter' && (e.ctrlKey || e.metaKey) && cur.end && cur.end.enabled) { e.preventDefault(); cmd('end-week'); return; }
      if (isTitle(cur)) return;
      if (e.key === 'Escape') { var dd = bar.querySelector('details[open]'); if (dd) dd.open = false; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      var map = { h: 'hq', H: 'hq', '1': 'cook', '2': 'ship', n: 'notebook', N: 'notebook', r: 'report', R: 'report' };
      var id = map[e.key];
      if (!id) return;
      var t = (cur.tabs || DEFAULT_TABS).filter(function (x) { return x.id === id; })[0];
      if (t && !t.locked) cmd('nav', id);
    }
    root.addEventListener('click', click);
    document.addEventListener('keydown', key);
    render();
    return {
      stage: stage,
      update: function (v) { cur = v; render(); },
      unmount: function () { root.removeEventListener('click', click); document.removeEventListener('keydown', key); root.innerHTML = ''; root.classList.remove('rc-shell'); }
    };
  }
  return { mount: mount, DEFAULT_TABS: DEFAULT_TABS };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.shell;
