/* ROCK CANDY — art. Hand-written SVG strings (the game-1 pipeline), desert-noir grade:
   flat shapes, 4px round-joined ink outlines, one cel-shadow plane per form.
   Busts: 300x340. Scenes: 1000x420. Icons: 64x64. Tiles: 56x56. All original; no images, no network.
   API: RC.ui.art.{bust(who,mood,opts)→<svg>, bustInner(who,mood)→markup, scene(name,opts)→<svg>,
        candy(id,size)→<svg>, tile(id,size)→<svg>, logo(opts)→<svg>, names, moods, C, INK, has(who)} */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.art = (function () {
  var INK = '#1a1612';
  function S(w) { return w === 0 ? 'stroke="none"' : 'stroke="' + INK + '" stroke-width="' + (w || 4) + '" stroke-linejoin="round" stroke-linecap="round"'; }
  var C = { ink: INK, bone: '#f3e9d2', sand: '#e8c170', sun: '#f2b705', mesa: '#b8572f', mesaD: '#8c3f22', chili: '#c8402a', chiliT: '#a8321f',
    teal: '#1f6f6b', tealD: '#0e3b3d', crystal: '#4fc3e8', ice: '#e6f8ff', cactus: '#3d5a2a', dust: '#7a6f5c',
    night: '#141a2e', night2: '#22304a', neon: '#ff6a4d', moon: '#b9ad94', manila: '#e6cf9a',
    skin: ['#f0c6a4', '#d9a07a', '#a8714c', '#6e4630'] };
  var n = 0; function uid(p) { n = (n + 1) % 1e6; return 'rc' + p + n; }
  function shade(hex, f) { // darken by f (0..1)
    var v = parseInt(hex.slice(1), 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255; f = 1 - (f == null ? 0.2 : f);
    function h(x) { x = Math.round(x * f); return (x < 16 ? '0' : '') + x.toString(16); }
    return '#' + h(r) + h(g) + h(b);
  }
  function P(d, fill, w, extra) { // extra may override stroke / stroke-width (no duplicate attributes)
    extra = extra || ''; var hasS = /(^|\s)stroke="/.test(extra), hasW = /stroke-width="/.test(extra);
    var base = (hasS || hasW) ? ((hasS ? '' : 'stroke="' + INK + '" ') + (hasW ? '' : 'stroke-width="' + (w || 4) + '" ') + 'stroke-linejoin="round" stroke-linecap="round"') : S(w);
    return '<path d="' + d + '" fill="' + (fill || 'none') + '" ' + base + (extra ? ' ' + extra : '') + '/>';
  }
  function F(d, fill, op) { return '<path d="' + d + '" fill="' + fill + '" stroke="none"' + (op != null ? ' opacity="' + op + '"' : '') + '/>'; }

  var MOODS = ['neutral', 'smile', 'angry', 'worried', 'smug', 'sweat', 'cold'];

  /* ---------- face kit ---------- */
  function eyes(m, skin, o) {
    o = o || {}; var y = o.y || 136, out = '', xs = [o.lx || 130, o.rx || 172];
    xs.forEach(function (x, k) {
      var sq = (m === 'smug' && k === 1) ? 3 : m === 'angry' ? 2 : 0;
      out += P('M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y - 9 + sq) + ' ' + (x + 11) + ' ' + y + ' Q' + x + ' ' + (y + 7) + ' ' + (x - 11) + ' ' + y + 'Z', '#fff', 3);
      var px = x + (m === 'smug' ? 3 : m === 'worried' || m === 'sweat' ? -2 : 1);
      out += '<circle cx="' + px + '" cy="' + (y - 1 - (o.up || 0)) + '" r="' + (m === 'worried' || m === 'sweat' ? 3.4 : 4.2) + '" fill="' + INK + '"/>';
      if (m === 'cold' || m === 'smug' || o.lid) {
        var ly = m === 'cold' ? y + 1 : m === 'smug' ? y - 2 : y - 4;
        out += P('M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y - 9) + ' ' + (x + 11) + ' ' + y + ' L' + (x + 11) + ' ' + ly + ' L' + (x - 11) + ' ' + ly + ' Z', skin, 3);
      }
    });
    var b = { neutral: [-4, -4], smile: [-8, -8], angry: [3, 3], worried: [-9, -9], sweat: [-9, -9], smug: [-2, -12], cold: [0, 0] }[m] || [-4, -4];
    var tilt = m === 'angry' ? 7 : (m === 'worried' || m === 'sweat') ? -7 : 0, bw = o.brow || 6, bc = o.browColor;
    if (o.anx && m === 'neutral') { b = [-7, -7]; tilt = -4; } // anxious at rest: inner brows lifted
    var bs = bc ? 'stroke="' + bc + '" stroke-width="' + bw + '" stroke-linecap="round"' : S(bw);
    out += '<path d="M' + (xs[0] - 14) + ' ' + (y - 14 + b[0] - tilt) + ' L' + (xs[0] + 12) + ' ' + (y - 14 + b[0] + tilt) + '" ' + bs + '/>';
    out += '<path d="M' + (xs[1] - 12) + ' ' + (y - 14 + b[1] + tilt) + ' L' + (xs[1] + 14) + ' ' + (y - 14 + b[1] - tilt) + '" ' + bs + '/>';
    return out;
  }
  function mouth(m, y, color) {
    var d = { neutral: 'M137 ' + y + ' L163 ' + y, smile: 'M132 ' + (y - 3) + ' Q150 ' + (y + 13) + ' 168 ' + (y - 3),
      angry: 'M136 ' + (y + 5) + ' Q150 ' + (y - 6) + ' 164 ' + (y + 5),
      worried: 'M136 ' + (y + 3) + ' Q143 ' + (y - 3) + ' 150 ' + (y + 3) + ' Q157 ' + (y + 8) + ' 164 ' + (y + 2),
      sweat: 'M134 ' + (y + 2) + ' Q142 ' + (y - 4) + ' 150 ' + (y + 2) + ' Q158 ' + (y + 8) + ' 166 ' + (y),
      smug: 'M134 ' + (y + 2) + ' Q154 ' + (y + 6) + ' 170 ' + (y - 8), cold: 'M140 ' + (y + 1) + ' L160 ' + (y + 1) }[m] || ('M137 ' + y + ' L163 ' + y);
    return '<path d="' + d + '" fill="none" stroke="' + (color || INK) + '" stroke-width="4.5" stroke-linecap="round"/>';
  }
  function sweat(m) {
    if (m !== 'sweat') return '';
    return P('M204 104 Q210 116 204 124 Q198 116 204 104 Z', '#bfe6f2', 2.5) + P('M92 118 Q97 128 92 134 Q87 128 92 118 Z', '#bfe6f2', 2.5);
  }
  function head(skin, o) {
    o = o || {}; var j = o.jaw || 0, sh = shade(skin, 0.2), nx = o.nose || 0;
    return P('M104 118 Q104 68 150 60 Q196 68 196 118 L193 168 Q186 ' + (204 + j) + ' 150 ' + (222 + j) + ' Q114 ' + (204 + j) + ' 107 168 Z', skin) +
      F('M170 72 Q196 82 196 118 L193 168 Q186 ' + (204 + j) + ' 150 ' + (222 + j) + ' Q176 ' + (196 + j) + ' 178 150 Z', sh, 0.55) +
      P('M' + (150 + nx) + ' 128 L' + (141 + nx) + ' 160 L' + (155 + nx) + ' 162', null, 3.5) +
      P('M102 132 Q90 132 94 150 Q98 162 108 160', skin, 3) + P('M198 132 Q210 132 206 150 Q202 162 192 160', sh, 3);
  }
  function neck(skin) {
    return P('M128 200 L172 200 L176 262 L124 262 Z', skin) + F('M150 214 L172 205 L175 250 Z', shade(skin, 0.2), 0.6);
  }
  function torso(fill, o) {
    o = o || {}; var w = o.wide || 0;
    return P('M' + (28 - w) + ' 340 L' + (50 - w) + ' 278 Q150 238 ' + (250 + w) + ' 278 L' + (272 + w) + ' 340 Z', fill) +
      F('M172 254 Q228 262 ' + (250 + w) + ' 278 L' + (272 + w) + ' 340 L196 340 Z', shade(fill, 0.25), 0.9);
  }

  /* ---------- busts ---------- */
  var B = {
    chemist: function (m) { // Walter, the chemistry teacher who measures everything (original design, no likeness): ~50, receding hair,
      // trimmed beard, rectangular glasses, khaki button shirt, pen in the pocket, a dial candy thermometer clipped beside it
      var sk = '#eebd98', hair = '#8a7866', beard = '#9a8d7e', shirt = '#cdb889', o = '';
      o += torso(shirt);
      o += P('M150 268 L150 340', null, 3) + '<circle cx="158" cy="296" r="3.5" fill="' + C.bone + '" ' + S(2) + '/><circle cx="158" cy="324" r="3.5" fill="' + C.bone + '" ' + S(2) + '/>';
      o += neck(sk);
      o += P('M126 250 L150 272 L138 294 L112 264 Z', shade(shirt, 0.08), 3.5) + P('M174 250 L150 272 L162 294 L188 264 Z', shade(shirt, 0.18), 3.5);
      // pocket: pen + dial thermometer
      o += '<rect x="196" y="268" width="7" height="30" rx="2" fill="' + C.teal + '" ' + S(2.5) + '/>' + P('M201 270 L201 292', null, 2, 'stroke="' + C.bone + '"');
      o += '<rect x="209" y="246" width="6" height="56" fill="#c9ccd0" ' + S(2.5) + '/>';
      o += '<circle cx="212" cy="240" r="14" fill="' + C.bone + '" ' + S(3.5) + '/>' + P('M203 240 H206 M212 231 V234 M218 240 H221', null, 2) + P('M212 240 L219 233', null, 3, 'stroke="' + C.chili + '"') + '<circle cx="212" cy="240" r="2.5" fill="' + INK + '"/>';
      o += P('M188 296 L230 292 L232 326 L190 330 Z', shade(shirt, 0.22), 3.5) + P('M192 304 L230 300', null, 2, 'opacity=".5"');
      o += head(sk, { jaw: 2 });
      // receding hair: bare dome, short sides, a thin wisp up top
      o += P('M103 140 Q98 108 108 92 Q114 104 116 126 Q112 132 110 146 Z', hair, 3.5) + P('M197 140 Q202 108 192 92 Q186 104 184 126 Q188 132 190 146 Z', shade(hair, 0.15), 3.5);
      o += P('M138 72 Q150 64 164 72', null, 3, 'stroke="' + hair + '"');
      o += P('M130 92 Q150 86 170 92 M136 102 Q150 98 164 102', null, 2.2, 'opacity=".35"');
      // trimmed beard + moustache
      o += P('M107 160 Q112 172 122 180 Q134 196 150 196 Q166 196 178 180 Q188 172 193 160 Q194 196 176 214 Q164 228 150 228 Q136 228 124 214 Q106 196 107 160 Z', beard, 3.5);
      o += P('M128 182 Q140 172 150 178 Q160 172 172 182 Q162 188 150 184 Q138 188 128 182 Z', shade(beard, 0.12), 3);
      o += eyes(m, sk, { browColor: hair, brow: 6 });
      // rectangular glasses
      o += '<rect x="113" y="125" width="34" height="22" rx="3" fill="' + C.ice + '" fill-opacity=".18" ' + S(3.5) + '/><rect x="153" y="125" width="34" height="22" rx="3" fill="' + C.ice + '" fill-opacity=".18" ' + S(3.5) + '/>';
      o += P('M147 132 Q150 129 153 132 M113 131 L102 129 M187 131 L198 129', null, 3.5);
      o += mouth(m, 199, '#5a2418') + sweat(m);
      return o;
    },
    trucker: function (m) { // Jesse, the driver who knows every back road (original design, no likeness): ~25, buzzed hair under a beanie,
      // oversized lime hoodie, car keys + fob on a lanyard
      var sk = C.skin[1], hood = '#7fbf4d', hoodD = shade(hood, 0.25), buzz = '#3a2a20', o = '';
      o += torso(hood, { wide: 16 });
      o += P('M92 292 Q88 222 150 214 Q212 222 208 292 Z', hoodD, 4) + F('M108 286 Q108 236 150 230 Q192 236 192 286 Z', shade(hood, 0.45), 0.9); // the hood, slumped behind the neck
      o += neck(sk);
      // bunched hood around the neck (sits high so it swallows the neck), drawstrings
      o += '<g transform="translate(0 -16)">' + P('M80 298 Q76 256 120 248 Q112 270 120 284 Q134 298 150 300 Q166 298 180 284 Q188 270 180 248 Q224 256 220 298 Q192 286 176 296 Q150 312 124 296 Q108 286 80 298 Z', hoodD, 4);
      o += P('M134 302 Q132 322 130 340 M166 302 Q168 322 170 340', null, 3.5, 'stroke="' + C.bone + '"') + '</g>';
      // yellow lanyard down to a key ring: car fob + key
      o += P('M118 270 Q104 292 96 304 M184 270 Q150 296 104 306', null, 6.5, 'stroke="' + C.sun + '"') + P('M118 270 Q104 292 96 304 M184 270 Q150 296 104 306', null, 1.5, 'opacity=".5"');
      o += '<circle cx="100" cy="312" r="8" fill="none" ' + S(3.5) + '/>';
      o += '<g transform="rotate(14 86 330)"><rect x="74" y="314" width="22" height="30" rx="8" fill="#2c2f34" ' + S(3.5) + '/><circle cx="85" cy="324" r="4" fill="' + C.chili + '"/><circle cx="85" cy="335" r="3" fill="#8a9098"/></g>';
      o += '<g transform="rotate(-24 108 318)"><circle cx="108" cy="324" r="7" fill="#c9ccd0" ' + S(3) + '/>' + P('M106 331 L106 352 L110 352 L110 348 L113 348 L113 344 L110 344 L110 331 Z', '#c9ccd0', 2.5) + '</g>';
      o += head(sk, { jaw: -6 });
      // buzzed temples + sideburns under the beanie
      o += F('M104 118 L114 118 L112 148 Q106 146 104 140 Z M196 118 L186 118 L188 148 Q194 146 196 140 Z', buzz, 0.85);
      // beanie
      o += P('M98 110 Q96 44 150 40 Q204 44 202 110 Z', C.chili);
      o += F('M170 46 Q202 52 202 110 L178 110 Z', C.chiliT, 0.8);
      o += P('M94 100 Q150 92 206 100 L206 120 Q150 112 94 120 Z', C.chiliT, 4);
      o += P('M110 100 L110 118 M126 98 L126 116 M142 97 L142 115 M158 97 L158 115 M174 98 L174 116 M190 100 L190 118', null, 2, 'opacity=".45"');
      o += '<rect x="108" y="62" width="22" height="14" rx="2" fill="' + C.bone + '" ' + S(2.5) + '/>' + P('M112 72 L119 66 L126 72', null, 2, 'stroke="' + C.mesa + '"');
      o += '<circle cx="196" cy="166" r="3.5" fill="#c9ccd0" ' + S(1.5) + '/>';
      o += eyes(m, sk, { y: 140, browColor: buzz, brow: 6 });
      o += mouth(m, 190, '#6a2a1c') + sweat(m);
      return o;
    },
    agent: function (m) { // Lydia, the logistics manager who picks every site (original design, no likeness): ~40, sleek low bun,
      // sharp slate blazer, clipboard with a marked site map, a little anxious even at rest
      var sk = C.skin[0], hair = '#2a1d17', jk = '#46506a', o = '';
      // low bun peeking out behind the right ear, with the swept-back hair running into it
      o += P('M188 92 Q216 118 214 166 L196 176 Z', hair) + '<ellipse cx="210" cy="176" rx="17" ry="15" fill="' + hair + '" ' + S(4) + '/>' + P('M198 170 Q210 178 222 170', null, 2, 'stroke="#5a463a"');
      o += torso(jk);
      o += P('M120 252 L150 300 L180 252 Z', '#f7f4ee', 3.5);
      o += P('M120 252 L98 266 L112 280 L102 290 L134 330 L150 300 Z', shade(jk, 0.12), 3.5) + P('M180 252 L202 266 L188 280 L198 290 L166 330 L150 300 Z', shade(jk, 0.3), 3.5);
      o += '<circle cx="114" cy="296" r="4" fill="' + C.sun + '" ' + S(2) + '/>';
      o += neck(sk);
      // clipboard + site map
      o += '<g transform="rotate(10 210 312)"><rect x="180" y="276" width="60" height="78" rx="4" fill="' + C.mesa + '" ' + S(3.5) + '/>' +
        '<rect x="186" y="286" width="48" height="62" fill="' + C.bone + '" ' + S(2.5) + '/>' +
        P('M186 302 L234 312 M204 286 L200 348 M186 326 L234 330', null, 2, 'stroke="' + C.dust + '"') +
        P('M214 316 L224 326 M224 316 L214 326', null, 3.5, 'stroke="' + C.chili + '"') + '<circle cx="196" cy="294" r="3" fill="' + C.teal + '"/>' +
        '<rect x="198" y="270" width="24" height="12" rx="3" fill="#c9ccd0" ' + S(3) + '/></g>';
      o += head(sk, { jaw: -2 });
      // sleek centre-parted hair swept back to the bun
      o += P('M102 132 Q94 64 150 54 Q206 64 198 132 Q196 100 182 86 Q166 76 150 86 Q134 76 118 86 Q104 100 102 132 Z', hair);
      o += P('M150 58 L150 84', null, 2, 'stroke="#5a463a"') + P('M122 70 Q112 80 108 100 M178 70 Q188 80 192 100', null, 2.5, 'stroke="#5a463a"');
      o += '<circle cx="100" cy="160" r="3.5" fill="' + C.ice + '" ' + S(2) + '/><circle cx="200" cy="160" r="3.5" fill="' + C.ice + '" ' + S(2) + '/>';
      o += eyes(m, sk, { brow: 5, browColor: hair, anx: true });
      o += (m === 'neutral' ? '<path d="M138 192 Q144 188 150 191 Q156 194 162 190" fill="none" stroke="' + C.chiliT + '" stroke-width="4.5" stroke-linecap="round"/>' : mouth(m, 190, C.chiliT)) + sweat(m);
      return o;
    },
    bookkeeper: function (m) { // Skyler, the bookkeeper who rounds nothing (original design, no likeness): ~40, shoulder-length hair,
      // sage cardigan over a cream blouse, reading glasses low on the nose on a beaded chain, green ledger and pencil
      var sk = C.skin[0], hair = '#a8682f', cg = '#6f9a84', o = '';
      o += P('M100 120 Q92 58 150 50 Q208 58 200 120 L208 238 Q194 252 178 240 L176 200 L124 200 L122 240 Q106 252 92 238 Z', hair);
      o += torso(cg);
      o += P('M114 252 L150 316 L186 252 Z', '#fffaf0', 3.5);
      o += P('M126 250 Q150 270 174 250', null, 3);
      o += P('M114 252 L150 316 L150 340 M186 252 L150 316', null, 4);
      o += '<circle cx="156" cy="324" r="3.5" fill="' + C.bone + '" ' + S(2) + '/>';
      o += neck(sk);
      // ledger + pencil
      o += '<g transform="rotate(-10 214 316)"><rect x="182" y="282" width="62" height="74" rx="3" fill="' + C.cactus + '" ' + S(3.5) + '/>' +
        P('M190 282 L190 356', null, 2.5) + '<rect x="198" y="294" width="38" height="16" fill="' + C.bone + '" ' + S(2) + '/>' +
        P('M203 300 H231 M203 305 H222', null, 1.8) + P('M182 356 L244 356 L244 350', null, 2) + '</g>';
      o += '<g transform="rotate(-38 200 300)"><rect x="170" y="296" width="62" height="8" fill="' + C.sun + '" ' + S(2.5) + '/>' + P('M170 296 L160 300 L170 304 Z', '#f3d8a8', 2.5) + '<rect x="232" y="296" width="6" height="8" fill="#f0a8b8" ' + S(2) + '/></g>';
      o += head(sk, { jaw: -4 });
      // side-swept fringe + locks to the shoulders
      o += P('M104 124 Q98 64 150 58 Q200 62 198 120 Q190 92 168 84 Q140 104 104 124 Z', hair);
      o += P('M104 112 Q94 170 98 236 Q112 232 114 214 Q108 164 114 124 Z', shade(hair, 0.1), 3.5) + P('M196 112 Q206 170 202 236 Q188 232 186 214 Q192 164 188 120 Z', shade(hair, 0.22), 3.5);
      o += P('M126 76 Q148 70 168 84', null, 2.5, 'stroke="#d39a5c"');
      o += eyes(m, sk, { brow: 5, browColor: shade(hair, 0.3) });
      // half-moon reading glasses, low on the nose, beaded chain
      o += P('M115 140 L145 140 Q145 156 130 156 Q115 156 115 140 Z', C.ice, 3.5, 'fill-opacity=".25"') + P('M155 140 L185 140 Q185 156 170 156 Q155 156 155 140 Z', C.ice, 3.5, 'fill-opacity=".25"');
      o += P('M145 142 Q150 138 155 142', null, 3.5);
      o += P('M115 142 Q108 190 118 230 Q130 262 150 266 Q170 262 182 230 Q192 190 185 142', null, 2.2, 'stroke-dasharray="1 5"');
      o += '<circle cx="104" cy="164" r="4" fill="#fffaf0" ' + S(2) + '/><circle cx="196" cy="164" r="4" fill="#fffaf0" ' + S(2) + '/>';
      o += mouth(m, 190, '#a8443a') + sweat(m);
      return o;
    },
    ben: function (m) { // Ben, the tech lover who hates tech: 20, short (lower shoulder line, gazes up), dark curls,
      // worn rust hoodie over a tee, pencil behind the ear, taped earbuds, cracked flip phone, graphing calculator on a lanyard
      var sk = '#c8956a', hair = '#2a1e16', hood = C.mesa, hoodD = shade(C.mesa, 0.22), o = '';
      // torso: shoulders sit low in the frame (he is short)
      o += P('M30 340 L48 294 Q150 262 252 294 L270 340 Z', hood);
      o += F('M176 274 Q226 280 252 294 L270 340 L200 340 Z', shade(hood, 0.25), 0.9);
      o += '<g transform="translate(0 8)">' + neck(sk) + '</g>'; // neck sits higher than the shoulders read; collar covers most of it
      o += '<g transform="translate(0 -22)">' + P('M118 282 L150 362 L182 282 Z', C.bone, 3.5); // tee (group: tee + hood collar, nudged up so the neck stays short)
      o += P('M132 318 L140 306 L148 314 L158 298 L166 306', null, 2.5, 'stroke="' + C.teal + '"'); // tee print: a little LP corner
      o += P('M126 278 Q150 296 174 278', null, 3); // tee collar
      // bunched hood around the neck, open zip
      o += P('M88 300 Q86 262 122 256 Q114 272 120 288 Q132 300 150 304 Q168 300 180 288 Q186 272 178 256 Q214 262 212 300 Q190 290 178 300 L160 362 L140 362 L122 300 Q110 290 88 300 Z', hoodD);
      o += P('M122 300 L140 362 M178 300 L160 362', null, 3);
      o += P('M134 304 L130 330 M166 304 L170 330', null, 2.5, 'stroke="' + C.bone + '"') + '<circle cx="130" cy="332" r="3" fill="' + C.bone + '" ' + S(2) + '/><circle cx="170" cy="332" r="3" fill="' + C.bone + '" ' + S(2) + '/></g>';
      // cracked flip phone in a chest pocket
      o += '<rect x="206" y="294" width="24" height="44" rx="5" fill="#3a3f46" ' + S(3) + '/>' + P('M226 294 L228 282', null, 3);
      o += '<rect x="211" y="300" width="14" height="13" fill="' + C.crystal + '" ' + S(2) + '/>' + P('M213 302 L218 307 L215 313 M218 307 L224 303', null, 1.5);
      o += P('M198 318 L240 314 L242 340 L200 340 Z', shade(hood, 0.1), 3.5);
      // graphing calculator on a red lanyard
      o += P('M128 288 Q112 304 106 318 M172 288 Q140 312 118 320', null, 3, 'stroke="' + C.chili + '"');
      o += '<g transform="rotate(-8 100 330)"><rect x="80" y="312" width="40" height="46" rx="5" fill="#4a4a4e" ' + S(3.5) + '/>' +
        '<rect x="86" y="318" width="28" height="14" fill="#b9c4a0" ' + S(2) + '/>' + P('M89 328 L95 322 L100 326 L106 320 L111 324', null, 1.6) +
        '<g fill="' + C.bone + '" stroke="none"><rect x="87" y="337" width="6" height="4"/><rect x="97" y="337" width="6" height="4"/><rect x="107" y="337" width="6" height="4" fill="' + C.sun + '"/></g></g>';
      // head, lowered a touch and tilted up
      var h = '';
      h += head(sk, { jaw: -6 });
      h += F('M110 168 Q118 206 150 216 Q182 206 190 168 Q182 194 150 202 Q118 194 110 168 Z', hair, 0.13); // light stubble shadow
      // dark curls: outlined puffs, then fill-only puffs to erase the inner lines
      var curls = [[101, 124, 12], [99, 106, 14], [106, 87, 15], [121, 71, 16], [141, 61, 17], [162, 61, 17], [181, 69, 16], [195, 86, 15], [202, 105, 14], [200, 124, 12]];
      var inner = [[118, 98, 14], [134, 84, 18], [158, 80, 19], [180, 92, 15], [124, 104, 11], [146, 100, 12], [166, 100, 12], [184, 106, 11]];
      curls.forEach(function (c) { h += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="' + hair + '" ' + S(4) + '/>'; });
      h += '<g fill="' + hair + '" stroke="none">' + curls.concat(inner).map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (c[2] - 2.2) + '"/>'; }).join('') + '</g>';
      h += P('M124 104 Q115 112 112 104 M146 100 Q138 110 134 102 M166 100 Q160 110 154 104 M184 106 Q178 114 174 108', null, 4); // fringe curl edges
      h += P('M116 78 Q124 70 130 78 M146 66 Q154 60 160 68 M172 80 Q180 74 184 82 M102 100 Q108 94 112 100 M190 96 Q196 92 198 100 M132 92 Q138 86 144 92 M156 88 Q164 84 168 92', null, 2.5, 'stroke="#4e3a2c"'); // curl shine
      // pencil behind the right ear
      h += '<g transform="translate(20 10) rotate(24 210 116)"><rect x="168" y="110" width="58" height="11" fill="' + C.sun + '" ' + S(3) + '/>' +
        P('M168 110 L154 115.5 L168 121 Z', '#f3d8a8', 3) + P('M154 115.5 L159 113.5 L159 117.5 Z', INK, 1) +
        '<rect x="226" y="110" width="8" height="11" fill="#c9ccd0" ' + S(2.5) + '/><rect x="234" y="110" width="8" height="11" rx="3" fill="#f0a8b8" ' + S(2.5) + '/></g>';
      h += P('M198 132 Q210 132 206 150 Q202 162 192 160', shade(sk, 0.2), 3); // ear over the pencil
      // taped earbud: one in the left ear, cable down to the collar
      h += P('M98 152 Q88 190 104 226 Q114 252 124 262', null, 2.5, 'stroke="#f3f3f3"') + '<circle cx="99" cy="148" r="6" fill="#f3f3f3" ' + S(2.5) + '/>';
      h += '<rect x="91" y="190" width="9" height="12" fill="' + C.sand + '" ' + S(2) + ' transform="rotate(-12 95 196)"/>';
      h += eyes(m, sk, { browColor: hair, brow: 6, up: 2.5 });
      h += mouth(m, 186, '#7a3a26') + sweat(m);
      o += '<g transform="translate(0 10)">' + h + '</g>';
      return o;
    },
    tuco: function (m) { // Tuco, more is more (original design, no likeness): white Stetson, bolo tie with a gold dollar, sunburn
      var sk = '#e8a07a', o = '';
      o += torso('#c9a26a', { wide: 10 });
      o += P('M60 290 Q150 268 240 290', null, 3, 'opacity=".6"');
      o += P('M118 252 L150 290 L182 252 Z', '#fffaf0', 3.5);
      o += neck(sk);
      o += P('M136 256 L150 286 L164 256', null, 3) + '<circle cx="150" cy="288" r="12" fill="' + C.sun + '" ' + S(3) + '/>' +
        '<text stroke="none" x="150" y="294" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="16" fill="' + INK + '">$</text>' + P('M144 300 L142 330 M156 300 L158 330', null, 3);
      o += head(sk, { jaw: 6 });
      o += '<circle cx="120" cy="174" r="9" fill="' + C.chili + '" opacity=".35"/><circle cx="180" cy="174" r="9" fill="' + C.chili + '" opacity=".35"/>';
      o += P('M104 140 L104 168 Q112 166 112 150 Z M196 140 L196 168 Q188 166 188 150 Z', '#efeae0', 3);
      o += P('M26 112 Q40 128 150 124 Q260 128 274 112 Q262 100 240 104 L60 104 Q38 100 26 112 Z', C.bone);
      o += P('M100 106 Q100 42 130 40 Q150 52 170 40 Q200 42 200 106 Z', C.bone);
      o += F('M172 44 Q200 46 200 106 L176 106 Z', '#d6ccb4', 0.8);
      o += P('M100 94 L200 94 L200 106 L100 106 Z', C.sun, 3);
      o += P('M128 178 Q150 170 172 178 Q172 188 160 186 Q150 182 140 186 Q128 188 128 178 Z', '#efeae0', 3);
      o += eyes(m, sk, { browColor: '#efeae0', brow: 7 });
      o += mouth(m, 198) + sweat(m);
      return o;
    },
    hank: function (m) { // Agent Hank Schrader, who reads every receipt (original design, no likeness): tan SEA windbreaker, cropped greying hair, lanyard
      var sk = C.skin[1], o = '';
      o += torso('#c9a26a');
      o += P('M112 248 L96 272 L136 268 L150 256 L164 268 L204 272 L188 248', '#b48c56', 3.5);
      o += P('M150 258 L150 340', null, 3) + P('M146 262 L146 340', null, 2, 'opacity=".4"');
      o += '<text stroke="none" x="208" y="316" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="22" fill="#5a3a1c">SEA</text>';
      o += neck(sk);
      o += P('M132 258 L118 304 M168 258 L118 304', null, 2.5, 'stroke="' + C.teal + '"') + '<rect x="104" y="302" width="28" height="22" rx="3" fill="' + C.bone + '" ' + S(3) + '/><path d="M110 310 H126 M110 316 H120" stroke="' + INK + '" stroke-width="2"/>';
      o += head(sk, { jaw: 2 });
      o += P('M102 128 Q96 62 150 56 Q206 62 198 128 Q194 92 176 84 Q150 76 124 84 Q106 92 102 128 Z', '#4a4440');
      o += F('M102 128 L102 104 L110 96 L108 130 Z M198 128 L198 104 L190 96 L192 130 Z', '#b0aaa0');
      o += eyes(m, sk, { brow: 5 });
      o += mouth(m, 190, '#6a2a1c') + sweat(m);
      return o;
    },
    noa: function (m) { // Noa, the chiller: a cathedral AM radio; the coyote-in-headphones decal; the dial is her face
      var glow = { neutral: C.sun, smile: C.sun, worried: C.neon, cold: '#7fd6d0', angry: C.neon, sweat: C.neon, smug: C.sun }[m] || C.sun, o = '';
      var needle = { neutral: 182, smile: 182, worried: 120, cold: 214, angry: 120, smug: 196, sweat: 120 }[m] || 182;
      o += P('M54 330 L54 150 Q54 40 150 34 Q246 40 246 150 L246 330 Z', '#6b3e26');
      o += F('M200 52 Q246 80 246 150 L246 330 L210 330 Z', '#4a2a1a', 0.9);
      o += P('M78 318 L78 160 Q78 70 150 64 Q222 70 222 160 L222 318 Z', '#d9b878', 3.5);
      for (var i = 0; i < 7; i++) o += P('M' + (96 + i * 18) + ' ' + (i === 0 || i === 6 ? 150 : 104) + ' L' + (96 + i * 18) + ' 236', null, 3, 'opacity=".55"');
      o += '<g transform="translate(150 150)">' + P('M-24 -4 L-32 -42 L-12 -20 L12 -20 L32 -42 L24 -4 L14 16 L5 34 L-5 34 L-14 16 Z', INK, 2) + F('M-24 -30 L-16 -20 L-22 -12 Z M24 -30 L16 -20 L22 -12 Z', '#6b3e26') +
        P('M-38 -4 Q-38 -46 0 -48 Q38 -46 38 -4', null, 5) + '<rect x="-46" y="-12" width="14" height="24" rx="5" fill="' + C.chili + '" ' + S(3) + '/><rect x="32" y="-12" width="14" height="24" rx="5" fill="' + C.chili + '" ' + S(3) + '/>' +
        '<path d="M-15 0 L-6 3 M15 0 L6 3" stroke="' + glow + '" stroke-width="3.5" stroke-linecap="round"/></g>';
      o += '<rect x="86" y="250" width="128" height="44" rx="8" fill="#1d1a16" ' + S(3.5) + '/>';
      o += '<rect x="92" y="256" width="116" height="32" rx="5" fill="' + glow + '" opacity=".9"/>';
      for (var t = 0; t < 9; t++) o += '<path d="M' + (100 + t * 12.5) + ' 258 v' + (t % 2 ? 6 : 10) + '" stroke="' + INK + '" stroke-width="2"/>';
      o += '<text stroke="none" x="150" y="284" text-anchor="middle" font-family="IBM Plex Mono,Consolas,monospace" font-weight="600" font-size="12" fill="' + INK + '">KMDX 1340</text>';
      o += '<path d="M' + needle + ' 254 L' + needle + ' 290" stroke="' + C.chiliT + '" stroke-width="3"/>';
      o += '<circle cx="96" cy="312" r="9" fill="#3a2418" ' + S(3) + '/><circle cx="204" cy="312" r="9" fill="#3a2418" ' + S(3) + '/>';
      if (m === 'smile' || m === 'smug') o += P('M262 120 Q276 150 262 180 M276 104 Q298 150 276 196', null, 4, 'stroke="' + C.sun + '"') + P('M38 120 Q24 150 38 180', null, 4, 'stroke="' + C.sun + '"');
      if (m === 'worried' || m === 'sweat' || m === 'angry') o += P('M256 90 L270 100 L258 110 L274 122 L260 132', null, 3.5) + P('M44 220 L30 230 L42 240 L26 252', null, 3.5);
      if (m === 'cold') o += F('M54 150 Q54 40 150 34 Q246 40 246 150 L246 330 L54 330 Z', C.night, 0.25);
      return o;
    },
    saul: function (m) { // Saul Goodman, the fine-print lawyer (original design, no likeness): mustard plaid suit with lapels a mile wide, ice-blue shirt, loud tie, pompadour, a grin that bills
      var sk = C.skin[0], suit = '#d9a520', hair = '#5a3a22', o = '';
      o += torso(suit, { wide: 8 });
      o += '<g opacity=".6">' + P('M36 304 L264 304 M30 326 L270 326', null, 3, 'stroke="' + C.chiliT + '"') + P('M78 284 L68 340 M112 266 L106 340 M190 266 L196 340 M226 284 L236 340', null, 2.5, 'stroke="' + C.chiliT + '"') + '</g>';
      o += P('M118 252 L150 304 L182 252 Z', '#bfe6f2', 3.5);
      o += neck(sk);
      o += P('M141 262 L159 262 L155 276 L163 330 L150 340 L137 330 L145 276 Z', C.chili, 3) + P('M144 292 q6 -6 12 0 M142 310 q8 -6 16 0', null, 2.5, 'stroke="' + C.sun + '"');
      o += P('M116 250 L90 278 L126 288 L108 302 L146 338 L140 296 Z', shade(suit, 0.14), 3.5) + P('M184 250 L210 278 L174 288 L192 302 L154 338 L160 296 Z', shade(suit, 0.14), 3.5);
      o += P('M204 302 l26 -6 l3 12 l-26 6 Z', C.bone, 2.5) + '<text stroke="none" x="217" y="309" text-anchor="middle" transform="rotate(-13 217 309)" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="7" fill="' + INK + '">SAUL</text>';
      o += head(sk, { jaw: 4 });
      o += P('M100 126 Q90 72 122 54 Q150 30 190 44 Q214 56 204 96 Q200 80 184 74 Q150 66 122 80 Q104 92 100 126 Z', hair);
      o += P('M112 64 Q140 22 200 40 Q176 44 160 58', hair, 3.5) + F('M132 50 Q156 36 184 42 Q158 48 140 60 Z', '#8a6040', 0.9);
      o += eyes(m, sk, { browColor: hair, brow: 6 });
      if (m === 'smile' || m === 'smug' || m === 'neutral') o += P('M126 182 Q150 208 174 182 Z', '#fff', 3.5) + P('M132 187 L168 187', null, 1.5, 'opacity=".5"') + (m === 'smug' ? '<circle cx="178" cy="176" r="3" fill="' + C.sun + '"/>' : '');
      else o += mouth(m, 192);
      o += sweat(m);
      return o;
    },
    silhouette: function () {
      return torso(C.dust) + neck(C.dust) + P('M104 118 Q104 68 150 60 Q196 68 196 118 L193 168 Q186 204 150 222 Q114 204 107 168 Z', C.dust) +
        '<text stroke="none" x="150" y="160" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-size="48" font-weight="700" fill="' + C.bone + '">?</text>';
    }
  };
  var names = { chemist: 'Walter', trucker: 'Jesse', agent: 'Lydia', bookkeeper: 'Skyler',
    ben: 'Ben', tuco: 'Tuco Salamanca', hank: 'Agent Hank Schrader', noa: 'Noa · KMDX 1340', saul: 'Saul Goodman' };
  var moodsBy = { chemist: ['neutral', 'smile', 'worried', 'cold'], trucker: ['neutral', 'smile', 'worried', 'sweat'], agent: ['neutral', 'smile', 'smug', 'sweat'],
    bookkeeper: ['neutral', 'worried', 'sweat', 'smile'], ben: ['neutral', 'smile', 'worried', 'cold'], tuco: ['neutral', 'smug', 'angry', 'smile'],
    hank: ['neutral', 'cold', 'smug', 'smile'], noa: ['neutral', 'smile', 'worried', 'cold'], saul: ['neutral', 'smile', 'smug', 'sweat'] };

  function has(who) { return Object.prototype.hasOwnProperty.call(B, who) && who !== 'silhouette'; }
  function bustInner(who, mood) {
    var m = MOODS.indexOf(mood) >= 0 ? mood : 'neutral';
    return '<g>' + (has(who) ? B[who](m) : B.silhouette()) + '</g>';
  }
  function bust(who, mood, opts) {
    opts = opts || {};
    var label = (names[who] || 'Unknown') + ', ' + (mood || 'neutral');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 340" class="rc-bust ' + (opts.cls || '') + '" role="img" aria-label="' + label.replace(/"/g, '') + '">' + bustInner(who, mood) + '</svg>';
  }

  /* ---------- scene kit ---------- */
  function saguaro(x, y, s, col) {
    s = s || 1; col = col || C.cactus;
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      P('M-9 0 V-80 Q-9 -92 0 -92 Q9 -92 9 -80 V0 Z M9 -40 H22 Q30 -40 30 -50 V-66 Q30 -72 24 -72 Q18 -72 18 -66 V-52 H9 M-9 -30 H-22 Q-30 -30 -30 -40 V-56 Q-30 -62 -24 -62 Q-18 -62 -18 -56 V-42 H-9', col, 3.5) + '</g>';
  }
  function mesa(x, y, w, h, col) {
    return P('M' + x + ' ' + y + ' L' + (x + w * 0.16) + ' ' + (y - h) + ' L' + (x + w * 0.84) + ' ' + (y - h) + ' L' + (x + w) + ' ' + y + ' Z', col || C.mesa, 3.5) +
      F('M' + (x + w * 0.62) + ' ' + (y - h) + ' L' + (x + w * 0.84) + ' ' + (y - h) + ' L' + (x + w) + ' ' + y + ' L' + (x + w * 0.7) + ' ' + y + ' Z', C.mesaD, 0.8) +
      P('M' + (x + w * 0.1) + ' ' + (y - h * 0.4) + ' L' + (x + w * 0.9) + ' ' + (y - h * 0.4), null, 2, 'opacity=".35"');
  }
  function vignette(col, op) {
    var id = uid('v');
    return '<defs><radialGradient id="' + id + '" cx="50%" cy="50%" r="75%"><stop offset="55%" stop-color="' + col + '" stop-opacity="0"/><stop offset="100%" stop-color="' + col + '" stop-opacity="' + op + '"/></radialGradient></defs><rect width="1000" height="420" fill="url(#' + id + ')"/>';
  }
  function iceTruck(x, y, s, night) {
    var tip = RC.content && RC.content.memes && RC.content.memes.tooltips ? RC.content.memes.tooltips.freezer : 'The Freezer';
    var o = '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')" style="pointer-events:all"><title>' + tip + '</title>';
    o += P('M0 30 L230 30 L230 150 L0 150 Z', '#efe6d0');
    o += F('M190 30 L230 30 L230 150 L190 150 Z', '#d2c6a8', 0.9);
    o += P('M230 70 L292 70 Q310 72 314 100 L318 150 L230 150 Z', '#efe6d0');
    o += P('M246 80 L290 80 Q302 82 304 110 L246 110 Z', night ? '#2a3a52' : '#9fc9cf', 3);
    o += P('M0 116 L318 116', null, 0, 'stroke="' + C.teal + '" stroke-width="10"');
    o += P('M24 50 L150 50 L150 100 L24 100 Z', night ? C.sun : '#2b2620', 3.5);
    o += P('M14 50 L160 50 L150 30 L24 30 Z', C.chili, 3);
    for (var i = 0; i < 6; i++) o += F('M' + (30 + i * 22) + ' 30 L' + (40 + i * 22) + ' 30 L' + (36 + i * 22) + ' 50 L' + (26 + i * 22) + ' 50 Z', C.bone);
    o += P('M14 50 L24 58 L36 50 L48 58 L60 50 L72 58 L84 50 L96 58 L108 50 L120 58 L132 50 L144 58 L160 50', 'none', 3);
    o += P('M166 46 L224 46 L224 106 L166 106 Z', '#2b2620', 3);
    o += '<text stroke="none" x="195" y="64" text-anchor="middle" font-family="Caveat,Comic Sans MS,cursive" font-size="10" fill="' + C.bone + '">ASK</text><text stroke="none" x="195" y="79" text-anchor="middle" font-family="Caveat,Comic Sans MS,cursive" font-size="10" fill="' + C.bone + '">ABOUT</text><text stroke="none" x="195" y="97" text-anchor="middle" font-family="Caveat,Comic Sans MS,cursive" font-weight="700" font-size="10" fill="' + C.crystal + '">THE BLUE</text>';
    o += P('M96 30 L110 -4 L124 30 Z', C.sand, 3) + P('M100 -2 Q110 -26 120 -2 Z', '#f0a8b8', 3) + '<circle cx="110" cy="-22" r="5" fill="' + C.chili + '" ' + S(2.5) + '/>';
    o += '<text stroke="none" x="162" y="142" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="17" fill="' + C.tealD + '">FROSTY JOE\'S</text>';
    [[60, 150], [262, 150]].forEach(function (w) { o += '<circle cx="' + w[0] + '" cy="' + w[1] + '" r="22" fill="' + INK + '"/><circle cx="' + w[0] + '" cy="' + w[1] + '" r="9" fill="' + C.moon + '"/>'; });
    if (night) o += F('M314 110 L520 90 L520 170 L318 140 Z', C.sun, 0.25);
    return o + '</g>';
  }
  function bulb(x, y, len) {
    return P('M' + x + ' 0 L' + x + ' ' + (y - 14), null, 2.5) + '<circle cx="' + x + '" cy="' + y + '" r="14" fill="' + C.sun + '" ' + S(3) + '/>' + '<circle cx="' + x + '" cy="' + y + '" r="' + (len || 120) + '" fill="' + C.sun + '" opacity=".12"/>';
  }
  function crystalJar(x, y, night) {
    return P('M' + x + ' ' + y + ' l0 -70 q0 -8 8 -8 l44 0 q8 0 8 8 l0 70 z', '#cfe9ef', 3.5, 'fill-opacity=".75"') +
      P('M' + (x + 10) + ' ' + (y - 86) + ' L' + (x + 50) + ' ' + (y - 86), null, 4) + P('M' + (x + 30) + ' ' + (y - 86) + ' L' + (x + 30) + ' ' + (y - 60), null, 2) +
      P('M' + (x + 22) + ' ' + (y - 60) + ' l8 -6 l8 6 l3 18 l-4 18 l-7 6 l-7 -6 l-4 -18 z', C.crystal, 2.5) +
      F('M' + (x + 24) + ' ' + (y - 56) + ' l4 -3 l-1 14 z', C.ice) +
      F('M' + (x + 2) + ' ' + (y - 30) + ' l56 0 l0 28 l-56 0 z', '#9fd6e6', 0.45);
  }

  var SC = {
    desert: function (o) { // golden-hour vista: mesas, power line, Highway 41 shimmering
      var g = uid('sky'), s = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9a24a"/><stop offset=".55" stop-color="#f2c46a"/><stop offset="1" stop-color="#f6dc96"/></linearGradient></defs>';
      s += '<rect width="1000" height="420" fill="url(#' + g + ')"/>';
      s += '<circle cx="700" cy="196" r="70" fill="#fbe7a8"/><circle cx="700" cy="196" r="54" fill="' + C.sun + '"/>';
      s += F('M560 190 L840 190 M600 170 L800 170', 'none') + '<path d="M590 176 H810 M620 158 H780" stroke="#e9a24a" stroke-width="6" opacity=".6"/>';
      s += mesa(40, 250, 260, 90, '#c86a3a') + mesa(380, 250, 150, 54, '#c86a3a') + mesa(760, 250, 280, 110, C.mesa);
      s += P('M0 250 Q240 236 500 248 T1000 244 L1000 420 L0 420 Z', C.sand);
      s += F('M0 300 Q220 286 460 304 T1000 296 L1000 420 L0 420 Z', '#d9ab5c');
      s += P('M430 420 L492 250 L512 250 L640 420 Z', '#4a4540', 3.5);
      s += '<path d="M502 254 L508 290 M510 306 L520 352 M526 372 L538 420" stroke="' + C.sun + '" stroke-width="5"/>';
      [[130, 246, 1], [260, 262, 1.4], [400, 300, 2.2], [880, 252, 1.1], [760, 290, 1.8]].forEach(function (p, i) {
        var x = p[0], y = p[1], k = p[2];
        s += P('M' + x + ' ' + y + ' L' + x + ' ' + (y - 70 * k) + ' M' + (x - 14 * k) + ' ' + (y - 62 * k) + ' L' + (x + 14 * k) + ' ' + (y - 62 * k), null, 2 + k);
        if (i < 2) s += P('M' + x + ' ' + (y - 62 * k) + ' Q' + (x + 70) + ' ' + (y - 50 * k) + ' ' + [260, 400][i] + ' ' + ([262, 300][i] - 62 * [1.4, 2.2][i]), null, 1.5);
      });
      s += saguaro(860, 400, 1.3) + saguaro(120, 380, 0.9) + saguaro(940, 300, 0.6);
      s += P('M200 360 q20 -12 40 0 q20 -12 40 0 M640 380 q16 -10 32 0', null, 3, 'stroke="' + C.cactus + '"');
      if (!o.noShimmer) s += '<path d="M470 246 q10 -4 20 0 t20 0 t20 0" stroke="#fbe7a8" stroke-width="3" fill="none" opacity=".7"/>';
      return s + vignette(C.sun, 0.18);
    },
    freezer_ext: function (o) { // the Freezer parked in the desert wash at dusk
      var g = uid('sky'), s = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c5a66"/><stop offset=".6" stop-color="#d98a4a"/><stop offset="1" stop-color="#f2c46a"/></linearGradient></defs>';
      s += '<rect width="1000" height="420" fill="url(#' + g + ')"/>';
      s += mesa(-40, 270, 340, 120, '#8c4a30') + mesa(620, 270, 420, 80, '#8c4a30');
      s += P('M0 270 Q300 250 520 262 T1000 258 L1000 420 L0 420 Z', '#d2a35a');
      s += P('M0 330 Q260 318 520 336 T1000 326 L1000 420 L0 420 Z', '#bfa58a', 3.5);
      s += '<path d="M60 360 q30 -8 60 0 M300 372 q40 -8 80 0 M760 356 q30 -8 60 0" stroke="#8a7a64" stroke-width="3" fill="none"/>';
      s += saguaro(90, 300, 1.1, '#2f4a22') + saguaro(930, 310, 1.4, '#2f4a22');
      s += P('M780 330 L780 250 M770 262 L790 262', null, 4) + P('M760 250 L800 250 L796 230 L764 230 Z', C.chili, 3);
      s += iceTruck(290, 158, 1.15, !!o.night);
      return s + vignette(C.sun, 0.14);
    },
    freezer_int: function (o) { // inside the Freezer: copper pan, two crystallisation jars, ration sacks
      var s = '<rect width="1000" height="420" fill="' + C.teal + '"/>';
      s += F('M0 0 H1000 V40 H0 Z', C.tealD);
      for (var i = 0; i < 9; i++) s += '<path d="M' + (i * 120 + 40) + ' 40 V300" stroke="' + C.tealD + '" stroke-width="3" opacity=".5"/>';
      s += P('M380 60 L640 60 L640 190 L380 190 Z', '#f2c46a', 6);
      s += mesa(400, 190, 140, 40, '#c86a3a') + '<circle cx="590" cy="120" r="24" fill="' + C.sun + '"/>' + P('M380 120 L640 120', null, 0) + P('M372 196 L648 196', null, 10, 'stroke="#c9ccd0"');
      s += P('M0 280 L1000 280 L1000 420 L0 420 Z', '#2a3436');
      s += P('M40 270 L620 270 L620 300 L40 300 Z', '#c9ccd0', 4);
      s += P('M80 300 L80 420 M580 300 L580 420', null, 6);
      s += P('M110 270 L230 270 L230 250 L110 250 Z', '#3a3f46', 3) + '<path d="M130 250 q10 -16 20 0 q10 -16 20 0 q10 -16 20 0" stroke="' + C.neon + '" stroke-width="5" fill="none"/>';
      s += P('M112 250 L118 196 L222 196 L228 250 Z', '#c8743a', 4) + F('M190 196 L222 196 L228 250 L196 250 Z', '#8c4a22', 0.7) + P('M228 210 L300 196', null, 8);
      s += '<circle cx="150" cy="190" r="7" fill="#f6dc96" ' + S(2.5) + '/><circle cx="178" cy="186" r="5" fill="#f6dc96" ' + S(2.5) + '/>';
      s += crystalJar(300, 270) + crystalJar(380, 270);
      s += '<rect x="470" y="140" width="10" height="100" rx="5" fill="#fff" ' + S(3) + '/><circle cx="475" cy="244" r="10" fill="' + C.chili + '" ' + S(3) + '/>';
      [140, 170, 200].forEach(function (y) { s += '<path d="M480 ' + y + ' h10" stroke="' + INK + '" stroke-width="2"/>'; });
      s += P('M680 140 L960 140 L960 380 L680 380 Z', '#dfe3e6', 4) + P('M680 200 L960 200', null, 4) + P('M700 166 L760 166', null, 6);
      s += '<text stroke="none" x="820" y="300" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="30" fill="' + C.teal + '" opacity=".6">KEEP FROZEN</text>';
      s += P('M520 270 Q512 230 540 222 L590 222 Q614 230 606 270 Z', C.bone, 3.5) + '<text stroke="none" x="563" y="256" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-weight="600" font-size="14" fill="' + INK + '">SUG</text>';
      s += bulb(560, 70, 160);
      return s + vignette('#000', 0.35);
    },
    hq: function (o) { // the back room: one bulb, a pinned county map, a ledger, blinds striped with neon
      var s = '<rect width="1000" height="420" fill="#3a2a20"/>';
      for (var i = 0; i < 20; i++) s += '<path d="M' + (i * 50) + ' 0 V300" stroke="#2a1e16" stroke-width="3"/>';
      s += P('M640 40 L940 40 L940 240 L640 240 Z', C.night, 5);
      for (var k = 0; k < 9; k++) s += '<rect x="640" y="' + (48 + k * 22) + '" width="300" height="10" fill="#7a6a52"/>';
      s += F('M640 40 L940 40 L940 240 L640 240 Z', C.neon, 0.14) + '<text stroke="none" x="790" y="118" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="34" fill="' + C.neon + '" opacity=".7">MOTEL</text>';
      s += P('M120 60 L440 50 L452 240 L128 250 Z', C.manila, 4);
      [[180, 110], [300, 90], [380, 160], [220, 200], [330, 210]].forEach(function (p) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" fill="' + C.chili + '" ' + S(2.5) + '/>'; });
      s += P('M180 110 L300 90 L380 160 L330 210 L220 200 Z M300 90 L220 200', null, 2.5, 'stroke="' + C.chiliT + '"');
      s += P('M200 70 Q240 60 270 74 M360 220 Q400 230 430 214', null, 2, 'opacity=".5"');
      s += P('M0 300 L1000 300 L1000 420 L0 420 Z', '#241a14');
      s += P('M260 290 L780 290 L800 330 L240 330 Z', '#6b4a2c', 4) + P('M270 330 L270 420 M770 330 L770 420', null, 8);
      s += P('M360 268 L470 262 L476 292 L364 298 Z', '#e6efe0', 3) + P('M420 264 L422 296', null, 2.5) + P('M372 276 H412 M374 284 H408 M430 272 H466 M432 280 H460', null, 1.5, 'stroke="' + C.cactus + '"');
      s += P('M560 270 L600 270 L604 292 L556 292 Z', '#c8743a', 3) + '<circle cx="660" cy="282" r="12" fill="#c9ccd0" ' + S(3) + '/>' + P('M654 282 l12 0', null, 2);
      s += bulb(500, 90, 190);
      return s + vignette('#000', 0.4);
    },
    sea_office: function (o) { // SEA field office above a dentist: drop ceiling, cork board network, blinds
      var s = '<rect width="1000" height="420" fill="#cdbf9e"/>';
      s += F('M0 0 H1000 V36 H0 Z', '#e8e2d2');
      for (var i = 0; i < 10; i++) s += '<path d="M' + (i * 100) + ' 0 V36" stroke="#a89c80" stroke-width="2"/>';
      s += '<rect x="300" y="8" width="240" height="18" fill="#f6f6ee" ' + S(3) + '/>';
      s += P('M60 70 L420 70 L420 260 L60 260 Z', '#b8875a', 5);
      var pts = [[110, 120], [200, 100], [300, 140], [380, 110], [160, 210], [270, 220], [360, 200]];
      s += P('M110 120 L200 100 L300 140 L380 110 M200 100 L160 210 L270 220 L360 200 L300 140 M270 220 L300 140', null, 2.5, 'stroke="' + C.chiliT + '"');
      pts.forEach(function (p, j) { s += '<rect x="' + (p[0] - 16) + '" y="' + (p[1] - 12) + '" width="32" height="24" fill="' + (j === 2 ? C.sun : C.bone) + '" ' + S(2.5) + '/>'; });
      s += '<circle cx="300" cy="140" r="30" fill="none" stroke="' + C.chili + '" stroke-width="4"/>';
      s += P('M520 60 L720 60 L720 120 L520 120 Z', C.bone, 4) + P('M600 74 L640 74 L650 84 L650 108 L610 108 L600 98 Z', '#fff', 3) + '<circle cx="625" cy="88" r="5" fill="' + INK + '"/>' + P('M625 92 L621 102 L629 102 Z', INK, 0);
      s += '<text stroke="none" x="690" y="98" text-anchor="middle" font-family="Special Elite,Courier New,monospace" font-weight="700" font-size="22" fill="#5a3a1c">SEA</text>';
      s += P('M760 60 L960 60 L960 260 L760 260 Z', '#f2c46a', 5);
      for (var k = 0; k < 9; k++) s += '<rect x="760" y="' + (66 + k * 22) + '" width="200" height="11" fill="#e6dcc4" ' + S(1.5) + '/>';
      s += P('M0 300 L1000 300 L1000 420 L0 420 Z', '#7a6f5c');
      s += P('M180 290 L760 290 L780 320 L160 320 Z', '#8a7a64', 4) + P('M200 320 L200 420 M740 320 L740 420', null, 8);
      s += P('M300 270 L360 268 L364 292 L300 294 Z', '#f6e27a', 3) + P('M308 276 L352 274 M308 284 L346 282', null, 1.5, 'stroke="' + C.teal + '"');
      s += '<rect x="420" y="276" width="34" height="14" rx="4" fill="#c9ccd0" ' + S(2.5) + '/><text stroke="none" x="437" y="287" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-size="8" fill="' + INK + '">MINT</text>';
      s += P('M560 280 L620 280 L616 300 L564 300 Z', '#5a3a1c', 3) + P('M620 284 Q634 290 620 296', null, 3);
      s += '<text stroke="none" x="500" y="410" text-anchor="middle" font-family="Special Elite,Courier New,monospace" font-size="14" fill="#2a2420" opacity=".55">2ND FLOOR · ABOVE DR. PAZ, FAMILY DENTISTRY</text>';
      return s + vignette('#5a4a30', 0.3);
    },
    confectionery: function (o) { // Ben's Confectionery, padlocked, Santa Rosalía
      var s = '<rect width="1000" height="420" fill="#f2c46a"/>';
      s += P('M120 40 L880 40 L880 330 L120 330 Z', '#d9a87a', 5) + F('M700 40 L880 40 L880 330 L760 330 Z', '#b88a60', 0.8);
      s += P('M180 70 L820 70 L820 130 L180 130 Z', C.tealD, 4);
      s += '<text stroke="none" x="500" y="114" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="40" fill="' + C.bone + '">BEN\'S CONFECTIONERY</text>';
      s += '<text stroke="none" x="500" y="156" text-anchor="middle" font-family="Barlow,IBM Plex Sans,sans-serif" font-weight="600" font-size="18" fill="' + INK + '">EST. 1958 · SANTA ROSALÍA</text>';
      s += P('M200 180 L420 180 L420 300 L200 300 Z', '#2a3436', 4) + P('M580 180 L800 180 L800 300 L580 300 Z', '#2a3436', 4);
      s += P('M200 180 L240 180 L220 300 L200 300 Z', '#4a5658', 0) + P('M580 180 L620 180 L600 300 L580 300 Z', '#4a5658', 0);
      s += P('M450 170 L550 170 L550 330 L450 330 Z', '#6b3e26', 4);
      s += P('M460 230 L540 260 M460 260 L540 230', null, 6, 'stroke="#7a7a7a"') + '<rect x="488" y="240" width="24" height="22" rx="3" fill="#9a9a9a" ' + S(3) + '/>' + P('M492 240 Q500 226 508 240', null, 3);
      s += P('M592 196 L660 192 L664 262 L594 266 Z', '#fffaf0', 3, 'transform="rotate(-4 628 228)"') + '<text stroke="none" x="628" y="218" text-anchor="middle" transform="rotate(-4 628 228)" font-family="Special Elite,Courier New,monospace" font-size="13" fill="' + C.chiliT + '">NOTICE</text><text stroke="none" x="628" y="236" text-anchor="middle" transform="rotate(-4 628 228)" font-family="Special Elite,Courier New,monospace" font-size="9" fill="' + INK + '">SEIZED UNDER</text><text stroke="none" x="628" y="248" text-anchor="middle" transform="rotate(-4 628 228)" font-family="Special Elite,Courier New,monospace" font-size="9" fill="' + INK + '">S.C.A. §4(b)</text>';
      s += P('M0 330 L1000 330 L1000 420 L0 420 Z', '#c9a26a') + P('M60 330 L940 330', null, 4);
      s += P('M300 410 L330 340 M296 410 L340 400', null, 4, 'stroke="#8a5a2c"') + P('M318 400 L360 410 L352 420 L310 418 Z', '#c9a26a', 3);
      return s + vignette(C.sun, 0.2);
    },
    saul_office: function (o) { // strip mall on Highway 41 at noon: SAUL, ATTORNEY AT LAW, between a laundromat and a nail salon;
      // a wacky inflatable tube man (sways when effects are on) and Lady Lolli, an inflatable mascot with a crown and a lollipop torch
      var g = uid('sky'), M = RC.content && RC.content.memes, tt = (M && M.tooltips) || {};
      var s = '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fc9cf"/><stop offset="1" stop-color="#f6dc96"/></linearGradient></defs>';
      s += '<rect width="1000" height="420" fill="url(#' + g + ')"/>' + '<circle cx="880" cy="60" r="34" fill="#fbe7a8"/>';
      s += P('M0 300 L1000 300 L1000 420 L0 420 Z', '#4a4540', 3.5);
      [80, 260, 440, 620, 800].forEach(function (x) { s += '<path d="M' + x + ' 330 L' + (x - 30) + ' 420" stroke="' + C.bone + '" stroke-width="5" opacity=".7"/>'; });
      s += P('M20 120 L980 120 L980 300 L20 300 Z', '#e8d6b0');
      s += P('M10 104 L990 104 L990 128 L10 128 Z', C.mesa, 3.5);
      s += P('M330 124 L330 300 M670 124 L670 300', null, 3.5);
      // left: SPIN CYCLE laundromat (Saul owns a share, design/01_story.md)
      s += P('M50 140 L300 140 L300 172 L50 172 Z', C.teal, 3) + '<text stroke="none" x="175" y="164" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="22" fill="' + C.bone + '">SPIN CYCLE</text>';
      s += P('M60 190 L290 190 L290 290 L60 290 Z', '#9fc9cf', 3);
      [110, 175, 240].forEach(function (x) { s += '<circle cx="' + x + '" cy="250" r="22" fill="' + C.bone + '" ' + S(3) + '/><circle cx="' + x + '" cy="250" r="12" fill="#cfe9ef" ' + S(2.5) + '/>'; });
      // centre: Saul's office
      s += P('M350 134 L650 134 L650 186 L350 186 Z', C.sun, 3.5);
      s += '<text stroke="none" x="500" y="168" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="34" fill="' + C.chiliT + '" stroke="' + INK + '" stroke-width="1.5" paint-order="stroke">SAUL · ATTORNEY AT LAW</text>';
      s += '<text stroke="none" x="500" y="182" text-anchor="middle" font-family="Barlow Condensed,Barlow,sans-serif" font-weight="600" font-size="11" fill="' + INK + '">CONSTRAINT RELIEF · WE READ THE FINE PRINT SO YOU DON\'T HAVE TO</text>';
      s += P('M360 196 L560 196 L560 290 L360 290 Z', '#9fc9cf', 3);
      for (var b = 0; b < 7; b++) s += '<path d="M362 ' + (204 + b * 12) + ' H558" stroke="' + C.bone + '" stroke-width="5" opacity=".8"/>';
      s += '<text stroke="none" x="460" y="250" text-anchor="middle" font-family="Caveat,Comic Sans MS,cursive" font-weight="700" font-size="22" fill="' + C.chili + '" transform="rotate(-6 460 250)">OPEN 24/7!</text>';
      s += P('M580 200 L640 200 L640 300 L580 300 Z', C.chiliT, 3) + '<circle cx="630" cy="252" r="4" fill="' + C.sun + '"/>';
      // right: nail salon (mostly behind the bust)
      s += P('M690 140 L960 140 L960 172 L690 172 Z', '#f0a8b8', 3) + '<text stroke="none" x="825" y="164" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="22" fill="' + INK + '">NAILS 4 LESS</text>';
      // Lady Lolli (inflatable, original): verdigris robe, spiked crown, lollipop raised like a torch, a book that says LAW
      s += '<g><title>' + (tt.lady || 'Lady Lolli') + '</title>';
      s += P('M108 304 L176 304 L170 292 L114 292 Z', '#3a3a3a', 3);
      s += P('M118 292 Q104 210 122 160 Q142 140 162 160 Q180 210 166 292 Z', '#6fbfa8', 4);
      s += P('M126 200 Q142 220 130 270 M152 200 Q144 240 156 286', null, 2.5, 'opacity=".55"');
      s += P('M162 168 Q186 140 186 96', '#6fbfa8', 4) + '<circle cx="186" cy="94" r="8" fill="#6fbfa8" ' + S(3) + '/>';
      s += P('M186 88 L186 52', null, 3) + '<circle cx="186" cy="40" r="17" fill="' + C.bone + '" ' + S(3.5) + '/>' + P('M186 40 m0 -11 a11 11 0 1 1 -1 0 m1 5 a6 6 0 1 0 1 0', null, 3, 'stroke="' + C.chili + '"');
      s += '<circle cx="142" cy="140" r="20" fill="#6fbfa8" ' + S(4) + '/>';
      s += P('M124 128 L118 106 L130 122 L134 100 L142 120 L150 100 L154 122 L166 106 L160 128 Z', '#6fbfa8', 3);
      s += '<circle cx="135" cy="138" r="2.5" fill="' + INK + '"/><circle cx="149" cy="138" r="2.5" fill="' + INK + '"/>' + P('M134 148 Q142 154 150 148', null, 2.5);
      s += P('M108 214 L132 206 L136 236 L112 244 Z', C.bone, 3) + '<text stroke="none" x="122" y="230" text-anchor="middle" transform="rotate(-16 122 230)" font-family="Oswald,Impact,sans-serif" font-weight="700" font-size="9" fill="' + INK + '">LAW</text>';
      s += P('M114 300 L92 304 M170 300 L192 304', null, 2, 'opacity=".6"') + '</g>';
      // wacky waving inflatable tube man
      s += '<g><title>' + (tt.tubeMan || 'Tube man') + '</title>' + P('M282 304 L318 304 L314 290 L286 290 Z', '#3a3a3a', 3);
      s += '<g class="rc-tube">' + P('M290 290 Q284 240 296 200 Q306 160 296 120 Q292 100 300 92 Q310 100 306 120 Q316 160 306 200 Q312 240 310 290 Z', C.chili, 3.5) +
        P('M298 168 Q270 150 262 118 M302 172 Q332 168 344 140', null, 9, 'stroke="' + C.chili + '"') + P('M298 168 Q270 150 262 118 M302 172 Q332 168 344 140', null, 0, 'stroke="' + INK + '" stroke-width="2" opacity=".5"') +
        '<circle cx="297" cy="112" r="2.5" fill="' + INK + '"/><circle cx="305" cy="112" r="2.5" fill="' + INK + '"/>' + P('M294 120 Q301 128 308 120', null, 2.5) +
        P('M292 92 L296 80 L300 90 L304 78 L308 92', C.sun, 2.5) + '</g></g>';
      s += saguaro(990, 330, 0.8);
      return s + vignette(C.sun, 0.12);
    },
    saul_ad: function (o) { // the late-night TV ad: the office, a starburst banner, a lower third and a VCR display (static; ui/vfx.js adds the glitch)
      var s = SC.saul_office(o), star = '';
      for (var i = 0; i < 24; i++) { var a = -Math.PI / 2 + i * Math.PI / 12, rr = i % 2 ? 46 : 70; star += (i ? 'L' : 'M') + (505 + rr * 1.6 * Math.cos(a)).toFixed(1) + ' ' + (78 + rr * 0.85 * Math.sin(a)).toFixed(1) + ' '; }
      s += P(star + 'Z', C.sun, 4) + '<text stroke="none" x="505" y="72" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="24" fill="' + C.chiliT + '" transform="rotate(-6 505 78)">BETTER CALL</text>' +
        '<text stroke="none" x="505" y="104" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="36" fill="' + INK + '" transform="rotate(-6 505 78)">SAUL!</text>';
      s += P('M20 326 L640 326 L640 370 L20 370 Z', C.chili, 3.5) + P('M20 370 L640 370 L640 388 L20 388 Z', INK, 0);
      s += '<text stroke="none" x="330" y="356" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="27" fill="' + C.bone + '">1-555-CALL-SAUL</text>' +
        '<text stroke="none" x="330" y="384" text-anchor="middle" font-family="IBM Plex Mono,Consolas,monospace" font-weight="600" font-size="13" fill="' + C.sun + '">CONSTRAINT RELIEF · ONE LOW FEE · PAID ACTOR (ALSO SAUL)</text>';
      s += '<text stroke="none" x="222" y="76" text-anchor="start" font-family="IBM Plex Mono,Consolas,monospace" font-weight="600" font-size="18" fill="#fff" stroke="' + INK + '" stroke-width="1" paint-order="stroke">PLAY ▶</text>' +
        '<text stroke="none" x="222" y="96" text-anchor="start" font-family="IBM Plex Mono,Consolas,monospace" font-size="14" fill="#fff" stroke="' + INK + '" stroke-width="1" paint-order="stroke">MAY 12 2009</text>';
      return s;
    },
    radio: function (o) { // black, the dial glow: Noa's cold opens
      var s = '<rect width="1000" height="420" fill="' + C.night + '"/>';
      for (var i = 0; i < 40; i++) s += '<circle cx="' + ((i * 397) % 1000) + '" cy="' + ((i * 151) % 200) + '" r="' + (1 + i % 2) + '" fill="' + C.bone + '" opacity=".6"/>';
      s += mesa(540, 336, 560, 110, '#2a3550');
      s += P('M0 330 Q200 300 420 320 T1000 310 L1000 420 L0 420 Z', C.night2, 3.5);
      s += '<circle cx="840" cy="80" r="30" fill="' + C.moon + '"/>';
      return s;
    }
  };
  var sceneAlias = { saul: 'saul_office', lawyer: 'saul_office', ad: 'saul_ad', freezer: 'freezer_int', kitchen: 'freezer_int', truck: 'freezer_ext', office: 'sea_office', sea: 'sea_office', backroom: 'hq', vista: 'desert', shop: 'confectionery', bens: 'confectionery' };

  function scene(name, opts) {
    opts = opts || {};
    var key = SC[name] ? name : (sceneAlias[name] || 'desert');
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 420" preserveAspectRatio="' + (opts.fit || 'xMidYMax slice') + '" class="rc-scene" role="img" aria-label="' + (opts.label || key.replace('_', ' ')).replace(/"/g, '') + '">';
    s += '<g>' + SC[key](opts) + '</g>';
    if (opts.night) s += '<rect width="1000" height="420" fill="' + C.night + '" opacity=".55" style="mix-blend-mode:multiply"/>';
    if (opts.who) {
      var x = opts.side === 'right' ? 650 : 30;
      s += '<g transform="translate(' + x + ' 40) scale(1.12)">' + bustInner(opts.who, opts.mood) + '</g>';
    }
    return s + '</svg>';
  }

  /* ---------- gags (content/memes.js decides when): a pizza on the Freezer's roof, Tuco waiting in a lawn chair ---------- */
  function pizzaSprite() {
    return '<ellipse cx="0" cy="0" rx="24" ry="11" fill="#d99a4a" ' + S(3) + '/><ellipse cx="0" cy="-1" rx="19" ry="8" fill="#f6d36b" stroke="none"/>' +
      '<circle cx="-8" cy="-2" r="3" fill="' + C.chili + '"/><circle cx="6" cy="-4" r="3" fill="' + C.chili + '"/><circle cx="2" cy="3" r="3" fill="' + C.chili + '"/><circle cx="12" cy="1" r="2.5" fill="' + C.chili + '"/><circle cx="-14" cy="2" r="2.5" fill="' + C.chili + '"/>';
  }
  function gag(name, o) {
    o = o || {};
    if (name === 'pizza') { // 600x210: the Freezer in the wash; animated → the pizza flies in on an arc, spins, lands, splats
      var land = [300, 62], anim = !!o.animate, M = RC.content && RC.content.memes, alt = (M && M.pizza && M.pizza.alt) || 'A pizza on the Freezer roof';
      var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 210" class="rc-gag rc-pizza" role="img" aria-label="' + alt.replace(/"/g, '') + '">';
      s += '<rect width="600" height="210" fill="#f2c46a"/>' + mesa(-30, 150, 220, 60, '#c86a3a') + mesa(420, 150, 240, 46, '#c86a3a');
      s += P('M0 150 Q300 136 600 148 L600 210 L0 210 Z', '#d2a35a', 3);
      s += iceTruck(150, 44, 0.85, false);
      var splat = '<g class="splat"' + (anim ? ' opacity="0"' : '') + '>' + P('M' + (land[0] - 30) + ' ' + (land[1] + 4) + ' q4 14 8 2 q4 18 10 1 q6 12 10 -1 q5 16 9 0', '#f6d36b', 2.5) +
        '<text stroke="none" x="' + (land[0] + 40) + '" y="' + (land[1] - 18) + '" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="24" fill="' + C.chiliT + '" stroke="' + INK + '" stroke-width="1.2" paint-order="stroke" transform="rotate(-10 ' + (land[0] + 40) + ' ' + (land[1] - 18) + ')">PLAP.</text>' +
        (anim ? '<animate attributeName="opacity" from="0" to="1" begin="1.55s" dur=".08s" fill="freeze"/>' : '') + '</g>';
      if (anim) {
        s += '<g><g transform="scale(1.3)">' + pizzaSprite() + '<animateTransform attributeName="transform" type="rotate" additive="sum" from="0" to="1080" begin=".4s" dur="1.15s" fill="freeze"/></g>' +
          '<animateMotion path="M-60 40 Q120 -70 ' + land[0] + ' ' + land[1] + '" begin=".4s" dur="1.15s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".3 0 .7 1"/>' +
          '<set attributeName="opacity" to="1" begin=".4s"/></g>';
        s = s.replace('<g><g transform="scale(1.3)">', '<g opacity="0"><g transform="scale(1.3)">');
      } else s += '<g transform="translate(' + land[0] + ' ' + land[1] + ') scale(1.3)">' + pizzaSprite() + '</g>';
      return s + splat + '</svg>';
    }
    if (name === 'lawnchair') { // 1000x420: dusk, Tuco's Tires sign, Tuco in a webbed lawn chair beside a cooler marked MORE, a tumbleweed
      var t = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax slice" class="rc-gag rc-lawnchair" role="img" aria-label="Tuco waits in a lawn chair beside a cooler marked MORE while the week resolves">';
      t += SC.desert({ noShimmer: true });
      t += P('M800 250 L800 110 M780 250 L820 250', null, 6) + P('M720 60 L880 60 L880 120 L720 120 Z', C.chili, 4) +
        '<text stroke="none" x="800" y="88" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="24" fill="' + C.bone + '">TUCO&#39;S TIRES</text>' +
        '<text stroke="none" x="800" y="111" text-anchor="middle" font-family="IBM Plex Mono,Consolas,monospace" font-weight="600" font-size="15" fill="' + C.sun + '">MORE IS MORE</text>';
      t += P('M306 362 L554 414 M554 362 L306 414', null, 6, 'stroke="#9aa0a6"');   // folding X legs
      for (var w = 0; w < 5; w++) t += F('M' + (330 + w * 40) + ' 214 h40 v130 h-40 Z', w % 2 ? C.sun : C.teal);   // webbed back, shoulder height
      t += P('M330 214 L530 214 L530 344 L330 344 Z', 'none', 7, 'stroke="#c9ccd0"');
      t += '<g transform="translate(278 -2) scale(1.02)">' + bustInner('tuco', 'smug') + '</g>';
      t += P('M372 360 L366 398 L408 398 L414 360 Z M446 360 L452 398 L494 398 L488 360 Z', C.tealD, 3.5) +   // jeans, then boots
        P('M360 396 L412 396 L414 412 L346 412 Q346 400 360 396 Z M448 396 L500 396 Q514 400 514 412 L446 412 Z', C.mesaD, 3);
      t += P('M300 334 L560 334 L560 364 L300 364 Z', C.sun, 4) + F('M300 344 H560 V354 H300 Z', C.teal) + P('M300 334 L560 334 L560 364 L300 364 Z', 'none', 4);   // seat webbing
      t += P('M284 296 L336 296 M524 296 L576 296', null, 12, 'stroke="#c9ccd0"') + P('M292 300 L304 362 M568 300 L556 362', null, 6, 'stroke="#c9ccd0"');   // armrests
      t += P('M600 330 L700 330 L700 392 L600 392 Z', '#f3e9d2', 4) + P('M596 316 L704 316 L704 334 L596 334 Z', C.chili, 4) +
        '<text stroke="none" x="650" y="370" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="24" fill="' + C.chiliT + '">MORE</text>';
      t += P('M610 316 L624 290 L638 316 Z', '#c9ccd0', 3);
      t += '<g class="rc-tumble" transform="translate(0 0)"><g transform="translate(40 382)">' + P('M-22 0 a22 22 0 1 0 44 0 a22 22 0 1 0 -44 0 M-16 -10 Q0 8 16 -12 M-18 8 Q0 -14 18 10 M-6 -20 Q6 0 -4 20', '#b48c56', 3) + '</g></g>';
      return t + '</svg>';
    }
    return '';
  }

  /* ---------- goods and tiles ---------- */
  var CANDY = {
    HC: function () {
      return P('M14 32 L3 21 L3 43 Z M50 32 L61 21 L61 43 Z', C.bone, 3) + P('M5 27 L11 32 L5 37 M59 27 L53 32 L59 37', null, 2, 'stroke="' + C.chili + '"') +
        '<circle cx="32" cy="32" r="19" fill="' + C.sun + '" ' + S(3) + '/>' + F('M38 16 A19 19 0 0 1 50 34 L44 34 A13 13 0 0 0 36 22 Z', '#c99100', 0.7) +
        P('M22 22 L30 18', null, 4, 'stroke="#fff8d6"') + P('M24 40 L40 24', null, 3, 'stroke="' + C.chili + '" opacity=".8"');
    },
    BR: function () {
      return P('M10 7 L54 7', null, 5, 'stroke="#b8875a"') + P('M10 7 L54 7', null, 0, 'stroke="#e8c170" stroke-width="2"') + P('M32 7 V17', null, 2) +
        P('M23 22 L32 15 L41 21 L45 34 L42 48 L33 58 L23 52 L19 37 Z', C.crystal, 3) +
        P('M32 15 L32 58 M23 22 L32 30 L41 21 M19 37 L32 40 L45 34 M23 52 L32 44 L42 48', null, 1.4, 'opacity=".55"') +
        F('M25 24 L30 20 L28 34 Z', C.ice) + F('M37 44 L41 47 L35 54 Z', C.ice, 0.7) +
        glint(26, 22, 5, '') + glint(42, 44, 4, ' g2');   // sparkle glints: animate only when effects are on (ui/vfx.js)
    }
  };
  function glint(x, y, r, cls) { return '<path class="rc-glint' + cls + '" d="M' + x + ' ' + (y - r) + ' L' + (x + r * 0.25) + ' ' + (y - r * 0.25) + ' L' + (x + r) + ' ' + y + ' L' + (x + r * 0.25) + ' ' + (y + r * 0.25) + ' L' + x + ' ' + (y + r) + ' L' + (x - r * 0.25) + ' ' + (y + r * 0.25) + ' L' + (x - r) + ' ' + y + ' L' + (x - r * 0.25) + ' ' + (y - r * 0.25) + ' Z" fill="#fff" stroke="none"/>'; }
  function candy(id, size) {
    var sz = size || 64, body = CANDY[id] ? CANDY[id]() : '<circle cx="32" cy="32" r="20" fill="' + C.dust + '" ' + S(3) + '/>';
    var nm = { HC: 'Hard candy', BR: 'Blue rock candy' }[id] || id;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + sz + '" height="' + sz + '" class="rc-candy" role="img" aria-label="' + nm + '"><g stroke-linejoin="round" stroke-linecap="round">' + body + '</g></svg>';
  }
  // Element tiles: a generic chemistry nod. Never Br/Ba; never inside the title or player names.
  var TILES = {
    SUG: { sym: 'Su', num: '342', name: 'Sucrose', fill: C.bone },
    CS: { sym: 'Gl', num: '180', name: 'Corn syrup', fill: C.sand },
    FC: { sym: 'Fk', num: '—', name: 'Flavour kit', fill: '#f0a8b8' },
    SYR: { sym: 'Ms', num: '342', name: 'Mother syrup', fill: '#cfe9ef' },
    HC: { sym: 'Hc', num: '—', name: 'Hard candy', fill: C.sun },
    BR: { sym: 'Rc', num: '342', name: 'Rock candy', fill: C.crystal }
  };
  function tile(id, size) {
    var t = TILES[id] || { sym: '??', num: '', name: String(id), fill: C.bone }, sz = size || 56, dark = t.dark;
    var tc = dark ? C.bone : INK;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" width="' + sz + '" height="' + sz + '" class="rc-tile" role="img" aria-label="' + t.name + '">' +
      '<rect x="4.5" y="4.5" width="50" height="50" rx="7" fill="' + INK + '"/>' +
      '<rect x="2" y="2" width="50" height="50" rx="7" fill="' + t.fill + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<text stroke="none" x="7" y="13" font-family="IBM Plex Mono,Consolas,monospace" font-size="8" font-weight="600" fill="' + tc + '">' + t.num + '</text>' +
      '<text stroke="none" x="27" y="34" text-anchor="middle" font-family="Big Shoulders Display,Oswald,Impact,sans-serif" font-weight="800" font-size="22" fill="' + tc + '">' + t.sym + '</text>' +
      '<text stroke="none" x="27" y="46" text-anchor="middle" font-family="Barlow Condensed,Barlow,Arial Narrow,sans-serif" font-weight="600" font-size="7.5" fill="' + tc + '">' + t.name.toUpperCase() + '</text></svg>';
  }

  /* ---------- logo: star cut-out with a crystal stick, then plain wordmark (no tiles) ---------- */
  function logo(opts) {
    opts = opts || {};
    var star = '', R = 52, r = 25, cx = 64, cy = 66;
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; star += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1) + ' '; }
    var dots = ''; for (var k = 0; k < 5; k++) { var b = -Math.PI / 2 + k * 2 * Math.PI / 5; dots += '<circle cx="' + (cx + R * Math.cos(b)).toFixed(1) + '" cy="' + (cy + R * Math.sin(b)).toFixed(1) + '" r="5" fill="' + C.sun + '" ' + S(3) + '/>'; }
    var sub = opts.sub == null ? 'SEASON 1 · MESA DULCE' : opts.sub, tag = opts.tag == null ? 'PURE. BLUE. ILLEGAL.' : opts.tag;
    var light = !!opts.light, fg = light ? INK : C.bone;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 140" class="rc-logo" role="img" aria-label="ROCK CANDY' + (sub ? ', ' + sub : '') + '">' +
      '<g stroke-linejoin="round" stroke-linecap="round">' +
      '<path d="' + star + 'Z" fill="' + INK + '" transform="translate(5 5)"/>' + P(star + 'Z', C.sun, 4) + dots +
      '<circle cx="' + cx + '" cy="' + cy + '" r="22" fill="' + C.tealD + '" ' + S(3) + '/>' +
      P('M64 52 V92', null, 5) + P('M64 52 V92', null, 0, 'stroke="#d9c7a0" stroke-width="2.4"') +
      P('M58 56 L64 50 L71 54 L73 64 L70 74 L64 78 L57 74 L55 64 Z', C.crystal, 2.6) + F('M59 58 L63 55 L61 66 Z', C.ice) + P('M64 50 L64 78 M55 64 L73 64', null, 1.2, 'opacity=".5"') +
      '</g>' +
      '<text stroke="none" x="140" y="84" font-family="Big Shoulders Display,Oswald,Impact,Arial Narrow,sans-serif" font-weight="800" font-size="76" textLength="360" lengthAdjust="spacingAndGlyphs" fill="' + (light ? C.sun : INK) + '" transform="translate(4 4)">ROCK CANDY</text>' +
      '<text stroke="none" x="140" y="84" font-family="Big Shoulders Display,Oswald,Impact,Arial Narrow,sans-serif" font-weight="800" font-size="76" textLength="360" lengthAdjust="spacingAndGlyphs" fill="' + (light ? INK : C.sun) + '" stroke="' + INK + '" stroke-width="2.5" paint-order="stroke">ROCK CANDY</text>' +
      (sub ? '<text stroke="none" x="143" y="110" font-family="Barlow Condensed,Barlow,Arial Narrow,sans-serif" font-weight="600" font-size="17" letter-spacing="3" fill="' + fg + '">' + sub + '</text>' : '') +
      (tag ? '<text stroke="none" x="143" y="130" font-family="Special Elite,Courier New,monospace" font-size="13" letter-spacing="1" fill="' + (light ? C.chiliT : C.crystal) + '">' + tag + '</text>' : '') +
      '</svg>';
  }

  return { bust: bust, bustInner: bustInner, scene: scene, candy: candy, tile: tile, logo: logo, has: has, gag: gag,
    names: names, moods: moodsBy, MOODS: MOODS, scenes: Object.keys(SC), tiles: TILES, C: C, INK: INK };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.art;
