/* ROCK CANDY — app/controller.js (owner: integration lead).
 * The season driver. Owns the session (screen, draft plan, desk progress) and the only path that changes game state
 * (RC.app.season.applyWeek). UI screens are dumb: RC.ui.<screen>.mount(root, vm, cmd) → {update(vm), unmount()}.
 * The shell is mounted once; screens are mounted into shell handle.stage.
 *
 * Flow (teaching-first, CONTRACTS §5):
 *   title → crew → opening (week 1 story, once) → [week loop] radio bulletin → Model Desk (first time per desk) → cook
 *   → ship (hand NWC→MODI workbench before Solve) → END WEEK → resolving (AI plan, resolve.week, hindsight per player)
 *   → playback → post-mortem (unskippable, explain box ≥ 12 chars, saved to the log) → next week's radio …
 *
 * API: RC.app.controller.create(root, {seed}) → ctl ; ctl.cmd(name, payload) → Promise ; ctl.viewModel(screen) → vm ; ctl.endWeek()
 * The module object also exposes cmd/viewModel/endWeek bound to the most recently created controller.
 * VM shapes follow the headers of js/ui/{shell,dialogue,modeldesk,desks/cook,desks/ship,postmortem,notebook,map}.js.
 * Every vm also carries vm.fallback = {title, lines, fields, actions} so a screen without a UI module still renders and plays. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.app = RC.app || {};
RC.app.controller = (function () {
  'use strict';

  // ---------- tolerant access ----------
  var warned = {};
  function warn(k, msg) { if (!warned[k]) { warned[k] = 1; if (typeof console !== 'undefined') console.warn('[RC.controller] ' + msg); } }
  function get(path) { var o = RC, p = path.split('.'); for (var i = 0; i < p.length; i++) { if (o == null) return null; o = o[p[i]]; } return o == null ? null : o; }
  function fn(path) { var f = get(path); if (typeof f !== 'function') { warn(path, 'RC.' + path + ' missing — using a stub'); return null; } return f; }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function int(x) { x = Math.round(Number(x)); return isFinite(x) ? x : 0; }
  function season() { return RC.app.season; }

  // ---------- content helpers (fallbacks are the M0 ids from CONTRACTS §2) ----------
  var PRODUCTS = ['HC', 'BR'], INGREDIENTS = ['SUG', 'CS', 'FC'], TERRITORIES_FB = ['N1', 'N3', 'N4', 'N12'];
  var STAGES = { HC: { name: 'hard crack', c: 150 }, BR: { name: 'thread', c: 110 } };
  var ING_NAMES = { SUG: 'Sugar', CS: 'Corn syrup', FC: 'Flavour & colour kit', SYR: 'Rock-candy syrup' };
  var PROMPTS = ['Which constraint binds, and what is it worth?', 'Where did your plan lose money against the optimum, and why?',
    'What would you change next week, and which number tells you so?'];
  function catalogue() { return get('content.catalogue') || { products: [], ingredients: [] }; }
  function product(id) { var a = catalogue().products || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, name: id, recipe: {} }; }
  function ingredient(id) { var a = catalogue().ingredients || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, name: ING_NAMES[id] || id, sources: [] }; }
  function rules() { var g = fn('sim.rules.get'); try { return (g && g(1)) || {}; } catch (e) { return {}; } }
  function m0() { var r = rules(), c = get('content.m0') || {}; return { products: r.products || c.products, ingredients: r.ingredients || c.ingredients, territories: r.territories || c.territories, hub: r.hub || c.hub || 'N11' }; }
  function productIds() { var m = m0().products; return (m && m.length) ? m.slice() : PRODUCTS.slice(); }
  function ingredientIds() { var m = m0().ingredients; return (m && m.length) ? m.slice() : INGREDIENTS.slice(); }
  function territories() { var m = m0().territories; return (m && m.length) ? m.slice() : TERRITORIES_FB.slice(); }
  function county() { return get('content.county') || { nodes: [], arcs: [], dist: {} }; }
  function node(id) { var a = county().nodes || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, name: id }; }
  function kitchenSpec(kind) {
    var r = rules(), k = (r.kitchens && r.kitchens[kind]) || {};
    return { name: k.name || 'The Freezer (ice-cream truck)', stoveH: k.stoveH || 30, labourH: k.labourH || 40, tanks: k.tanks || 2, q: k.q || 700 };
  }
  function buySpec(item, src) { var rb = rules().buy; return (rb && rb[item] && rb[item][src]) || null; }
  function srcList(item) { var rb = rules().buy; if (rb && rb[item]) return Object.keys(rb[item]); return item === 'SUG' ? ['legal', 'smugA'] : ['grocery']; }
  function srcPrice(item, src) {
    var b = buySpec(item, src); if (b && b.price !== undefined) return b.price;
    var ing = ingredient(item), ss = ing.sources || [];
    for (var i = 0; i < ss.length; i++) { var s = ss[i]; if ((s.src || s.id) === src) return s.price !== undefined ? s.price : (s.tiers && s.tiers[0] ? s.tiers[0].price : ing.price); }
    return ing.price;
  }
  function srcLabel(item, src) { var ss = ingredient(item).sources || []; for (var i = 0; i < ss.length; i++) if ((ss[i].src || ss[i].id) === src && ss[i].name) return ss[i].name; return src; }

  // ---------- formatting (fallback renderer only; UI modules format themselves) ----------
  function money(c) { var u = get('ui.util.money') || get('core.util.money'); if (typeof u === 'function') { try { return u(c, { cents: true }); } catch (e) { /* */ } }
    c = int(c); var s = c < 0 ? '-' : ''; c = Math.abs(c); return s + '$' + Math.floor(c / 100) + '.' + ('0' + c % 100).slice(-2); }
  function kg(dag) { return (int(dag) / 100).toFixed(1) + ' kg'; }
  function heatWord(h) { var p = (h || 0) / 10; return p < 20 ? 'QUIET' : p < 40 ? 'CHATTER' : p < 60 ? 'SWEEP' : p < 80 ? 'MANHUNT' : 'RAID'; }

  // ---------- plan helpers ----------
  function emptyPlan(state, pid) {
    var e = fn('sim.plan.empty');
    if (e) { try { return e(state, pid); } catch (x) { warn('empty', 'plan.empty threw: ' + x); } }
    var price = {};
    territories().forEach(function (t) { price[t] = {}; productIds().forEach(function (p) { var m = state && state.market && state.market[t]; price[t][p] = (m && m.refPrice && m.refPrice[p]) || product(p).P0 || 0; }); });
    return { v: 1, buy: [], cook: [], ship: [], price: price, src: 'human', notes: '' };
  }
  function repair(state, pid, plan) {
    var r = fn('sim.plan.repair');
    if (!r) return { plan: clone(plan), warnings: [] };
    try { return r(state, pid, clone(plan)); } catch (e) { return { plan: clone(plan), warnings: ['repair failed: ' + e.message] }; }
  }
  function upsert(arr, match, row) {
    for (var i = 0; i < arr.length; i++) { var ok = true; for (var k in match) if (arr[i][k] !== match[k]) ok = false; if (ok) { if (row === null) arr.splice(i, 1); else arr[i] = row; return; } }
    if (row !== null) arr.push(row);
  }
  function batchesOf(plan, p) { var n = 0; (plan.cook || []).forEach(function (c) { if (c.p === p) n += c.batches; }); return n; }
  function buyOf(plan, item, src) { var n = 0; (plan.buy || []).forEach(function (b) { if (b.item === item && b.src === src) n += b.q; }); return n; }
  function payloadOf(name, payload) {
    if (typeof payload === 'string') {
      if (name === 'nav') return { to: payload };
      if (name === 'explain') return { text: payload };
      if (name === 'notebook-run' || name === 'notebook-save' || name === 'notebook-edit') return { src: payload };
      if (name === 'select-node') return { node: payload };
      return { value: payload };
    }
    return payload || {};
  }

  var current = null;

  var PREMISE = 'Mesa Dulce County, Arizona. The Sugar Act has rationed every kilo, and the county has not seen a birthday cake in five months. ' +
    'You park an old ice-cream truck, the Freezer, in a desert wash and start cooking hard candy and blue rock candy. Every week you model the cook ' +
    'as a linear program, ship by the transport method, set your prices, and then face a post-mortem that compares your plan with the best possible plan ' +
    'on the demand that actually showed up. Tuco Salamanca, who runs a tire shop on Highway 41 and believes more is more, just cooks whatever looks greediest, and lots of it.';
  // Origin perks from design/01_story.md §3.1. NOT active in the M0 slice (the sim does not apply them yet), so the screen says so.
  var PERKS = {
    chemist: { skill: 'LP product mix and shadow prices', perk: '+5 % yield on every recipe; the shadow-price panel opens in week 1 instead of week 2.' },
    trucker: { skill: 'Shortest paths with resources, vehicle routing', perk: 'One extra van, and sees the true heat of every road (others see an estimate within ±20 %).' },
    agent: { skill: 'Facility location', perk: 'Fixed costs −15 % on kitchens and stash houses; knows one hidden kitchen site (the Rancho Hueso barn) from week 1.' },
    bookkeeper: { skill: 'Price breaks and integer programming', perk: 'Smuggler price breaks start 10 % lower in kg, and a larger branch-and-bound node budget in the Professor.' }
  };
  var CSS = '' +
    '.rc-title{max-width:1100px;margin:0 auto;padding:18px 16px 40px;color:#1a1612;font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif}' +
    '.rc-title-hero{position:relative;border:4px solid #1a1612;box-shadow:8px 8px 0 #1a1612;overflow:hidden;background:#141a2e;aspect-ratio:1000/420}' +
    '.rc-title-hero .rc-scene{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '.rc-title-logo{position:absolute;left:3%;top:6%;width:min(42%,420px)}.rc-title-logo svg{width:100%;height:auto;display:block}' +
    '.rc-title-card{position:relative;margin:-36px 4% 0;background:#f3e9d2;border:4px solid #1a1612;box-shadow:6px 6px 0 #1a1612;padding:18px 22px}' +
    '.rc-title-card h1{font:800 clamp(1.6rem,3.6vw,2.6rem)/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin:0 0 6px}' +
    '.rc-title-card .sub{font:600 1.05rem Barlow,sans-serif;color:#1f6f6b;margin:0 0 10px}.rc-title-card p{font-size:1.05rem;line-height:1.55;max-width:75ch;margin:0 0 14px}' +
    '.rc-title-btns{display:flex;gap:12px;flex-wrap:wrap;align-items:center}.rc-title-save{font:400 .9rem "IBM Plex Mono",Consolas,monospace;color:#5f5646}' +
    '.rc-btn{font:800 1.1rem "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;border:3px solid #1a1612;background:#f2b705;color:#1a1612;padding:10px 20px;box-shadow:4px 4px 0 #1a1612;cursor:pointer;min-height:44px}' +
    '.rc-btn.ghost{background:#f3e9d2}.rc-btn[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none}.rc-btn:focus-visible{outline:3px solid #4fc3e8;outline-offset:2px}.rc-btn:active{transform:translate(3px,3px);box-shadow:none}' +
    '.rc-crew-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:14px 0}' +
    '.rc-crew-card{background:#f3e9d2;border:4px solid #1a1612;box-shadow:5px 5px 0 #1a1612;padding:10px 12px 12px;cursor:pointer;text-align:left;font:inherit;color:inherit;display:flex;flex-direction:column;gap:6px}' +
    '.rc-crew-card[aria-pressed="true"]{background:#fff4c9;box-shadow:5px 5px 0 #1f6f6b;border-color:#1f6f6b;outline:3px solid #f2b705}' +
    '.rc-crew-bust{background:#e8c170;border:3px solid #1a1612;height:170px;display:flex;justify-content:center;overflow:hidden}.rc-crew-bust svg{height:100%;width:auto}' +
    '.rc-crew-card h3{font:800 1.3rem/1.1 "Big Shoulders Display",Oswald,Impact,sans-serif;text-transform:uppercase;margin:0}.rc-crew-card .role{font:600 .85rem "Barlow Condensed",Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#a8321f}' +
    '.rc-crew-card .bio{font-size:.92rem;line-height:1.45}.rc-crew-card .q{font-family:Caveat,"Comic Sans MS",cursive;font-weight:600;font-size:1.1rem;color:#1f6f6b}' +
    '.rc-crew-card dl{margin:0;font-size:.88rem}.rc-crew-card dt{font:600 .75rem "Barlow Condensed",Barlow,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#5f5646;margin-top:4px}.rc-crew-card dd{margin:0}' +
    '.rc-crew-card .later{font-size:.78rem;color:#5f5646;font-style:italic}' +
    '.rc-crew-foot{display:flex;gap:14px;align-items:end;flex-wrap:wrap;background:#f3e9d2;border:4px solid #1a1612;box-shadow:5px 5px 0 #1a1612;padding:12px 16px}' +
    '.rc-crew-foot label{display:flex;flex-direction:column;font:600 .8rem "Barlow Condensed",Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase}' +
    '.rc-crew-foot input{font:1.05rem Barlow,sans-serif;padding:8px 10px;border:3px solid #1a1612;min-width:260px;background:#fff}' +
    '.rc-crew-head h2{font:800 clamp(1.8rem,4vw,2.6rem)/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;text-transform:uppercase;margin:0}.rc-crew-head p{margin:4px 0 0}' +
    '@media (max-width:720px){.rc-title-card{margin:-20px 2% 0;padding:14px}.rc-title-logo{width:60%}}';
  function ensureCss() {
    if (typeof document === 'undefined' || document.getElementById('rc-ctl-style')) return;
    var st = document.createElement('style'); st.id = 'rc-ctl-style'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st);
  }
  function art() { return get('ui.art'); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; }
  function btn(label, cls, on, disabled) { var b = el('button', 'rc-btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.disabled = !!disabled; b.addEventListener('click', on); return b; }
  /** Built-in title screen (used while no RC.ui.title exists). Art SVG comes from RC.ui.art (static, no state); all text via textContent. */
  function titleMount(root, vm, cmd) {
    function draw(v) {
      root.textContent = '';
      var A = art(), wrap = el('section', 'rc-title'), hero = el('div', 'rc-title-hero');
      if (A && A.scene) hero.innerHTML = A.scene('freezer_ext', { label: 'The Freezer, an old ice-cream truck, parked in a desert wash at dusk' });
      if (A && A.logo) { var lg = el('div', 'rc-title-logo'); lg.innerHTML = A.logo(); hero.appendChild(lg); }
      wrap.appendChild(hero);
      var card = el('div', 'rc-title-card');
      card.appendChild(el('h1', null, 'Sugar is rationed. You can do the maths.'));
      card.appendChild(el('p', 'sub', 'An operations-research game: a 3-week season against one rival.'));
      card.appendChild(el('p', null, v.premise));
      var row = el('div', 'rc-title-btns');
      row.appendChild(btn('New season', '', function () { cmd('new-game'); }));
      row.appendChild(btn('Continue', 'ghost', function () { cmd('continue'); }, !v.hasSave));
      if (v.saveInfo) row.appendChild(el('span', 'rc-title-save', v.saveInfo));
      card.appendChild(row);
      wrap.appendChild(card);
      root.appendChild(wrap);
    }
    draw(vm);
    return { update: draw, unmount: function () { root.textContent = ''; } };
  }
  /** Built-in crew select: the 4 origin busts, roles, OR focus and perks (marked as arriving after M0). */
  function crewMount(root, vm, cmd) {
    var nameVal = vm.name || '';
    function draw(v) {
      root.textContent = '';
      var A = art(), wrap = el('section', 'rc-title'), head = el('div', 'rc-crew-head');
      head.appendChild(el('h2', null, 'Pick your crew'));
      head.appendChild(el('p', null, 'Four people the Sugar Act put out of work. Each one is strongest at one part of operations research. Your rival is Tuco Salamanca, "more is more".'));
      wrap.appendChild(head);
      var grid = el('div', 'rc-crew-grid');
      v.origins.forEach(function (o) {
        var c = el('button', 'rc-crew-card'); c.type = 'button'; c.setAttribute('aria-pressed', o.id === v.selected ? 'true' : 'false');
        var b = el('div', 'rc-crew-bust'); if (A && A.bust) b.innerHTML = A.bust(o.id, o.id === v.selected ? 'smile' : 'neutral'); c.appendChild(b);
        c.appendChild(el('span', 'role', o.role)); c.appendChild(el('h3', null, o.name)); c.appendChild(el('span', 'bio', o.bio));
        if (o.line) c.appendChild(el('span', 'q', '"' + o.line + '"'));
        var dl = el('dl'); dl.appendChild(el('dt', null, 'Best at')); dl.appendChild(el('dd', null, o.skill));
        dl.appendChild(el('dt', null, 'Perk')); dl.appendChild(el('dd', null, o.perk)); c.appendChild(dl);
        if (!o.perkActive) c.appendChild(el('span', 'later', 'Perks switch on in the full season; in this 3-week slice every crew plays by the same rules.'));
        c.addEventListener('click', function () { cmd('pick-origin', { origin: o.id, name: nameVal }); });
        grid.appendChild(c);
      });
      wrap.appendChild(grid);
      var foot = el('div', 'rc-crew-foot'), lab = el('label', null, 'Your name (optional)'), inp = el('input');
      inp.type = 'text'; inp.maxLength = 40; inp.value = nameVal; inp.placeholder = (v.origins.filter(function (o) { return o.id === v.selected; })[0] || {}).name || '';
      inp.addEventListener('input', function () { nameVal = inp.value; });
      lab.appendChild(inp); foot.appendChild(lab);
      foot.appendChild(btn('Start the season', '', function () { cmd('start', { origin: v.selected, name: nameVal.trim() }); }));
      foot.appendChild(btn('Back', 'ghost', function () { cmd('nav-title'); }));
      wrap.appendChild(foot);
      root.appendChild(wrap);
    }
    draw(vm);
    return { update: draw, unmount: function () { root.textContent = ''; } };
  }

  function create(rootEl, opts) {
    opts = opts || {};
    var S = {
      screen: 'title', root: rootEl || null, ui: { shell: null, screen: null, name: null, shellEl: null, stage: null },
      season: null, origin: 'chemist', name: '', draft: null, draftWarnings: [], msg: null,
      progress: null, dlg: { id: null, index: 0 }, visited: {}, done: {}, solve: { mix: null, ship: null },
      notebook: { src: null, result: null, running: false, applied: false }, mdDesk: 'cook', sel: null,
      busy: false, busyLabel: '', error: null, post: null, playbackStep: 0, explainText: '', costCache: null
    };
    var api = {};

    function defaultProgress() {
      return { modelDone: { cook: false, ship: false }, handDone: { cook: false, ship: false }, unlocks: { solveMix: false, solveShip: false, notebook: false }, weeksPlayed: 0, openingSeen: false, mistakes: [] };
    }
    function prog() { if (!S.progress) S.progress = defaultProgress(); return S.progress; }
    function st() { return S.season && S.season.state; }
    function weekNo() { return S.season ? S.season.log.weeks.length + 1 : 1; }
    function seat0() { return S.season ? S.season.log.setup.seats[0] : { name: S.name, origin: S.origin }; }
    function persist() {
      if (!S.season) return;
      var m = S.season.log.meta = S.season.log.meta || {};
      m.progress = prog(); m.draft = S.draft; m.screen = S.screen; m.visited = S.visited; m.done = S.done;   // meta is not hashed
      season().save(S.season);
    }
    function viewOf(state, pid) { var v = fn('sim.state.view'); try { return v ? v(state, pid) : state; } catch (e) { return state; } }

    // ----- session -----
    function startSeason(origin, name) {
      S.season = season().create({ origin: origin, name: name || undefined, seed: opts.seed });
      S.progress = defaultProgress();
      newWeekDraft(null);
      S.visited = {}; S.done = {};
      goDialogue(hasOpening() ? 'opening' : 'radio');
      persist();
    }
    function resume() {
      var s = season().load();
      if (!s) return false;
      S.season = s;
      var meta = s.log.meta || {};
      S.progress = meta.progress || defaultProgress();
      S.draft = meta.draft || null;
      if (!S.draft) newWeekDraft(lastPlan('p0'));
      S.visited = meta.visited || {}; S.done = meta.done || {};
      var pend = pendingPost();
      if (pend) { S.post = pend; S.screen = 'postmortem'; }
      else if (['cook', 'ship', 'modeldesk', 'notebook', 'hq'].indexOf(meta.screen) >= 0) S.screen = meta.screen;
      else goDialogue('radio');
      return true;
    }
    function lastPlan(pid) { var w = S.season && S.season.log.weeks, last = w && w[w.length - 1]; return last && last.plans[pid] ? last.plans[pid].plan : null; }
    function pendingPost() {
      var log = S.season.log, n = log.weeks.length;
      if (!n || log.weeks[n - 1].acked) return null;
      return buildPost(n, S.season.states[n - 1], S.season.results[n - 1], (log.meta && log.meta.post && log.meta.post[log.weeks[n - 1].w]) || {});
    }
    function newWeekDraft(prev) {
      var state = st(), base = prev ? clone(prev) : emptyPlan(state, 'p0');
      base.notes = '';
      var r = repair(state, 'p0', base);
      S.draft = prev ? r.plan : base;
      S.draft.src = 'human';
      S.draftWarnings = prev ? [] : (r.warnings || []);
      S.solve = { mix: null, ship: null }; S.notebook.result = null; S.notebook.applied = false; S.costCache = null; S.msg = null;
    }
    function touchDraft() {
      var r = repair(st(), 'p0', S.draft); S.draftWarnings = r.warnings || [];
      S.msg = S.draftWarnings.length ? { kind: 'bad', text: S.draftWarnings[0] + (S.draftWarnings.length > 1 ? ' (+' + (S.draftWarnings.length - 1) + ' more)' : '') } : { kind: 'good', text: 'Plan is feasible as entered.' };
    }
    function hasOpening() { var c = get('content.cast'); return !!(c && c.scripts && c.scripts.opening && !prog().openingSeen); }
    function goDialogue(id) { S.dlg = { id: id + ':' + weekNo(), index: 0 }; S.screen = id === 'opening' ? 'opening' : 'radio'; }

    // ----- end of week -----
    function endWeek() {
      if (S.busy || !S.season) return Promise.resolve(null);
      var state = st(), compute = RC.app.compute;
      S.busy = true; S.busyLabel = 'Tuco is ordering more crates…'; S.error = null; S.screen = 'resolving'; render();
      var p0 = repair(state, 'p0', S.draft).plan; p0.src = S.draft.src || 'human';
      var handCook = p0.src === 'human' && (p0.cook || []).some(function (c) { return c.batches > 0; });
      var plans = { p0: p0 };
      return compute.call('planAI', { state: state, pid: 'p1', persona: 'tuco' }, { timeoutMs: 8000 })
        .catch(function (e) { warn('ai', 'AI plan failed (' + e.message + '); Tuco plays standing orders'); var lp = lastPlan('p1'); var p = lp ? clone(lp) : emptyPlan(state, 'p1'); p.src = 'standing'; return p; })
        .then(function (p1) {
          p1 = repair(state, 'p1', p1 || emptyPlan(state, 'p1')).plan; if (!p1.src || p1.src === 'human') p1.src = 'ai';
          plans.p1 = p1;
          var res = season().applyWeek(S.season, plans);
          var w = S.season.log.weeks.length, revealed = revealedDemand(res), meta = {};
          return Object.keys(plans).sort().reduce(function (pr, pid) {
            return pr.then(function () {
              var rep = res.reports && res.reports[pid];
              if (rep && rep.hindsight) return null;
              return compute.call('hindsight', { stateBefore: state, pid: pid, plan: plans[pid], revealed: { plans: plans, demand: revealed, report: rep || null }, extra: { events: res.events, reports: res.reports, plans: plans } }, { timeoutMs: 8000 })
                .then(function (h) { (meta[pid] = meta[pid] || {}).hindsight = h; }, function (e) { warn('hs', 'hindsight unavailable: ' + e.message); });
            }).then(function () {
              var rep = res.reports && res.reports[pid];
              if (rep && rep.shadow && Object.keys(rep.shadow).length) return null;
              return compute.call('solve', { model: 'mix', view: viewOf(state, pid), plan: plans[pid], opts: { exact: true, fixPrices: true } }, { timeoutMs: 4000 })
                .then(function (m) { (meta[pid] = meta[pid] || {}).shadow = m && (m.shadow || m.duals); }, function () { /* optional */ });
            });
          }, Promise.resolve()).then(function () {
            S.season.log.meta.post = S.season.log.meta.post || {};
            S.season.log.meta.post[S.season.log.weeks[w - 1].w] = meta;
            var P = prog(); P.weeksPlayed = w; if (handCook) P.handDone.cook = true;
            S.post = buildPost(w, state, res, meta);
            S.playbackStep = 0; S.explainText = ''; S.busy = false; S.screen = 'playback';
            persist(); render();
            return res;
          });
        })
        .catch(function (e) {
          S.busy = false; S.error = 'End of week failed: ' + (e && e.message || e); S.screen = 'ship';
          if (typeof console !== 'undefined') console.error(e);
          render(); return null;
        });
    }
    /** Revealed market per (territory, product): from the resolve 'market' events (sim B), else from report.sold demand. */
    function revealedDemand(res) {
      var out = {};
      (res.events || []).forEach(function (e) { if (e && e.type === 'market') { (out[e.node] = out[e.node] || {})[e.p] = e.Q !== undefined ? e.Q : e.potential; } });
      if (Object.keys(out).length) return out;
      Object.keys(res.reports || {}).sort().forEach(function (pid) {
        var sold = res.reports[pid].sold || {};
        Object.keys(sold).sort().forEach(function (n) { out[n] = out[n] || {}; Object.keys(sold[n]).sort().forEach(function (p) { var d = sold[n][p] && sold[n][p].demand; if (d !== undefined) out[n][p] = Math.max(out[n][p] || 0, d); }); });
      });
      return out;
    }
    function buildPost(w, stateBefore, res, meta) {
      var reports = {};
      Object.keys((res && res.reports) || {}).forEach(function (pid) {
        var r = clone(res.reports[pid]), m = meta[pid] || {};
        if (m.hindsight && !r.hindsight) r.hindsight = m.hindsight;
        if (m.shadow && (!r.shadow || !Object.keys(r.shadow).length)) r.shadow = m.shadow;
        reports[pid] = r;
      });
      return { week: w, reports: reports, events: (res && res.events) || [], hash: res && res.hash, stateBefore: stateBefore };
    }

    // ----- commands -----
    function cmd(name, payload) {
      payload = payloadOf(name, payload);
      var D = S.draft, state = st(), P = prog(), noRender = false, screenBefore = S.screen, msgBefore = S.msg;
      S.error = (name === 'dismiss-error' || name === 'notebook-edit' || name === 'explain') ? S.error : null;
      try {
        switch (name) {
          case 'new-game': S.screen = 'crew'; break;
          case 'nav-title': if (!S.season) S.screen = 'title'; break;
          case 'continue': if (!resume()) S.error = 'No saved season found.'; break;
          case 'pick-origin': if (season().ORIGINS.indexOf(payload.origin) >= 0) S.origin = payload.origin; if (payload.name !== undefined) S.name = String(payload.name).slice(0, 40); break;
          case 'start': startSeason(payload.origin || S.origin, payload.name || S.name); break;
          case 'reset': season().clear(); S.season = null; S.progress = null; S.screen = 'title'; break;

          // dialogue (opening story + weekly radio bulletin)
          case 'dialogue.advance': case 'dialogue.back': S.dlg.index = int(payload.index); noRender = true; break;
          case 'dialogue.skip': noRender = true; break;
          case 'dialogue.done': case 'radio-done':
            if (S.screen === 'opening') { P.openingSeen = true; goDialogue('radio'); }
            else if (S.screen === 'radio') S.screen = P.modelDone.cook ? 'cook' : (S.mdDesk = 'cook', 'modeldesk');
            break;

          // Model Desk
          case 'model-done': {
            var desk = payload.desk || 'cook';
            P.modelDone[desk] = true;
            if (payload.mistakes && payload.mistakes.length) P.mistakes = (P.mistakes || []).concat(payload.mistakes.map(function (m) { var c = clone(m); c.desk = desk; c.week = weekNo(); return c; })).slice(-100);
            if (payload.model) { S.season.log.meta.models = S.season.log.meta.models || {}; S.season.log.meta.models[desk] = payload.model; }
            S.screen = desk === 'ship' ? 'ship' : 'cook';
            break;
          }

          // Cook desk
          case 'cook-set': case 'set-batches': {
            var k = payload.k || 'K1', b = Math.max(0, int(payload.batches));
            upsert(D.cook, { k: k, p: payload.p }, b > 0 ? { k: k, p: payload.p, batches: b } : null);
            D.src = 'human'; S.notebook.applied = false; S.done.cook = false; touchDraft(); break;
          }
          case 'buy-set': case 'set-buy': {
            var q = Math.max(0, payload.q !== undefined ? int(payload.q) : int(Number(payload.kg) * 100));
            var src = payload.src || srcList(payload.item)[0];
            upsert(D.buy, { item: payload.item, src: src }, q > 0 ? { item: payload.item, src: src, q: q } : null);
            D.src = 'human'; S.done.cook = false; touchDraft(); break;
          }
          case 'solve-mix':
            if (!P.unlocks.solveMix) { S.msg = { kind: 'bad', text: 'The Professor unlocks after one week cooked by hand. Ben, who loves the machine and trusts it least: "Hands first, kid. Then the gadget."' }; break; }
            return runSolve('mix');
          case 'apply-mix':
            if (S.solve.mix && S.solve.mix.fragment) { mergeFragment(S.solve.mix.fragment, 'human', ['cook', 'buy']); S.msg = { kind: 'good', text: 'Professor\'s mix copied to your plan. You still own it.' }; }
            break;
          case 'cook-done': S.done.cook = true; S.screen = 'ship'; if (!P.modelDone.ship) { S.mdDesk = 'ship'; S.screen = 'modeldesk'; } break;

          // Ship desk
          case 'ship-set': case 'set-ship': {
            var qs = Math.max(0, payload.q !== undefined ? int(payload.q) : int(Number(payload.kg) * 100));
            var from = payload.from || kitchenNode();
            upsert(D.ship, { from: from, to: payload.to, p: payload.p }, qs > 0 ? { from: from, to: payload.to, p: payload.p, q: qs } : null);
            S.done.ship = false; touchDraft(); break;
          }
          case 'price-set': case 'set-price': {
            var n = payload.node || payload.to;
            D.price[n] = D.price[n] || {};
            D.price[n][payload.p] = Math.max(0, int(payload.price));
            touchDraft(); break;
          }
          case 'select-node': S.sel = payload.node || payload.value || null; break;
          case 'map-layer': noRender = true; break;
          case 'workbench-done': case 'hand-solved': {
            // a single-source tableau without a shortfall row is optimal after NWC (nothing to choose): it does not unlock
            if (payload.nontrivial === false) { S.msg = { kind: '', text: 'That tableau had one source and no shortfall, so NWC was already optimal. Solve the practice tableau (two sources) to unlock the Professor.' }; break; }
            P.handDone.ship = true; P.unlocks.solveShip = true;
            if (payload.practice) { S.msg = { kind: 'good', text: 'Practice tableau optimal by hand. The Professor will now solve transport for you on request.' }; break; }
            if (payload.ship && payload.ship.length) {
              var pp = payload.p;
              D.ship = D.ship.filter(function (r) { return pp && r.p !== pp; }).concat(sanitizeShip(payload.ship));
              touchDraft();
            }
            S.msg = { kind: 'good', text: 'Tableau optimal by hand. The Professor will now solve transport for you on request.' };
            break;
          }
          case 'mistake': P.mistakes = (P.mistakes || []).concat([{ desk: payload.desk || 'ship', step: payload.step, week: weekNo() }]).slice(-100); noRender = true; break;
          case 'solve-ship':
            if (!P.unlocks.solveShip) { S.msg = { kind: 'bad', text: 'Solve the tableau by hand first (NWC, then MODI) to unlock the Professor.' }; break; }
            S.solveShipP = payload.p || null;
            return runSolve('transport');
          case 'apply-ship': {
            var sr = S.solve.ship;
            if (sr && sr.fragment && sr.fragment.ship) {
              var only = payload.p || null;
              D.ship = D.ship.filter(function (r) { return only && r.p !== only; }).concat(sanitizeShip(sr.fragment.ship.filter(function (r) { return !only || r.p === only; })));
              touchDraft();
            }
            break;
          }
          case 'ship-done': S.done.ship = true; break;

          // Notebook
          case 'notebook-open':
            if (!P.unlocks.notebook) { S.msg = { kind: 'bad', text: 'The Notebook opens once you have formulated the cook model and cooked one week by hand.' }; break; }
            S.screen = 'notebook'; break;
          case 'notebook-edit': case 'notebook-save':
            S.notebook.src = String(payload.src || ''); saveScript(); noRender = true; break;
          case 'notebook-run': {
            if (payload.src !== undefined) S.notebook.src = String(payload.src);
            saveScript();
            S.notebook.running = true; render();
            return RC.app.compute.call('runGams', { desk: 'cook', view: viewOf(state, 'p0'), src: notebookSrc(), opts: { state: state, pid: 'p0', plan: repair(state, 'p0', S.draft).plan } }, { timeoutMs: 2500 })
              .then(function (r) { S.notebook.result = r; }, function (e) { S.notebook.result = { ok: false, errors: [{ code: 303, line: 0, msg: String(e.message || e) }], out: [] }; })
              .then(function () { S.notebook.running = false; S.notebook.applied = false; persist(); render(); return S.notebook.result; });
          }
          case 'notebook-apply': {
            var nr = S.notebook.result;
            if (!nr || !nr.ok || !nr.fragment) { S.msg = { kind: 'bad', text: 'Run the script successfully before applying it.' }; break; }
            mergeFragment(nr.fragment, 'gams', ['cook', 'buy']); S.notebook.applied = true; break;
          }

          // End of week, playback, post-mortem
          case 'end-week':
            if (!canEndWeek()) { S.msg = { kind: 'bad', text: endWhy() }; S.error = endWhy(); break; }
            return endWeek();
          case 'playback-next': S.playbackStep++; if (S.post && S.playbackStep >= playbackSteps().length) S.screen = 'postmortem'; break;
          case 'playback-done': S.screen = 'postmortem'; break;
          case 'explain': S.explainText = String(payload.text || '').slice(0, 280); noRender = true; break;
          case 'ack-report': {
            if (!S.post) { S.screen = 'hq'; break; }
            if (payload.text !== undefined) S.explainText = String(payload.text).slice(0, 280);
            if (S.explainText.trim().length < MIN_EXPLAIN) { S.error = 'Explain your plan in one line (at least ' + MIN_EXPLAIN + ' characters) — it is saved for the group review.'; break; }
            var wk = S.season.log.weeks[S.season.log.weeks.length - 1];
            wk.explain = { p0: S.explainText.trim() }; wk.acked = true;
            if (P.handDone.cook && P.modelDone.cook) { P.unlocks.solveMix = true; P.unlocks.notebook = true; }
            S.post = null; S.explainText = '';
            newWeekDraft(lastPlan('p0'));
            S.visited = {}; S.done = {};
            goDialogue('radio');
            break;
          }
          case 'nav': {
            var to = payload.to;
            if (S.post) { S.screen = (S.screen === 'playback' && to !== 'report') ? 'playback' : 'postmortem'; if (to !== 'report') S.error = 'Read the week report first.'; break; }
            if (!S.season) break;
            if (to === 'report') { S.screen = S.season.log.weeks.length ? 'report' : S.screen; break; }
            if (to === 'hq' || to === 'map') { S.screen = 'hq'; break; }
            if (to === 'radio') { goDialogue('radio'); break; }
            if (to === 'modeldesk') { S.mdDesk = payload.desk || (P.modelDone.cook ? 'ship' : 'cook'); S.screen = 'modeldesk'; break; }
            if (to === 'cook' || to === 'ship' || to === 'notebook') {
              if (!P.modelDone.cook) { S.mdDesk = 'cook'; S.screen = 'modeldesk'; break; }
              if (to === 'ship' && !P.modelDone.ship) { S.mdDesk = 'ship'; S.screen = 'modeldesk'; break; }
              if (to === 'notebook') return cmd('notebook-open');
              S.screen = to;
            }
            break;
          }
          case 'dismiss-error': S.error = null; break;
          default: warn('cmd:' + name, 'unknown command ' + name); noRender = true;
        }
      } catch (e) {
        S.error = String(e && e.message || e);
        if (typeof console !== 'undefined') console.error(e);
      }
      if (S.screen !== screenBefore && S.msg === msgBefore) S.msg = null;   // a desk's message does not follow you to the next screen
      if (S.screen === 'cook' || S.screen === 'ship') S.visited[S.screen] = true;
      if (S.season && name !== 'reset' && name !== 'explain' && name !== 'dialogue.advance' && name !== 'dialogue.back') persist();
      if (!noRender) render();
      return Promise.resolve(null);
    }
    var MIN_EXPLAIN = 12;
    function kitchenNode() { var k = st() && st().players.p0.kitchens; return (k && k[0] && k[0].node) || 'N5'; }
    function sanitizeShip(rows) {
      var from = kitchenNode();
      return (rows || []).filter(function (r) { return r && r.to && r.p && int(r.q) > 0; }).map(function (r) { return { from: r.from || from, to: r.to, p: r.p, q: int(r.q) }; });
    }
    function mergeFragment(fr, src, keys) {
      keys.forEach(function (k) { if (fr[k]) S.draft[k] = k === 'ship' ? sanitizeShip(fr[k]) : clone(fr[k]); });
      S.draft.src = src; touchDraft();
    }
    function saveScript() { if (!S.season) return; var m = S.season.log.meta; m.scripts = m.scripts || {}; m.scripts.cook = S.notebook.src; }
    function notebookSrc() { return S.notebook.src || (S.season && S.season.log.meta.scripts && S.season.log.meta.scripts.cook) || get('gams.templates.cook') || '$include week\n'; }
    function runSolve(model) {
      var state = st(), key = model === 'mix' ? 'mix' : 'ship';
      S.busy = true; S.busyLabel = model === 'mix' ? 'The Professor works the simplex…' : 'The Professor runs MODI…'; render();
      return RC.app.compute.call('solve', { model: model, view: viewOf(state, 'p0'), plan: repair(state, 'p0', S.draft).plan, opts: { exact: true } }, { timeoutMs: 4000 })
        .then(function (r) { S.solve[key] = r; }, function (e) { S.msg = { kind: 'bad', text: 'Solver: ' + e.message }; })
        .then(function () { S.busy = false; persist(); render(); return S.solve[key]; });
    }
    function canEndWeek() { return !!S.season && !S.busy && !S.post && !!S.visited.cook && !!S.visited.ship; }
    function endWhy() { if (!S.visited.cook) return 'Plan the cook desk first.'; if (!S.visited.ship) return 'Plan the ship desk first.'; return ''; }

    // ----- dialogue lines -----
    function castCtx() { return { you: seat0().name }; }
    function dialogueLines(kind) {
      var cast = get('content.cast'), w = weekNo(), ctx = castCtx();
      if (kind === 'opening' && cast && cast.script) { try { return cast.script('opening', seat0().origin, ctx); } catch (e) { warn('open', 'cast.script threw: ' + e); } }
      if (cast && typeof cast.bulletin === 'function') { try { var b = cast.bulletin(w, ctx); if (b && b.length) return b; } catch (e) { warn('bulletin', 'cast.bulletin threw: ' + e); } }
      var state = st(), L = [];
      L.push({ who: 'noa', mood: 'neutral', bg: 'radio', text: 'KMDX 1340, week ' + w + ' in Mesa Dulce. Last week\'s street prices, read off the back of a napkin:' });
      territories().forEach(function (t) {
        var m = state && state.market && state.market[t]; if (!m || !m.lastPrices) return;
        var parts = [];
        Object.keys(m.lastPrices).sort().forEach(function (pid) { var lp = m.lastPrices[pid]; if (lp) productIds().forEach(function (p) { if (lp[p]) parts.push(seatName(pid) + ' ' + p + ' ' + money(lp[p]) + '/kg'); }); });
        if (parts.length) L.push({ who: 'noa', mood: 'neutral', bg: 'radio', text: node(t).name + ': ' + parts.join(', ') + '.' });
      });
      L.push({ who: 'tuco', mood: 'smug', bg: 'radio', text: 'Charts? I got a bigger truck and more sugar. That is my chart.' });
      var prev = S.season && S.season.log.weeks[S.season.log.weeks.length - 1];
      if (prev && prev.explain && prev.explain.p0) L.push({ who: 'you', mood: 'neutral', bg: 'radio', text: 'Your note from last week: "' + prev.explain.p0 + '"' });
      return L;
    }
    function seatName(pid) { var seats = S.season.log.setup.seats; for (var i = 0; i < seats.length; i++) if (seats[i].pid === pid) return seats[i].name; return pid; }

    // ----- playback -----
    function playbackSteps() {
      var post = S.post; if (!post) return [];
      var me = post.reports.p0 || {}, steps = [], prod = me.produced || {};
      steps.push({ id: 'cook', title: 'The kitchen', lines: productIds().concat(['SYR']).filter(function (p) { return prod[p]; }).map(function (p) { return 'Produced ' + kg(prod[p]) + ' ' + (p === 'SYR' ? 'syrup (by-product)' : product(p).name); }) });
      var plan = (me.decisions && me.decisions.plan) || {};
      steps.push({ id: 'ship', title: 'On the road', lines: (plan.ship || []).map(function (s) { return kg(s.q) + ' ' + s.p + ' ' + node(s.from).name + ' → ' + node(s.to).name; }), flows: clone(plan.ship || []) });
      Object.keys(me.sold || {}).sort().forEach(function (n) {
        var lines = [];
        Object.keys(me.sold[n]).sort().forEach(function (p) { var x = me.sold[n][p]; lines.push('You ' + p + ': sold ' + kg(x.q) + ' at ' + money(x.price) + '/kg (share ' + Math.round((x.share || 0) * 1000) / 10 + ' %, market ' + kg(x.demand) + ')'); });
        var rv = post.reports.p1 && post.reports.p1.sold && post.reports.p1.sold[n];
        if (rv) Object.keys(rv).sort().forEach(function (p) { lines.push('Tuco ' + p + ': ' + kg(rv[p].q) + ' at ' + money(rv[p].price) + '/kg'); });
        steps.push({ id: 'market:' + n, title: 'Market: ' + node(n).name, node: n, lines: lines });
      });
      var h = me.heat || {};
      steps.push({ id: 'heat', title: 'Heat', lines: ['Heat ' + ((h.before || 0) / 10).toFixed(1) + ' → ' + ((h.after || 0) / 10).toFixed(1) + ' (' + heatWord(h.after) + ')'] });
      var fin = ['Revenue ' + money(me.revenue), 'Costs ' + money(me.costs && me.costs.total), 'Profit ' + money(me.profit), 'Cash ' + money(me.cashAfter)];
      var cast = get('content.cast');
      if (cast && cast.reaction && me.hindsight) { try { cast.reaction(me.hindsight.gapPct, post.week, castCtx()).lines.forEach(function (l) { fin.push((cast.name ? cast.name(l.who, seat0().origin) : l.who) + ': ' + l.text); }); } catch (e) { /* optional */ } }
      steps.push({ id: 'finance', title: 'The books', lines: fin });
      return steps;
    }

    // ----- view models -----
    function tabOf(screen) { return { cook: 'cook', ship: 'ship', notebook: 'notebook', postmortem: 'report', report: 'report', playback: 'report', modeldesk: S.mdDesk === 'ship' ? 'ship' : 'cook' }[screen] || 'hq'; }
    function shellVM() {
      var state = st(), me = state && state.players.p0, P = prog(), prevRep = lastReport('p0');
      if (!S.season || S.screen === 'title' || S.screen === 'crew') return { crew: 'Rock Candy', player: null, week: null, weeks: null, cash: null, heat: null, tab: 'hq', tabs: [], end: null, reportPending: false, stats: false, preSeason: true, mode: 'title' };
      var inWeek = !S.post && ['radio', 'opening', 'modeldesk', 'cook', 'ship', 'notebook', 'hq'].indexOf(S.screen) >= 0;
      var pend = !!S.post, lockMsg = pend ? 'Read the report first' : '';
      return {
        crew: seat0().name + '\'s crew', player: seat0().name, week: weekNo(), weeks: null,
        cash: me.cash, cashDelta: prevRep ? prevRep.profit : null, heat: me.heat, heatDelta: prevRep && prevRep.heat ? (prevRep.heat.after - prevRep.heat.before) : null,
        chatter: chatter(), tab: tabOf(S.screen),
        tabs: [
          { id: 'hq', label: 'HQ', done: false, locked: pend, alert: false, why: lockMsg },
          { id: 'cook', label: 'Cook', done: !!S.done.cook, locked: pend, alert: !P.modelDone.cook, why: lockMsg || (P.modelDone.cook ? '' : 'Model Desk first') },
          { id: 'ship', label: 'Ship', done: !!S.done.ship, locked: pend, alert: false, why: lockMsg },
          { id: 'notebook', label: 'Notebook', done: !!S.notebook.applied, locked: pend || !P.unlocks.notebook, alert: false, why: lockMsg || (P.unlocks.notebook ? '' : 'Cook one week by hand first') },
          { id: 'report', label: 'Report', done: false, locked: !S.season.log.weeks.length, alert: pend, why: S.season.log.weeks.length ? '' : 'No report yet' }
        ],
        end: inWeek ? { enabled: canEndWeek(), label: 'END WEEK', why: canEndWeek() ? '' : endWhy() } : null,
        reportPending: pend, stats: true, preSeason: false,
        // extras (not in ShellVM header; harmless): backend, storage
        backend: RC.app.compute && RC.app.compute.backend && RC.app.compute.backend(), storageOk: season().storageAvailable(), error: S.error, busy: S.busy, busyLabel: S.busyLabel
      };
    }
    function chatter() {
      if (S.error) return S.error;
      if (S.busy) return S.busyLabel;
      var me = st().players.p0;
      return me.heat > 200 ? 'units seen near ' + node(territories()[0]).name + '…' : null;
    }
    function lastReport(pid) { var n = S.season ? S.season.results.length : 0; return n ? (S.season.results[n - 1].reports || {})[pid] : null; }

    // Expected OWN sales (dag) in territory t at `price`: market potential × your logit share vs last week's rival prices and
    // the street dealer, moved by elasticity — the same forecast the Professor's mix/transport models use (models/common).
    // Shown on the model desk (D̂), the ship desk columns and the workbench, so hand and Professor solve the same tableau.
    function salesDag(state, t, p, price) {
      var C = get('models.common');
      try {
        if (!S.fcCtx || S.fcCtx.state !== state) S.fcCtx = { state: state, c: C.ctx(viewOf(state, 'p0'), {}) };
        return Math.max(0, Math.round(S.fcCtx.c.forecast(t, p, price || product(p).P0)));
      } catch (e) { return forecastDag(state, t, p) || 0; }
    }
    function forecastDag(state, t, p) {
      var pot = fn('sim.demand.potential');
      try { return pot ? pot(state, t, p, state.week) : null; } catch (e) { return null; }
    }
    function plannedPrice(p) {
      var D = S.draft, num = 0, den = 0, state = st();
      territories().forEach(function (t) { var f = forecastDag(state, t, p) || 1, pr = D.price[t] && D.price[t][p]; if (pr) { num += f * pr; den += f; } });
      return den ? Math.round(num / den) : (product(p).P0 || 0);
    }

    function cookVM() {
      var state = st(), D = S.draft, P = prog(), me = state.players.p0, k = (me.kitchens && me.kitchens[0]) || { id: 'K1', kind: 'FREEZER', node: 'N5' };
      var spec = kitchenSpec(k.kind), inv = (me.inv && me.inv[k.node]) || {};
      var busyTanks = (me.tanks || []).filter(function (t) { return t.ready > state.week; }).length;
      var products = productIds().map(function (pid) {
        var pr = product(pid);
        return { id: pid, name: pr.name || pid, batches: batchesOf(D, pid), recipe: clone(pr.recipe || {}), stoveH: pr.stoveH, labourH: pr.labourH, tank: pr.tankDays ? 1 : 0,
          yield: pr.yield, byproduct: pr.byproduct ? (function () { var o = {}; o[pr.byproduct.item] = pr.byproduct.qty; return o; })() : null,
          price: plannedPrice(pid), sellWeek: weekNo() + (pr.tankDays ? 1 : 0), stage: STAGES[pid] || null, stock: inv[pid] || 0 };
      });
      var ingredients = ingredientIds().map(function (i) {
        return { id: i, name: ingredient(i).name || ING_NAMES[i] || i, stock: inv[i] || 0, substitutes: null,
          sources: srcList(i).map(function (s) { var b = buySpec(i, s); return { src: s, label: srcLabel(i, s), price: srcPrice(i, s), q: buyOf(D, i, s), max: b && b.capDag !== undefined ? b.capDag : null }; }) };
      });
      ingredients.push({ id: 'SYR', name: ING_NAMES.SYR, stock: inv.SYR || 0, substitutes: 'CS', sources: [] });
      var lp = null, mr = S.solve.mix;
      if (mr) {
        var cookMap = {}; ((mr.fragment && mr.fragment.cook) || []).forEach(function (c) { cookMap[c.p] = (cookMap[c.p] || 0) + c.batches; });
        var sh = mr.shadow || mr.duals || {}, LBL = { SUG: 'kg sugar', CS: 'kg corn syrup', FC: 'kg flavour kit', stoveH: 'stove hour', labourH: 'labour hour', tank: 'BR tank', cash: 'dollar of cash' };
        lp = { status: mr.status, obj: mr.obj, cook: cookMap, shadow: Object.keys(sh).filter(function (r) { return LBL[r]; }).sort().map(function (r) { return { row: r, label: LBL[r], value: sh[r], note: (mr.explain && mr.explain[r]) || '' }; }) };
      }
      var vm = {
        screen: 'cook', week: weekNo(),
        locked: P.modelDone.cook ? null : { why: 'Formulate the cook LP on the Model Desk first.', label: 'Open the Model Desk', nav: 'modeldesk' },
        kitchen: { id: k.id, name: spec.name, node: k.node, nodeName: node(k.node).name, stoveH: spec.stoveH, labourH: spec.labourH, tanks: spec.tanks, tanksBusy: busyTanks, q: spec.q },
        cash: me.cash, products: products, ingredients: ingredients, unlocks: { solveMix: !!P.unlocks.solveMix, notebook: !!P.unlocks.notebook },
        lp: lp, done: !!S.done.cook, msg: S.msg, warnings: S.draftWarnings.slice(), draftSrc: D.src
      };
      vm.fallback = {
        title: 'Cook desk — ' + vm.kitchen.nodeName + ' (week ' + vm.week + ')',
        lines: ['Kitchen: ' + spec.stoveH + ' stove h, ' + spec.labourH + ' labour h, ' + spec.tanks + ' BR tanks. Cash ' + money(me.cash) + '.']
          .concat(ingredients.map(function (i) { return i.name + ': in stock ' + kg(i.stock); }))
          .concat(lp ? ['Professor: ' + lp.status + ', objective ' + money(lp.obj)] : []).concat(S.draftWarnings.map(function (w) { return '! ' + w; })),
        fields: products.map(function (p) { return { label: p.name + ' batches', value: p.batches, cmd: 'cook-set', payload: { k: k.id, p: p.id }, key: 'batches' }; })
          .concat([].concat.apply([], ingredients.map(function (i) { return i.sources.map(function (b) { return { label: 'Buy ' + i.name + ' — ' + b.label + ' (' + money(b.price) + '/kg), kg', value: b.q / 100, cmd: 'buy-set', payload: { item: i.id, src: b.src }, key: 'kg' }; }); }))),
        actions: [{ label: 'Solve LP (Professor)', cmd: 'solve-mix', enabled: vm.unlocks.solveMix }, { label: 'Apply Professor plan', cmd: 'apply-mix', enabled: !!lp },
          { label: 'Notebook', cmd: 'notebook-open', enabled: vm.unlocks.notebook }, { label: 'Cook plan ready → ship desk', cmd: 'cook-done' }]
      };
      return vm;
    }

    // cents per kg on every relation the ship desk can show (kitchen and hub → towns): the sim's own freight price
    function costMap() {
      if (S.costCache) return S.costCache;
      var out = {}, C = get('models.common');
      try {
        var c = C.ctx(viewOf(st(), 'p0'), {});
        [kitchenNode(), m0().hub].forEach(function (i) { territories().forEach(function (j) { out[i + '|' + j] = c.cpk(i, j); }); });
      } catch (e) { warn('cost', 'freight cost map failed: ' + e.message); }
      S.costCache = out;
      return out;
    }
    // the hand workbench's instance per product: exactly the Professor's transport instance (models/transport.instance)
    function benchTableaux(plan) {
      var out = {}, C = get('models.common'), inst = fn('models.transport.instance');
      if (!C || !inst) return null;
      try {
        var c = C.ctx(viewOf(st(), 'p0'), {});
        productIds().forEach(function (p) {
          var I = inst(c, plan, p, {});
          out[p] = { rows: I.rows.map(function (n) { return { id: n, name: node(n).name || n }; }), cols: I.cols.map(function (n) { return { id: n, name: node(n).name || n }; }),
            sup: I.supply.slice(), dem: I.demand.slice(), c: I.cost.map(function (r) { return r.slice(); }), shortCost: I.shortCost.slice() };
        });
      } catch (e) { warn('bench', 'transport instance failed: ' + e.message); return null; }
      return out;
    }
    function mapVM(flows) {
      var state = st(), c = county(), me = state && state.players.p0, badges = {};
      if (me) Object.keys(me.inv || {}).forEach(function (n) { var parts = []; productIds().forEach(function (p) { if (me.inv[n][p]) parts.push(p + ' ' + kg(me.inv[n][p])); }); if (parts.length) badges[n] = parts.join(' · '); });
      var rivals = {}; if (state && state.market) territories().forEach(function (t) { var m = state.market[t]; if (m && m.lastPrices && m.lastPrices.p1) rivals[t] = true; });
      return { county: c.nodes && c.nodes.length ? { nodes: clone(c.nodes), arcs: clone(c.arcs) } : null,
        focus: territories().concat([kitchenNode(), m0().hub]), kitchens: [{ node: kitchenNode(), label: kitchenSpec('FREEZER').name }], hubs: [{ node: m0().hub, label: 'Truck-stop hub' }],
        flows: clone(flows || (S.draft ? S.draft.ship : [])), heat: null, badges: badges, rivals: rivals, sel: S.sel, layers: null, title: 'Mesa Dulce County' };
    }
    // Gentle nudge (no block): stock that no ship row moves stays at the kitchen and sells nothing this week.
    function unshippedMsg(supply, ship) {
      var left = [];
      productIds().forEach(function (p) {
        var have = 0, sent = 0; supply.forEach(function (s) { have += (s.stock && s.stock[p]) || 0; });
        (ship || []).forEach(function (r) { if (r.p === p) sent += r.q || 0; });
        if (have - sent >= 100) left.push(kg(have - sent) + ' of ' + (product(p).name || p));
      });
      return left.length ? { kind: '', text: 'Not shipped yet: ' + left.join(' and ') + ' would stay at the kitchen (safe, but it sells nothing this week).' } : null;
    }
    function shipVM() {
      var state = st(), D = S.draft, P = prog(), from = kitchenNode(), me = state.players.p0, inv = (me.inv && me.inv[from]) || {};
      var stock = {}; productIds().forEach(function (p) { stock[p] = inv[p] || 0; });
      (me.tanks || []).forEach(function (t) { if (t.ready <= state.week) stock[t.p] = (stock[t.p] || 0) + t.qty; });
      // products without a tank step (HC) cooked this week can be shipped this week (sim/plan rule), so they count as supply
      (D.cook || []).forEach(function (c) { var pr = product(c.p); if (!pr.tankDays && c.batches > 0) stock[c.p] = (stock[c.p] || 0) + c.batches * (pr.yield || 0); });
      var supply = [{ node: from, name: node(from).name, kind: 'kitchen', stock: stock }];
      var hubInv = (me.inv && me.inv[m0().hub]) || {}, hubStock = {}, anyHub = false;
      productIds().forEach(function (p) { hubStock[p] = hubInv[p] || 0; if (hubStock[p]) anyHub = true; });
      if (anyHub) supply.push({ node: m0().hub, name: node(m0().hub).name, kind: 'hub', stock: hubStock });
      var lad = null; try { lad = viewOf(state, 'p0').ladder || null; } catch (e) { lad = null; }
      var terr = territories().map(function (t) {
        var m = state.market && state.market[t], demand = {}, curve = {}, pts = lad && lad[t] ? {} : null;
        if (pts) productIds().forEach(function (p) { pts[p] = clone(lad[t][p] || []); });
        productIds().forEach(function (p) {
          demand[p] = salesDag(state, t, p, D.price[t] && D.price[t][p]);
          var ref = (m && m.refPrice && m.refPrice[p]) || product(p).P0;
          curve[p] = { q0: forecastDag(state, t, p) || 0, p0: ref, eps: product(p).eps || 1.5 };
        });
        return { node: t, name: node(t).name, demand: demand, price: clone(D.price[t] || {}), refPrice: m && m.refPrice ? clone(m.refPrice) : {}, curve: curve, curvePts: pts };
      });
      var sr = S.solve.ship, solve = null;
      if (sr) { var sp = S.solveShipP || null; solve = { p: sp, status: sr.status, obj: sr.obj, ship: ((sr.fragment && sr.fragment.ship) || []).filter(function (r) { return !sp || r.p === sp; }) }; }
      var vm = {
        screen: 'ship', week: weekNo(), products: productIds().map(function (p) { return { id: p, name: product(p).name || p }; }),
        supply: supply, territories: terr, cost: costMap(), tableaux: benchTableaux(repair(state, 'p0', D).plan), hub: { node: m0().hub, name: node(m0().hub).name }, ship: clone(D.ship), unlocks: { solveShip: !!P.unlocks.solveShip }, solve: solve,
        map: mapVM(D.ship), done: !!S.done.ship, msg: S.msg || unshippedMsg(supply, D.ship), warnings: S.draftWarnings.slice()
      };
      vm.fallback = {
        title: 'Ship desk — from ' + node(from).name + ' (week ' + vm.week + ')',
        lines: ['On hand now: ' + productIds().map(function (p) { return p + ' ' + kg(stock[p]); }).join(', ') + ' (plus what you cook this week; BR waits a week in the tank)']
          .concat(terr.map(function (t) { return t.name + ': forecast ' + productIds().map(function (p) { return p + ' ' + kg(t.demand[p]); }).join(', ') + ' · cost ' + (vm.cost[from + '|' + t.node] !== undefined ? money(vm.cost[from + '|' + t.node]) + '/kg' : '?'); }))
          .concat(P.handDone.ship ? [] : ['Hand workbench (NWC → MODI) required before the Professor can solve transport.']).concat(S.draftWarnings.map(function (w) { return '! ' + w; })),
        fields: [].concat.apply([], terr.map(function (t) {
          return [].concat.apply([], productIds().map(function (p) {
            var q = 0; D.ship.forEach(function (s) { if (s.to === t.node && s.p === p) q += s.q; });
            return [{ label: t.name + ' ' + p + ' ship kg', value: q / 100, cmd: 'ship-set', payload: { from: from, to: t.node, p: p }, key: 'kg' },
              { label: t.name + ' ' + p + ' price $/kg', value: (t.price[p] || 0) / 100, cmd: 'price-set', payload: { node: t.node, p: p }, key: 'price', scale: 100 }];
          }));
        })),
        actions: [{ label: 'Mark tableau solved by hand (dev)', cmd: 'workbench-done', payload: {}, enabled: !P.handDone.ship },
          { label: 'Solve transport (Professor)', cmd: 'solve-ship', enabled: vm.unlocks.solveShip }, { label: 'Apply Professor plan', cmd: 'apply-ship', enabled: !!solve },
          { label: 'End week', cmd: 'end-week', enabled: canEndWeek() }]
      };
      return vm;
    }

    /** Realised market per town × product from the week's market events: total = Σ kg sold by ALL sellers (players + street dealer),
        i.e. every kg the buyers actually bought, spill-over included. So total ≥ any one seller's sold. Q = buyers wanted at these prices. */
    function marketTotals(events) {
      var out = {};
      (events || []).forEach(function (e) {
        if (!e || e.type !== 'market') return;
        var rows = (e.rows || []).map(function (r) { return { pid: r.pid, sold: r.sold || 0 }; });
        if (!out[e.node]) out[e.node] = {};
        out[e.node][e.p] = { total: rows.reduce(function (a, r) { return a + r.sold; }, 0), Q: e.Q || 0, sellers: rows };
      });
      return out;
    }

    function postmortemVM(post, acked, explainSaved) {
      post = post || {};
      var me = (post.reports && post.reports.p0) || {}, rv = (post.reports && post.reports.p1) || null, plan = (me.decisions && me.decisions.plan) || {};
      var names = {}; territories().concat([kitchenNode(), m0().hub]).forEach(function (n) { names[n] = node(n).name; });
      productIds().forEach(function (p) { names[p] = product(p).name; }); ingredientIds().concat(['SYR']).forEach(function (i) { names[i] = ingredient(i).name || ING_NAMES[i]; });
      var det = (me.costs && me.costs.detail) || null;
      var stB = post.stateBefore, cashBefore = stB && stB.players && stB.players.p0 ? stB.players.p0.cash : null;
      var lanes = (me.transport && me.transport.lanes) || null;
      var vm = {
        screen: 'postmortem', week: post.week, report: me, names: names, cashBefore: cashBefore,
        fixedLines: det ? [{ label: kitchenSpec('FREEZER').name + ' upkeep', cents: det.fixed || 0 }].concat(det.interest ? [{ label: 'Loan interest', cents: det.interest }] : []) : null,
        buyLines: (plan.buy || []).map(function (b) { return { item: b.item, src: b.src, q: b.q, price: srcPrice(b.item, b.src) }; }),
        shipLines: lanes ? lanes.map(function (l) { return { from: l.from, to: l.to, p: l.p, q: l.q, cpk: l.cpk !== undefined ? l.cpk : (l.q ? Math.round(l.cost * 100 / l.q) : 0), km: l.km, cost: l.cost }; }) : null,
        rival: rv ? { name: 'Tuco', profit: rv.profit } : null,
        marginal: { SUG: { price: srcPrice('SUG', 'smugA'), name: 'Smuggler A' }, CS: { price: srcPrice('CS', 'grocery'), name: 'the grocery' } },
        markets: marketTotals(post.events),
        prompt: PROMPTS[((post.week || 1) - 1) % PROMPTS.length], explain: acked ? (explainSaved || '') : S.explainText, minChars: MIN_EXPLAIN, acked: !!acked
      };
      var h = me.hindsight;
      vm.fallback = {
        title: 'Post-mortem — week ' + post.week,
        lines: ['Your profit ' + money(me.profit) + ' = revenue ' + money(me.revenue) + ' − costs ' + money(me.costs && me.costs.total),
          h ? 'Best plan found on the same market ' + money(h.profit) + ' → gap ' + money(h.gap) : 'Optimum: not available (models/hindsight).',
          rv ? 'Tuco: ' + money(rv.profit) : ''].concat(h && h.explain ? h.explain.map(function (e) { return e.layer + ': ' + money(e.loss) + ' — ' + e.text; }) : [])
          .concat(Object.keys(me.shadow || {}).sort().map(function (k) { return 'Shadow price ' + k + ': ' + money(me.shadow[k]); })),
        fields: acked ? [] : [{ label: vm.prompt, value: S.explainText, cmd: 'explain', payload: {}, key: 'text', type: 'text' }],
        actions: acked ? [{ label: 'Back to HQ', cmd: 'nav', payload: { to: 'hq' } }] : [{ label: 'Close the case', cmd: 'ack-report' }]
      };
      return vm;
    }
    function lastReportPost() {
      var n = S.season.log.weeks.length; if (!n) return null;
      var meta = (S.season.log.meta.post && S.season.log.meta.post[S.season.log.weeks[n - 1].w]) || {};
      return buildPost(n, S.season.states[n - 1], S.season.results[n - 1], meta);
    }

    function notebookVM() {
      var r = S.notebook.result, out = r ? r.out : null;
      if (typeof out === 'string') out = out.split('\n');
      var bridge = get('gams.bridge'), prelude = null;
      try { if (bridge && bridge.cookData && bridge.prelude) prelude = bridge.prelude('cook', bridge.cookData(viewOf(st(), 'p0'), { plan: repair(st(), 'p0', S.draft).plan })); } catch (e) { prelude = null; }
      var errs = r && r.errors ? r.errors.map(function (e) { return typeof e === 'string' ? { code: 0, line: 0, msg: e } : e; }) : [];
      var vm = { screen: 'notebook', desk: 'cook', src: notebookSrc(), template: get('gams.templates.cook') || undefined, prelude: prelude, running: !!S.notebook.running,
        output: out || null, errors: errs, warnings: (r && r.warnings) || [], status: r && r.solve ? r.solve.status : (r && r.status), obj: r && r.solve ? r.solve.obj : (r && r.obj),
        fragment: r && r.fragment || null, canApply: !!(r && r.ok && r.fragment), applied: !!S.notebook.applied };
      vm.fallback = { title: 'Notebook — cook desk (GAMS)', lines: r ? [r.ok ? 'Solved: ' + vm.status : 'Errors:'].concat(errs.map(function (e) { return e.code + ' line ' + e.line + ': ' + e.msg; })) : ['`$include week` injects this week\'s data.'],
        fields: [{ label: 'GAMS source', value: vm.src, cmd: 'notebook-edit', payload: {}, key: 'src', type: 'textarea' }],
        actions: [{ label: 'Run', cmd: 'notebook-run' }, { label: 'Apply to cook desk', cmd: 'notebook-apply', enabled: vm.canApply }, { label: '← Cook desk', cmd: 'nav', payload: { to: 'cook' } }] };
      return vm;
    }

    function modeldeskVM() {
      var state = st(), P = prog(), me = state.players.p0, inv = (me.inv && me.inv[kitchenNode()]) || {};
      var prices = {}, demand = {}, stock = {}, cost = {};
      var mixD = null; try { var Cm = get('models.common'), dm = fn('models.mix.demand'); if (Cm && dm) mixD = dm(Cm.ctx(viewOf(state, 'p0'), {}), repair(state, 'p0', S.draft).plan); } catch (e) { mixD = null; }
      // D̂ = the cook model's demand cap (models/mix.demand: HC this week − stock; BR next week − stock left over)
      productIds().forEach(function (p) { prices[p] = plannedPrice(p); var d = 0; territories().forEach(function (t) { var pr = S.draft && S.draft.price[t] && S.draft.price[t][p]; d += salesDag(state, t, p, pr); }); stock[p] = inv[p] || 0; demand[p] = mixD && mixD[p] ? Math.round(mixD[p].cap) : Math.max(0, d - stock[p]); });
      ingredientIds().concat(['SYR']).forEach(function (i) { stock[i] = inv[i] || 0; });
      ingredientIds().forEach(function (i) { srcList(i).forEach(function (s) { cost[i === 'SUG' ? 'SUG_' + s : i] = srcPrice(i, s); }); });
      var shipT = null, sv = shipVM();
      var cols = sv.territories.map(function (t) { return { id: t.node, name: t.name, q: t.demand.HC || 0 }; });
      shipT = { supply: sv.supply.map(function (s) { return { id: s.node, name: s.name, q: s.stock.HC || 0 }; }), demand: cols,
        cost: sv.supply.map(function (s) { return cols.map(function (c) { var v = sv.cost[s.node + '|' + c.id]; return v === undefined ? 0 : v; }); }) };
      var vm = { screen: 'modeldesk', desk: S.mdDesk || 'cook', done: { cook: !!P.modelDone.cook, ship: !!P.modelDone.ship }, week: weekNo(),
        data: { prices: prices, demand: demand, stock: stock, cost: cost }, ship: shipT };
      vm.fallback = { title: 'Model Desk — ' + vm.desk, lines: ['Formulate the ' + vm.desk + ' model from cards (ui/modeldesk.js).'],
        actions: [{ label: 'Sign the model (dev skip)', cmd: 'model-done', payload: { desk: vm.desk, ok: true } }] };
      return vm;
    }

    function viewModel(screen) {
      screen = screen || S.screen;
      var vm;
      switch (screen) {
        case 'title':
          var saved = season().loadLog();
          vm = { screen: 'title', title: 'Rock Candy', subtitle: 'Mesa Dulce County. Sugar is rationed. You can do the maths.', premise: PREMISE, hasSave: !!saved,
            saveInfo: saved ? 'Saved season: ' + (saved.setup.seats[0].name || 'your crew') + ', ' + saved.weeks.length + (saved.weeks.length === 1 ? ' week' : ' weeks') + ' played' : null };
          vm.fallback = { title: 'ROCK CANDY', lines: [vm.subtitle], actions: [{ label: 'New season', cmd: 'new-game' }, { label: 'Continue', cmd: 'continue', enabled: vm.hasSave }] };
          break;
        case 'crew': {
          var cast = get('content.cast');
          var origins = season().ORIGINS.map(function (o) { var p = cast && cast.people && cast.people[o], pk = PERKS[o] || {}; return { id: o, name: p ? p.name : season().DEFAULT_NAMES[o], tagline: p ? (p.tagline || '') : '', role: p ? p.role : o, bio: p ? p.bio : '', line: p ? p.line : '', skill: pk.skill || '', perk: pk.perk || '', perkActive: false }; });
          vm = { screen: 'crew', origins: origins, selected: S.origin, name: S.name };
          vm.fallback = { title: 'Pick your crew', lines: origins.filter(function (o) { return o.id === S.origin; }).map(function (o) { return o.role + ': ' + o.bio; }).concat(['Your rival: Tuco Salamanca, "more is more".']),
            fields: [{ label: 'Crew name (optional)', value: S.name, cmd: 'pick-origin', payload: {}, key: 'name', type: 'text' }],
            actions: origins.map(function (o) { return { label: (o.id === S.origin ? '● ' : '○ ') + o.name, cmd: 'pick-origin', payload: { origin: o.id } }; }).concat([{ label: 'Start the season', cmd: 'start' }]) };
          break;
        }
        case 'opening': case 'radio': {
          var lines = dialogueLines(screen === 'opening' ? 'opening' : 'radio');
          vm = { screen: screen, id: S.dlg.id, lines: lines, index: Math.min(S.dlg.index, Math.max(0, lines.length - 1)), origin: seat0().origin, playerName: seat0().name,
            seen: screen === 'opening' ? false : true };
          vm.fallback = { title: screen === 'opening' ? 'Mesa Dulce' : 'KMDX 1340 AM — week ' + weekNo(), lines: lines.map(function (l) { return l.who + ': ' + l.text; }), actions: [{ label: 'Continue', cmd: 'dialogue.done', payload: { id: S.dlg.id } }] };
          break;
        }
        case 'modeldesk': vm = modeldeskVM(); break;
        case 'cook': vm = cookVM(); break;
        case 'ship': vm = shipVM(); break;
        case 'notebook': vm = notebookVM(); break;
        case 'hq': vm = mapVM(); vm.screen = 'hq'; vm.fallback = { title: 'HQ — Mesa Dulce County', lines: territories().map(function (t) { return node(t).name + ' (' + t + ')'; }), actions: [{ label: 'Radio', cmd: 'nav', payload: { to: 'radio' } }, { label: 'Cook desk', cmd: 'nav', payload: { to: 'cook' } }] }; break;
        case 'resolving': vm = { screen: 'resolving', label: S.busyLabel }; vm.fallback = { title: 'Resolving the week…', lines: [S.busyLabel], actions: [] }; break;
        case 'playback': {
          var steps = playbackSteps(), i = Math.min(S.playbackStep, Math.max(0, steps.length - 1)), stp = steps[i] || { title: '', lines: [] };
          vm = { screen: 'playback', week: S.post && S.post.week, post: S.post, seats: (S.season && S.season.log && S.season.log.setup && S.season.log.setup.seats) || [], steps: steps, step: i, map: mapVM(stp.flows || ((S.post && S.post.reports.p0 && S.post.reports.p0.decisions) ? S.post.reports.p0.decisions.plan.ship : [])) };
          if (stp.node) vm.map.sel = stp.node;
          vm.fallback = { title: 'Week ' + vm.week + ' — ' + stp.title, lines: stp.lines, map: vm.map, actions: [{ label: 'Next', cmd: 'playback-next' }, { label: 'Skip to the report', cmd: 'playback-done' }] };
          break;
        }
        case 'postmortem': vm = postmortemVM(S.post, false); break;
        case 'report': { var lp = S.season && lastReportPost(); var wk = S.season && S.season.log.weeks[S.season.log.weeks.length - 1]; vm = postmortemVM(lp, true, wk && wk.explain && wk.explain.p0); vm.screen = 'report'; break; }
        default: vm = { screen: screen }; vm.fallback = { title: screen, lines: [], actions: [] };
      }
      vm.shell = shellVM();
      vm.busy = S.busy; vm.error = S.error;
      return vm;
    }

    // ----- rendering (DOM only when a root exists) -----
    var SCREEN_UI = { title: ['title'], crew: ['crew'], opening: ['dialogue'], radio: ['dialogue'], modeldesk: ['modeldesk'], cook: ['cook'], ship: ['ship'],
      notebook: ['notebook'], hq: ['map'], playback: ['playback'], postmortem: ['postmortem'], report: ['postmortem'], resolving: ['resolving'] };   // ui/vfx.js: Tuco waits in a lawn chair
    function uiFor(screen) {
      var c = SCREEN_UI[screen] || [screen];
      for (var i = 0; i < c.length; i++) { var m = get('ui.' + c[i]); if (m && typeof m.mount === 'function') return { mod: m, key: c[i] }; }
      if (screen === 'title' && typeof document !== 'undefined') return { mod: { mount: titleMount }, key: 'builtin-title' };
      if (screen === 'crew' && typeof document !== 'undefined') return { mod: { mount: crewMount }, key: 'builtin-crew' };
      return null;
    }
    function render() {
      if (!S.root || typeof document === 'undefined') return;
      var vm = viewModel(S.screen), bound = function (n, p) { return cmd(n, p); };
      var sh = get('ui.shell');
      if (!S.ui.stage) {
        S.root.textContent = '';
        try { if (sh && typeof sh.mount === 'function') { S.ui.shell = sh.mount(S.root, vm.shell, bound); S.ui.stage = S.ui.shell.stage || S.root.querySelector('.rc-stage'); } }
        catch (e) { warn('shell', 'ui.shell.mount failed: ' + e.message); S.ui.shell = null; }
        if (!S.ui.stage) {
          S.root.textContent = ''; S.ui.shell = null;
          S.ui.shellEl = document.createElement('div'); S.ui.shellEl.className = 'rc-shell';
          S.ui.stage = document.createElement('main'); S.ui.stage.className = 'rc-stage';
          S.root.appendChild(S.ui.shellEl); S.root.appendChild(S.ui.stage);
        }
      }
      ensureCss();
      try { if (S.ui.shell) S.ui.shell.update(vm.shell); else fallbackShell(S.ui.shellEl, vm.shell); } catch (e) { warn('shell-up', 'ui.shell.update failed: ' + e.message); }
      var u = uiFor(S.screen), key = S.screen + ':' + (u ? u.key : 'fallback') + ':' + (vm.id || '');
      try {
        if (S.ui.name === key && S.ui.screen) S.ui.screen.update(vm);
        else {
          if (S.ui.screen && S.ui.screen.unmount) { try { S.ui.screen.unmount(); } catch (e) { /* */ } }
          S.ui.stage.textContent = '';
          S.ui.screen = u ? u.mod.mount(S.ui.stage, vm, bound) : fallbackMount(S.ui.stage, vm, bound);
          S.ui.name = key;
          if (!u && ['resolving', 'title', 'crew', 'playback'].indexOf(S.screen) < 0) warn('ui:' + S.screen, 'no UI module for screen "' + S.screen + '" — plain fallback renderer');
        }
      } catch (e) {
        if (typeof console !== 'undefined') console.error('[RC.controller] UI for ' + S.screen + ' failed', e);
        S.ui.stage.textContent = ''; S.ui.screen = fallbackMount(S.ui.stage, vm, bound); S.ui.name = key + ':fb';
      }
    }

    api.cmd = cmd; api.viewModel = viewModel; api.endWeek = endWeek; api.render = render;
    api.session = function () { return S; };
    api.playbackSteps = playbackSteps;
    api.start = function () { if (S.root && RC.app.compute) RC.app.compute.init(); render(); return api; };
    current = api;
    season().registerHot(function () { return S.season ? { log: S.season.log, screen: S.screen } : null; });
    return api;
  }

  // ---------- plain fallback renderer (title, crew, playback, and any screen whose ui/ module is missing) ----------
  function h(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = String(text); return e; }
  function fallbackShell(el, s) {
    el.textContent = '';
    var bar = h('header', 'rc-fb-bar');
    bar.appendChild(h('strong', null, 'ROCK CANDY'));
    if (s.week) bar.appendChild(h('span', null, ' · Week ' + s.week + ' · ' + s.player + ' · ' + money(s.cash) + ' · Heat ' + ((s.heat || 0) / 10).toFixed(1) + ' ' + heatWord(s.heat)));
    (s.tabs || []).forEach(function (t) { var b = h('button', 'btn small', t.label); b.disabled = !!t.locked; b.addEventListener('click', function () { current && current.cmd('nav', t.id); }); bar.appendChild(b); });
    if (s.end) { var e = h('button', 'btn', s.end.label); e.disabled = !s.end.enabled; e.title = s.end.why || ''; e.addEventListener('click', function () { current && current.cmd('end-week'); }); bar.appendChild(e); }
    el.appendChild(bar);
    if (s.error) el.appendChild(h('p', 'rc-fb-error', s.error));
    if (s.storageOk === false) el.appendChild(h('p', 'rc-fb-warn', 'Progress will not be kept (storage unavailable).'));
  }
  function fallbackMount(el, vm, cmd) {
    function draw(v) {
      el.textContent = '';
      var f = v.fallback || { title: v.screen, lines: [], actions: [] };
      var box = h('section', 'rc-fb');
      box.appendChild(h('h2', 'display', f.title));
      if (f.map && RC.ui && RC.ui.map && typeof RC.ui.map.svg === 'function') {
        try { var wrap = h('div', 'rc-fb-map'); wrap.innerHTML = RC.ui.map.svg(f.map, { id: 'fbmap' }); box.appendChild(wrap); } catch (e) { /* map optional */ }
      }
      (f.lines || []).forEach(function (l) { if (l) box.appendChild(h('p', null, l)); });
      (f.fields || []).forEach(function (fd) {
        var lab = h('label', 'rc-fb-field'); lab.appendChild(h('span', null, fd.label + ' '));
        var inp = h(fd.type === 'textarea' ? 'textarea' : 'input');
        if (fd.type !== 'textarea') inp.type = fd.type || 'number'; else { inp.rows = 16; inp.cols = 80; }
        inp.value = fd.value === undefined || fd.value === null ? '' : fd.value;
        inp.addEventListener(fd.type === 'text' ? 'input' : 'change', function () {
          var p = JSON.parse(JSON.stringify(fd.payload || {}));
          var val = (fd.type === 'text' || fd.type === 'textarea') ? inp.value : Number(inp.value);
          p[fd.key] = fd.scale ? Math.round(val * fd.scale) : val;
          cmd(fd.cmd, p);
        });
        lab.appendChild(inp); box.appendChild(lab);
      });
      var row = h('div', 'rc-fb-actions');
      (f.actions || []).forEach(function (a) {
        var b = h('button', 'btn', a.label); b.disabled = a.enabled === false || !!v.busy;
        b.addEventListener('click', function () { cmd(a.cmd, a.payload || {}); });
        row.appendChild(b);
      });
      box.appendChild(row);
      el.appendChild(box);
    }
    draw(vm);
    // text inputs keep focus: only redraw when the screen content changes structurally
    return { update: function (v) { var a = document.activeElement; if (a && el.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type === 'text') return; draw(v); }, unmount: function () { el.textContent = ''; } };
  }

  return {
    create: create,
    cmd: function (n, p) { return current ? current.cmd(n, p) : Promise.reject(new Error('controller not created')); },
    viewModel: function (s) { return current ? current.viewModel(s) : null; },
    endWeek: function () { return current ? current.endWeek() : Promise.resolve(null); },
    current: function () { return current; }
  };
})();
if (typeof module !== 'undefined') module.exports = RC.app.controller;
