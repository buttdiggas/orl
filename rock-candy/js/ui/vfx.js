/* ROCK CANDY — ui/vfx.js: code-only visual effects (CSS + SVG), the "Reduce effects" switch, Saul's toasts,
 * and the END WEEK interstitial (RC.ui.resolving: Tuco waiting in a lawn chair).
 * Rules: one purposeful motion per screen; every motion is off under prefers-reduced-motion OR when the player turns
 * effects off (persisted in localStorage 'rc.fx'). Static grades (scanlines, the desert-yellow filter) stay: they are
 * not motion. Nothing here touches game state.
 * API RC.ui.vfx: on() → motion allowed? ; isOff() / setOff(b) / toggle() ; toggleHtml() → shell button markup
 *   decorate(panelEl, bg, {opening, enter}) — dialogue scene dressing (shimmer, yellow grade, VHS, star wipe)
 *   confetti([n]) ; shake(el) ; flash([color]) ; toast({who, text, key, ms}) ; once(key) → true the first time only */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.vfx = (function () {
  'use strict';
  var KEY = 'rc.fx', off = false, mq = null, seen = {};
  var STAR = 'polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)';
  var CSS = '' +
    /* switch */
    '.rc-fxbtn{font:600 12px/1 "IBM Plex Mono",Consolas,monospace;letter-spacing:.04em;border:2px solid #1a1612;background:#f3e9d2;color:#1a1612;padding:5px 8px;border-radius:3px;cursor:pointer;min-height:30px;white-space:nowrap}' +
    '.rc-fxbtn[aria-pressed="false"]{background:#7a6f5c;color:#f3e9d2}.rc-fxbtn:focus-visible{outline:3px solid #4fc3e8;outline-offset:2px}' +
    /* dialogue dressing */
    '.rc-fx-ov{position:absolute;inset:0;pointer-events:none}' +
    '.rc-fx-grade{background:#f2b705;mix-blend-mode:multiply;opacity:.28}' +
    '.rc-fx-grade::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,rgba(255,236,170,.35),rgba(120,70,0,.25) 80%);mix-blend-mode:normal}' +
    '.rc-fx-shimmer{inset:auto 0 auto 0;top:52%;height:15%;opacity:0;background:repeating-linear-gradient(180deg,rgba(255,244,210,0) 0 3px,rgba(255,244,210,.45) 3px 4px);mix-blend-mode:screen;filter:blur(1.2px)}' +
    'html:not(.rc-fx-off) .rc-fx-shimmer{opacity:.75;animation:rcShim 1.7s ease-in-out infinite alternate}' +
    '@keyframes rcShim{from{transform:skewX(-7deg) translateX(-8px) scaleY(.9)}to{transform:skewX(7deg) translateX(8px) scaleY(1.2)}}' +
    '.rc-fx-vhs{background:repeating-linear-gradient(180deg,rgba(0,0,0,.22) 0 1px,rgba(0,0,0,0) 1px 3px);overflow:hidden}' +
    '.rc-fx-vhs::after{content:"";position:absolute;left:0;right:0;top:-14%;height:12%;background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.28) 45%,rgba(200,240,255,.12) 55%,rgba(255,255,255,0));opacity:0}' +
    'html:not(.rc-fx-off) .rc-fx-vhs::after{opacity:1;animation:rcTrack 2.8s linear infinite}' +
    '@keyframes rcTrack{from{transform:translateY(0)}to{transform:translateY(1000%)}}' +
    'html:not(.rc-fx-off) .is-vhs>svg{animation:rcJit 3.2s steps(1) infinite}' +
    '@keyframes rcJit{0%,88%,100%{transform:none;filter:none}90%{transform:translateX(-5px);filter:drop-shadow(3px 0 0 rgba(255,40,40,.55)) drop-shadow(-3px 0 0 rgba(40,220,255,.55))}93%{transform:translateX(4px) skewX(-2deg)}95%{transform:none;filter:drop-shadow(2px 0 0 rgba(255,40,40,.5))}}' +
    '.rc-fx-star{background:#f2b705;clip-path:' + STAR + ';transform:scale(0);opacity:1;animation:rcStar .75s ease-in forwards}' +
    '@keyframes rcStar{0%{transform:scale(0) rotate(0)}65%{transform:scale(2.4) rotate(60deg);opacity:1}100%{transform:scale(3.2) rotate(80deg);opacity:0}}' +
    /* tube man + glints live inside the art SVG; they move only when effects are on */
    'html:not(.rc-fx-off) .rc-tube{animation:rcTube 1.1s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 100%}' +
    '@keyframes rcTube{0%{transform:rotate(-9deg) scaleY(1)}40%{transform:rotate(6deg) scaleY(.86)}100%{transform:rotate(11deg) scaleY(1.04)}}' +
    '.rc-glint{opacity:0}html:not(.rc-fx-off) .rc-glint{animation:rcGlint 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}' +
    'html:not(.rc-fx-off) .rc-glint.g2{animation-delay:1.3s}' +
    '@keyframes rcGlint{0%,70%,100%{opacity:0;transform:scale(.2)}80%{opacity:1;transform:scale(1)}90%{opacity:0;transform:scale(.4) rotate(45deg)}}' +
    'html:not(.rc-fx-off) .rc-tumble{animation:rcTumble 7s linear infinite;transform-box:fill-box;transform-origin:50% 50%}' +
    '@keyframes rcTumble{from{transform:translateX(-120px) rotate(0)}to{transform:translateX(1150px) rotate(1080deg)}}' +
    /* one-shot effects */
    '.rc-fx-confetti{position:fixed;inset:0;pointer-events:none;z-index:9998;overflow:hidden}' +
    '.rc-fx-confetti i{position:absolute;top:-20px;width:10px;height:16px;clip-path:polygon(50% 0,100% 45%,50% 100%,0 45%);animation:rcFall var(--t,2.4s) cubic-bezier(.25,.6,.4,1) var(--d,0s) forwards;opacity:.95}' +
    '@keyframes rcFall{to{transform:translate(var(--x,0),105vh) rotate(var(--r,360deg))}}' +
    'html:not(.rc-fx-off) .rc-fx-shake{animation:rcShake .5s cubic-bezier(.36,.07,.19,.97)}' +
    '@keyframes rcShake{10%,90%{transform:translateX(-2px)}20%,80%{transform:translateX(4px)}30%,50%,70%{transform:translateX(-7px)}40%,60%{transform:translateX(7px)}}' +
    '.rc-fx-flash{position:fixed;inset:0;pointer-events:none;z-index:9997;background:radial-gradient(ellipse at center,rgba(200,64,42,0) 30%,rgba(200,64,42,.55));animation:rcFlash .6s ease-out forwards}' +
    '@keyframes rcFlash{from{opacity:1}to{opacity:0}}' +
    /* toast */
    '.rc-fx-toast{position:fixed;right:14px;bottom:16px;z-index:9999;display:flex;gap:10px;align-items:center;max-width:min(420px,calc(100vw - 28px));background:#f3e9d2;color:#1a1612;border:3px solid #1a1612;box-shadow:5px 5px 0 #1a1612;padding:8px 12px 8px 8px;font:15px/1.35 Barlow,system-ui,sans-serif}' +
    'html:not(.rc-fx-off) .rc-fx-toast{animation:rcToast .35s ease-out}@keyframes rcToast{from{transform:translateY(30px);opacity:0}}' +
    '.rc-fx-toast svg{width:58px;height:66px;flex:none;background:#d9a520;border:2px solid #1a1612}' +
    '.rc-fx-toast b{display:block;font:800 15px "Big Shoulders Display",Oswald,Impact,sans-serif;letter-spacing:.05em;text-transform:uppercase}' +
    '.rc-fx-toast button{margin-left:auto;align-self:flex-start;border:2px solid #1a1612;background:#f2b705;font-weight:700;cursor:pointer;min-width:30px;min-height:30px}' +
    '@media (max-width:720px){.rc-fx-toast{bottom:140px;right:8px;font-size:14px}}' +
    /* END WEEK interstitial */
    '.rc-lawn{max-width:1000px;margin:0 auto;padding:12px;font-family:Barlow,system-ui,sans-serif;color:#1a1612}' +
    '.rc-lawn .pan{position:relative;border:4px solid #1a1612;box-shadow:6px 6px 0 #1a1612;overflow:hidden;aspect-ratio:1000/420;background:#e9a24a}' +
    '.rc-lawn .pan svg{position:absolute;inset:0;width:100%;height:100%}' +
    '.rc-lawn h2{font:800 clamp(26px,4vw,40px)/1 "Big Shoulders Display",Oswald,Impact,sans-serif;text-transform:uppercase;margin:14px 0 4px}' +
    '.rc-lawn .lab{font:600 14px "IBM Plex Mono",Consolas,monospace;color:#3b342a}';

  function hasDoc() { return typeof document !== 'undefined' && document && document.documentElement; }
  function ensureCss() {
    if (!hasDoc() || document.getElementById('rc-vfx-style')) return;
    var s = document.createElement('style'); s.id = 'rc-vfx-style'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s);
  }
  function reduced() { return !!(mq && mq.matches); }
  function on() { var v = !off && !reduced(); if (hasDoc() && document.documentElement.classList.contains('rc-fx-off') === v) apply(); return v; }
  function apply() {
    if (!hasDoc()) return;
    document.documentElement.classList.toggle('rc-fx-off', off || reduced());
    if (document.body) document.body.classList.toggle('reduce-motion', off);   // style.css: kills every transition too
  }
  function init() {
    if (!hasDoc()) return;
    try { off = localStorage.getItem(KEY) === 'off'; } catch (e) { off = false; }
    try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; if (mq && mq.addEventListener) mq.addEventListener('change', apply); } catch (e) { mq = null; }
    ensureCss(); apply();
    if (!document.body) document.addEventListener('DOMContentLoaded', apply);
  }
  function setOff(b) { off = !!b; try { localStorage.setItem(KEY, off ? 'off' : 'on'); } catch (e) { /* storage optional */ } apply(); return off; }
  function toggle() { return setOff(!off); }
  function toggleHtml() {
    var r = reduced(), pressed = !off && !r;
    return '<button type="button" class="rc-fxbtn" data-fx="1" aria-pressed="' + pressed + '"' + (r ? ' disabled' : '') +
      ' title="' + (r ? 'Effects are off: your system asks for reduced motion' : pressed ? 'Visual effects on. Click to reduce effects.' : 'Effects reduced. Click to turn them back on.') + '">FX ' + (pressed ? 'on' : 'off') + '</button>';
  }
  function once(key) { if (seen[key]) return false; seen[key] = 1; return true; }
  function ov(cls) { var d = document.createElement('div'); d.className = 'rc-fx-ov ' + cls; d.setAttribute('aria-hidden', 'true'); return d; }

  /** Dialogue scene dressing. Called after every panel redraw (the panel's children are rebuilt each line). */
  function decorate(panel, bg, o) {
    if (!panel || !hasDoc()) return;
    ensureCss(); o = o || {};
    panel.classList.toggle('is-vhs', bg === 'saul_ad');
    if (bg === 'desert') {
      if (o.opening) panel.appendChild(ov('rc-fx-grade'));
      panel.appendChild(ov('rc-fx-shimmer'));
    } else if (bg === 'saul_ad') {
      panel.appendChild(ov('rc-fx-vhs'));
      if (o.enter && on()) panel.appendChild(ov('rc-fx-star'));
    }
  }

  function confetti(n) {
    if (!hasDoc() || !on()) return false;
    ensureCss();
    var box = document.createElement('div'), cols = ['#4fc3e8', '#e6f8ff', '#4fc3e8', '#f2b705', '#cfe9ef'], h = '';
    box.className = 'rc-fx-confetti'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < (n || 70); i++) {
      h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + cols[i % cols.length] + ';--d:' + (Math.random() * 0.6).toFixed(2) + 's;--t:' + (1.8 + Math.random() * 1.2).toFixed(2) + 's;--x:' + Math.round(Math.random() * 160 - 80) + 'px;--r:' + Math.round(Math.random() * 900 - 450) + 'deg"></i>';
    }
    box.innerHTML = h; document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3600);
    return true;
  }
  function shake(el) {
    if (!el || !on()) return false;
    ensureCss(); el.classList.remove('rc-fx-shake'); void el.offsetWidth; el.classList.add('rc-fx-shake');
    setTimeout(function () { el.classList.remove('rc-fx-shake'); }, 600);
    return true;
  }
  function flash() {
    if (!hasDoc() || !on()) return false;
    ensureCss(); var d = document.createElement('div'); d.className = 'rc-fx-flash'; d.setAttribute('aria-hidden', 'true'); document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 700);
    return true;
  }
  var toastEl = null, toastT = null;
  /** A short in-character note (not motion: shown even with effects off; the slide-in is the only animation). */
  function toast(o) {
    if (!hasDoc()) return null;
    o = o || {}; if (o.key && !once('toast:' + o.key)) return null;
    ensureCss();
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    clearTimeout(toastT);
    var A = RC.ui.art, who = o.who || 'saul', cast = RC.content && RC.content.cast, nm = (cast && cast.people[who] && cast.people[who].name) || who;
    var d = document.createElement('div'); d.className = 'rc-fx-toast'; d.setAttribute('role', 'status');
    d.innerHTML = (A && A.has && A.has(who) ? A.bust(who, o.mood || 'smile') : '') + '<div><b></b><span></span></div><button type="button" aria-label="Dismiss">×</button>';
    d.querySelector('b').textContent = nm; d.querySelector('span').textContent = o.text || '';
    d.querySelector('button').addEventListener('click', function () { if (d.parentNode) d.parentNode.removeChild(d); });
    document.body.appendChild(d); toastEl = d;
    toastT = setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, o.ms || 6500);
    return d;
  }

  init();
  return { on: on, isOff: function () { return off; }, reduced: reduced, setOff: setOff, toggle: toggle, toggleHtml: toggleHtml, apply: apply,
    decorate: decorate, confetti: confetti, shake: shake, flash: flash, toast: toast, once: once, CSS: CSS };
})();

/* END WEEK interstitial: the controller shows 'resolving' while the week resolves (AI plan, market, hindsight LP). */
RC.ui.resolving = (function () {
  var k = 0;
  function mount(root, vm) {
    var M = RC.content && RC.content.memes, A = RC.ui.art, lc = (M && M.lawnChair) || { title: 'Resolving the week', lines: [''] };
    var line = lc.lines[k++ % lc.lines.length], esc = (RC.ui.util && RC.ui.util.esc) || String;
    function draw(v) {
      var art = ''; try { art = A && A.gag ? A.gag('lawnchair') : ''; } catch (e) { art = ''; }
      root.innerHTML = '<section class="rc-lawn" aria-busy="true" aria-live="polite"><div class="pan">' + art + '</div>' +
        '<h2>' + esc(lc.title) + '</h2><p>' + esc(line) + '</p><p class="lab">' + esc((v && v.label) || 'Resolving the week…') + '</p></section>';
    }
    draw(vm);
    return { update: draw, unmount: function () { root.innerHTML = ''; } };
  }
  return { mount: mount };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.vfx;
