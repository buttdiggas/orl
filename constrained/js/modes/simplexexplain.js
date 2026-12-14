/* Explainer: the primal simplex algorithm, step by step, on the pallet example
   (max F = 20x1 + 30x2; x1 + x2 <= 5 spaces; x1 + 3x2 <= 9 t). Paced click-Next walkthrough:
   tableau (textbook notation BV | x1 x2 | s1 s2 || b_i | theta_i, F row) synchronised with the
   graphical picture (corner walk (0;0) -> (0;3) -> (3;2)). Numbers are checked in tests/simplex.test.js.
   Load after modes/simplex.js (uses G.simplexCore, G.Frac, G.smxStyle).
   cfg (optional): { from: 'logbook' } only changes the label of the final button. */
G.modes.simplexExplain = function (root, cfg, api) {
  cfg = cfg || {};
  var S = G.simplexCore, Fx = G.Frac, esc = api.esc;
  if (G.smxStyle) G.smxStyle();
  if (!document.getElementById('sxe-style')) {
    var st = document.createElement('style'); st.id = 'sxe-style';
    st.textContent =
      '.sxe{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);grid-template-areas:"nav nav" "tab fig" "txt fig";gap:16px;align-items:start}' +
      '.sxe-nav{grid-area:nav;padding:12px 16px}.sxe-tab{grid-area:tab}.sxe-txt{grid-area:txt}.sxe-fig{grid-area:fig;position:sticky;top:10px}' +
      '.sxe-nav h2{margin:2px 0 6px}.sxe-top{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:space-between}' +
      '.sxe-count{font-family:"IBM Plex Mono",monospace;font-size:15px;color:var(--mustard)}' +
      '.sxe-dots{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 2px}.sxe-dot{all:unset;box-sizing:border-box;cursor:pointer;width:28px;height:28px;display:grid;place-items:center;border:2px solid var(--paper);border-radius:50%;font:600 12px "IBM Plex Mono",monospace;color:var(--paper)}' +
      '.sxe-dot.on{background:var(--mustard);color:var(--ink);border-color:var(--ink)}.sxe-dot.seen{background:#2c5a65}.sxe-dot[disabled]{opacity:.35;cursor:not-allowed}.sxe-dot:focus-visible{outline:3px solid var(--teal)}' +
      '.sxe-btns{display:flex;gap:10px;flex-wrap:wrap}.sxe-txt h3{font-size:18px;margin:10px 0 4px}.sxe-txt p,.sxe-txt li{font-size:15px}.sxe-txt ul,.sxe-txt ol{margin:4px 0 8px 20px;padding:0}' +
      '.sxe-math{font:14px/1.5 "IBM Plex Mono",monospace;background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:8px 10px;margin:6px 0 10px;overflow-x:auto;white-space:pre}' +
      '.sxe-why{border-left:5px solid var(--teal);padding-left:10px}.sxe-story{border-left:5px solid var(--mustard);padding-left:10px}' +
      '.sxe-check{border:3px dashed var(--ink);border-radius:8px;padding:10px 12px;margin:10px 0;background:#fff8e6}.sxe-check h3{margin-top:0}' +
      'table.tb td.sxe-col,table.tb th.sxe-col{background:#fde9b0}table.tb td.sxe-piv{background:#e0a526;font-weight:700;box-shadow:inset 0 0 0 3px #1b1b1e}' +
      'table.tb td.sxe-new,table.tb th.sxe-new{background:#d9efe9}table.tb td.sxe-mark{box-shadow:inset 0 0 0 3px #d2452f;color:#a33221;font-weight:700}table.tb td.sxe-ok{box-shadow:inset 0 0 0 3px #3f8f4f}' +
      'table.tb td.sxe-q{color:#d2452f;font-weight:700}table.tb small{display:block;font:11px "IBM Plex Sans",sans-serif;color:#6b7a80;font-weight:400}' +
      '.sxe-cap{font-size:14px;margin:6px 0 4px}.sxe-fig svg{width:100%;height:auto;display:block;background:#fffdf7;border:2px solid #1b1b1e;border-radius:6px}' +
      '.sxe-leg{font-size:12.5px;line-height:1.6}.sxe-leg .sw{display:inline-block;width:18px;height:10px;border:1px solid #1b1b1e;vertical-align:0;margin:0 4px 0 8px}' +
      '@media(max-width:860px){.sxe{grid-template-columns:minmax(0,1fr);grid-template-areas:"nav" "tab" "txt" "fig"}.sxe-fig{position:static}}' +
      '.sxe table.tb th small{white-space:normal;max-width:64px;margin:0 auto;line-height:1.15}' +
      '@media(max-width:520px){.sxe table.tb td,.sxe table.tb th{padding:4px 4px;font-size:13px}.sxe table.tb small{font-size:9.5px;max-width:44px}.sxe .panel{padding:12px}.sxe-math{font-size:12.5px;padding:6px 8px}.sxe-txt p,.sxe-txt li{font-size:14.5px}.sxe-dot{width:24px;height:24px;font-size:11px}}';
    document.head.appendChild(st);
  }

  /* ---------- the three tableaux, computed by the same core the exercise uses ---------- */
  var T0 = S.init({ c: [20, 30], A: [[1, 1], [1, 3]], b: [5, 9], names: ['x₁', 'x₂'] });
  var T1 = S.pivot(T0, 1, 1), T2 = S.pivot(T1, 0, 0);
  function mix(rows, zFrom) { return { names: T0.names, rows: rows, z: zFrom.z, zval: zFrom.zval }; }
  var T9a = mix([T0.rows[0], T1.rows[1]], T0), T9b = mix([T1.rows[0], T1.rows[1]], T0);

  /* ---------- check-yourself state ---------- */
  var res = {}; // id -> true once answered correctly or revealed
  var checks = {
    th: { q: 'θ for the tonnes row: 9 t ÷ 3 t per heavy pallet = ? <span class="muted">(pallets)</span>', ans: 3,
      ok: 'Right: 9 ÷ 3 = <b>3 heavy pallets</b> fit by weight. Space would allow 5, weight only 3, so weight decides.',
      wrong: function (v) {
        if (v === 9) return '9 is b₂ itself: the 9 free tonnes. θ divides by the entry under x₂: 9 t ÷ 3 t per pallet.';
        if (v === 27) return 'You multiplied. θ = b ÷ entry: 9 t ÷ 3 t per pallet. "How many 3‑tonne pallets fit into 9 t?"';
        if (v === 5) return '5 is θ for the <b>spaces</b> row (5 spaces ÷ 1 space per pallet). The tonnes row uses b₂ = 9 and the entry 3.';
        return 'Not quite. Take the tonnes row: b₂ = 9 free tonnes, entry under x₂ = 3 t per heavy pallet. θ = 9 ÷ 3.';
      } },
    fv: { q: 'New revenue in the F row: old value 0 + 30 × (new b of the x₂ row, 3) = ? <span class="muted">(€)</span>', ans: 90,
      ok: 'Right: 0 + 30 · 3 = <b>€90</b>. Three heavy pallets at €30 each.',
      wrong: function (v) {
        if (v === -90) return 'Sign slip. The F row had −30 under x₂, so we <b>add</b> 30 × the pivot row: 0 + 30 · 3 = +90. Revenue cannot drop below €0 by loading paying pallets.';
        if (v === 3) return '3 is the value of x₂ (heavy pallets). The F value is the revenue: €30 per heavy pallet × 3 pallets.';
        if (v === 270) return 'Use the <b>new</b> pivot row (already divided by 3): its b is 3, not 9. 0 + 30 · 3.';
        if (v === 30) return '€30 is the price of one heavy pallet. We load 3 of them: 0 + 30 · 3.';
        return 'Not quite. F‑row b entry: old value 0, plus 30 × the new pivot row\'s b (3). 0 + 30 · 3 = ?';
      } },
    pi: { q: 'Vane offers one extra <b>tonne</b> of payload for €8. How many € does one extra tonne add to F? <span class="muted">(€)</span>', ans: 5,
      ok: 'Right: π₂ = <b>€5</b> per tonne. Paying €8 for something worth €5 loses €3: decline. (In Episode 1 you did exactly that.)',
      wrong: function (v) {
        if (v === 15) return '€15 is π₁, the value of an extra <b>pallet space</b> (column s₁). A tonne is column s₂.';
        if (v === 8) return '€8 is Vane\'s price, not the value. The value is in the F row under s₂ (unused tonnes).';
        if (v === 0) return 'π = 0 would mean "tonnes are not a bottleneck". But s₂ = 0: all 9 t are used. Look under s₂ in the F row.';
        if (v === 120) return '€120 is the whole revenue. The value of <b>one</b> more tonne is the F‑row entry under s₂.';
        return 'Not quite. Look at the F row of Tableau 2 under s₂ (unused tonnes).';
      } }
  };

  /* ---------- text helpers ---------- */
  function why(h) { return '<p class="sxe-why"><b>Why:</b> ' + h + '</p>'; }
  function story(h) { return '<p class="sxe-story"><b>On the truck:</b> ' + h + '</p>'; }
  function math(lines) { return '<div class="sxe-math">' + (typeof lines === 'string' ? lines : lines.join('\n')) + '</div>'; }
  function h3(t) { return '<h3>' + t + '</h3>'; }

  /* ---------- frames: n = step number (1..14), part = sub-step ---------- */
  var frames = [
    { n: 1, title: 'The LP in words and in math', tab: null, fig: { labels: true },
      cap: 'Every point in the teal region is a load that fits the truck. The corners carry their revenue.',
      text: function () {
        return '<details open><summary>What\'s going on</summary>' +
          '<p><b>The question:</b> how many light and heavy pallets go on tonight\'s Kiel → Hamburg truck, so that revenue F in € is as large as possible?</p>' +
          '<p><b>The idea:</b> the simplex method walks from corner to corner of the feasible region, always to a neighbour with more revenue. It does this with a table of numbers (the <b>tableau</b>) instead of a picture.</p>' +
          '<p><b>What you\'ll do:</b></p><ol><li>Click <b>Next</b> (or press →) through 14 steps; ← goes back.</li><li>Answer 3 quick checks on the way.</li><li>Finish with the recipe and the practice checklist.</li></ol></details>' +
          h3('In words') +
          '<p>We decide <b>x₁</b> = light pallets (offer 1: 1 t, €20 each) and <b>x₂</b> = heavy pallets (offer 2: 3 t, €30 each). We want the largest revenue <b>F</b> in €. The truck has <b>5 free pallet spaces</b> and <b>9 t</b> of free load.</p>' +
          h3('In math') +
          math(['max F = 20x₁ + 30x₂      (€)', '  s.t.  x₁ +  x₂ ≤ 5     (pallet spaces)', '        x₁ + 3x₂ ≤ 9     (tonnes)', '        x₁, x₂ ≥ 0       (pallets)']) +
          why('with 2 variables we can draw the region (right) and see the answer. With 20 variables nobody can draw it. Simplex does the same corner walk with arithmetic only. The picture stays here so you can check every step.');
      } },
    { n: 2, title: 'Slack variables: turning ≤ into =', tab: null, fig: { labels: true, sample: true },
      cap: 'Load (1; 1): 3 spaces and 5 t are left over. Those leftovers are the slacks s₁ = 3, s₂ = 5.',
      text: function () {
        return why('the simplex method does arithmetic on <b>equations</b> (Gaussian elimination), and "≤" is not an equation. So we give the gap a name: slack = right side − left side.') +
          math(['s₁ = 5 − x₁ − x₂   →  x₁ +  x₂ + s₁      = 5', 's₂ = 9 − x₁ − 3x₂  →  x₁ + 3x₂      + s₂ = 9', '', 'x₁, x₂, s₁, s₂ ≥ 0']) +
          story('<b>s₁ = unused pallet spaces</b>, <b>s₂ = unused tonnes</b>. A slack is leftover capacity.') +
          h3('Two test loads') +
          math(['load (1; 1): s₁ = 5 − 1 − 1   = 3 spaces free', '             s₂ = 9 − 1 − 3   = 5 t free     ✓', 'load (0; 5): s₂ = 9 − 0 − 15  = −6 t        ✗']) +
          '<p>Negative slack = the constraint is broken (15 t on a 9 t truck). So "fits on the truck" is now the same as "<b>all slacks ≥ 0</b>".</p>' +
          '<p>Slacks earn nothing, so the objective becomes <span class="mono">max F = 20x₁ + 30x₂ + 0s₁ + 0s₂</span>. This is the <b>canonical form</b> Ax + I·s = b. Bonus: the slacks hand us a free starting solution (step 4).</p>';
      } },
    { n: 3, title: 'The starting tableau, row by row', tab: { T: T0, meaning: true }, fig: { cur: [0, 0], labels: true },
      cap: 'Tableau 0 belongs to the corner (0; 0): the empty truck.',
      text: function () {
        return '<p>The tableau is just the two equations and the objective, written as a grid of coefficients.</p>' +
          h3('Rows') +
          '<ul><li><b>s₁ row</b> = <span class="mono">1x₁ + 1x₂ + 1s₁ + 0s₂ = 5</span>: of 5 spaces, a light pallet uses 1, a heavy pallet uses 1.</li>' +
          '<li><b>s₂ row</b> = <span class="mono">1x₁ + 3x₂ + 0s₁ + 1s₂ = 9</span>: a light pallet weighs 1 t, a heavy one 3 t.</li>' +
          '<li><b>F row</b>: move everything in F = 20x₁ + 30x₂ to the left: <span class="mono">F − 20x₁ − 30x₂ = 0</span>. So the F row holds <b>−20, −30, 0, 0</b> and the value 0. That is why the signs are <b>negated</b>.</li></ul>' +
          h3('Columns') +
          '<ul><li><b>BV</b> (basic variable) = who "owns" the row. Its column has a 1 in its own row and 0 everywhere else: s₁ and s₂ form the identity block.</li>' +
          '<li><b>x₂ column</b> (1, 3, −30): one heavy pallet takes 1 space, 3 t, and brings €30 (sign flipped in the F row).</li>' +
          '<li><b>b<sub>i</sub></b> = current value of the row\'s BV: 5 free spaces, 9 free tonnes. In the F row: current revenue, €0.</li>' +
          '<li><b>θ<sub>i</sub></b> = empty for now. It is filled in the ratio test (step 7).</li></ul>' +
          '<details open><summary>How to read this tableau</summary><p>Every variable that is <b>not</b> listed under BV is 0. A BV takes the value in its b cell. A number inside the grid = how much that row\'s resource one unit of the column variable uses. The small grey words under each heading say what the column means on the truck.</p></details>';
      } },
    { n: 4, title: 'Basic vs non-basic: the basis solution', tab: { T: T0, cols: [2, 3], bcol: true }, fig: { cur: [0, 0], labels: true, basisBad: true },
      cap: 'All 6 basis solutions: the 4 corners (black) are feasible; (9; 0) and (0; 5) have a negative slack (red).',
      text: function () {
        return why('2 equations, 4 unknowns: infinitely many solutions. Fix 2 variables at 0 (the <b>non‑basic variables, NBV</b>) and the equations give the other 2 (the <b>basic variables, BV</b>; together: the <b>basis</b>).') +
          math(['NBV:   x₁ = 0, x₂ = 0', 's₁ row: 0 + 0 + s₁ = 5   →  s₁ = 5', 's₂ row: 0 + 0 + s₂ = 9   →  s₂ = 9', 'F = 20·0 + 30·0 = 0', '', '(x₁, x₂, s₁, s₂) = (0, 0, 5, 9),  F = €0']) +
          story('the empty truck: 5 spaces and 9 t free, €0 revenue. All values ≥ 0, so this basis solution is <b>feasible</b>. It is the corner <b>(0; 0)</b>.') +
          '<p><b>Key fact:</b> every corner of the region is a basis solution. So simplex only visits corners, and moves between neighbours by swapping one BV with one NBV (a <b>basis exchange</b>).</p>' +
          '<details open><summary>All C(4, 2) = 6 ways to choose the 2 NBV</summary>' + math(['NBV x₁,x₂  →  (0; 0)  s=(5, 9)  €0    corner', 'NBV x₂,s₁  →  (5; 0)  s₂ = 4   €100  corner', 'NBV x₁,s₂  →  (0; 3)  s₁ = 2   €90   corner', 'NBV s₁,s₂  →  (3; 2)           €120  corner', 'NBV x₂,s₂  →  (9; 0)  s₁ = −4        ✗', 'NBV x₁,s₁  →  (0; 5)  s₂ = −6        ✗']) + '</details>';
      } },
    { n: 5, title: 'Optimality test: read the F row', tab: { T: T0, markZ: [0, 1] }, fig: { cur: [0, 0], labels: true, arrows: [[[0, 0], [2.3, 0], '+€20 per light pallet', 'x'], [[0, 0], [0, 2.1], '+€30 per heavy pallet', 'y']] },
      cap: 'From (0; 0) both directions raise revenue: the truck is empty and both offers pay.',
      text: function () {
        return why('the F row is the equation <span class="mono">F − 20x₁ − 30x₂ = 0</span>, i.e. <span class="mono">F = 0 + 20x₁ + 30x₂</span>. x₁ and x₂ are 0 now. Raising either one would raise F. So a <b>negative entry</b> in the F row means "bringing this variable in still raises revenue".') +
          math(['F row:  x₁: −20  → +€20 per light pallet', '        x₂: −30  → +€30 per heavy pallet', '        s₁, s₂: 0  (basic: always 0 in F row)', '', 'any negative entry?  yes → not optimal']) +
          '<p><b>Rule (maximisation):</b> the tableau is optimal when the F row has <b>no negative entry</b>.</p>' +
          story('earning €0 with an empty truck is obviously not the best we can do. The F row says so in numbers.');
      } },
    { n: 6, title: 'Pivot column: who enters the basis?', tab: { T: T0, col: 1, markZ: [1] }, fig: { cur: [0, 0], labels: true, arrows: [[[0, 0], [0, 2.3], 'walk up the x₂ axis', 'y']] },
      cap: 'x₂ enters: x₁ stays 0, x₂ grows. We walk up the x₂ axis from (0; 0).',
      text: function () {
        return why('take the <b>most negative</b> F‑row entry: it raises F fastest per unit ("steepest increase"). This is the insertion rule as taught.') +
          math(['min(−20, −30) = −30  →  column x₂', 'x₂ enters the basis (NBV → BV)']) +
          story('heavy pallets pay €30 each, light ones €20. Start loading heavy ones.') +
          '<p><b>Picture:</b> x₁ stays at 0 and x₂ grows, so we move straight up the x₂ axis.</p>' +
          '<p class="muted">Choosing x₁ (−20) would also reach the optimum, via (5; 0). "Most negative" is the standard convention; use it in written solutions.</p>';
      } },
    { n: 7, title: 'Ratio test θ: how far can x₂ grow?', check: 'th',
      tab: function () { return { T: T0, col: 1, theta: ['5', res.th ? '3' : '?'] }; },
      fig: function () { return res.th ? { cur: [0, 0], labels: true, pts: [[[0, 3], 'θ₂ = 3', 0, [11, -8, '']], [[0, 5], 'θ₁ = 5: 15 t on 9 t ✗', 1]], hi: 'b' } : { cur: [0, 0], labels: true, pts: [[[0, 5], 'θ₁ = 5: spaces full', 0]], hi: 's' }; },
      cap: function () { return res.th ? 'Going to θ = 5 would leave the region: (0; 5) needs 15 t. θ = 3 stops exactly on the tonnes line.' : 'By space alone, x₂ could grow to 5. What does weight allow?'; },
      text: function () {
        return why('x₂ grows while x₁ stays 0. Each row says how much of its resource that uses up. We must stop when the <b>first</b> resource runs out, or a slack turns negative.') +
          math(['s₁ row: s₁ = 5 − 1·x₂ ≥ 0  →  x₂ ≤ 5/1 = 5', '        θ₁ = 5   (pallets, by space)', 's₂ row: s₂ = 9 − 3·x₂ ≥ 0  →  x₂ ≤ 9/3', '        θ₂ = ' + (res.th ? '3' : '?') + '   (pallets, by weight)']) +
          '<p><b>θ<sub>i</sub> = b<sub>i</sub> ÷ (entry in the pivot column)</b>, only where that entry is &gt; 0.</p>' +
          checkBox('th') +
          (res.th ? h3('The smallest θ wins: min(5, 3) = 3') +
            '<p><b>Why not the largest?</b> θ = 5 means load (0; 5): 5 heavy pallets = 15 t on a 9 t truck, s₂ = 9 − 15 = <b>−6</b>. Infeasible (red cross).</p>' +
            '<p><b>Why skip entries ≤ 0?</b> An entry 0 means x₂ uses none of that resource; a negative entry means raising x₂ even <i>frees</i> some. Such a row never stops x₂, so it gets no θ (write "—"). Dividing anyway gives 0, a negative number or ÷0: nonsense. If every row is "—", nothing stops x₂ and the LP is <b>unbounded</b>.</p>' : '');
      } },
    { n: 8, title: 'Pivot element and leaving variable', tab: { T: T0, col: 1, row: 1, theta: ['5', '3'], minTheta: 1 },
      fig: { cur: [0, 0], labels: true, arrows: [[[0, 0], [0, 2.85], '', 'y']], target: [0, 3], hi: 't' },
      cap: 'We stop where the tonnes line crosses the x₂ axis: corner (0; 3).',
      text: function () {
        return why('the row with the smallest θ is the <b>pivot row</b>. Its BV hits 0 first, so it <b>leaves</b> the basis. The <b>pivot element</b> is where pivot row and pivot column cross.') +
          math(['pivot row    = s₂ row (θ = 3)', 'pivot column = x₂', 'pivot element = 3', '', 'x₂ enters with value θ = 3', 's₂ leaves: s₂ = 0 (now non-basic)', 'basis {s₁, s₂}  →  {s₁, x₂}', 'non-basic: {x₁, s₂}']) +
          story('s₂ = 0 means the <b>tonnes are fully used</b>: 3 heavy pallets × 3 t = 9 t. Space: 3 of 5 used.');
      } },
    { n: 9, part: 'a', title: 'Gaussian elimination 1/3: divide the pivot row', tab: { T: T9a, col: 1, row: 1, newRows: [1] },
      fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true }, cap: 'The arithmetic below moves the tableau from corner (0; 0) to corner (0; 3).',
      text: function () {
        return why('in the new tableau x₂\'s column must look like a BV column: <b>1</b> in its own row, <b>0</b> everywhere else (F row included). Then the new solution can be read straight off b again. First: make the pivot element 1 by dividing its row by 3.') +
          math(['            x₁    x₂    s₁    s₂  │  b', 'old s₂ row:  1     3     0     1   │  9', '÷ 3:        1/3   3/3   0/3   1/3 │ 9/3', 'new x₂ row:  1/3   1     0     1/3 │  3']) +
          story('the row now reads x₂ = 3 − ⅓x₁ − ⅓s₂: 3 heavy pallets. Each light pallet we add later costs ⅓ of a heavy pallet\'s weight (1 t of 3 t).') +
          '<p>The BV label of this row changes from s₂ to <b>x₂</b>.</p>';
      } },
    { n: 9, part: 'b', title: 'Gaussian elimination 2/3: clear x₂ from the spaces row', tab: { T: T9b, col: 1, row: 1, newRows: [0] },
      fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true }, cap: 'At (0; 3): 3 spaces used, 2 still free.',
      text: function () {
        return why('the s₁ row has a 1 under x₂. Subtract 1 × the new x₂ row to turn it into 0.') +
          '<p><b>Rule:</b> new row = old row − (its entry in the pivot column) × new pivot row.</p>' +
          math(['             x₁    x₂    s₁    s₂  │  b', 'old s₁ row:  1     1     1     0   │  5', '− 1 × x₂ row: −1/3  −1    −0    −1/3 │ −3', 'new s₁ row:  2/3   0     1    −1/3 │  2', '', '1 − 1/3 = 2/3     1 − 1 = 0', '1 − 0   = 1       0 − 1/3 = −1/3', '5 − 3   = 2']) +
          story('s₁ = 2: two pallet spaces are still free.');
      } },
    { n: 9, part: 'c', title: 'Gaussian elimination 3/3: clear x₂ from the F row', check: 'fv',
      tab: function () { return { T: T1, col: 1, row: 1, newRows: ['z'], hideZval: !res.fv }; },
      fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true }, cap: 'Revenue at (0; 3): 3 heavy pallets × €30.',
      text: function () {
        var v = res.fv ? '90' : '?';
        return why('the F row has −30 under x₂. To make it 0 we <b>add 30 ×</b> the new x₂ row (old − (−30) × pivot row).') +
          math(['              x₁    x₂   s₁   s₂  │  b', 'old F row:   −20   −30   0    0   │  0', '+ 30 × x₂ row: +10  +30   0   +10  │ +' + (res.fv ? '90' : '?'), 'new F row:   −10    0    0   10   │  ' + v, '', '−20 + 30·1/3 = −10    −30 + 30·1 = 0', '  0 + 30·0   = 0        0 + 30·1/3 = 10', '  0 + 30·3   = ' + v]) +
          checkBox('fv') +
          (res.fv ? '<p>That is <b>Tableau 1</b>. x₂\'s column is now (0, 1, 0): a clean BV column.</p>' : '');
      } },
    { n: 10, title: 'Read Tableau 1: corner (0; 3)', tab: { T: T1, bcol: true, cols: [1, 2] }, fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true },
      cap: 'We are at (0; 3), F = €90. The edge (0; 0) → (0; 3) is done.',
      text: function () {
        return math(['BV:   s₁ = 2 (free spaces), x₂ = 3 (heavy)', 'NBV:  x₁ = 0, s₂ = 0', 'F = €90   check: 20·0 + 30·3 = 90 ✓', '', 'spaces: 0 + 3     = 3 ≤ 5  (2 free)', 'tonnes: 0 + 3·3   = 9 ≤ 9  (0 free)']) +
          story('3 heavy pallets fill the 9 t exactly, 2 spaces stay empty, revenue €90. Better than €0, but is it the best?') +
          '<p>The F row now reads <span class="mono">F − 10x₁ + 10s₂ = 90</span>, i.e. <span class="mono">F = 90 + 10x₁ − 10s₂</span>. There is still a negative entry, so we repeat steps 5–9.</p>';
      } },
    { n: 11, part: 'a', title: 'Iteration 2: test and pivot column', tab: { T: T1, col: 0, markZ: [0] },
      fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true, arrows: [[[0, 3], [1.6, 2.47], 'along the tonnes line', 'e']], hi: 't' },
      cap: 'x₁ enters while s₂ stays 0: the tonnes stay full, so we slide along the tonnes line.',
      text: function () {
        return why('one negative entry is left: <b>−10 under x₁</b>. So the tableau is not optimal, and x₁ enters.') +
          h3('Why −10 and not −20?') +
          '<p>A light pallet earns €20. But the tonnes are full: to load it we must drop ⅓ of a heavy pallet (1 t ÷ 3 t), losing €10. The F row always shows the <b>net</b> effect at the current corner.</p>' +
          math(['+20 − 30 · 1/3 = 20 − 10 = +€10 per light pallet', '→ F-row entry −10']) +
          '<p><b>Picture:</b> x₁ grows while s₂ stays 0 (weight stays full). We walk down‑right along the tonnes line.</p>';
      } },
    { n: 11, part: 'b', title: 'Iteration 2: ratio test', tab: { T: T1, col: 0, row: 0, theta: ['3', '9'], minTheta: 0 },
      fig: { cur: [0, 3], path: [[0, 0], [0, 3]], labels: true, noT: true, pts: [[[3, 2], 'θ = 3: spaces full', 0, [10, -10, '']], [[9, 0], 'θ = 9: needs 9 spaces ✗', 1, [14, -72, 'end']]], hi: 'b' },
      cap: 'Spaces run out first, at (3; 2). Going to θ = 9 would mean 9 pallets in 5 spaces.',
      text: function () {
        return math(['s₁ row: θ₁ = 2 ÷ 2/3 = 2 · 3/2 = 3', 'x₂ row: θ₂ = 3 ÷ 1/3 = 3 · 3   = 9', '', 'min(3, 9) = 3  →  pivot row: s₁ row', 'pivot element 2/3; s₁ leaves, x₁ enters']) +
          story('<b>Spaces row:</b> 2 spaces free. Each light pallet uses net ⅔ space: it takes 1 space, but the ⅓ heavy pallet we drop frees ⅓. 2 ÷ ⅔ = <b>3 light pallets</b>.<br><b>Weight row:</b> heavy pallets drop by ⅓ per light pallet, so they would hit 0 after 9 light pallets: load (9; 0). That needs 9 spaces, and we have 5.') +
          '<p>Dividing by a fraction = multiplying by its inverse: 2 ÷ ⅔ = 2 · 3/2.</p>';
      } },
    { n: 11, part: 'c', title: 'Iteration 2: elimination → Tableau 2', tab: { T: T2, col: 0, row: 0, newRows: [0, 1, 'z'] },
      fig: { cur: [3, 2], path: [[0, 0], [0, 3], [3, 2]], labels: true }, cap: 'Second pivot done: from (0; 3) along the tonnes line to (3; 2).',
      text: function () {
        return '<p><b>1. Pivot row ÷ 2/3</b> (= × 3/2):</p>' +
          math(['            x₁    x₂   s₁    s₂  │ b', 'old s₁ row: 2/3   0    1   −1/3  │ 2', 'new x₁ row: 1     0   3/2  −1/2  │ 3', '', '2/3·3/2 = 1     1·3/2 = 3/2', '−1/3·3/2 = −1/2   2·3/2 = 3']) +
          '<p><b>2. x₂ row − 1/3 × new x₁ row:</b></p>' +
          math(['old x₂ row:  1/3   1    0    1/3  │ 3', '− 1/3 × x₁:  −1/3   0  −1/2  +1/6  │ −1', 'new x₂ row:  0     1  −1/2   1/2  │ 2', '', '1/3 − 1/3·(−1/2) = 1/3 + 1/6 = 1/2', '3 − 1/3·3 = 2']) +
          '<p><b>3. F row + 10 × new x₁ row</b> (entry was −10):</p>' +
          math(['old F row:  −10   0    0    10   │  90', '+ 10 × x₁:  +10   0  +15    −5   │ +30', 'new F row:   0    0   15     5   │ 120']);
      } },
    { n: 12, title: 'Read Tableau 2: optimal', tab: { T: T2, okZ: true }, fig: { cur: [3, 2], path: [[0, 0], [0, 3], [3, 2]], labels: true, iso: true },
      cap: 'The revenue line F = €120 touches the region only at (3; 2). No corner earns more.',
      text: function () {
        return math(['BV:  x₁ = 3, x₂ = 2     NBV: s₁ = 0, s₂ = 0', 'F = €120  check: 20·3 + 30·2 = 60 + 60 ✓', 'spaces: 3 + 2   = 5  (full)', 'tonnes: 3 + 3·2 = 9  (full)', '', 'F row (0, 0, 15, 5 │ 120): no negative', '→ OPTIMAL']) +
          why('the F row says <span class="mono">F + 15s₁ + 5s₂ = 120</span>, i.e. <span class="mono">F = 120 − 15s₁ − 5s₂</span>. The only variables we could still raise are the non‑basic s₁ and s₂, and each one <b>lowers</b> F. No direction from this corner improves revenue, so the corner is optimal.') +
          story('<b>3 light + 2 heavy pallets</b>: every space and every tonne used, <b>€120</b>. Two pivots, three tableaux, exactly as in the textbook method.');
      } },
    { n: 13, title: 'Shadow prices from the slack columns', check: 'pi', tab: { T: T2, markZ: [2, 3], piCols: true },
      fig: { cur: [3, 2], path: [[0, 0], [0, 3], [3, 2]], labels: true, shift: true },
      cap: 'With 6 spaces instead of 5, the best corner moves to (4.5; 1.5): F = €135 = 120 + 15. Half pallets are the LP relaxation speaking: a shadow price is an LP quantity (Episode 3 deals with whole units).',
      text: function () {
        return math(['F row under s₁: 15  →  π₁ = €15 per pallet space', 'F row under s₂:  5  →  π₂ = €5 per tonne']) +
          why('F = 120 − 15s₁ − 5s₂. Forcing one space to stay empty (s₁ = 1) costs €15. The other way round: <b>one extra space earns €15</b>. Check with 6 spaces: new corner (4.5; 1.5), F = 20·4.5 + 30·1.5 = 90 + 45 = 135 (dotted line).') +
          math(['5 spaces · €15 + 9 t · €5 = 75 + 45 = 120 = F*']) +
          '<p>Capacity × price adds up to the revenue (strong duality). These π are the <b>simplex multipliers</b> a typical exercise asks for.</p>' +
          story('Vane\'s offers (Episode 1): an extra pallet space for <b>€12</b>. It is worth €15, so accept: +€3. What about his extra tonne?') +
          checkBox('pi') +
          '<p class="muted">π holds only while the same basis stays optimal (small changes of b).</p>';
      } },
    { n: 14, title: 'Summary: the recipe', tab: { T: T2 }, fig: { cur: [3, 2], path: [[0, 0], [0, 3], [3, 2]], labels: true, iso: true },
      cap: 'The whole walk: (0; 0) €0 → (0; 3) €90 → (3; 2) €120.',
      text: function () {
        return h3('The 5-step recipe (maximisation)') +
          '<ol><li><b>Standardise:</b> max, every constraint ≤ with b ≥ 0, x ≥ 0. Add one slack per ≤ row. F row = −c.</li>' +
          '<li><b>Initial basis:</b> the slacks are BV, x = 0: corner (0; 0).</li>' +
          '<li><b>Pick the column:</b> no negative entry in the F row → stop, read x*, F*, π. Otherwise the most negative entry = pivot column.</li>' +
          '<li><b>Ratio test:</b> θ<sub>i</sub> = b<sub>i</sub> ÷ a<sub>i</sub> for a<sub>i</sub> &gt; 0 only. Smallest θ = pivot row; its BV leaves. No positive entry at all → unbounded.</li>' +
          '<li><b>Pivot:</b> divide the pivot row by the pivot element; subtract multiples of it from every other row, F row included. Repeat from 3.</li></ol>' +
          h3('Classic pitfalls') +
          '<ul><li><b>Wrong sign in the F row</b> (+20, +30): you would stop at once with €0.</li>' +
          '<li><b>Largest θ</b> instead of smallest: (0; 5) needs 15 t, s₂ = −6.</li>' +
          '<li><b>θ for a row with entry 0 or negative</b>: that row never limits the entering variable.</li>' +
          '<li><b>Arithmetic slips</b> with fractions. Check each tableau: BV columns are unit columns, all b ≥ 0, and F = 20x₁ + 30x₂ for the corner you read.</li>' +
          '<li>Forgetting to update the F row during elimination.</li></ul>' +
          h3('Typical exercise') +
          '<p>Typical task: state the 3 assumptions (max problem; ≤ constraints with b ≥ 0; x ≥ 0), turn the constraints into equations with slacks, fill 3 tableaux <span class="mono">BV | x₁ x₂ | s₁ s₂ || b<sub>i</sub> | θ<sub>i</sub></span> with the F row, then give x₁* = 3, x₂* = 2, F* = €120 and the simplex multipliers π₁ = 15, π₂ = 5. In GAMS the same π come back as the marginals.</p>' +
          '<p class="muted">Minimisation (standard rule): pivot column = largest positive z<sub>j</sub>; stop when all z<sub>j</sub> ≤ 0.</p>';
      } }
  ];

  /* ---------- tableau ---------- */
  var colMean = ['light pallet', 'heavy pallet', 'free space', 'free tonne'];
  function fmt(v) { return v.toString(); }
  function tableau(sp) {
    if (!sp) return '<h3 style="margin:0 0 6px">Tableau</h3><p class="smx-small">The tableau appears in step 3. First we need <b>equations</b>, not inequalities' + (k === 1 ? ' (step 2)' : '') + '.</p>' +
      '<div class="sxe-math">BV │ x₁  x₂ │ s₁  s₂ ║ b<sub>i</sub> │ θ<sub>i</sub>\n(appears in step 3)</div>';
    var T = sp.T, idx = T === T0 ? 0 : T === T1 ? 1 : T === T2 ? 2 : null;
    var sol = idx === null ? null : S.solution(T);
    var h = '<h3 style="margin:0 0 6px">' + (idx === null ? 'Tableau 0 → 1 <span class="muted" style="font-size:15px">(being rebuilt)</span>' :
      'Tableau ' + idx + ' <span class="muted" style="font-family:IBM Plex Mono,monospace;font-size:14px">corner (' + sol.map(fmt).join('; ') + '), F = ' + (sp.hideZval ? '?' : '€' + fmt(T.zval)) + '</span>') + '</h3>';
    h += '<div class="scroll"><table class="tb"><tr><th>BV</th>';
    T0.names.forEach(function (s, j) {
      var c = (sp.col === j ? 'sxe-col' : '') + ((sp.cols || []).indexOf(j) >= 0 ? ' sxe-new' : '');
      h += '<th class="' + c + '" style="' + (j === 2 ? 'border-left:4px solid #1b1b1e' : '') + '">' + s + '<small>' + colMean[j] + '</small></th>';
    });
    h += '<th class="' + (sp.bcol ? 'sxe-new' : '') + '" style="border-left:5px double #1b1b1e">b<sub>i</sub><small>value now</small></th><th>θ<sub>i</sub><small>limit</small></th></tr>';
    var rowName = ['spaces', 'tonnes'];
    T.rows.forEach(function (R, i) {
      var isNew = (sp.newRows || []).indexOf(i) >= 0, inRow = sp.row === i;
      h += '<tr><th class="' + (isNew ? 'sxe-new' : inRow ? 'sxe-col' : '') + '">' + T0.names[R.bv] + '<small>' + rowName[i] + ' row</small></th>';
      R.a.forEach(function (v, j) {
        var c = sp.row === i && sp.col === j ? 'sxe-piv' : isNew ? 'sxe-new' : (inRow || sp.col === j || (sp.cols || []).indexOf(j) >= 0) ? 'sxe-col' : '';
        if ((sp.cols || []).indexOf(j) >= 0 && !(sp.row === i && sp.col === j)) c = isNew ? 'sxe-new' : 'sxe-new';
        h += '<td class="' + c + '" style="' + (j === 2 ? 'border-left:4px solid #1b1b1e' : '') + '">' + fmt(v) + '</td>';
      });
      h += '<td class="' + (sp.bcol || isNew ? 'sxe-new' : inRow ? 'sxe-col' : '') + '" style="border-left:5px double #1b1b1e;font-weight:600">' + fmt(R.b) + '</td>';
      var th = sp.theta ? sp.theta[i] : '';
      h += '<td class="' + (th === '?' ? 'sxe-q' : sp.minTheta === i ? 'sxe-ok' : '') + '">' + (th || '') + '</td></tr>';
    });
    var zNew = (sp.newRows || []).indexOf('z') >= 0;
    h += '<tr><th class="' + (zNew ? 'sxe-new' : '') + '">F<small>€ row</small></th>';
    T.z.forEach(function (v, j) {
      var c = zNew ? 'sxe-new' : sp.col === j ? 'sxe-col' : '';
      if ((sp.markZ || []).indexOf(j) >= 0) c += sp.piCols ? ' sxe-ok' : ' sxe-mark';
      if (sp.okZ) c += ' sxe-ok';
      h += '<td class="' + c + '" style="font-weight:600;' + (j === 2 ? 'border-left:4px solid #1b1b1e' : '') + '">' + fmt(v) + '</td>';
    });
    h += '<td class="' + (sp.hideZval ? 'sxe-q' : zNew ? 'sxe-new' : '') + '" style="border-left:5px double #1b1b1e;font-weight:700">' + (sp.hideZval ? '?' : fmt(T.zval)) + '</td><td></td></tr></table></div>';
    h += '<p class="smx-small" style="margin:6px 0 0"><span class="sw" style="display:inline-block;width:14px;height:11px;background:#fde9b0;border:1px solid #1b1b1e"></span> pivot row / column ' +
      '<span style="display:inline-block;width:14px;height:11px;background:#e0a526;border:1px solid #1b1b1e;margin-left:8px"></span> pivot element ' +
      '<span style="display:inline-block;width:14px;height:11px;background:#d9efe9;border:1px solid #1b1b1e;margin-left:8px"></span> new / in focus ' +
      '<span style="display:inline-block;width:14px;height:11px;border:2px solid #d2452f;margin-left:8px"></span> negative F entry</p>';
    return h;
  }

  /* ---------- picture ---------- */
  var W = 420, H = 320, PL = 46, PR = 14, PT = 14, PB = 40, XM = 9.6, YM = 5.6;
  function X(x) { return PL + x * (W - PL - PR) / XM; }
  function Y(y) { return H - PB - y * (H - PB - PT) / YM; }
  function pt(p) { return X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); }
  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + (o.size || 12) + '" ' + (o.anchor ? 'text-anchor="' + o.anchor + '" ' : '') + (o.rot ? 'transform="rotate(' + o.rot + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" ' : '') +
      'fill="' + (o.fill || '#1b1b1e') + '" font-weight="' + (o.bold ? 700 : 400) + '" style="paint-order:stroke;stroke:#fffdf7;stroke-width:4px;stroke-linejoin:round">' + s + '</text>';
  }
  var corners = [[[0, 0], '€0', 7, -8, ''], [[5, 0], '€100', -10, -8, 'end'], [[3, 2], '€120', 9, -9, ''], [[0, 3], '€90', 9, -9, '']];
  function figure(f) {
    var o = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Feasible region of the pallet LP with the current corner of the simplex walk">' +
      '<defs><marker id="sxa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1b1b1e"/></marker></defs>';
    var i;
    for (i = 0; i <= 9; i++) o += '<line x1="' + X(i) + '" y1="' + Y(0) + '" x2="' + X(i) + '" y2="' + Y(YM) + '" stroke="#e6dfcf" stroke-width="1"/>' + txt(X(i), Y(0) + 15, String(i), { anchor: 'middle', size: 11, fill: '#6b7a80' });
    for (i = 0; i <= 5; i++) o += '<line x1="' + X(0) + '" y1="' + Y(i) + '" x2="' + X(XM) + '" y2="' + Y(i) + '" stroke="#e6dfcf" stroke-width="1"/>' + txt(X(0) - 8, Y(i) + 4, String(i), { anchor: 'end', size: 11, fill: '#6b7a80' });
    o += '<line x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(XM) + '" y2="' + Y(0) + '" stroke="#1b1b1e" stroke-width="2"/><line x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(0) + '" y2="' + Y(YM) + '" stroke="#1b1b1e" stroke-width="2"/>';
    o += txt(X(XM), Y(0) + 32, 'x₁ = light pallets', { anchor: 'end', size: 12 });
    o += txt(14, Y(YM / 2), 'x₂ = heavy pallets', { anchor: 'middle', size: 12, rot: -90 });
    o += '<polygon points="' + [[0, 0], [5, 0], [3, 2], [0, 3]].map(pt).join(' ') + '" fill="#5cc8c0" fill-opacity=".35" stroke="none"/>';
    var hs = f.hi === 's' || f.hi === 'b', ht = f.hi === 't' || f.hi === 'b';
    o += '<line x1="' + X(0) + '" y1="' + Y(5) + '" x2="' + X(5) + '" y2="' + Y(0) + '" stroke="#1d4e5a" stroke-width="' + (hs ? 5 : 3) + '"/>';
    o += '<line x1="' + X(0) + '" y1="' + Y(3) + '" x2="' + X(9) + '" y2="' + Y(0) + '" stroke="#b88317" stroke-width="' + (ht ? 5 : 3) + '"/>';
    var kx = X(4.75), ky = Y(5.25);
    o += '<rect x="' + (kx - 6) + '" y="' + (ky - 14) + '" width="' + (X(9.5) - kx + 6) + '" height="44" fill="#fffdf7" stroke="#ddd3bf" rx="4"/>';
    o += '<line x1="' + kx + '" y1="' + (ky - 4) + '" x2="' + (kx + 22) + '" y2="' + (ky - 4) + '" stroke="#1d4e5a" stroke-width="4"/>' + txt(kx + 28, ky, 'spaces: x₁ + x₂ ≤ 5', { fill: '#1d4e5a', bold: true });
    o += '<line x1="' + kx + '" y1="' + (ky + 16) + '" x2="' + (kx + 22) + '" y2="' + (ky + 16) + '" stroke="#b88317" stroke-width="4"/>' + txt(kx + 28, ky + 20, 'tonnes: x₁ + 3x₂ ≤ 9', { fill: '#8a6210', bold: true });
    if (f.iso) {
      o += '<line x1="' + X(0) + '" y1="' + Y(4) + '" x2="' + X(6) + '" y2="' + Y(0) + '" stroke="#d2452f" stroke-width="2.5" stroke-dasharray="8 5"/>';
      o += txt(X(6) + 4, Y(0) - 7, 'F = €120', { fill: '#a33221', bold: true });
    }
    if (f.shift) {
      o += '<line x1="' + X(0.4) + '" y1="' + Y(5.6) + '" x2="' + X(6) + '" y2="' + Y(0) + '" stroke="#1d4e5a" stroke-width="2.5" stroke-dasharray="3 4"/>';
      o += '<polygon points="' + [[5, 0], [6, 0], [4.5, 1.5], [3, 2]].map(pt).join(' ') + '" fill="#5cc8c0" fill-opacity=".18" stroke="none"/>';
      o += '<circle cx="' + X(4.5) + '" cy="' + Y(1.5) + '" r="6" fill="#fff" stroke="#1d4e5a" stroke-width="3"/>';
      o += txt(X(4.5) + 10, Y(1.5) - 10, '(4.5; 1.5) €135', { fill: '#1d4e5a', bold: true }) + txt(X(1.62), Y(4.5), '6 spaces', { fill: '#1d4e5a', bold: true });
    }
    if (f.sample) {
      o += '<circle cx="' + X(1) + '" cy="' + Y(1) + '" r="6" fill="#1b1b1e"/>' + txt(X(1) + 9, Y(1) - 6, '(1; 1): s₁ = 3, s₂ = 5', { bold: true });
      o += '<g stroke="#d2452f" stroke-width="3"><line x1="' + (X(0) - 6) + '" y1="' + (Y(5) - 6) + '" x2="' + (X(0) + 6) + '" y2="' + (Y(5) + 6) + '"/><line x1="' + (X(0) - 6) + '" y1="' + (Y(5) + 6) + '" x2="' + (X(0) + 6) + '" y2="' + (Y(5) - 6) + '"/></g>' +
        txt(X(0) + 10, Y(5) + 4, '(0; 5): s₂ = −6 ✗', { fill: '#a33221', bold: true });
    }
    if (f.basisBad) [[[9, 0], 's₁ = −4'], [[0, 5], 's₂ = −6']].forEach(function (b) {
      var p = b[0];
      o += '<g stroke="#d2452f" stroke-width="3"><line x1="' + (X(p[0]) - 6) + '" y1="' + (Y(p[1]) - 6) + '" x2="' + (X(p[0]) + 6) + '" y2="' + (Y(p[1]) + 6) + '"/><line x1="' + (X(p[0]) - 6) + '" y1="' + (Y(p[1]) + 6) + '" x2="' + (X(p[0]) + 6) + '" y2="' + (Y(p[1]) - 6) + '"/></g>';
      o += p[0] === 9 ? txt(X(9.5), Y(0) - 40, '(9; 0) ' + b[1], { anchor: 'end', fill: '#a33221', bold: true }) : txt(X(0) + 10, Y(5) + 4, '(0; 5) ' + b[1], { fill: '#a33221', bold: true });
    });
    if (f.path) o += '<polyline points="' + f.path.map(pt).join(' ') + '" fill="none" stroke="#1b1b1e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>';
    var taken = (f.pts || []).map(function (p) { return p[0].join(','); });
    if (f.labels) corners.forEach(function (c) {
      o += '<circle cx="' + X(c[0][0]) + '" cy="' + Y(c[0][1]) + '" r="4.5" fill="#1b1b1e"/>';
      if (taken.indexOf(c[0].join(',')) < 0) o += txt(X(c[0][0]) + c[2], Y(c[0][1]) + c[3], c[1], { anchor: c[4] });
    });
    (f.arrows || []).forEach(function (a) {
      o += '<line x1="' + X(a[0][0]) + '" y1="' + Y(a[0][1]) + '" x2="' + X(a[1][0]) + '" y2="' + Y(a[1][1]) + '" stroke="#1b1b1e" stroke-width="3" marker-end="url(#sxa)"/>';
      if (!a[2]) return;
      if (a[3] === 'x') o += txt(X(0.35), Y(0) - 22, a[2], { bold: true });
      else if (a[3] === 'y') o += txt(X(0) + 10, Y(a[1][1] * 0.6), a[2], { bold: true });
      else o += txt(X(a[1][0]) + 6, Y(a[1][1]) + 18, a[2], { bold: true });
    });
    if (f.target) o += '<circle cx="' + X(f.target[0]) + '" cy="' + Y(f.target[1]) + '" r="10" fill="none" stroke="#e0a526" stroke-width="3" stroke-dasharray="4 3"/>';
    (f.pts || []).forEach(function (p) {
      var q = p[0], bad = p[2], x = X(q[0]), y = Y(q[1]);
      if (bad) o += '<g stroke="#d2452f" stroke-width="3"><line x1="' + (x - 6) + '" y1="' + (y - 6) + '" x2="' + (x + 6) + '" y2="' + (y + 6) + '"/><line x1="' + (x - 6) + '" y1="' + (y + 6) + '" x2="' + (x + 6) + '" y2="' + (y - 6) + '"/></g>';
      else o += '<circle cx="' + x + '" cy="' + y + '" r="7" fill="#fff" stroke="#3f8f4f" stroke-width="3"/>';
      var at = p[3] || [11, 4, ''];
      o += txt(x + at[0], y + at[1], p[1], { anchor: at[2], fill: bad ? '#a33221' : '#2f6e3b', bold: true });
    });
    if (f.cur) o += '<circle cx="' + X(f.cur[0]) + '" cy="' + Y(f.cur[1]) + '" r="9" fill="#e0a526" stroke="#1b1b1e" stroke-width="3"/>';
    return o + '</svg>';
  }
  var legend = '<div class="sxe-leg"><span class="sw" style="background:rgba(92,200,192,.45)"></span>feasible loads' +
    '<span class="sw" style="background:#1d4e5a"></span>5 pallet spaces<span class="sw" style="background:#b88317"></span>9 t load' +
    '<span class="sw" style="background:#e0a526;border-radius:50%"></span>current corner (basis solution)<span class="sw" style="background:#1b1b1e;height:5px"></span>edges walked' +
    '<span class="sw" style="background:#fff;border-color:#d2452f"></span>red ✗ = infeasible · € at a corner = revenue F there</div>';

  /* ---------- check widget ---------- */
  function checkBox(id) {
    var c = checks[id];
    if (res[id]) return '<div class="sxe-check"><p style="margin:0"><b>Check yourself ✓</b> ' + c.q + '</p><div class="fb good">' + c.ok + '</div></div>';
    return '<div class="sxe-check" data-check="' + id + '"><p style="margin:0 0 6px"><b>Check yourself:</b> ' + c.q + '</p><div class="row"><input class="num" id="sxe-in" inputmode="decimal" aria-label="Your answer" autocomplete="off">' +
      '<button class="btn small" id="sxe-ok">Check</button><button class="btn small ghost" id="sxe-show">Show me</button></div><div class="fb" id="sxe-fb"></div>' +
      '<p class="muted smx-small" style="margin:6px 0 0">Answer (or press "Show me") to unlock Next.</p></div>';
  }
  function wireCheck(id) {
    var box = root.querySelector('[data-check]'); if (!box) return;
    var inp = box.querySelector('#sxe-in'), fbx = box.querySelector('#sxe-fb'), c = checks[id];
    function submit() {
      var p = Fx.parse(inp.value);
      if (!p) { api.fb(fbx, 'Type a number, e.g. 4 or 2/3.', 'bad'); return; }
      if (Fx.matches(p, Fx.of(c.ans))) { res[id] = true; render(); return; }
      api.mistake(); api.fb(fbx, c.wrong(Math.round(p.num * 1000) / 1000), 'bad'); inp.select();
    }
    box.querySelector('#sxe-ok').onclick = submit;
    inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    box.querySelector('#sxe-show').onclick = function () { api.hint(); res[id] = true; render(); };
  }

  /* ---------- layout + navigation ---------- */
  root.className = 'stage single';
  root.innerHTML = '<div class="sxe smx"><div class="panel dark sxe-nav" id="sxe-nav"></div><div class="panel sxe-tab" id="sxe-tab"></div>' +
    '<div class="panel sxe-txt"><div id="sxe-txt"></div><div class="sxe-btns" id="sxe-bot" style="margin-top:12px"></div></div>' +
    '<div class="panel sxe-fig"><h3 style="margin:0 0 6px">The picture</h3><div id="sxe-fig"></div><p class="sxe-cap" id="sxe-cap"></p><div id="sxe-leg"></div></div></div>';
  var navEl = root.querySelector('#sxe-nav'), tabEl = root.querySelector('#sxe-tab'), txtEl = root.querySelector('#sxe-txt'),
    figEl = root.querySelector('#sxe-fig'), capEl = root.querySelector('#sxe-cap'), botEl = root.querySelector('#sxe-bot');
  root.querySelector('#sxe-leg').innerHTML = legend;
  var k = 0, maxStep = 1;
  function val(x) { return typeof x === 'function' ? x() : x; }
  function blocked() { var c = frames[k].check; return c && !res[c]; }
  function partsOf(n) { return frames.filter(function (f) { return f.n === n; }).length; }
  function lastLabel() { return cfg.from === 'logbook' ? 'Back to the Logbook ▸' : 'Done: run the tableau yourself ▸'; }
  function buttons() {
    var last = k === frames.length - 1;
    return '<button class="btn small ghost" data-nav="back"' + (k === 0 ? ' disabled' : '') + '>◂ Back</button>' +
      '<button class="btn small' + (last ? ' red' : '') + '" data-nav="next"' + (blocked() ? ' disabled' : '') + '>' + (last ? lastLabel() : 'Next ▸') + '</button>';
  }
  function render() {
    var fr = frames[k];
    if (fr.n > maxStep) maxStep = fr.n;
    var np = partsOf(fr.n), pi = frames.filter(function (f, i) { return f.n === fr.n && i <= k; }).length;
    var dots = '';
    for (var s = 1; s <= 14; s++) dots += '<button class="sxe-dot' + (s === fr.n ? ' on' : s <= maxStep ? ' seen' : '') + '" data-dot="' + s + '"' + (s > maxStep ? ' disabled' : '') + ' aria-label="Go to step ' + s + '">' + s + '</button>';
    navEl.innerHTML = '<div class="sxe-top"><span class="tag teal" style="margin:0">Explainer · Primal simplex, step by step</span>' +
      '<span class="sxe-count">Step ' + fr.n + ' of 14' + (np > 1 ? ' · part ' + pi + ' of ' + np : '') + '</span></div>' +
      '<h2>' + fr.n + ' · ' + fr.title + '</h2><div class="sxe-top"><div class="sxe-dots">' + dots + '</div><div class="sxe-btns">' + buttons() + '</div></div>' +
      '<p class="smx-small" style="margin:4px 0 0;color:#cfe3e0">Keyboard: ← back · → next. Left: the tableau. Right: the same step as a picture.</p>';
    tabEl.innerHTML = tableau(val(fr.tab));
    txtEl.innerHTML = fr.text();
    var cb = txtEl.querySelector('.sxe-check'); if (cb) { txtEl.insertBefore(cb, txtEl.firstChild); cb.style.marginTop = '0'; } // the question sits right under the tableau
    figEl.innerHTML = figure(val(fr.fig));
    capEl.innerHTML = val(fr.cap);
    botEl.innerHTML = buttons();
    root.querySelectorAll('[data-nav]').forEach(function (b) {
      b.onclick = function () { var top = b.closest('#sxe-bot'); if (b.dataset.nav === 'next') next(); else back(); if (top) navEl.scrollIntoView({ block: 'start' }); };
    });
    root.querySelectorAll('[data-dot]').forEach(function (b) {
      b.onclick = function () { var s = +b.dataset.dot; if (s > maxStep) return; for (var i = 0; i < frames.length; i++) if (frames[i].n === s) { k = i; break; } render(); };
    });
    if (fr.check && !res[fr.check]) wireCheck(fr.check);
  }
  function next() {
    if (blocked()) return;
    if (k === frames.length - 1) { document.removeEventListener('keydown', onKey); api.done(); return; }
    k++; render(); api.focus(navEl);
  }
  function back() { if (k > 0) { k--; render(); api.focus(navEl); } }
  function onKey(e) {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); if (k < frames.length - 1) next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
  }
  document.addEventListener('keydown', onKey);
  render();
};
