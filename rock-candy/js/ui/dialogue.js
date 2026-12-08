/* ROCK CANDY — comic-panel dialogue. RC.ui.dialogue.mount(root, vm, cmd) → {update(vm), unmount()}
   vm = { id, lines:[{who,mood,text,bg}], index, origin, playerName, seen }
     who: cast id or 'you' (drawn as vm.origin). seen=true (or skippable=true) enables Skip; story beats start with seen=false.
   cmd events: 'dialogue.advance' {id,index}, 'dialogue.back' {id,index}, 'dialogue.done' {id}, 'dialogue.skip' {id,index}.
   Keys: Enter / Space / → advance, ← back, Esc = skip (only if allowed). Click on the panel advances. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.dialogue = (function () {
  var CSS = '' +
    '.rc-dlg{position:relative;max-width:1000px;margin:0 auto;font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:#1a1612;user-select:none}' +
    '.rc-dlg .panel{position:relative;aspect-ratio:1000/420;border:4px solid #1a1612;box-shadow:6px 6px 0 #1a1612;overflow:hidden;background:#141a2e;cursor:pointer}' +
    '.rc-dlg .panel svg{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '.rc-dlg .cap{position:absolute;left:10px;top:10px;background:#f2b705;border:3px solid #1a1612;padding:2px 10px;font:800 14px/1.3 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase}' +
    '.rc-dlg .balloon{position:relative;margin:-30px 22px 0;background:#f3e9d2;border:4px solid #1a1612;border-radius:14px;box-shadow:6px 6px 0 #1a1612;padding:12px 18px 10px;min-height:96px;cursor:pointer}' +
    '.rc-dlg .balloon::before{content:"";position:absolute;top:-22px;width:0;height:0;border:18px solid transparent;border-bottom:22px solid #1a1612;border-top:0}' +
    '.rc-dlg .balloon::after{content:"";position:absolute;top:-15px;width:0;height:0;border:13px solid transparent;border-bottom:16px solid #f3e9d2;border-top:0}' +
    '.rc-dlg .balloon.l::before{left:110px}.rc-dlg .balloon.l::after{left:115px}.rc-dlg .balloon.r::before{right:110px}.rc-dlg .balloon.r::after{right:115px}' +
    '.rc-dlg .who{font:800 20px/1.1 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin-bottom:4px}' +
    '.rc-dlg .who small{font:600 12px Barlow,system-ui,sans-serif;letter-spacing:.08em;color:#5f5646;margin-left:8px}' +
    '.rc-dlg .who.ben{color:#1f6f6b}.rc-dlg .who.tuco{color:#a8321f}.rc-dlg .who.hank{color:#6b4a1c}.rc-dlg .who.saul{color:#8c5a00}' +
    '.rc-dlg .txt{font-size:18px;line-height:1.45;max-width:72ch;min-height:2.9em}' +
    '.rc-dlg .balloon.radio{background:#0e3b3d;color:#f3e9d2;border-radius:4px}.rc-dlg .balloon.radio::after{border-bottom-color:#0e3b3d}' +
    '.rc-dlg .balloon.radio .who{color:#f2b705}.rc-dlg .balloon.radio .who small{color:#b9ad94}.rc-dlg .balloon.radio .txt{font-family:"IBM Plex Mono",Consolas,monospace;font-size:16px}' +
    '.rc-dlg .bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px 10px;margin-top:8px}' +
    '.rc-dlg .pips{flex:1 1 180px;min-width:140px;display:flex;gap:4px;flex-wrap:wrap}.rc-dlg .pip{width:10px;height:10px;border:2px solid currentColor;border-radius:2px;opacity:.55}.rc-dlg .pip.on{background:currentColor;opacity:1}' +
    '.rc-dlg button{font:800 15px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;border:3px solid #1a1612;background:#f2b705;color:#1a1612;padding:6px 14px;box-shadow:3px 3px 0 #1a1612;cursor:pointer;min-height:40px}' +
    '.rc-dlg button:active{transform:translate(3px,3px);box-shadow:none}' +
    '.rc-dlg button.ghost{background:#f3e9d2}.rc-dlg button[disabled]{opacity:.45;cursor:not-allowed;box-shadow:none}' +
    '.rc-dlg button:focus-visible{outline:3px solid #4fc3e8;outline-offset:2px}' +
    '.rc-dlg .hint{font-size:12px;opacity:.7}' +
    '@media (max-width:720px){.rc-dlg .balloon{margin:-24px 6px 0}.rc-dlg .txt{font-size:16px}.rc-dlg .balloon.l::before,.rc-dlg .balloon.l::after{left:40px}.rc-dlg .balloon.r::before,.rc-dlg .balloon.r::after{right:40px}}';
  function ensureCss(doc) {
    if (!doc || doc.getElementById('rc-dlg-style')) return;
    var st = doc.createElement('style'); st.id = 'rc-dlg-style'; st.textContent = CSS; (doc.head || doc.documentElement).appendChild(st);
  }
  var NPC_LEFT = { ben: true }; // the mentor stands with the crew; rivals and the law stand opposite

  function mount(root, vm, cmd) {
    var doc = root.ownerDocument; ensureCss(doc);
    cmd = cmd || function () {};
    var st = { vm: vm || { lines: [] }, i: 0, done: false };
    st.i = clampIdx(st.vm.index | 0);
    var wrap = doc.createElement('div'); wrap.className = 'rc-dlg'; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Dialogue');
    wrap.innerHTML = '<div class="panel"></div><div class="balloon"><div class="who"></div><div class="txt" aria-live="polite"></div>' +
      '<div class="bar"><div class="pips" aria-hidden="true"></div><span class="hint"></span><button type="button" class="ghost skip">Skip</button><button type="button" class="back ghost" aria-label="Previous line">◂</button><button type="button" class="next">Next ▸</button></div></div>';
    root.innerHTML = ''; root.appendChild(wrap);
    var $ = function (s) { return wrap.querySelector(s); };
    var panel = $('.panel'), balloon = $('.balloon'), whoEl = $('.who'), txt = $('.txt'), pips = $('.pips'), hint = $('.hint'), bSkip = $('.skip'), bBack = $('.back'), bNext = $('.next');

    function clampIdx(i) { var n = (st.vm.lines || []).length; return Math.max(0, Math.min(n ? n - 1 : 0, i)); }
    function art() { return RC.ui.art; }
    function cast() { return RC.content.cast; }
    function canSkip() { return !!(st.vm.seen || st.vm.skippable); }
    function render() {
      var lines = st.vm.lines || [], l = lines[st.i];
      if (!l) { panel.innerHTML = ''; whoEl.textContent = ''; txt.textContent = ''; return; }
      var bg = l.bg; for (var k = st.i; !bg && k >= 0; k--) bg = lines[k].bg;
      var drawWho = l.who === 'you' ? (st.vm.origin || 'chemist') : l.who;
      var left = l.who === 'you' || NPC_LEFT[l.who] || (cast() && cast().origins.indexOf(l.who) >= 0);
      var A = art();
      panel.innerHTML = A ? A.scene(bg || 'desert', { who: drawWho, mood: l.mood, side: left ? 'left' : 'right', label: (bg || 'desert') }) : '';
      var pbg = null; for (var q = st.i - 1; pbg === null && q >= 0; q--) if (lines[q].bg) pbg = lines[q].bg;
      if (RC.ui.vfx) { try { RC.ui.vfx.decorate(panel, bg || 'desert', { opening: /^opening/.test(String(st.vm.id || '')), enter: (bg || 'desert') !== (pbg || 'desert') }); } catch (e) { /* effects are optional */ } }
      var cap = doc.createElement('div'); cap.className = 'cap'; cap.textContent = sceneCaption(bg); if (cap.textContent) panel.appendChild(cap);
      var ctx = { you: st.vm.playerName || (cast() ? cast().name('you', st.vm.origin) : 'You') };
      var nm = l.who === 'you' ? ctx.you : (cast() ? cast().name(l.who) : (A && A.names[l.who]) || l.who);
      var role = cast() && cast().people[drawWho] ? cast().people[drawWho].role : '';
      whoEl.className = 'who ' + drawWho; whoEl.textContent = nm;
      if (role && l.who !== 'you') { var sm = doc.createElement('small'); sm.textContent = role; whoEl.appendChild(sm); }
      txt.textContent = cast() ? cast().fill(l.text, ctx) : String(l.text);
      balloon.className = 'balloon ' + (left ? 'l' : 'r') + (l.who === 'noa' ? ' radio' : '');
      var ph = ''; for (var p = 0; p < lines.length; p++) ph += '<span class="pip' + (p <= st.i ? ' on' : '') + '"></span>';
      pips.innerHTML = lines.length > 1 ? ph : '';
      var last = st.i >= lines.length - 1;
      bNext.textContent = last ? 'Continue ▸' : 'Next ▸';
      bBack.disabled = st.i === 0;
      bSkip.disabled = !canSkip() || last;
      bSkip.title = canSkip() ? 'Skip to the end (Esc)' : 'Skip unlocks after you have seen this scene once';
      hint.textContent = 'Enter ▸ next';
    }
    function sceneCaption(bg) {
      return { freezer_int: 'The Freezer · inside', freezer_ext: 'The Freezer · ' + (cast() ? cast().nodeName('N5') : 'the wash'), hq: 'The back room',
        sea_office: 'SEA field office · Dulce Springs', saul_ad: 'Channel 9 · 2:14 a.m. · paid programming', saul_office: 'Saul Goodman, Attorney at Law · Highway 41', confectionery: 'Santa Rosalía', radio: 'KMDX 1340 AM', desert: 'Mesa Dulce County' }[bg] || '';
    }
    function next() {
      if (st.done) return;
      var n = (st.vm.lines || []).length;
      if (st.i >= n - 1) { st.done = true; cmd('dialogue.done', { id: st.vm.id }); return; }
      st.i++; render(); cmd('dialogue.advance', { id: st.vm.id, index: st.i });
    }
    function back() { if (st.i > 0 && !st.done) { st.i--; render(); cmd('dialogue.back', { id: st.vm.id, index: st.i }); } }
    function skip() { if (!canSkip() || st.done) return; st.done = true; cmd('dialogue.skip', { id: st.vm.id, index: st.i }); cmd('dialogue.done', { id: st.vm.id, skipped: true }); }

    function onClick(e) {
      var t = e.target;
      if (t.closest && t.closest('button')) {
        if (t.closest('.next')) next(); else if (t.closest('.back')) back(); else if (t.closest('.skip')) skip();
        return;
      }
      next();
    }
    function onKey(e) {
      if (!wrap.isConnected) return;
      var tg = e.target && e.target.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT') return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        if (e.target && e.target.closest && e.target.closest('.rc-dlg button') && e.key !== 'ArrowRight') return; // the focused button handles its own click
        e.preventDefault(); next();
      } else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === 'Escape') { if (canSkip()) { e.preventDefault(); skip(); } }
    }
    wrap.addEventListener('click', onClick);
    doc.addEventListener('keydown', onKey);
    render();
    try { bNext.focus({ preventScroll: true }); } catch (e) {}

    return {
      update: function (nvm) {
        if (!nvm) return;
        var sameId = nvm.id === st.vm.id && nvm.lines === st.vm.lines;
        st.vm = nvm;
        if (!sameId) st.done = false;
        if (typeof nvm.index === 'number' && (!sameId || nvm.index !== st.i)) st.i = clampIdx(nvm.index);
        render();
      },
      unmount: function () { doc.removeEventListener('keydown', onKey); wrap.removeEventListener('click', onClick); if (wrap.parentNode) wrap.parentNode.removeChild(wrap); },
      next: next, back: back
    };
  }
  return { mount: mount };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.dialogue;
