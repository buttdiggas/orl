/* ROCK CANDY — ui/crew.js: crew select (02_art_ui §3.2). RC.ui.crew.mount(root, vm, cmd) → {update(vm), unmount()}
 *   vm = { screen:'crew', origins:[{id,name,role,bio,line,skill?,perk?,perkActive?}], selected:'chemist', name:'' }
 *   Intents: cmd('pick-origin', {origin, name}) ; cmd('start', {origin, name}) ; cmd('nav-title')
 * Four origin cards (busts from RC.ui.art) as a radio group: name, tagline, perk in plain words and the OR skill it helps.
 * Names/taglines come from RC.content.cast (never hardcoded); perk text from the vm (controller PERKS), with a local fallback.
 * The name input is never re-rendered while typing (update() only toggles selection). Scoped <style id="rc-crew-style">. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.crew = (function () {
  'use strict';
  // Fallback only (01_story §3.1); the controller's vm.origins[].perk/skill win when present.
  var PERKS = {
    chemist: { skill: 'LP product mix and shadow prices', perk: '+5 % yield on every recipe; the shadow-price panel opens in week 1 instead of week 2.' },
    trucker: { skill: 'Shortest paths with resources, vehicle routing', perk: 'One extra van, and sees the true heat of every road (others see an estimate within ±20 %).' },
    agent: { skill: 'Facility location', perk: 'Fixed costs −15 % on kitchens and stash houses; knows one hidden kitchen site from week 1.' },
    bookkeeper: { skill: 'Price breaks and integer programming', perk: 'Smuggler price breaks start 10 % lower in kg, and a larger branch-and-bound node budget in the Professor.' }
  };
  var CSS = '' +
    '.rc-crw{max-width:1180px;margin:0 auto;padding:12px 12px 32px;font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:#1a1612}' +
    '.rc-crw h1{font:800 clamp(28px,4vw,42px)/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin:0}' +
    '.rc-crw .lead{margin:4px 0 2px;font-size:16px;max-width:80ch}' +
    '.rc-crw .how{font-size:13px;color:#5f5646;font-style:italic;margin:2px 0 12px}' +
    '.rc-crw .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}' +
    '.rc-crw .card{position:relative;background:#f3e9d2;border:3px solid #1a1612;box-shadow:5px 5px 0 #1a1612;padding:0 0 12px;cursor:pointer;text-align:left;font:inherit;color:inherit;display:flex;flex-direction:column;min-width:0}' +
    '.rc-crw .card:focus-visible{outline:3px solid #1f6f6b;outline-offset:3px}' +
    '.rc-crw .card[aria-checked="true"]{background:#fff4c9;box-shadow:5px 5px 0 #1f6f6b;border-color:#1f6f6b}' +
    '.rc-crw .bust{background:linear-gradient(#e8c170,#d9ab5c);border-bottom:3px solid #1a1612;height:190px;display:flex;justify-content:center;overflow:hidden}' +
    '.rc-crw .card[aria-checked="true"] .bust{background:linear-gradient(#f2b705,#e8c170)}' +
    '.rc-crw .bust svg{height:100%;width:auto;display:block}' +
    '.rc-crw .txt{padding:8px 12px 0;display:flex;flex-direction:column;gap:5px}' +
    '.rc-crw .role{font:600 13px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#a8321f}' +
    '.rc-crw h2{font:800 21px/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin:0}' +
    '.rc-crw .k{font:600 12px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#5f5646;display:block}' +
    '.rc-crw .perk{font-size:14.5px;line-height:1.4}' +
    '.rc-crw .skill{display:inline-block;background:#0e3b3d;color:#f3e9d2;font:600 13px/1.3 "Barlow Condensed",Barlow,sans-serif;letter-spacing:.03em;padding:3px 8px;border-radius:3px}' +
    '.rc-crw .bio{font-size:13.5px;line-height:1.4;color:#3b342a}' +
    '.rc-crw .q{font-family:Caveat,"Comic Sans MS",cursive;font-weight:600;font-size:18px;line-height:1.15;color:#1f6f6b}' +
    '.rc-crw .pick{position:absolute;top:8px;right:8px;background:#1a1612;color:#f2b705;font:800 13px "Big Shoulders Display",Oswald,sans-serif;letter-spacing:.08em;padding:3px 8px;border:2px solid #f2b705;transform:rotate(4deg);display:none}' +
    '.rc-crw .card[aria-checked="true"] .pick{display:block}' +
    '.rc-crw .later{margin:12px 0 0;font-size:13px;color:#3b342a}' +
    '.rc-crw .foot{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:14px 18px;align-items:center;margin-top:18px;background:#f3e9d2;border:3px solid #1a1612;box-shadow:5px 5px 0 #1a1612;padding:12px 16px}' +
    '.rc-crw .riv{display:flex;align-items:center;gap:10px;min-width:0}.rc-crw .riv .mini{width:64px;height:72px;border:2px solid #1a1612;background:#b8572f;overflow:hidden;flex:none}.rc-crw .riv .mini svg{width:100%;height:auto}' +
    '.rc-crw .riv p{margin:0;font-size:14px;line-height:1.35}' +
    '.rc-crw label.nm{display:flex;flex-direction:column;gap:3px;font:600 12px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.08em;text-transform:uppercase;min-width:0}' +
    '.rc-crw input{font:16px Barlow,sans-serif;padding:9px 10px;border:3px solid #1a1612;background:#fff;min-width:0;width:100%;box-sizing:border-box}' +
    '.rc-crw input:focus-visible{outline:3px solid #1f6f6b;outline-offset:2px}' +
    '.rc-crw .btns{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end}' +
    '.rc-crw button.b{font:800 19px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;border:3px solid #1a1612;background:#f2b705;color:#1a1612;padding:10px 18px;box-shadow:4px 4px 0 #1a1612;cursor:pointer;min-height:48px}' +
    '.rc-crw button.b.ghost{background:#f3e9d2}.rc-crw button.b:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #1a1612}.rc-crw button.b:focus-visible{outline:3px solid #1f6f6b;outline-offset:3px}' +
    '.rc-crw .sum{grid-column:1/-1;margin:0;font-size:14px}' +
    '@media (max-width:1000px){.rc-crw .grid{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '@media (max-width:860px){.rc-crw .foot{grid-template-columns:minmax(0,1fr)}.rc-crw .btns{justify-content:stretch}.rc-crw .btns button{flex:1}.rc-crw .btns button[data-a=start]{flex:2}}' +
    '@media (max-width:560px){.rc-crw{padding:8px 8px 24px}.rc-crw .grid{grid-template-columns:minmax(0,1fr);gap:12px}' +
    '.rc-crw .card{display:grid;grid-template-columns:96px minmax(0,1fr);padding:0}.rc-crw .bust{height:auto;min-height:120px;border-bottom:0;border-right:3px solid #1a1612;align-items:flex-end}' +
    '.rc-crw .bust svg{width:100%;height:auto}.rc-crw .txt{padding:8px 10px 10px}.rc-crw .bio,.rc-crw .q{display:none}.rc-crw h2{font-size:19px}.rc-crw .card[aria-checked="true"] .role{padding-right:62px}}';

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('rc-crew-style')) return;
    var s = document.createElement('style'); s.id = 'rc-crew-style'; s.textContent = CSS; document.head.appendChild(s);
  }
  function esc(s) { return RC.ui.util && RC.ui.util.esc ? RC.ui.util.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function people() { return (RC.content && RC.content.cast && RC.content.cast.people) || {}; }
  function rival() {
    var P = people(), r = P.tuco || null, key = P.tuco ? 'tuco' : null;
    if (!r) for (var k in P) if (P[k] && /rival/i.test(P[k].role || '')) { r = P[k]; key = k; break; }
    return { key: key || 'tuco', name: r ? r.name : 'The rival', tag: r ? (r.tagline || r.role || '') : '', bio: r ? r.bio : '' };
  }
  function info(o) {
    var p = people()[o.id] || {}, pk = PERKS[o.id] || {};
    return { id: o.id, name: p.name || o.name, tag: p.tagline || o.tagline || p.role || o.role || '', bio: o.bio || p.bio || '', line: o.line || p.line || '',
      perk: o.perk || p.perk || pk.perk || '', skill: o.skill || p.skill || pk.skill || '', active: !!o.perkActive };
  }

  function mount(root, vm, cmd) {
    ensureStyle();
    var A = RC.ui.art, cur = vm, sel = vm.selected || (vm.origins[0] && vm.origins[0].id), R = rival();
    var cards = vm.origins.map(info);
    var bust = function (id, mood) { try { return A ? A.bust(id, mood) : ''; } catch (e) { return ''; } };
    var h = '<section class="rc-crw" aria-labelledby="rc-crw-h">' +
      '<h1 id="rc-crw-h">Pick your crew</h1>' +
      '<p class="lead">Four people the sugar law put out of work. Each is strongest at one Operations Research skill. Pick one to lead your crew.</p>' +
      '<p class="how">How to read this: each card shows who they are, their perk in plain words, and the OR skill it helps. Arrow keys move between cards.</p>' +
      '<div class="grid" role="radiogroup" aria-label="Crew origin">' +
      cards.map(function (c) {
        var on = c.id === sel;
        return '<div class="card" role="radio" tabindex="' + (on ? '0' : '-1') + '" aria-checked="' + on + '" data-o="' + esc(c.id) + '" aria-label="' + esc(c.name + ', ' + c.tag + '. Perk: ' + c.perk + ' Helps: ' + c.skill) + '">' +
          '<span class="pick" aria-hidden="true">HIRED</span>' +
          '<div class="bust" aria-hidden="true" data-b="' + esc(c.id) + '">' + bust(c.id, on ? 'smile' : 'neutral') + '</div>' +
          '<div class="txt"><span class="role">' + esc(c.tag) + '</span><h2>' + esc(c.name) + '</h2>' +
          '<div><span class="k">Perk</span><span class="perk">' + esc(c.perk) + '</span></div>' +
          '<div><span class="k">Helps with</span><span class="skill">' + esc(c.skill) + '</span></div>' +
          (c.bio ? '<span class="bio">' + esc(c.bio) + '</span>' : '') + (c.line ? '<span class="q">“' + esc(c.line) + '”</span>' : '') +
          '</div></div>';
      }).join('') + '</div>' +
      (cards.some(function (c) { return !c.active; }) ? '<p class="later"><strong>Perks switch on in the full season.</strong> In this 3-week slice every crew plays by the same rules, so your model is the only edge.</p>' : '') +
      '<div class="foot">' +
        '<div class="riv"><div class="mini" aria-hidden="true">' + bust(R.key, 'smug') + '</div><p><span class="k">Your rival</span><strong>' + esc(R.name) + '</strong>' + (R.tag ? ', ' + esc(R.tag) : '') + '</p></div>' +
        '<label class="nm">Your name (optional, max 40 letters)<input type="text" maxlength="40" autocomplete="off" data-n></label>' +
        '<div class="btns"><button type="button" class="b ghost" data-a="back">Back</button><button type="button" class="b" data-a="start">Start the season ▶</button></div>' +
        '<p class="sum" aria-live="polite" data-sum></p>' +
      '</div></section>';
    root.innerHTML = h;
    var inp = root.querySelector('[data-n]');
    inp.value = vm.name || '';

    function byId(id) { for (var i = 0; i < cards.length; i++) if (cards[i].id === id) return cards[i]; return cards[0]; }
    function paint() {
      var c = byId(sel);
      inp.placeholder = c ? c.name : '';
      Array.prototype.forEach.call(root.querySelectorAll('.card'), function (el) {
        var on = el.getAttribute('data-o') === sel, was = el.getAttribute('aria-checked') === 'true';
        el.setAttribute('aria-checked', on ? 'true' : 'false'); el.tabIndex = on ? 0 : -1;
        if (on !== was) { var b = el.querySelector('.bust'); if (b) b.innerHTML = bust(el.getAttribute('data-o'), on ? 'smile' : 'neutral'); }
      });
      var s = root.querySelector('[data-sum]');
      if (s && c) s.textContent = 'Selected: ' + c.name + ' (' + c.tag + '). Helps with ' + c.skill + '.';
    }
    function pick(id, focus) {
      sel = id; paint();
      cmd('pick-origin', { origin: id, name: inp.value.trim() });
      if (focus) { var el = root.querySelector('.card[data-o="' + id + '"]'); if (el) el.focus(); }
    }
    function onClick(e) {
      var t = e.target, card = t.closest && t.closest('.card'), b = t.closest && t.closest('button[data-a]');
      if (b) { if (b.getAttribute('data-a') === 'start') cmd('start', { origin: sel, name: inp.value.trim() }); else cmd('nav-title'); return; }
      if (card) pick(card.getAttribute('data-o'), true);
    }
    function onKey(e) {
      var card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      var ids = cards.map(function (c) { return c.id; }), i = ids.indexOf(card.getAttribute('data-o'));
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); pick(ids[(i + 1) % ids.length], true); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); pick(ids[(i + ids.length - 1) % ids.length], true); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(ids[i], true); }
    }
    function onChange() { cmd('pick-origin', { origin: sel, name: inp.value.trim() }); }
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKey);
    inp.addEventListener('change', onChange);
    paint();
    return {
      update: function (v) { cur = v; if (v.selected && v.selected !== sel) { sel = v.selected; paint(); } if (document.activeElement !== inp && typeof v.name === 'string' && v.name !== inp.value.trim()) inp.value = v.name; },
      unmount: function () { root.removeEventListener('click', onClick); root.removeEventListener('keydown', onKey); inp.removeEventListener('change', onChange); root.innerHTML = ''; }
    };
  }
  return { mount: mount };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.crew;
