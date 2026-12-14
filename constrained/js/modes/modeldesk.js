/* Model Desk: build the model from cards before any arithmetic. Wrong cards are AURA's classic mistakes. */
G.modes.modeldesk = function (root, key, api) {
  var D = G.modeldesks[key], done = {}, chosen = {};
  root.innerHTML = '<div class="fig" style="min-height:420px;display:flex;flex-direction:column"><div style="padding:18px 20px;flex:1">' +
    '<span class="tag teal">Model sheet</span><h2 style="color:#1b1b1e">' + D.title + '</h2><p style="color:#1b1b1e">' + D.brief + '</p>' +
    '<pre id="sheet" style="font-size:clamp(15px,2vw,19px);line-height:1.7;background:#fff;border:3px solid #1b1b1e;border-radius:6px;padding:14px 16px;color:#1b1b1e;overflow-x:auto;margin:0"></pre></div>' +
    (D.pic === 'truck' || key === 'pallets' ? '<svg viewBox="0 0 600 120" style="position:static;width:100%;height:auto;display:block" aria-hidden="true">' + truck() + '</svg>' : '<div class="pic" style="aspect-ratio:1000/420;border-width:3px 0 0;border-radius:0">' + Art.scene(D.bg || 'office', D.who || 'greta', 'neutral', 'left') + '</div>') + '</div>' +
    '<div class="panel"><span class="tag">Model Desk</span><h2>What do we decide, want, and obey?</h2><div id="slots"></div><div class="fb" id="fb"></div><div id="go"></div><div id="doneSlots"></div>' + primer() + '</div>';
  var fb = root.querySelector('#fb');
  function primer() {
    var UI = Content.ui, P = D.primer || {};
    return UI.brief('modeldesk-' + key, {
      q: P.q || 'Which mathematical model describes this decision exactly?',
      idea: P.idea || 'Before any arithmetic, translate the story into three parts: what we choose, what we score, and what limits us. Each line must carry one clear unit.',
      steps: D.steps || ['Pick the decision variables.', 'Pick their allowed values.', 'Pick the objective.', 'Select every constraint, and only real ones.']
    }) + UI.howto('modeldesk-terms' + (P.terms ? '-' + key : ''), P.terms || 'The three building blocks', '<ul>' + (P.pre || '') +
      '<li><b>Decision variable</b>: a number <i>we choose</i>. ' + (P.v || '') + '</li>' +
      '<li><b>Objective</b>: the one number we maximise or minimise, in one unit. ' + (P.o || '') + '</li>' +
      '<li><b>Constraint</b>: a limit that must hold; both sides in the same unit. ' + (P.c || '') + '</li>' +
      (P.u ? '<li><b>Units</b>: ' + P.u + '</li>' : '') + '</ul>');
  }
  function truck() {
    var o = '<rect width="600" height="120" fill="#1d4e5a"/><rect y="96" width="600" height="24" fill="#143841"/>';
    o += '<rect x="80" y="30" width="330" height="62" fill="#e0a526" stroke="#1b1b1e" stroke-width="4"/><rect x="410" y="46" width="80" height="46" fill="#efe8da" stroke="#1b1b1e" stroke-width="4"/>';
    for (var i = 0; i < 5; i++) o += '<rect x="' + (92 + i * 62) + '" y="40" width="52" height="42" fill="' + (i < 3 ? '#efe8da' : '#d2452f') + '" stroke="#1b1b1e" stroke-width="3"/>';
    o += '<circle cx="130" cy="96" r="14" fill="#1b1b1e"/><circle cx="450" cy="96" r="14" fill="#1b1b1e"/><text x="592" y="30" text-anchor="end" font-family="Oswald,sans-serif" font-size="20" fill="#efe8da">5 spaces · 9 t</text>';
    return o;
  }
  function sheet() {
    var lines = D.slots.map(function (s, i) { return done[i] ? s.show(chosen[i]) : s.ph; });
    root.querySelector('#sheet').textContent = lines.join('\n');
  }
  function render() {
    // current card first; answered cards fold below (the sheet on the left shows the result)
    var cur = D.slots.findIndex(function (_, i) { return !done[i]; }), nDone = Object.keys(done).length;
    function slotHtml(s, i) {
      return '<div class="slot"><h3>' + (i + 1) + '. ' + s.q + (s.multi ? ' <span class="muted" style="font-size:14px">(select all that belong)</span>' : '') + '</h3><div class="opts">' +
        s.opts.map(function (o, k) {
          var cls = done[i] ? (o[1] ? (s.multi && !(chosen[i] || []).includes(k) ? '' : 'ok') : '') : (s.multi && (chosen[i] || []).indexOf(k) >= 0 ? 'ok' : '');
          if (!done[i] && s.wrong && s.wrong[k]) cls = 'no';
          return '<button class="opt ' + cls + '" data-s="' + i + '" data-k="' + k + '"' + (done[i] ? ' disabled' : '') + '>' + o[0] + '</button>';
        }).join('') + '</div>' + (s.multi && !done[i] ? '<div style="margin-top:8px"><button class="btn small" data-check="' + i + '">Check constraints</button></div>' : '') + '</div>';
    }
    root.querySelector('#slots').innerHTML = cur >= 0 ? '<p class="muted" style="margin:0 0 4px;font-size:14px">Card ' + (cur + 1) + ' of ' + D.slots.length + '</p>' + slotHtml(D.slots[cur], cur) : '';
    root.querySelector('#doneSlots').innerHTML = nDone ? '<details style="margin:12px 0"><summary>Answered cards (' + nDone + ')</summary>' + D.slots.map(function (s, i) { return done[i] ? slotHtml(s, i) : ''; }).join('') + '</details>' : '';
    root.querySelectorAll('.opt').forEach(function (b) { b.onclick = function () { pick(+b.dataset.s, +b.dataset.k); }; });
    root.querySelectorAll('[data-check]').forEach(function (b) { b.onclick = function () { check(+b.dataset.check); }; });
    sheet();
    if (Object.keys(done).length === D.slots.length) {
      root.querySelector('#go').innerHTML = '<div class="row" style="margin-top:12px;align-items:center;flex-wrap:nowrap"><button class="btn" id="nx" style="flex:none">Solve it ▸</button><span><b>Model complete.</b> AURA can\'t argue with it, because every line has a meaning.</span></div>' + (D.recap ? Content.ui.recap(D.recap) : '');
      root.querySelector('#nx').onclick = api.done;
    }
    api.focus(root.querySelector(cur >= 0 ? '#slots' : '#nx'));
  }
  function pick(i, k) {
    var s = D.slots[i];
    if (s.multi) { var a = chosen[i] = chosen[i] || [], p = a.indexOf(k); if (p >= 0) a.splice(p, 1); else a.push(k); api.fb(fb, '', ''); return render(); }
    if (s.opts[k][1]) { done[i] = true; chosen[i] = k; api.fb(fb, s.opts[k][2], 'good'); }
    else { s.wrong = s.wrong || {}; s.wrong[k] = true; api.mistake(); api.fb(fb, s.opts[k][2], 'bad'); }
    render();
  }
  function check(i) {
    var s = D.slots[i], a = chosen[i] || [], msgs = [];
    s.opts.forEach(function (o, k) {
      var sel = a.indexOf(k) >= 0;
      if (sel && !o[1]) msgs.push('✗ ' + o[0] + ': ' + o[2]);
      if (!sel && o[1]) msgs.push('Missing a limit: ' + o[3]);
    });
    if (msgs.length) { api.mistake(); return api.fb(fb, msgs.join('<br>'), 'bad'); }
    done[i] = true; api.fb(fb, D.limitsOk || 'Exactly the two physical limits of the truck, both in their own units.', 'good'); render();
  }
  render();
};
G.modeldesks = {
  pallets: {
    title: 'Kiel → Hamburg load plan', brief: 'Offer 1: light pallets of 1 t, €20 revenue per pallet. Offer 2: heavy pallets of 3 t, €30 per pallet. Truck: 5 pallet spaces, 9 t payload.',
    primer: {
      q: 'How do we write tonight’s load decision as an LP that a solver (or a pencil) can handle?',
      v: 'Here: how many pallets we take from each offer (counted in pallets).',
      o: 'Here: tonight’s revenue in €, which each pallet adds to at its price.',
      c: 'Here: the truck’s pallet spaces (counted in spaces) and its payload (counted in tonnes).',
      u: 'a light pallet = 1 space, 1 t, €20; a heavy pallet = 1 space, 3 t, €30.'
    },
    limitsOk: 'Exactly the two physical limits of the truck, each in its own unit: spaces (each pallet takes 1 of 5) and tonnes (1 t or 3 t each, 9 t in total).',
    recap: {
      title: 'Recap: the model',
      computed: 'max F = 20x₁ + 30x₂ (€) subject to x₁ + x₂ ≤ 5 (spaces), x₁ + 3x₂ ≤ 9 (t), x₁, x₂ ≥ 0 (pallets).',
      why: 'Once every line has a unit and a meaning, any method (graph, simplex, GAMS) solves the same, checkable problem.',
      drill: '<b>Practice task</b>: "Depict as an LP model", with sets, parameters, variables, objective and constraints.',
      pit: 'Mixing units in one constraint (€ with tonnes), or forgetting x ≥ 0.'
    },
    slots: [
      { q: 'What do we decide?', ph: 'decide:   ???', show: function () { return 'decide:   x₁, x₂ = pallets from offer 1 (1 t), offer 2 (3 t)'; }, opts: [
        ['x = total number of pallets on the truck', false, 'One number cannot tell the offers apart, yet they pay differently (€20 vs €30) and weigh differently.'],
        ['x₁, x₂ = number of pallets taken from offer 1 and offer 2', true, 'Yes. One decision variable per thing we control.'],
        ['x₁, x₂ = revenue earned from each offer', false, 'Revenue is a <i>result</i> of the decision, not the decision itself. We control how many pallets we take.']] },
      { q: 'Which values may they take?', ph: 'domain:   ???', show: function () { return 'domain:   x₁, x₂ ≥ 0          (pallets)'; }, opts: [
        ['x₁, x₂ free (any real number)', false, 'Then the model may "take" −4 pallets of offer 1 to make room. Non‑negativity is part of every LP.'],
        ['x₁, x₂ ∈ {0, 1}', false, 'That would be a yes/no choice per offer, but we may take any quantity.'],
        ['x₁, x₂ ≥ 0', true, 'Correct: non‑negative. (Strictly, pallets are whole numbers. Here the LP optimum happens to be integer; Episode 3 shows what to do when it is not.)']] },
      { q: 'What do we want?', ph: 'goal:     ???', show: function () { return 'goal:     max F = 20x₁ + 30x₂   (€ revenue)'; }, opts: [
        ['max F = x₁ + x₂', false, 'That maximises the <i>number</i> of pallets. It is exactly AURA\'s bug: seven pallets felt better than five.'],
        ['max F = x₁ + 3x₂', false, 'Those are tonnes, not euros. We maximise revenue, not weight.'],
        ['max F = 20x₁ + 30x₂', true, 'Revenue in €: each pallet contributes its price.'],
        ['min F = 20x₁ + 30x₂', false, 'Minimising revenue? Vane would love that plan.']] },
      { q: 'What limits us?', multi: true, ph: 'limits:   ???', show: function () { return 'limits:   x₁ +  x₂ ≤ 5    (pallet spaces)\n          x₁ + 3x₂ ≤ 9    (tonnes)'; }, opts: [
        ['x₁ + x₂ ≤ 5  (pallet spaces)', true, '', 'every pallet takes one of the 5 spaces.'],
        ['x₁ + 3x₂ ≤ 9  (tonnes)', true, '', 'light pallets (offer 1) weigh 1 t and heavy pallets (offer 2) 3 t, with at most 9 t in total.'],
        ['20x₁ + 30x₂ ≤ 9', false, 'This mixes euros with tonnes. Each constraint must keep to one unit.'],
        ['x₁ + x₂ = 7', false, 'That is AURA\'s booking. Nothing forces exactly 7, and 7 > 5 spaces anyway.'],
        ['3x₁ + x₂ ≤ 9', false, 'The weights are swapped: offer 1 is the light pallet (1 t).']] }
    ]
  }
};
