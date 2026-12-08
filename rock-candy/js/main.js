/* ROCK CANDY — main.js: boot. Checks which modules loaded, starts compute (logs the backend) and the controller. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('./rc.js') : {});
RC.main = (function () {
  'use strict';
  var EXPECT = ['core.util', 'core.rng', 'core.num', 'core.hash', 'core.canon', 'core.version',
    'content.catalogue', 'content.county', 'content.cast', 'content.lessons',
    'sim.rules', 'sim.state', 'sim.plan', 'sim.demand', 'sim.market', 'sim.production', 'sim.logistics', 'sim.heat', 'sim.finance', 'sim.score', 'sim.resolve',
    'or.solver', 'or.heur', 'models.common', 'models.mix', 'models.transport', 'models.hindsight',
    'gams.interpreter', 'gams.bridge', 'gams.templates', 'ai.rivals',
    'app.compute', 'app.controller', 'app.season',
    'ui.art', 'ui.util', 'ui.shell', 'ui.map', 'ui.modeldesk', 'ui.cook', 'ui.ship', 'ui.postmortem', 'ui.notebook', 'ui.dialogue'];
  function has(p) { var o = RC, a = p.split('.'); for (var i = 0; i < a.length; i++) { o = o && o[a[i]]; } return o != null; }
  function missing() { return EXPECT.filter(function (p) { return !has(p) && !(p === 'ui.cook' && has('ui.desks.cook')) && !(p === 'ui.ship' && has('ui.desks.ship')); }); }

  function boot() {
    var root = document.getElementById('app');
    var miss = missing();
    if (miss.length) console.warn('[RC.main] modules not loaded yet (stubs / fallback UI in use): ' + miss.join(', '));
    if (!RC.app.controller || !RC.app.season) { root.textContent = 'Rock Candy failed to load (app/ scripts missing).'; return; }
    if (RC.app.compute) RC.app.compute.init().then(function (b) { RC.main.backend = b; });
    try {
      var ctl = RC.app.controller.create(root);
      RC.main.ctl = ctl;
      ctl.start();
    } catch (e) {
      console.error(e);
      root.textContent = 'Rock Candy failed to start: ' + (e && e.message);
    }
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  }
  return { boot: boot, missing: missing };
})();
if (typeof module !== 'undefined') module.exports = RC.main;
