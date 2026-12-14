/* Kranich Logistics — screens: title, pinboard hub, logbook; boot. */
{
  var S = G.state, esc = G.esc;

  G.screens.title = function (root) {
    var has = Object.keys(S.done).length > 0, armed = false;
    root.innerHTML = '<main class="title"><div class="cover"><div class="art">' + Art.cover() + '</div><div class="txt">' +
      '<span class="stamp">CLASSIFIED · KRANICH F&amp;F</span><h1>Constrained</h1>' +
      '<p style="font-size:18px">Hafenstadt, 1962. The family freight firm leased a giant AI, AURA, from NULLPUNKT Holding. Its plans are confident nonsense, and NULLPUNKT\'s CEO <b>Cassius Vane</b> is waiting to buy the depots for pennies.</p>' +
      '<p>You are the new dispatcher. Your only weapon is a model you understand: build it, solve it by hand, then teach AURA to write it in GAMS.</p>' +
      '<div class="row">' + (has ? '<button class="btn" id="cont">Continue</button>' : '') + '<button class="btn ' + (has ? 'ghost' : '') + '" id="new">' + (has ? 'New game' : 'Start the first shift') + '</button><button class="btn dark" id="mr">Machine Room (GAMS)</button><button class="btn dark" id="cr">Cold Run</button></div>' +
      '<p class="muted" style="font-size:14px;margin:0">A game about linear programming, networks and GAMS.</p></div></div></main>';
    if (has) root.querySelector('#cont').onclick = function () { G.go('hub'); };
    root.querySelector('#mr').onclick = function () { G.go('machine'); };
    root.querySelector('#cr').onclick = function () { G.go('coldrun'); };
    root.querySelector('#new').onclick = function (e) {
      if (has && !armed) { armed = true; e.target.textContent = 'Erase save and restart?'; return; }
      if (has) { G.load({ cash: 1500, stars: {}, done: {}, cards: {}, gams: {} }); G.save(); }
      G.playEpisode(root, 0);
    };
  };

  function allPins() {
    var eps = Content.episodes, list = Object.keys(eps).map(function (k) { var e = eps[k]; return { id: +k, title: e.title, pin: e.pin, teaches: e.teaches, blurb: e.blurb, playable: true }; });
    Content.upcoming.forEach(function (u) { if (!eps[u[0]]) list.push({ id: u[0], title: u[1], pin: u[2], teaches: u[3], blurb: 'Coming in the next build.', playable: false }); });
    return list.sort(function (a, b) { return a.id - b.id; });
  }
  var NEEDS = { 2: 1, 5: 4, 11: 10 }; // Ep2 builds on Ep1's pallets, Ep5 on Ep4's MODI, the finale on Ep10's tours
  function unlocked(p) { return p.playable && (p.id === 0 || (S.done[0] && (!NEEDS[p.id] || S.done[NEEDS[p.id]]))); }

  G.screens.hub = function (root) {
    var pins = allPins();
    root.innerHTML = G.bar() + '<main class="hub"><div class="board" aria-label="Pinboard map of the Kranich network"><svg></svg></div>' +
      '<div class="panel"><span class="tag">Mission files</span><h2>The Kranich network</h2><p>Each pin is an episode. Vane\'s black cards mark the ones still under his control. Order is up to you once the prologue is done.</p><p><button class="btn small dark" id="cr">Cold Run: tasks without hints</button></p><div class="eplist">' +
      pins.map(function (p) {
        var st = S.stars[p.id] || 0, ok = unlocked(p);
        return '<div class="ep ' + (ok ? '' : 'locked') + '"><div class="num">' + p.id + '</div><div><b>' + esc(p.title) + '</b><br><span style="font-size:14px">' + esc(p.teaches) + '</span></div>' +
          (ok ? '<div style="text-align:right"><div class="stars">' + '★'.repeat(st) + '<span style="color:#ddd3bf">' + '★'.repeat(3 - st) + '</span></div><button class="btn small" data-ep="' + p.id + '">' + (S.done[p.id] ? 'Replay' : 'Play') + '</button></div>' :
            '<span class="tag red" style="margin:0">' + (p.playable ? 'Do the prologue' : 'Next build') + '</span>') + '</div>';
      }).join('') + '</div></div></main>';
    G.wireBar(root);
    root.querySelector('#cr').onclick = function () { ro.disconnect(); G.go('coldrun'); };
    root.querySelectorAll('[data-ep]').forEach(function (b) { b.onclick = function () { G.playEpisode(root, +b.dataset.ep); }; });
    var svg = root.querySelector('.board svg');
    function draw() {
      var W = svg.clientWidth, H = svg.clientHeight; if (!W || !H || !svg.isConnected) return; var o = '<rect width="' + W + '" height="' + H + '" fill="#b98d5a"/>';
      for (var i = 0; i < 40; i++) { var s = (i * 7919) % 997; o += '<circle cx="' + (s * 13 % W) + '" cy="' + (s * 29 % H) + '" r="1.6" fill="#8f6a40"/>'; }
      var m = 18;
      o += '<rect x="' + m + '" y="' + m + '" width="' + (W - 2 * m) + '" height="' + (H - 2 * m) + '" fill="#efe8da" stroke="#1b1b1e" stroke-width="4" transform="rotate(-0.6 ' + W / 2 + ' ' + H / 2 + ')"/>';
      o += '<path d="M' + m + ' ' + m + ' L' + (W * 0.62) + ' ' + m + ' Q' + (W * 0.5) + ' ' + (H * 0.16) + ' ' + (W * 0.3) + ' ' + (H * 0.18) + ' Q' + (W * 0.12) + ' ' + (H * 0.2) + ' ' + m + ' ' + (H * 0.36) + ' Z" fill="#1d4e5a" stroke="#1b1b1e" stroke-width="3"/>';
      o += '<path d="M' + (W * 0.08) + ' ' + (H * 0.55) + ' Q' + (W * 0.35) + ' ' + (H * 0.45) + ' ' + (W * 0.5) + ' ' + (H * 0.6) + ' T' + (W * 0.95) + ' ' + (H * 0.52) + '" fill="none" stroke="#5cc8c0" stroke-width="6" stroke-linecap="round"/>';
      o += '<text x="' + (W * 0.2) + '" y="' + (H * 0.12) + '" font-family="Oswald,sans-serif" font-size="18" fill="#efe8da">NORTH SEA</text>';
      var P = function (p) { return [m + 20 + p.pin[0] * (W - 2 * m - 40), m + 20 + p.pin[1] * (H - 2 * m - 40)]; };
      var path = pins.filter(unlocked).map(P);
      if (path.length > 1) o += '<polyline points="' + path.map(function (q) { return q.join(','); }).join(' ') + '" fill="none" stroke="#d2452f" stroke-width="3"/>';
      pins.forEach(function (p) {
        var q = P(p), ok = unlocked(p);
        if (!ok) {
          o += '<g transform="translate(' + q[0] + ' ' + q[1] + ') rotate(' + ((p.id * 37) % 14 - 7) + ')"><rect x="-26" y="-17" width="52" height="34" rx="3" fill="#1b1b1e" stroke="#d2452f" stroke-width="2.5"/><text y="6" text-anchor="middle" font-family="Oswald,sans-serif" font-size="16" fill="#d2452f">' + p.id + '</text></g>';
        } else {
          var done = S.done[p.id];
          o += '<g class="pin" data-ep="' + p.id + '" style="cursor:pointer"><circle cx="' + q[0] + '" cy="' + (q[1] + 4) + '" r="17" fill="#1b1b1e"/><circle cx="' + q[0] + '" cy="' + q[1] + '" r="17" fill="' + (done ? '#5cc8c0' : '#e0a526') + '" stroke="#1b1b1e" stroke-width="4"/>' +
            '<text x="' + q[0] + '" y="' + (q[1] + 6) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="17" font-weight="700" fill="#1b1b1e">' + p.id + '</text>' +
            (W > 520 ? '<text x="' + (q[0] + 24) + '" y="' + (q[1] + 5) + '" font-size="14" font-weight="600" fill="#1b1b1e" style="paint-order:stroke;stroke:#efe8da;stroke-width:5px">' + esc(p.title) + '</text>' : '') + '</g>';
        }
      });
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = o;
      svg.querySelectorAll('.pin').forEach(function (g) { g.onclick = function () { ro.disconnect(); G.playEpisode(root, +g.dataset.ep); }; });
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);
  };

  G.screens.logbook = function (root) {
    var ids = Object.keys(Content.cards), have = ids.filter(function (k) { return S.cards[k]; }), flip = false, cur = null;
    root.innerHTML = G.bar() + '<main class="stage single"><div class="panel dark"><span class="tag teal">Logbook</span><h2>What you know (' + have.length + ' of ' + ids.length + ' cards)</h2>' +
      '<p>Recall beats rereading. Draw a card, say the formula out loud, then flip it.</p><div class="row"><button class="btn" id="draw"' + (have.length ? '' : ' disabled') + '>Quick recall</button></div><div id="quiz" style="margin-top:14px"></div></div>' +
      '<div class="cards">' + ids.map(function (k) {
        var c = Content.cards[k], ok = S.cards[k];
        return '<article class="lcard ' + (ok ? '' : 'locked') + '"><h3>' + esc(c.title) + '</h3>' + (ok ? '<p>' + c.body + '</p><div class="f">' + esc(c.f) + '</div><p style="margin:0"><b>Pitfall:</b> ' + c.pit + '</p>' + (k === 'simplex' && G.modes.simplexExplain ? '<button class="btn small" style="margin-top:10px" data-explain="simplexExplain">Open the step-by-step explainer</button>' : '') : '<p>Earn this card in an episode.</p>') + '</article>';
      }).join('') + '</div></main>';
    G.wireBar(root);
    root.querySelectorAll('[data-explain]').forEach(function (b) {
      b.onclick = function () {
        root.innerHTML = G.bar() + '<main class="stage" id="mode"></main>'; G.wireBar(root); window.scrollTo(0, 0);
        G.modes[b.dataset.explain](root.querySelector('#mode'), { from: 'logbook' }, { done: function () { G.go('logbook'); }, mistake: function () {}, hint: function () {},
          fb: function (box, msg, kind) { box.className = 'fb ' + (kind || ''); box.innerHTML = msg; }, esc: esc, toast: G.toast });
      };
    });
    var q = root.querySelector('#quiz');
    root.querySelector('#draw').onclick = function () {
      cur = have[Math.floor(Math.random() * have.length)]; flip = false; show();
    };
    function show() {
      var c = Content.cards[cur];
      q.innerHTML = '<div class="lcard" style="max-width:640px"><h3>' + esc(c.title) + '</h3>' + (flip ? '<p>' + c.body + '</p><div class="f">' + esc(c.f) + '</div>' : '<p>What is the key formula or rule? What is the classic pitfall?</p><button class="btn small" id="fl">Flip</button>') + '</div>';
      if (!flip) q.querySelector('#fl').onclick = function () { flip = true; show(); };
    }
  };

  if (!G.screens.machine) G.screens.machine = function (root) { root.innerHTML = G.bar() + '<main class="stage single"><div class="panel dark"><h2>Machine Room</h2><p>AURA is rebooting…</p></div></main>'; G.wireBar(root); };

  function start() {
    if (location.hash === '#new-game') { G.load({ cash: 1500, stars: {}, done: {}, cards: {}, gams: {} }); try { localStorage.removeItem('constrained-save-v1'); } catch (e) {} G.go('title'); return; }
    G.go(route());
  }
  function route() { return location.hash === '#cold-run' && G.screens.coldrun ? 'coldrun' : G.fromHash(); }
  window.addEventListener('hashchange', function () { var t = route(); if (t !== 'title') G.go(t); });
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(function (d) { if (d && d.done) G.load(d); start(); });
  else start();
}
