/* ROCK CANDY — ui/title.js: the title screen (02_art_ui §3.1). RC.ui.title.mount(root, vm, cmd) → {update(vm), unmount()}
 *   vm = { screen:'title', title, subtitle, hasSave:boolean, busy?, error? }
 *   Intents: cmd('new-game') ; cmd('continue')
 * Composition: the Freezer parked in the wash at dusk (RC.ui.art.scene) with the wordmark (RC.ui.art.logo) on top,
 * then a bone "case file" with the premise and the weekly loop, then the two buttons.
 * Names always come from RC.content.cast / the rules (never hardcoded). Injects its own scoped <style id="rc-ttl-style">. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.title = (function () {
  'use strict';
  var CSS = '' +
    '.rc-ttl{max-width:1080px;margin:0 auto;padding:12px 12px 32px;font-family:Barlow,"IBM Plex Sans",system-ui,sans-serif;color:#1a1612}' +
    '.rc-ttl .hero{position:relative;aspect-ratio:1000/420;border:4px solid #1a1612;box-shadow:6px 6px 0 #1a1612;overflow:hidden;background:#141a2e}' +
    '.rc-ttl .hero>svg.rc-scene{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '.rc-ttl .hero .vig{position:absolute;inset:0;background:radial-gradient(ellipse at 30% 60%,transparent 45%,rgba(20,26,46,.55));pointer-events:none}' +
    '.rc-ttl .logo{position:absolute;right:2.5%;top:5%;width:min(52%,520px)}' +
    '.rc-ttl .logo svg{width:100%;height:auto;display:block}' +
    '.rc-ttl .stamp{position:absolute;left:2.5%;bottom:6%;background:#f3e9d2;border:3px solid #a8321f;color:#a8321f;font:400 clamp(11px,1.6vw,16px)/1.2 "Special Elite","Courier New",monospace;padding:4px 10px;transform:rotate(-3deg);letter-spacing:.06em}' +
    '.rc-ttl .grid{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px;margin-top:22px;align-items:start}' +
    '.rc-ttl .paper{background:#f3e9d2;border:3px solid #1a1612;box-shadow:6px 6px 0 #1a1612;padding:16px 20px}' +
    '.rc-ttl h1{font:800 clamp(26px,3.4vw,38px)/1.05 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.02em;text-transform:uppercase;margin:0 0 8px}' +
    '.rc-ttl h2{font:800 20px/1.1 "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.04em;text-transform:uppercase;margin:0 0 6px}' +
    '.rc-ttl .how{font-size:13px;color:#5f5646;margin:0 0 10px;font-style:italic}' +
    '.rc-ttl p.prem{font-size:17px;line-height:1.55;margin:0 0 12px;max-width:68ch}' +
    '.rc-ttl ol.loop{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px;counter-reset:s}' +
    '.rc-ttl ol.loop li{counter-increment:s;background:#fff8e6;border:2px solid #1a1612;padding:3px 9px 3px 6px;font:600 14px "Barlow Condensed",Barlow,sans-serif;letter-spacing:.02em}' +
    '.rc-ttl ol.loop li::before{content:counter(s);display:inline-block;min-width:18px;margin-right:6px;background:#1a1612;color:#f2b705;text-align:center;font:600 12px/18px "IBM Plex Mono",monospace}' +
    '.rc-ttl .fic{font-size:12.5px;color:#5f5646;margin:10px 0 0}' +
    '.rc-ttl .acts{display:flex;flex-direction:column;gap:12px}' +
    '.rc-ttl button{font:800 22px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.06em;text-transform:uppercase;border:3px solid #1a1612;background:#f2b705;color:#1a1612;padding:12px 18px;box-shadow:4px 4px 0 #1a1612;cursor:pointer;min-height:56px;text-align:left;display:flex;justify-content:space-between;align-items:center;gap:10px}' +
    '.rc-ttl button small{font:600 13px Barlow,sans-serif;letter-spacing:0;text-transform:none}' +
    '.rc-ttl button:active{transform:translate(3px,3px);box-shadow:1px 1px 0 #1a1612}' +
    '.rc-ttl button.sec{background:#f3e9d2}' +
    '.rc-ttl button[disabled]{opacity:.5;cursor:not-allowed;box-shadow:none}' +
    '.rc-ttl button:focus-visible{outline:3px solid #1f6f6b;outline-offset:3px}' +
    '.rc-ttl .note{font-size:13px;color:#3b342a;margin:0}' +
    '.rc-ttl .err{color:#a8321f;font-weight:600;margin:0}' +
    '.rc-ttl .tiles{display:flex;gap:6px;margin-top:4px}.rc-ttl .tiles svg{width:44px;height:44px}' +
    '@media (max-width:820px){.rc-ttl .grid{grid-template-columns:minmax(0,1fr)}.rc-ttl .acts{order:-1}}' +
    '@media (max-width:560px){.rc-ttl{padding:8px 8px 24px}.rc-ttl .hero{aspect-ratio:16/10}.rc-ttl .logo{left:4%;right:4%;top:4%;width:auto}' +
    '.rc-ttl p.prem{font-size:16px}.rc-ttl .paper{padding:12px 14px}.rc-ttl button{font-size:20px}}';

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('rc-ttl-style')) return;
    var s = document.createElement('style'); s.id = 'rc-ttl-style'; s.textContent = CSS; document.head.appendChild(s);
  }
  function esc(s) { return RC.ui.util && RC.ui.util.esc ? RC.ui.util.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function cast() { return (RC.content && RC.content.cast) || null; }
  function rivalName() {
    var c = cast(), P = (c && c.people) || {};
    var r = P.tuco || null;
    if (!r) for (var k in P) if (P[k] && /rival/i.test(P[k].role || '')) { r = P[k]; break; }
    return r ? r.name : 'a rival crew';
  }
  function rationKg() {
    try { var b = RC.sim.rules.get(1).buy.SUG.legal; return Math.round(b.capDag / 100); } catch (e) { return 40; }
  }
  function townCount() {
    try { return RC.sim.rules.get(1).territories.length; } catch (e) { return 4; }
  }

  function premise() {
    return 'Mesa Dulce County, in a world that never was. The Sweetener Control Act has made refined sugar contraband: ' + rationKg() +
      ' kg a week on a ration card, and a smuggler for the rest. You run a small candy crew out of the Freezer, an old ice-cream truck, cooking hard candy and blue rock candy ' +
      'and selling it in ' + townCount() + ' towns against ' + rivalName() + ' and the street dealers. Every weekly decision is an Operations Research model: what to cook is a linear program, ' +
      'where to ship is a transport problem, and what to charge moves your market share. You formulate each model by hand first, then let the solver or a GAMS script do it, ' +
      'and every week ends with a post-mortem that compares your profit with the best plan on the same market.';
  }

  function html(vm) {
    var A = RC.ui.art, scene = '', logo = '', tiles = '';
    try { scene = A ? A.scene('freezer_ext', { label: 'The Freezer, an ice-cream truck kitchen, parked in a desert wash at dusk' }) : ''; } catch (e) { scene = ''; }
    try { logo = A ? A.logo({}) : ''; } catch (e) { logo = ''; }
    try { if (A && A.tile) tiles = A.tile('SUG', 44) + A.tile('CS', 44) + A.tile('HC', 44) + A.tile('BR', 44); } catch (e) { tiles = ''; }
    var save = !!vm.hasSave;
    return '<section class="rc-ttl" aria-labelledby="rc-ttl-h">' +
      '<div class="hero">' + scene + '<div class="vig" aria-hidden="true"></div>' +
        '<div class="logo">' + (logo || '<h1 style="color:#f2b705">ROCK CANDY</h1>') + '</div>' +
        '<div class="stamp" aria-hidden="true">SUGAR IS A CONTROLLED SUBSTANCE</div></div>' +
      '<div class="grid">' +
        '<div class="paper">' +
          '<h1 id="rc-ttl-h">' + esc(vm.subtitle ? vm.subtitle.replace(/^[^.]*\.\s*/, '') : 'Sugar is rationed. You can do the maths.') + '</h1>' +
          '<p class="how">How to read this: the story in one paragraph, then the six steps every week repeats.</p>' +
          '<p class="prem">' + esc(vm.premise || premise()) + '</p>' +
          '<ol class="loop" aria-label="The weekly loop">' +
            '<li>Radio news</li><li>Model Desk</li><li>Cook (LP)</li><li>Ship (transport)</li><li>Week playback</li><li>Post-mortem</li></ol>' +
          (tiles ? '<div class="tiles" aria-hidden="true">' + tiles + '</div>' : '') +
          '<p class="fic">Fiction for learning Operations Research. Only candy, sugar and maths; no real-world advice of any kind.</p>' +
        '</div>' +
        '<div class="acts paper">' +
          '<h2>Start</h2>' +
          '<p class="how">How to read this: start fresh, or pick up the season saved in this browser.</p>' +
          '<button type="button" data-a="new"' + (vm.busy ? ' disabled' : '') + '>New season <small>pick your crew ▶</small></button>' +
          '<button type="button" class="sec" data-a="cont"' + (save && !vm.busy ? ' aria-describedby="rc-ttl-save"' : ' disabled aria-describedby="rc-ttl-nosave"') + '>Continue <small>' + (save ? 'saved season' : 'no save yet') + '</small></button>' +
          (save && vm.saveInfo ? '<p class="note" id="rc-ttl-save">' + esc(vm.saveInfo) + '.</p>' : '') +
          (save ? '' : '<p class="note" id="rc-ttl-nosave">No saved season in this browser yet, so Continue is off.</p>') +
          (vm.error ? '<p class="err" role="alert">' + esc(vm.error) + '</p>' : '') +
        '</div>' +
      '</div></section>';
  }

  function mount(root, vm, cmd) {
    ensureStyle();
    var cur = vm;
    function draw() { root.innerHTML = html(cur); }
    function onClick(e) {
      var b = e.target.closest ? e.target.closest('button[data-a]') : null;
      if (!b || b.disabled || !root.contains(b)) return;
      cmd(b.getAttribute('data-a') === 'new' ? 'new-game' : 'continue');
    }
    draw();
    root.addEventListener('click', onClick);
    var first = root.querySelector('button[data-a="' + (cur.hasSave ? 'cont' : 'new') + '"]');
    if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) { /* */ } }
    return {
      update: function (v) { var a = document.activeElement, k = a && a.getAttribute && a.getAttribute('data-a'); cur = v; draw(); if (k) { var n = root.querySelector('button[data-a="' + k + '"]'); if (n && !n.disabled) n.focus(); } },
      unmount: function () { root.removeEventListener('click', onClick); root.innerHTML = ''; }
    };
  }
  return { mount: mount, html: html };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.title;
