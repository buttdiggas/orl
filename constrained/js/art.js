/* Kranich Logistics — art. Flat 60s spy-cartoon look: thick ink outlines, one cel-shadow tone, angular faces.
   All original characters. Busts live in a 300x340 box; scenes in 1000x420. */
var Art = (function () {
  var INK = '#1b1b1e', S = 'stroke="' + INK + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';
  var C = { petrol: '#1d4e5a', petrolD: '#143841', mustard: '#e0a526', mustardD: '#b88317', tomato: '#d2452f', tomatoD: '#a33221',
    paper: '#efe8da', teal: '#5cc8c0', slate: '#6b7a80', ink: INK };

  function eyes(mood, lx, rx, y, lid) {
    var o = '';
    [lx, rx].forEach(function (x, k) {
      var squint = mood === 'smug' && k === 1 ? 3 : mood === 'angry' ? 2 : 0;
      o += '<path d="M' + (x - 11) + ' ' + y + ' Q' + x + ' ' + (y - 9 + squint) + ' ' + (x + 11) + ' ' + y + ' Q' + x + ' ' + (y + 7) + ' ' + (x - 11) + ' ' + y + 'Z" fill="#fff" ' + S.replace('4"', '3"') + '/>';
      o += '<circle cx="' + (x + (mood === 'smug' ? 3 : 1)) + '" cy="' + (y - 1) + '" r="4.2" fill="' + INK + '"/>';
      if (lid) o += '<path d="M' + (x - 12) + ' ' + (y - 3) + ' Q' + x + ' ' + (y - 11) + ' ' + (x + 12) + ' ' + (y - 3) + '" fill="none" stroke="' + INK + '" stroke-width="3"/>';
    });
    var b = { neutral: [-4, -4], smile: [-8, -8], angry: [4, 4], worried: [-9, -9], smug: [-3, -12] }[mood] || [-4, -4];
    var tilt = mood === 'angry' ? 7 : mood === 'worried' ? -7 : 0;
    o += '<path d="M' + (lx - 14) + ' ' + (y - 14 + b[0] - tilt) + ' L' + (lx + 12) + ' ' + (y - 14 + b[0] + tilt) + '" ' + S.replace('4"', '6"') + '/>';
    o += '<path d="M' + (rx - 12) + ' ' + (y - 14 + b[1] + tilt) + ' L' + (rx + 14) + ' ' + (y - 14 + b[1] - tilt) + '" ' + S.replace('4"', '6"') + '/>';
    return o;
  }
  function mouth(mood, y, color) {
    var d = { neutral: 'M136 ' + y + ' L164 ' + y, smile: 'M132 ' + (y - 3) + ' Q150 ' + (y + 13) + ' 168 ' + (y - 3),
      angry: 'M136 ' + (y + 5) + ' Q150 ' + (y - 5) + ' 164 ' + (y + 5), worried: 'M136 ' + (y + 3) + ' Q143 ' + (y - 3) + ' 150 ' + (y + 3) + ' Q157 ' + (y + 8) + ' 164 ' + (y + 2),
      smug: 'M134 ' + (y + 2) + ' Q154 ' + (y + 6) + ' 170 ' + (y - 8) }[mood];
    return '<path d="' + d + '" fill="none" stroke="' + (color || INK) + '" stroke-width="4.5" stroke-linecap="round"/>';
  }
  function head(skin, shade, jaw) { // angular cartoon head + shadow plane on the right
    var j = jaw || 0;
    return '<path d="M104 118 Q104 68 150 60 Q196 68 196 118 L193 168 Q186 ' + (204 + j) + ' 150 ' + (222 + j) + ' Q114 ' + (204 + j) + ' 107 168 Z" fill="' + skin + '" ' + S + '/>' +
      '<path d="M170 72 Q196 82 196 118 L193 168 Q186 ' + (204 + j) + ' 150 ' + (222 + j) + ' Q176 ' + (196 + j) + ' 178 150 Z" fill="' + shade + '" opacity=".55"/>' +
      '<path d="M150 126 L141 160 L154 162" fill="none" ' + S.replace('4"', '3.5"') + '/>' +
      '<path d="M102 132 Q90 132 94 150 Q98 162 108 160" fill="' + skin + '" ' + S.replace('4"', '3"') + '/><path d="M198 132 Q210 132 206 150 Q202 162 192 160" fill="' + shade + '" ' + S.replace('4"', '3"') + '/>';
  }
  function neck(skin, shade) {
    return '<path d="M128 200 L172 200 L176 262 L124 262 Z" fill="' + skin + '" ' + S + '/><path d="M150 214 L172 205 L175 250 Z" fill="' + shade + '" opacity=".6"/>';
  }

  var busts = {
    greta: function (m) {
      return '<path d="M30 340 L52 278 Q150 238 248 278 L270 340 Z" fill="' + C.mustard + '" ' + S + '/>' +
        '<path d="M170 252 Q228 262 248 278 L270 340 L190 340 Z" fill="' + C.mustardD + '"/>' + neck('#e9b996', '#c98d68') +
        '<path d="M110 246 Q150 266 190 246 L194 284 Q150 302 106 284 Z" fill="' + C.mustard + '" ' + S + '/>' +
        '<path d="M86 176 Q74 54 150 44 Q228 54 214 176 L192 182 L196 112 Q170 96 112 100 L108 182 Z" fill="#5b2a1f" ' + S + '/>' +
        head('#e9b996', '#c98d68', -4) +
        '<path d="M108 104 Q150 78 198 98 Q186 130 128 116 Q118 126 108 136 Z" fill="#5b2a1f" ' + S + '/>' +
        eyes(m, 130, 172, 136, true) + mouth(m, 186, '#9c2d22') +
        '<circle cx="104" cy="168" r="5" fill="' + C.teal + '" ' + S.replace('4"', '2.5"') + '/>';
    },
    prof: function (m) {
      return '<path d="M26 340 L50 276 Q150 236 250 276 L274 340 Z" fill="#6f7a3a" ' + S + '/>' +
        '<path d="M120 252 L150 340 L180 252 Z" fill="#fff" ' + S + '/>' + '<path d="M176 256 Q230 264 250 276 L274 340 L196 340 Z" fill="#4f5828"/>' +
        neck('#f0c6a4', '#c99a78') +
        '<path d="M132 262 L150 274 L168 262 L168 286 L150 276 L132 286 Z" fill="' + C.tomato + '" ' + S.replace('4"', '3"') + '/>' +
        head('#f0c6a4', '#c99a78', 6) +
        '<path d="M100 150 Q92 96 112 92 L116 140 Z M200 150 Q208 96 188 92 L184 140 Z" fill="#e8e8e2" ' + S.replace('4"', '3"') + '/>' +
        eyes(m, 130, 172, 138, false) +
        '<rect x="112" y="122" width="36" height="28" rx="5" fill="none" ' + S.replace('4"', '3.5"') + '/><rect x="154" y="122" width="36" height="28" rx="5" fill="none" ' + S.replace('4"', '3.5"') + '/><path d="M148 134 L154 134" ' + S + '/>' +
        '<path d="M128 176 Q150 166 172 176 Q164 186 150 180 Q136 186 128 176 Z" fill="#e8e8e2" ' + S.replace('4"', '3"') + '/>' + mouth(m, 194);
    },
    vane: function (m) {
      return '<path d="M24 340 L48 270 Q150 232 252 270 L276 340 Z" fill="#222428" ' + S + '/>' +
        '<path d="M126 248 L150 330 L174 248 Z" fill="#fff" ' + S + '/><path d="M144 262 L156 262 L160 320 L150 332 L140 320 Z" fill="' + INK + '"/>' +
        '<path d="M196 292 L222 286 L226 300 L200 304 Z" fill="' + C.tomato + '" ' + S.replace('4"', '3"') + '/>' +
        '<path d="M126 248 L100 262 L118 300 Z M174 248 L200 262 L182 300 Z" fill="#33363c" ' + S.replace('4"', '3"') + '/>' +
        neck('#d9a988', '#a87656') + head('#d9a988', '#a87656', 10) +
        '<path d="M100 130 Q96 52 152 48 Q210 50 202 132 L196 108 Q170 76 112 92 Z" fill="#141416" ' + S + '/>' +
        '<path d="M100 130 L104 100 L114 96 L110 132 Z M202 132 L198 102 L188 96 L192 134 Z" fill="#c9ccd2"/>' +
        eyes(m, 130, 172, 136, true) +
        '<path d="M132 176 Q150 170 168 176" fill="none" stroke="' + INK + '" stroke-width="5"/>' + mouth(m, 190);
    },
    mila: function (m) {
      return '<path d="M28 340 L50 276 Q150 236 250 276 L272 340 Z" fill="#3d5f8a" ' + S + '/>' +
        '<path d="M176 254 Q230 262 250 276 L272 340 L196 340 Z" fill="#2c4566"/><path d="M118 250 L150 300 L182 250" fill="none" ' + S + '/>' +
        neck('#8a5a3c', '#6a412a') +
        '<path d="M190 120 Q232 170 206 250 Q196 260 192 240 Q206 180 182 140 Z" fill="#241612" ' + S + '/>' +
        head('#8a5a3c', '#6a412a', 0) +
        '<path d="M96 108 Q100 54 150 50 Q202 54 206 108 Z" fill="' + C.mustard + '" ' + S + '/><path d="M92 106 L214 106 L236 118 L98 118 Z" fill="' + C.mustardD + '" ' + S + '/>' +
        '<circle cx="150" cy="80" r="13" fill="' + C.paper + '" ' + S.replace('4"', '3"') + '/><text x="150" y="86" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="17" fill="' + INK + '">K</text>' +
        eyes(m, 130, 172, 140, true) + mouth(m, 188, '#4a1f14');
    },
    aura: function (m) {
      var lamp = m === 'angry' || m === 'worried' ? C.tomato : C.teal, o = '';
      o += '<path d="M40 340 L40 40 Q40 24 56 24 L244 24 Q260 24 260 40 L260 340 Z" fill="#8d999d" ' + S + '/>';
      o += '<path d="M220 24 L244 24 Q260 24 260 40 L260 340 L220 340 Z" fill="#6b7a80"/>';
      [100, 200].forEach(function (cx) {
        o += '<circle cx="' + cx + '" cy="104" r="44" fill="#2a2f33" ' + S + '/><circle cx="' + cx + '" cy="104" r="15" fill="' + C.paper + '" ' + S.replace('4"', '3"') + '/>';
        o += '<g class="reel"><path d="M' + cx + ' 66 L' + cx + ' 89 M' + (cx - 33) + ' 123 L' + (cx - 13) + ' 112 M' + (cx + 33) + ' 123 L' + (cx + 13) + ' 112" stroke="#5a6266" stroke-width="7"/></g>';
      });
      o += '<rect x="66" y="176" width="168" height="54" rx="6" fill="#0b1518" ' + S + '/>';
      for (var i = 0; i < 7; i++) o += '<circle cx="' + (84 + i * 22) + '" cy="203" r="7" fill="' + (m === 'smile' || i % 2 === 0 ? lamp : '#24484a') + '"/>';
      o += '<rect x="66" y="250" width="168" height="16" fill="#5a6266" ' + S.replace('4"', '3"') + '/><rect x="66" y="282" width="168" height="16" fill="#5a6266" ' + S.replace('4"', '3"') + '/>';
      o += '<text x="150" y="328" text-anchor="middle" font-family="Oswald,sans-serif" font-size="22" font-weight="700" fill="' + INK + '">A·U·R·A</text>';
      return o;
    }
  };
  function bust(who, mood) { return busts[who](mood || 'neutral'); }

  var names = { greta: 'Greta Kranich', prof: 'Otto Brandt · "the Professor"', vane: 'Cassius Vane', mila: 'Mila Okafor', aura: 'AURA', you: 'You' };

  function cranes(x, h, col, base) { // harbour crane silhouette
    base = base || 420;
    return '<g fill="' + col + '"><rect x="' + x + '" y="' + (base - h) + '" width="14" height="' + h + '"/><rect x="' + (x + 40) + '" y="' + (base - h) + '" width="14" height="' + h + '"/>' +
      '<rect x="' + (x - 60) + '" y="' + (base - h - 18) + '" width="210" height="20"/><rect x="' + (x + 4) + '" y="' + (base - h + 40) + '" width="46" height="10"/><path d="M' + (x + 120) + ' ' + (base - h) + ' L' + (x + 126) + ' ' + (base - h + 60) + '" stroke="' + col + '" stroke-width="3"/></g>';
  }
  var scenes = {
    office: function () {
      var o = '<rect width="1000" height="420" fill="' + C.petrol + '"/><rect x="0" y="300" width="1000" height="120" fill="' + C.petrolD + '"/>';
      o += '<rect x="330" y="40" width="380" height="220" fill="#9cc6c0" ' + S + '/><rect x="330" y="190" width="380" height="70" fill="#7fb0aa"/>';
      o += '<g transform="translate(330 40)">' + cranes(70, 120, '#3f6e70', 190) + cranes(250, 90, '#2f5a5e', 190) + '</g>';
      o += '<path d="M520 40 L520 260 M330 150 L710 150" ' + S + '/>';
      o += '<rect x="760" y="70" width="190" height="140" fill="#b98d5a" ' + S + '/><path d="M780 100 L850 160 L920 110" fill="none" stroke="' + C.tomato + '" stroke-width="3"/>';
      [[780, 100], [850, 160], [920, 110], [880, 190]].forEach(function (p) { o += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7" fill="' + C.tomato + '" ' + S.replace('4"', '2.5"') + '/>'; });
      o += '<path d="M90 300 L150 120 L210 300" fill="none" ' + S + '/><path d="M110 120 L190 120 L170 70 L130 70 Z" fill="' + C.mustard + '" ' + S + '/>';
      o += '<rect x="0" y="330" width="1000" height="22" fill="#6b4a2c" ' + S + '/>';
      return o;
    },
    archive: function () {
      var o = '<rect width="1000" height="420" fill="#2b3a2f"/><rect x="0" y="320" width="1000" height="100" fill="#1f2a22"/>';
      o += '<rect x="300" y="40" width="460" height="230" fill="#24322a" stroke="#6b4a2c" stroke-width="14"/>';
      o += '<g fill="none" stroke="#e8e8e2" stroke-width="3" opacity=".85"><path d="M340 230 L340 70 M340 230 L520 230"/><path d="M350 90 L470 220"/><path d="M350 160 L500 120"/><path d="M380 200 L430 120 L480 170" stroke="' + C.teal + '"/></g>';
      o += '<text x="560" y="110" fill="#e8e8e2" font-size="22" font-family="IBM Plex Mono,monospace">max cᵀx</text><text x="560" y="150" fill="#e8e8e2" font-size="22" font-family="IBM Plex Mono,monospace">Ax ≤ b, x ≥ 0</text><text x="560" y="200" fill="' + C.mustard + '" font-size="22" font-family="IBM Plex Mono,monospace">→ a corner!</text>';
      for (var i = 0; i < 6; i++) o += '<rect x="' + (40 + i * 34) + '" y="' + (120 + (i % 2) * 8) + '" width="28" height="' + (200 - (i % 2) * 8) + '" fill="' + ['#8a5a3c', '#6f7a3a', '#a33221', '#1d4e5a', '#b88317', '#6b7a80'][i] + '" ' + S.replace('4"', '3"') + '/>';
      return o;
    },
    mainframe: function () {
      var o = '<rect width="1000" height="420" fill="#0f1f24"/><rect x="0" y="330" width="1000" height="90" fill="#0b1518"/>';
      for (var i = 0; i < 8; i++) {
        var x = 20 + i * 124;
        o += '<rect x="' + x + '" y="60" width="104" height="270" fill="#46545a" ' + S + '/><circle cx="' + (x + 30) + '" cy="110" r="20" fill="#20282b" ' + S.replace('4"', '3"') + '/><circle cx="' + (x + 74) + '" cy="110" r="20" fill="#20282b" ' + S.replace('4"', '3"') + '/>';
        for (var k = 0; k < 4; k++) o += '<circle cx="' + (x + 20 + k * 21) + '" cy="180" r="5" fill="' + ((i + k) % 3 ? C.teal : C.tomato) + '"/>';
      }
      return o;
    },
    tower: function () {
      var o = '<rect width="1000" height="420" fill="#121316"/>';
      for (var i = 0; i < 12; i++) for (var k = 0; k < 6; k++) o += '<rect x="' + (20 + i * 82) + '" y="' + (20 + k * 64) + '" width="74" height="56" fill="' + ((i * 7 + k * 3) % 5 ? '#1c1e23' : '#25272d') + '" stroke="#000" stroke-width="3"/>';
      o += '<rect x="0" y="330" width="1000" height="90" fill="#0a0a0c"/><circle cx="880" cy="90" r="36" fill="' + C.tomato + '" opacity=".85"/>';
      return o;
    },
    road: function () {
      var o = '<rect width="1000" height="420" fill="#9cc6c0"/><path d="M0 250 Q250 200 500 240 T1000 230 L1000 420 L0 420 Z" fill="#6f7a3a"/><path d="M0 300 L1000 280 L1000 360 L0 380 Z" fill="#3b3f44"/>';
      for (var i = 0; i < 10; i++) o += '<rect x="' + (i * 110) + '" y="' + (334 - i * 2) + '" width="60" height="6" fill="' + C.paper + '"/>';
      o += '<g transform="translate(560 230)"><rect x="0" y="20" width="210" height="80" fill="' + C.mustard + '" ' + S + '/><rect x="210" y="40" width="70" height="60" fill="' + C.paper + '" ' + S + '/><rect x="226" y="50" width="36" height="22" fill="#9cc6c0" ' + S.replace('4"', '3"') + '/>' +
        '<text x="105" y="70" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="30" fill="' + INK + '">KRANICH</text>' +
        '<circle cx="50" cy="106" r="18" fill="' + INK + '"/><circle cx="240" cy="106" r="18" fill="' + INK + '"/><circle cx="50" cy="106" r="7" fill="' + C.slate + '"/><circle cx="240" cy="106" r="7" fill="' + C.slate + '"/></g>';
      return o;
    }
  };

  function scene(bg, who, mood, side) {
    var x = side === 'right' ? 640 : 40;
    var flip = side === 'right' ? '' : '';
    return '<svg viewBox="0 0 1000 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + scenes[bg || 'office']() +
      (who && who !== 'you' ? '<g transform="translate(' + x + ' 40) scale(1.12)' + flip + '">' + bust(who, mood) + '</g>' : '') + '</svg>';
  }

  function logo() {
    return '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="' + C.mustard + '" stroke="' + INK + '" stroke-width="4"/>' +
      '<path d="M16 42 Q24 30 34 32 L40 16 L48 14 L42 19 L38 34 Q32 44 18 44 Z" fill="' + INK + '"/><path d="M26 42 L24 52 M32 41 L34 52" stroke="' + INK + '" stroke-width="3"/><circle cx="44" cy="16" r="2.5" fill="' + C.tomato + '"/></svg>';
  }
  function cover() {
    return '<svg viewBox="0 0 500 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="500" height="460" fill="#143841"/>' +
      '<path d="M0 0 L500 0 L500 460 Z" fill="#121316"/>' +
      '<g transform="translate(130 10) scale(.8)" opacity=".9">' + bust('aura', 'angry') + '</g>' +
      '<g transform="translate(-30 130) scale(1.0)">' + bust('greta', 'neutral') + '</g>' +
      '<g transform="translate(250 120) scale(1.0)">' + bust('vane', 'smug') + '</g>' +
      '<rect x="0" y="420" width="500" height="40" fill="' + C.tomato + '"/><text x="250" y="448" text-anchor="middle" font-family="Oswald,sans-serif" font-size="22" font-weight="700" fill="#fff">EVERY CONSTRAINT HAS A PRICE</text></svg>';
  }
  return { bust: bust, scene: scene, names: names, logo: logo, cover: cover, C: C };
})();
