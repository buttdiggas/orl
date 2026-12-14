/* Kranich Logistics — engine: state, save, router, top bar, dialogue + episode runner. */
var G = (function () {
  var KEY = 'constrained-save-v1';
  var state = { cash: 1500, stars: {}, done: {}, cards: {}, gams: {}, name: 'You' };
  function load(d) { if (d && typeof d === 'object') Object.keys(state).forEach(function (k) { if (d[k] !== undefined) state[k] = d[k]; }); }
  try { load(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(function () { return state; });

  var app = document.getElementById('app'), screens = {}, modes = {};
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('show'); }, 2200); }
  function totalStars() { var s = 0; Object.keys(state.stars).forEach(function (k) { s += state.stars[k]; }); return s; }

  function bar() {
    return '<header class="bar"><div class="logo">' + Art.logo() + 'KRANICH FREIGHT &amp; FORWARDING</div>' +
      '<span class="stat">Cash <b>€' + state.cash.toLocaleString('en') + '</b></span><span class="stat">Reputation <b>' + totalStars() + '★</b></span>' +
      '<nav class="nav"><button class="btn small" data-go="hub">Pinboard</button><button class="btn small ghost" data-go="logbook">Logbook</button><button class="btn small dark" data-go="machine">Machine Room</button></nav></header>';
  }
  function wireBar(root) { root.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { go(b.dataset.go); }; }); }

  var hashes = { hub: 'pinboard', logbook: 'logbook', machine: 'machine-room', title: '' };
  function go(name, arg) {
    app.innerHTML = '';
    window.scrollTo(0, 0);
    if (hashes[name] !== undefined) { try { history.replaceState(null, '', hashes[name] ? '#' + hashes[name] : location.pathname); } catch (e) {} }
    screens[name](app, arg);
  }
  function fromHash() {
    var h = location.hash.replace('#', '');
    for (var k in hashes) if (hashes[k] && hashes[k] === h) return k;
    return 'title';
  }

  // ---------- dialogue ----------
  function talk(root, step, done) {
    var i = 0, lines = step.lines;
    root.innerHTML = bar() + '<section class="scene"><div class="bg"></div><div class="speech" tabindex="0" role="button" aria-label="Continue dialogue"></div></section>';
    wireBar(root);
    var bg = root.querySelector('.bg'), sp = root.querySelector('.speech');
    function show() {
      var L = lines[i], who = L[0], mood = L[1], text = L[2];
      var side = who === 'vane' || who === 'aura' ? 'right' : 'left';
      bg.innerHTML = Art.scene(L[3] || step.bg, who, mood, side);
      sp.innerHTML = '<div class="who ' + who + '">' + esc(who === 'you' ? state.name : Art.names[who]) + '</div><div class="line">' + text + '</div><div class="more">' + (i < lines.length - 1 ? 'click or press Enter ▸' : 'continue ▸') + '</div>';
    }
    function next() { i++; if (i >= lines.length) done(); else show(); }
    sp.onclick = next;
    sp.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } };
    show(); sp.focus();
  }

  // ---------- episode runner ----------
  var run = null;
  function playEpisode(root, id) {
    var ep = Content.episodes[id];
    run = { id: id, step: 0, mistakes: 0, hints: 0 };
    nextStep(root);
  }
  // bring el into view only if it is (partly) off screen; never jumps when it is already visible
  function focus(el) {
    if (!el || !el.getBoundingClientRect) return;
    setTimeout(function () { var r = el.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, 0);
  }
  function nextStep(root) {
    var ep = Content.episodes[run.id], step = ep.steps[run.step];
    if (!step) return finish(root);
    var adv = function () { run.step++; nextStep(root); };
    if (step.type === 'talk') return talk(root, step, adv);
    if (step.type === 'vane') return vaneCard(root, step, adv);
    if (step.type === 'mode') {
      root.innerHTML = bar() + '<main class="stage" id="mode"></main>';
      window.scrollTo(0, 0);
      wireBar(root);
      var api = {
        done: adv,
        mistake: function () { run.mistakes++; },
        hint: function () { run.hints++; },
        fb: function (box, msg, kind) { box.className = 'fb ' + (kind || ''); box.innerHTML = msg; focus(box); },
        focus: focus, // modes call api.focus(el) when a new step prompt appears
        esc: esc, toast: toast
      };
      return modes[step.mode](root.querySelector('#mode'), step.cfg, api);
    }
  }
  function vaneCard(root, step, done) {
    root.innerHTML = bar() + '<main class="stage single"><div class="panel dark" style="max-width:860px;justify-self:center;align-self:start;width:100%">' +
      '<div class="row" style="align-items:flex-start;flex-wrap:nowrap"><svg viewBox="0 0 300 340" style="width:130px;flex:none" aria-hidden="true">' + Art.bust('vane', 'smug') + '</svg>' +
      '<div><span class="tag red">Calling card · Threat level ' + esc(step.tier || 'T2') + '</span><div class="vcard"><div>' + step.title + '</div><div class="eq">' + step.eq + '</div><div>' + step.text + '</div></div>' +
      '<p style="margin-top:14px">' + (step.note || '') + '</p><button class="btn red" id="acc">Rebuild the plan ▸</button></div></div></div></main>';
    wireBar(root);
    root.querySelector('#acc').onclick = done;
  }
  function finish(root) {
    var ep = Content.episodes[run.id];
    var stars = 1 + (run.mistakes <= 3 ? 1 : 0) + (run.hints === 0 && run.mistakes <= 6 ? 1 : 0);
    var reward = Math.max(100, ep.reward - run.mistakes * 25 - run.hints * 40);
    var first = !state.done[run.id];
    state.done[run.id] = true;
    state.stars[run.id] = Math.max(state.stars[run.id] || 0, stars);
    if (first) state.cash += reward;
    (ep.cards || []).forEach(function (c) { state.cards[c] = true; });
    save();
    root.innerHTML = bar() + '<main class="stage"><div class="fig" style="min-height:0;aspect-ratio:1000/420;align-self:start">' + Art.scene(ep.debriefBg || 'office', 'greta', 'smile', 'left') + '</div>' +
      '<div class="panel"><span class="tag">Debrief · ' + esc(ep.title) + '</span><h2>' + '★'.repeat(stars) + '<span class="muted">' + '★'.repeat(3 - stars) + '</span></h2>' +
      '<p>' + ep.debrief + '</p><p class="mono">Slips: ' + run.mistakes + ' · Hints: ' + run.hints + (first ? ' · Paid: €' + reward : ' · (replay, no payout)') + '</p>' +
      '<p><b>New Logbook cards:</b> ' + (ep.cards || []).map(function (c) { return esc(Content.cards[c].title); }).join(', ') + '</p>' +
      (ep.unlocksGams ? '<p>Machine Room ticket unlocked: <b>' + esc(ep.unlocksGams) + '</b></p>' : '') +
      '<div class="row"><button class="btn" data-go="hub">Back to the pinboard</button><button class="btn ghost" data-go="logbook">Open Logbook</button></div></div></main>';
    wireBar(root);
  }

  return { state: state, save: save, go: go, fromHash: fromHash, bar: bar, wireBar: wireBar, screens: screens, modes: modes,
    esc: esc, el: el, toast: toast, playEpisode: playEpisode, totalStars: totalStars, load: load };
})();
