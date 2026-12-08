/* ROCK CANDY fork of CONSTRAINED's game/js/gams/interpreter.js (frozen upstream; see design/06_tech.md §1.4).
   Fork changes: run(src, opts) with opts {nodeLimit, timeLimitMs, maxIter}; solver = RC.or.solver if present, else ORSolver;
   a time/iteration guard (error 303) so no script runs longer than timeLimitMs (default 2000 ms); B&B 'limit' status kept.
   Original header follows. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
/* AURA's GAMS — an interpreter for the GAMS subset used in typical textbook exercises (transport and product-mix templates).
   Supports: Set(s) incl. multi-dim + data, Alias, Scalar(s), Parameter(s) with /data/, Table, Variable types,
   Equation(s) declare + define (..) with $-conditions, sum/prod/smin/smax, ord/card, assignments incl. .lo/.up/.fx,
   Model, Solve (lp/mip/rmip, min/max), Display (.l/.m, parameters, sets). Errors use standard GAMS error codes. */
var GAMS = (function () {
  // solver lookup: RC.or.solver (sugar fork) > global ORSolver (CONSTRAINED) > node require fallback
  function getSolver() {
    if (typeof RC !== 'undefined' && RC && RC.or && RC.or.solver && RC.or.solver.solveLP) return RC.or.solver;
    if (typeof ORSolver !== 'undefined' && ORSolver && ORSolver.solveLP) return ORSolver;
    if (typeof require !== 'undefined') {
      try { var a = require('../or/solver.js'); if (a && a.solveLP) return a; } catch (e1) { /* not built yet */ }
      try { var b = require('../../../game/js/solver.js'); if (b && b.solveLP) return b; } catch (e2) { /* none */ }
    }
    throw new Error('no LP solver loaded (RC.or.solver / ORSolver)');
  }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  var KW = ['set', 'sets', 'alias', 'scalar', 'scalars', 'parameter', 'parameters', 'table', 'variable', 'variables', 'positive', 'negative', 'free', 'binary', 'integer',
    'equation', 'equations', 'model', 'models', 'solve', 'display', 'option', 'options', 'sos1', 'sos2'];
  var ERR = {
    2: 'Identifier expected', 8: "')' expected", 36: "'=' or '..' or ':=' or '$=' operator expected\n     rest of statement ignored", 37: "'=l=' or '=e=' or '=g=' operator expected",
    65: 'Discrete variables can only appear on MIP, RMIP, MINLP RMINLP MIQCP or RMIQCP MPEC RMPEC problems', 66: 'The symbol shown has not been defined or assigned',
    71: "The symbol shown has been declared as an equation, but no symbolic equation (..) was found", 96: "Blank needed between identifier and text\n     (-or- illegal character in identifier)\n     (-or- check for missing ';' on previous line)",
    97: "Explanatory text can not start with '$', '=', or '..'\n     (-or- check for missing ';' on previous line)", 120: 'Unknown identifier entered as set', 125: 'Set is under control already',
    140: 'Unknown symbol', 141: 'Symbol declared but no values have been assigned', 143: 'A suffix is missing', 148: 'Dimension different - The symbol is referenced with more/less\n     indices as declared',
    149: 'Uncontrolled set entered as constant', 170: 'Domain violation for element', 184: 'Domain list redefined', 256: 'Error(s) in analyzing solve statement.',
    257: 'Solve statement not checked because of previous errors', 409: "Unrecognizable item - skip to find a new statement\n       looking for a ';' or a key word to get started again", 191: 'Closing quote missing',
    303: 'Run aborted: time or work limit exceeded (scripts may run at most 2 s; shrink sets or the model)',
    302: "Not supported in the kitchen computer's GAMS: loop/for/while/repeat/if, file/put and execute statements (solve each scenario as its own run)",
    300: 'Nonlinear term: The kitchen computer can only solve linear models (LP/MIP)', 301: 'Objective variable must be a scalar, free variable (template: "The objective function value is ALWAYS declared as a free variable!")'
  };

  // run() never throws: any unexpected JS exception becomes an 'internal error' result
  function run(srcIn, opts) {
    try { return run0(srcIn === undefined || srcIn === null ? '' : String(srcIn), opts || {}); }
    catch (ex) {
      var e = { code: 0, line: 0, col: 0, msg: 'Internal interpreter error: ' + (ex && ex.message ? ex.message : String(ex)), sym: '' };
      return { ok: false, out: [{ c: 'err', s: '*** ' + e.msg }], errors: [e], syms: {}, solve: null };
    }
  }
  function run0(srcIn, opts) {
    var out = [], errors = [], syms = {}, models = {}, stmts = [], lastSolve = null, rngSeed = 3141592;
    var tLimit = opts.timeLimitMs > 0 ? opts.timeLimitMs : 2000, deadline = now() + tLimit, maxIter = opts.maxIter > 0 ? opts.maxIter : 3000000, iter = 0;
    var nodeLimit = opts.nodeLimit > 0 ? opts.nodeLimit : 2000;
    function guard(n) { iter += n || 1; if (iter > maxIter || ((iter & 1023) === 0 && now() > deadline)) RE(303); }
    // ---------- preprocessing: comments, $ontext, tabs ----------
    var lines = srcIn.replace(/\r/g, '').split('\n'), inText = false;
    lines = lines.map(function (l) {
      var low = l.trim().toLowerCase();
      if (/^\$ontext/i.test(l)) { inText = true; return ''; }
      if (/^\$offtext/i.test(l)) { inText = false; return ''; }
      if (inText || l[0] === '*' || l[0] === '$') return '';
      var o = '', col = 0; for (var k = 0; k < l.length; k++) { if (l[k] === '\t') { var sp = 8 - (col % 8); o += ' '.repeat(sp); col += sp; } else { o += l[k]; col++; } }
      return o;
    });
    var src = lines.join('\n'), pos = 0, starts = [0];
    for (var q = 0; q < src.length; q++) if (src[q] === '\n') starts.push(q + 1);
    function lineOf(p) { var lo = 0, hi = starts.length - 1; while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (starts[mid] <= p) lo = mid; else hi = mid - 1; } return lo + 1; }
    function colOf(p) { return p - starts[lineOf(p) - 1] + 1; }
    function E(code, p, sym) { var e = { code: code, line: lineOf(p), col: colOf(p), msg: ERR[code] || '', sym: sym || '' }; errors.push(e); throw { gamsErr: e }; }
    function softE(code, p, sym) { errors.push({ code: code, line: lineOf(p), col: colOf(p), msg: ERR[code] || '', sym: sym || '' }); }

    // ---------- low-level scanning ----------
    function ws(nl) { while (pos < src.length) { var ch = src[pos]; if (ch === ' ' || ch === '\t' || (nl !== false && ch === '\n')) pos++; else break; } }
    function peek() { return src[pos]; }
    function isId(ch) { return /[A-Za-z_]/.test(ch || ''); }
    function readIdent() { ws(); var m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(pos, pos + 80)); if (!m) return null; pos += m[0].length; return m[0]; }
    function readLabel() { ws(); var ch = src[pos]; if (ch === "'" || ch === '"') { var e = src.indexOf(ch, pos + 1); if (e < 0 || src.slice(pos, e).indexOf('\n') >= 0) E(191, pos); var s = src.slice(pos + 1, e); pos = e + 1; return s; } var m = /^[A-Za-z0-9_+\-]+/.exec(src.slice(pos, pos + 80)); if (!m) return null; pos += m[0].length; return m[0]; }
    function readNumber() { ws(); var m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(pos, pos + 40)); if (!m) return null; if (/\.$/.test(m[0]) && src[pos + m[0].length] === '.') m[0] = m[0].slice(0, -1); pos += m[0].length; if (/^inf$/i.test(m[0])) return Infinity; return parseFloat(m[0]); }
    function eat(s) { ws(); if (src.substr(pos, s.length).toLowerCase() === s) { pos += s.length; return true; } return false; }
    function skipToSemi() { var d = src.indexOf(';', pos); pos = d < 0 ? src.length : d + 1; }
    function lw(s) { return String(s).toLowerCase(); }

    // ---------- tokenizer for expressions (newline-insensitive) ----------
    var OPS = ['..', '=e=', '=l=', '=g=', '=n=', '**', '<=', '>=', '<>', '==', '=', '<', '>', '+', '-', '*', '/', '(', ')', ',', ';', '.', '$'];
    function tok() {
      ws(); var p = pos, ch = src[p];
      if (p >= src.length) return { t: 'eof', p: p };
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[p + 1]))) { var m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(p, p + 40)); var v = m[0]; if (/\.$/.test(v) && src[p + v.length] === '.') v = v.slice(0, -1); return { t: 'num', v: parseFloat(v), p: p, len: v.length }; }
      if (isId(ch)) { var mi = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(p, p + 80)); return { t: 'id', v: mi[0], p: p, len: mi[0].length }; }
      if (ch === "'" || ch === '"') { var e = src.indexOf(ch, p + 1); if (e < 0) E(191, p); return { t: 'str', v: src.slice(p + 1, e), p: p, len: e - p + 1 }; }
      for (var k = 0; k < OPS.length; k++) if (src.substr(p, OPS[k].length).toLowerCase() === OPS[k]) return { t: 'op', v: OPS[k], p: p, len: OPS[k].length };
      return { t: 'bad', v: ch, p: p, len: 1 };
    }
    function next() { var t = tok(); pos = t.p + (t.len || 0); return t; }
    function isOp(t, v) { return t.t === 'op' && t.v === v; }
    function expectOp(v, code) { var t = tok(); if (!isOp(t, v)) E(code || (v === ')' ? 8 : 409), t.p); next(); }

    // ---------- symbol helpers ----------
    function sym(name) { return syms[lw(name)]; }
    function setOf(name) { var s = sym(name); if (!s) return null; if (s.kind === 'alias') return syms[s.of]; return s.kind === 'set' ? s : null; }
    function declare(name, obj, p) {
      if (KW.indexOf(lw(name)) >= 0) E(96, p, name);
      var ex = sym(name);
      if (ex && !(obj.kind === 'var' && ex.kind === 'var')) E(184, p, name);
      obj.name = name; syms[lw(name)] = obj; return obj;
    }
    function key(labels) { return labels.map(lw).join('\u0001'); }

    // ---------- declarations ----------
    function readText() { // explanatory text up to '/', ',', ';' or newline; returns the text
      ws(false); var p = pos;
      if (src[pos] === "'" || src[pos] === '"') { var q = readLabel(); ws(false); return q; }
      if (src.substr(pos, 2) === '..' || src[pos] === '=' || src[pos] === '$') E(97, p);
      while (pos < src.length && '/,;\n'.indexOf(src[pos]) < 0) pos++;
      return src.slice(p, pos).trim();
    }
    function dataAhead() { // data block '/' may start on a following line
      var save = pos; ws(); if (src[pos] === '/') return true; pos = save; return false;
    }
    function readDomain() { // optional (i,j)
      ws(false); if (src[pos] !== '(') return [];
      pos++; var d = [];
      for (;;) { ws(); var id = src[pos] === '*' ? (pos++, '*') : readIdent(); if (!id) E(2, pos); if (id !== '*' && !setOf(id)) E(120, pos - id.length, id); d.push(id); ws(); if (src[pos] === ',') { pos++; continue; } if (src[pos] === ')') { pos++; break; } E(8, pos); }
      return d;
    }
    function readGroup() { // label or (label, label, ...)
      ws();
      if (src[pos] === '(') {
        pos++; var g = [];
        for (;;) { var l = readLabel(); if (l === null) E(409, pos); g.push(l); ws(); if (src[pos] === ',') { pos++; continue; } if (src[pos] === ')') { pos++; break; } E(8, pos); }
        return g;
      }
      var s1 = readLabel(); if (s1 === null) E(409, pos); return [s1];
    }
    function readElemList(dims) { // after '/', returns tuples, up to closing '/'; supports a*b ranges, 1.(2,3) grouping, element text
      var res = [];
      for (;;) {
        ws(); if (src[pos] === '/') { pos++; return res; }
        if (pos >= src.length) E(409, pos);
        var parts = [readGroup()];
        while (src[pos] === '.') { pos++; parts.push(readGroup()); }
        ws(false);
        if (src[pos] === '*' && parts.length === 1 && parts[0].length === 1) {
          pos++; var l2 = readLabel(); if (l2 === null) E(409, pos);
          var a = /^(.*?)(\d+)$/.exec(parts[0][0]), b = /^(.*?)(\d+)$/.exec(l2); if (!a || !b || a[1] !== b[1] || +b[2] < +a[2] || +b[2] - +a[2] > 100000) E(409, pos);
          for (var x = +a[2]; x <= +b[2]; x++) res.push([a[1] + x]);
        } else {
          (function prod(k, acc) { if (k === parts.length) { res.push(acc); return; } parts[k].forEach(function (l) { prod(k + 1, acc.concat([l])); }); })(0, []);
        }
        ws(false);
        if (pos < src.length && '/,\n'.indexOf(src[pos]) < 0) { // element text
          if (src[pos] === "'" || src[pos] === '"') readLabel();
          while (pos < src.length && '/,\n'.indexOf(src[pos]) < 0) pos++;
        }
        ws(); if (src[pos] === ',') pos++;
      }
    }
    function readDataList(dims, dom, p0) { // '/ a 1, b.c 2 /'
      var data = {};
      for (;;) {
        ws(); if (src[pos] === '/') { pos++; return data; }
        var labs = [];
        if (dims > 0) { var lp = pos; labs.push(readLabel()); while (src[pos] === '.') { pos++; labs.push(readLabel()); } if (labs[0] === null) E(409, pos); if (labs.length !== dims) E(148, lp); checkLabels(labs, dom, lp); }
        ws(); if (src[pos] === '=') pos++;
        var v = readNumber(); if (v === null) E(409, pos);
        data[key(labs)] = v;
        ws(); if (src[pos] === ',') pos++;
      }
    }
    function checkLabels(labs, dom, p) {
      labs.forEach(function (l, k) { var s = dom[k] && setOf(dom[k]); if (s && !s.index[lw(l)]) E(170, p, l); });
    }
    function mkSet(name, dom, tuples, p) {
      var s = declare(name, { kind: 'set', dom: dom, dims: Math.max(1, dom.length), tuples: [], members: {}, index: {}, text: '' }, p);
      (tuples || []).forEach(function (t) { if (t.length !== s.dims) E(148, p, name); if (s.dims === 1 && dom[0] && dom[0] !== '*') checkLabels(t, dom, p); if (s.dims > 1) checkLabels(t, dom, p); addTuple(s, t); });
      return s;
    }
    function addTuple(s, t) { var k = key(t); if (s.members[k]) return; s.members[k] = true; s.tuples.push(t); if (t.length === 1) s.index[lw(t[0])] = s.tuples.length; }
    function declBlock(kind, vtype) {
      for (;;) {
        ws(); if (src[pos] === ';') { pos++; return; }
        if (pos >= src.length) E(409, pos);
        var p = pos, name = readIdent(); if (!name) E(2, pos);
        // a keyword or 'name..' here means the ';' closing this declaration is missing (GAMS: Error 96/409);
        // report it and resume parsing at that statement
        if (KW.indexOf(lw(name)) >= 0 || src.substr(pos, 2) === '..' || (src[pos] === '(' && /^\([^()]*\)\s*(\$|\.\.(?!\.))/.test(src.slice(pos, pos + 200)))) { softE(96, p, name); pos = p; return; }
        if (src[pos] === '.' || src[pos] === '=' || src[pos] === '$') E(96, pos, name);
        var dom = readDomain(), text = readText();
        var data = null;
        if (dataAhead()) { pos++; data = kind === 'set' ? readElemList(Math.max(1, dom.length)) : readDataList(kind === 'scalar' ? 0 : dom.length, dom, p); }
        var made = null;
        if (kind === 'set') made = mkSet(name, dom, data || [], p);
        else if (kind === 'param' || kind === 'scalar') made = declare(name, { kind: 'param', dom: dom, dims: kind === 'scalar' ? 0 : dom.length, data: data || {}, assigned: !!data }, p);
        else if (kind === 'var') {
          var ex = sym(name);
          if (ex && ex.kind === 'var') { if (vtype) ex.type = vtype; if (text) ex.text = text; }
          else made = declare(name, { kind: 'var', dom: dom, dims: dom.length, type: vtype || 'free', b: {}, l: {}, m: {} }, p);
        } else if (kind === 'eq') made = declare(name, { kind: 'eq', dom: dom, dims: dom.length, def: null, l: {}, m: {}, line: lineOf(p) }, p);
        if (made) made.text = text || '';
        ws(false); if (src[pos] === ',') pos++;
      }
    }
    function tableDecl() {
      var p = pos, name = readIdent(); if (!name) E(2, pos);
      if (KW.indexOf(lw(name)) >= 0) E(96, p, name);
      var dom = readDomain(); if (dom.length < 2) E(148, p, name);
      ws(false); var tp = pos; if (src.substr(pos, 2) === '..' || src[pos] === '=' || src[pos] === '$') E(97, pos);
      while (pos < src.length && src[pos] !== '\n' && src[pos] !== ';') pos++; // text = rest of the line
      var text = src.slice(tp, pos).trim().replace(/^(['"])(.*)\1$/, '$2');
      var end = src.indexOf(';', pos); if (end < 0) E(409, pos);
      var body = src.slice(pos, end).split('\n'), base = pos, data = {};
      var hdr = null, cols = [], off = 0;
      body.forEach(function (ln, li) {
        var lineStart = base + off; off += ln.length + 1;
        if (!ln.trim()) return;
        var toks = [], re = /\S+/g, m; while ((m = re.exec(ln))) toks.push({ s: m[0], a: m.index, b: m.index + m[0].length });
        if (toks[0].s === '+') { hdr = null; toks = toks.slice(1); if (!toks.length) E(409, lineStart); }
        if (!hdr) { hdr = toks; cols = toks.map(function (t) { return { lab: t.s.replace(/^(['"])(.*)\1$/, '$2'), a: t.a, b: t.b }; }); return; }
        var rl = toks[0].s.replace(/^(['"])(.*)\1$/, '$2').split('.'); if (rl.length !== dom.length - 1) E(148, lineStart, name);
        toks.slice(1).forEach(function (t) {
          var v = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t.s) ? parseFloat(t.s) : /^[+-]?inf$/i.test(t.s) ? (t.s[0] === '-' ? -Infinity : Infinity) : NaN;
          if (isNaN(v)) E(409, lineStart + t.a);
          var best = null, bd = 1e9;
          cols.forEach(function (c) { var ov = Math.min(c.b, t.b) - Math.max(c.a, t.a); var d = ov > 0 ? -ov : Math.abs((c.a + c.b) / 2 - (t.a + t.b) / 2); if (d < bd) { bd = d; best = c; } });
          var labs = rl.concat([best.lab]); checkLabels(labs, dom, lineStart + t.a);
          data[key(labs)] = v;
        });
      });
      declare(name, { kind: 'param', dom: dom, dims: dom.length, data: data, assigned: true, text: text }, p);
      pos = end + 1;
    }

    // ---------- expressions ----------
    var controlled = {};
    function parseCond() { return parseOr(); }
    function parseOr() { var a = parseAnd(); for (;;) { var t = tok(); if (t.t === 'id' && lw(t.v) === 'or') { next(); a = { t: 'or', a: a, b: parseAnd() }; } else if (t.t === 'id' && lw(t.v) === 'xor') { next(); a = { t: 'xor', a: a, b: parseAnd() }; } else return a; } }
    function parseAnd() { var a = parseNot(); for (;;) { var t = tok(); if (t.t === 'id' && lw(t.v) === 'and') { next(); a = { t: 'and', a: a, b: parseNot() }; } else return a; } }
    function parseNot() { var t = tok(); if (t.t === 'id' && lw(t.v) === 'not') { next(); return { t: 'not', a: parseNot() }; } return parseCmp(); }
    function parseCmp() {
      var a = parseExpr(), t = tok(), map = { '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge', '<>': 'ne', '==': 'eq', '=': 'eq' };
      if (t.t === 'op' && t.v === '=' && !inCond) return a; // statement-level '=' is the assignment, not a comparison
      if (t.t === 'op' && map[t.v]) { next(); return { t: 'cmp', op: map[t.v], a: a, b: parseExpr() }; }
      if (t.t === 'id' && /^(lt|le|gt|ge|ne|eq)$/i.test(t.v)) { next(); return { t: 'cmp', op: lw(t.v), a: a, b: parseExpr() }; }
      return a;
    }
    function parseExpr() {
      var a = parseTerm();
      for (;;) { var t = tok(); if (isOp(t, '+') || isOp(t, '-')) { next(); a = { t: 'bin', op: t.v, a: a, b: parseTerm() }; } else return a; }
    }
    function parseTerm() {
      var a = parseUnary();
      for (;;) { var t = tok(); if (isOp(t, '*') || isOp(t, '/')) { next(); a = { t: 'bin', op: t.v, a: a, b: parseUnary() }; } else return a; }
    }
    function parseUnary() {
      var t = tok(); if (isOp(t, '-')) { next(); return { t: 'neg', a: parseUnary() }; } if (isOp(t, '+')) { next(); return parseUnary(); }
      var a = parsePow();
      var d = tok(); if (isOp(d, '$')) { next(); a = { t: 'dollar', a: a, c: parseDollarArg() }; }
      return a;
    }
    function parsePow() { var a = parsePrimary(), t = tok(); if (isOp(t, '**')) { next(); return { t: 'bin', op: '**', a: a, b: parseUnary() }; } return a; }
    var inCond = 0;
    function parseDollarArg() { var t = tok(); if (isOp(t, '(')) { next(); inCond++; try { var c = parseCond(); } finally { inCond--; } expectOp(')'); return c; } if (t.t === 'id') return parseRef(next()); if (t.t === 'num') { next(); return { t: 'num', v: t.v }; } E(409, t.p); }
    function parseIdxSpec() { // j | (i,j) | arcs(i,j), with optional $cond
      var t = tok(), spec = [];
      if (isOp(t, '(')) { next(); for (;;) { spec.push(oneIdx()); var s = tok(); if (isOp(s, ',')) { next(); continue; } expectOp(')'); break; } }
      else spec.push(oneIdx());
      var cond = null, d = tok(); if (isOp(d, '$')) { next(); spec.forEach(bind); cond = parseDollarArg(); spec.forEach(unbind); }
      return { spec: spec, cond: cond };
    }
    function oneIdx() {
      var t = next(); if (t.t !== 'id') E(2, t.p);
      var s = setOf(t.v); if (!s) E(120, t.p, t.v);
      var nx = tok();
      if (isOp(nx, '(')) { next(); var names = []; for (;;) { var u = next(); if (u.t !== 'id' || !setOf(u.v)) E(120, u.p, u.v); names.push(u.v); var w = tok(); if (isOp(w, ',')) { next(); continue; } expectOp(')'); break; } if (names.length !== s.dims) E(148, t.p, t.v); return { set: s, names: names, p: t.p }; }
      return { set: s, names: [t.v], p: t.p, plain: true };
    }
    function bind(sp) { sp.names.forEach(function (n) { if (controlled[lw(n)]) E(125, sp.p, n); controlled[lw(n)] = (controlled[lw(n)] || 0) + 1; }); }
    function unbind(sp) { sp.names.forEach(function (n) { delete controlled[lw(n)]; }); }
    function parsePrimary() {
      var t = next();
      if (t.t === 'num') return { t: 'num', v: t.v };
      if (isOp(t, '(')) { var e = parseCond(); expectOp(')', 8); return e; }
      if (t.t === 'id') {
        var nm = lw(t.v);
        if (/^(sum|prod|smin|smax)$/.test(nm) && isOp(tok(), '(')) {
          next(); var ix = parseIdxSpec(); expectOp(',', 409);
          ix.spec.forEach(bind); var body = parseExpr(); ix.spec.forEach(unbind); expectOp(')');
          return { t: 'sum', fn: nm, spec: ix.spec, cond: ix.cond, body: body };
        }
        if (/^(ord|card)$/.test(nm) && isOp(tok(), '(')) { next(); var a = next(); if (a.t !== 'id' || !setOf(a.v)) E(120, a.p); if (nm === 'ord' && !controlled[lw(a.v)]) E(149, a.p, a.v); expectOp(')'); return { t: nm, name: a.v }; }
        if (/^(abs|sqrt|exp|log|round|floor|ceil|min|max|power|sqr|uniform|mod|sign)$/.test(nm) && isOp(tok(), '(') && !sym(t.v)) {
          next(); var args = [parseExpr()]; while (isOp(tok(), ',')) { next(); args.push(parseExpr()); } expectOp(')'); return { t: 'fn', name: nm, args: args };
        }
        if (!sym(t.v)) {
          if (nm === 'inf') return { t: 'num', v: Infinity };
          if (nm === 'yes') return { t: 'num', v: 1 };
          if (nm === 'no' || nm === 'eps') return { t: 'num', v: 0 };
        }
        return parseRef(t);
      }
      E(409, t.p);
    }
    function parseRef(t) {
      var s = sym(t.v); if (!s) E(140, t.p, t.v);
      var r = { t: 'ref', name: lw(t.v), disp: t.v, args: [], suffix: null, p: t.p };
      if (isOp(tok(), '.') && tok().t === 'op') { var save = pos; next(); var sx = tok(); if (sx.t === 'id' && /^(l|m|lo|up|fx)$/i.test(sx.v)) { next(); r.suffix = lw(sx.v); } else pos = save; }
      if (isOp(tok(), '(')) {
        next();
        for (;;) {
          var a = next();
          if (a.t === 'str' || a.t === 'num') {
            var lit = a.t === 'str' ? a.v : src.substr(a.p, a.len), dset = s.dom && s.dom[r.args.length] && setOf(s.dom[r.args.length]);
            if (dset && dset.dims === 1 && !dset.dom.length && !dset.index[lw(lit)]) E(170, a.p, lit);
            r.args.push({ lit: lit });
          } else if (a.t === 'id') {
            var st = setOf(a.v);
            if (!st) E(120, a.p, a.v);
            if (!controlled[lw(a.v)]) E(149, a.p, a.v);
            r.args.push({ idx: lw(a.v) });
          } else E(2, a.p);
          var w = tok(); if (isOp(w, ',')) { next(); continue; } expectOp(')'); break;
        }
      }
      var dims = s.kind === 'alias' ? 1 : s.dims || 0;
      if (s.kind !== 'model' && r.args.length !== dims) E(148, t.p, t.v);
      if (s.kind === 'var' && !r.suffix && !inEq) E(143, t.p, t.v);
      if (s.kind === 'param' && !s.assigned && !inEq && !inLoop) softE(141, t.p, t.v);
      return r;
    }
    var inEq = false, inLoop = 0;

    // ---------- statements ----------
    function statement() {
      ws(); if (pos >= src.length) return false;
      var p = pos, w = readIdent();
      if (!w) { var bt = tok(); E(409, bt.p); }
      var lw0 = lw(w);
      if (lw0 === 'set' || lw0 === 'sets') return declBlock('set'), true;
      if (lw0 === 'scalar' || lw0 === 'scalars') return declBlock('scalar'), true;
      if (lw0 === 'parameter' || lw0 === 'parameters') return declBlock('param'), true;
      if (lw0 === 'table') return tableDecl(), true;
      if (/^(positive|negative|free|binary|integer|sos1|sos2)$/.test(lw0)) { var w2 = readIdent(); if (!w2 || !/^variables?$/i.test(w2)) E(409, p); return declBlock('var', lw0), true; }
      if (lw0 === 'variable' || lw0 === 'variables') return declBlock('var', null), true;
      if (lw0 === 'equation' || lw0 === 'equations') return declBlock('eq'), true;
      if (lw0 === 'alias') {
        expectOp('(', 409); var names = [];
        for (;;) { var ap = tok(); var an = readIdent(); if (!an) E(2, ap.p); names.push({ n: an, p: ap.p }); var sep0 = next(); if (isOp(sep0, ',')) continue; if (isOp(sep0, ')')) break; E(8, sep0.p); }
        if (!eat(';')) E(409, pos);
        if (names.length < 2) E(2, pos);
        var base = null; names.forEach(function (x) { if (!base && setOf(x.n)) base = setOf(x.n); });
        if (!base) E(120, names[0].p, names[0].n);
        names.forEach(function (x) { if (setOf(x.n) === base) return; if (sym(x.n)) E(184, x.p, x.n); declare(x.n, { kind: 'alias', of: lw(base.name) }, x.p); });
        return true;
      }
      if (lw0 === 'model' || lw0 === 'models') {
        var mn = readIdent(); readText(); ws(); if (!eat('/')) E(409, pos);
        var list = []; for (;;) { ws(); if (eat('/')) break; var en = readIdent(); if (!en) E(2, pos); if (lw(en) !== 'all' && !(sym(en) && sym(en).kind === 'eq')) E(140, pos - en.length, en); list.push(lw(en)); ws(); eat(','); }
        eat(';'); declare(mn, { kind: 'model', eqs: list }, p); return true;
      }
      if (lw0 === 'solve') {
        var mdl = readIdent(), sense = null, objv = null, type = null;
        for (var k = 0; k < 3; k++) {
          var kw = lw(readIdent() || '');
          if (/^(minimizing|minimising|min)$/.test(kw)) { if (kw === 'minimising') softE(409, pos); sense = 'min'; objv = readIdent(); }
          else if (/^(maximizing|maximising|max)$/.test(kw)) { if (kw === 'maximising') softE(409, pos); sense = 'max'; objv = readIdent(); }
          else if (kw === 'using') type = lw(readIdent() || '');
          ws(); if (src[pos] === ';') break;
        }
        if (!eat(';')) E(409, pos);
        if (!sym(mdl) || sym(mdl).kind !== 'model') E(140, p, mdl);
        if (!objv || !sym(objv)) E(140, p, objv || '?');
        stmts.push({ t: 'solve', model: lw(mdl), sense: sense, obj: lw(objv), type: type, line: lineOf(p) }); return true;
      }
      if (lw0 === 'display') {
        var items = [];
        for (;;) { var dt = next(); if (dt.t === 'str') { items.push({ str: dt.v }); } else if (dt.t === 'id') { var ds = sym(dt.v); if (!ds) E(140, dt.p, dt.v); if (ds.kind === 'model') E(409, dt.p, dt.v); var it = { name: lw(dt.v), disp: dt.v, suffix: null }; if (isOp(tok(), '.')) { next(); var sxt = next(); if (sxt.t !== 'id' || !/^(l|m|lo|up)$/i.test(sxt.v)) E(409, sxt.p); it.suffix = lw(sxt.v); }
            else if (ds.kind === 'var' || ds.kind === 'eq') E(143, dt.p, dt.v);
            if (ds.kind === 'param' && !ds.assigned) softE(141, dt.p, dt.v); items.push(it); } else E(409, dt.p);
          var sep = next(); if (isOp(sep, ',')) continue; if (isOp(sep, ';')) break; E(409, sep.p); }
        stmts.push({ t: 'display', items: items, line: lineOf(p) }); return true;
      }
      if (lw0 === 'option' || lw0 === 'options') { skipToSemi(); return true; }
      if (/^(loop|for|while|repeat|if|file|files|put|putclose|execute|execute_unload|abort)$/.test(lw0) && !sym(w)) { // skip the whole construct (balanced parentheses)
        var depth = 0; while (pos < src.length) { var ch0 = src[pos++]; if (ch0 === '(') depth++; else if (ch0 === ')') depth--; else if (ch0 === ';' && depth <= 0) break; }
        softE(302, p, w); return true;
      }
      // equation definition or assignment
      var s = sym(w); if (!s) E(140, p, w);
      if (s.kind === 'eq') return eqDef(s, p), true;
      if (s.kind === 'param' || s.kind === 'var' || s.kind === 'set') return assign(s, p), true;
      E(409, p);
    }
    function eqDef(s, p) {
      var dom = [];
      ws(false);
      if (src[pos] === '(') { pos++; for (;;) { var t = next(); if (t.t !== 'id' || !setOf(t.v)) E(120, t.p, t.v); dom.push(t.v); var w = next(); if (isOp(w, ',')) continue; if (isOp(w, ')')) break; E(8, w.p); } }
      var specs = dom.map(function (d) { return { set: setOf(d), names: [d], plain: true, p: p }; });
      specs.forEach(bind);
      var cond = null;
      if (isOp(tok(), '$')) { next(); cond = parseDollarArg(); }
      var t2 = tok();
      if (!isOp(t2, '..')) { specs.forEach(unbind); E(36, t2.p); }
      next();
      var badDim = dom.length !== s.dims; if (badDim) softE(148, p, s.name);
      inEq = true;
      try {
        var lhs = parseExpr(), op = next();
        if (!(op.t === 'op' && /^=[elgn]=$/.test(op.v))) E(37, op.p);
        var rhs = parseExpr(), end = tok();
        if (!isOp(end, ';')) E(409, end.p);
        next();
      } finally { inEq = false; specs.forEach(unbind); }
      if (badDim) return;
      if (s.def) E(184, p, s.name);
      s.def = { specs: specs, cond: cond, lhs: lhs, op: op.v, rhs: rhs, line: lineOf(p) };
    }
    function assign(s, p) {
      var suffix = null;
      if (src[pos] === '.') { pos++; suffix = lw(readIdent() || ''); if (!/^(l|lo|up|fx|m)$/.test(suffix)) E(409, pos); }
      else if (s.kind === 'var') E(143, p, s.name);
      var targs = [], specs = [];
      ws(false);
      if (src[pos] === '(') {
        pos++;
        for (;;) {
          var t = next();
          if (t.t === 'str' || t.t === 'num') {
            var lit = t.t === 'str' ? t.v : src.substr(t.p, t.len), dset = s.dom && s.dom[targs.length] && setOf(s.dom[targs.length]);
            if (dset && dset.dims === 1 && !dset.dom.length && !dset.index[lw(lit)]) E(170, t.p, lit); // static root set: compile-time domain check
            targs.push({ lit: lit });
          }
          else if (t.t === 'id' && setOf(t.v)) { targs.push({ idx: lw(t.v) }); specs.push({ set: setOf(t.v), names: [t.v], plain: true, p: t.p }); }
          else if (t.t === 'id') E(120, t.p, t.v);
          else E(2, t.p);
          var w = next(); if (isOp(w, ',')) continue; if (isOp(w, ')')) break; E(8, w.p);
        }
      }
      if (targs.length !== (s.dims || 0)) E(148, p, s.name);
      specs.forEach(bind);
      var cond = null;
      try {
        if (isOp(tok(), '$')) { next(); cond = parseDollarArg(); }
        var eq = next(); if (!isOp(eq, '=')) E(isOp(eq, '..') ? 409 : 36, eq.p);
        var rhs = s.kind === 'set' ? parseCond() : parseCond();
        if (!isOp(tok(), ';')) E(409, tok().p);
        next();
      } finally { specs.forEach(unbind); }
      if (s.kind === 'param') s.assigned = true;
      stmts.push({ t: 'assign', sym: lw(s.name), suffix: suffix, targs: targs, specs: specs, cond: cond, rhs: rhs, line: lineOf(p) });
    }

    // ---------- compile ----------
    while (pos < src.length) {
      try { if (!statement()) break; }
      catch (ex) {
        if (!ex || !ex.gamsErr) { var ip = Math.min(pos, src.length); errors.push({ code: 409, line: lineOf(ip), col: colOf(ip), msg: ERR[409], sym: '' }); }
        inEq = false; inCond = 0; inLoop = 0; controlled = {}; skipToSemi();
      }
    }
    if (!errors.length) Object.keys(syms).forEach(function (k) { var s = syms[k]; if (s.kind === 'eq' && !s.def) errors.push({ code: 71, line: s.line, col: 1, msg: ERR[71], sym: s.name }); });

    function listing() {
      var o = [];
      o.push({ c: 'muted', s: '--- Job cook.gms Start ' + new Date().toLocaleTimeString() });
      o.push({ c: '', s: '--- Compiling cook.gms (' + lines.length + ' lines)' });
      return o;
    }
    out = listing();
    if (errors.length) {
      errors.sort(function (a, b) { return a.line - b.line; });
      errors.forEach(function (e) {
        var srcLine = (srcIn.replace(/\r/g, '').split('\n')[e.line - 1] || '');
        out.push({ c: 'err', s: '*** Error ' + e.code + ' in cook.gms line ' + e.line + (e.sym ? '  (symbol: ' + e.sym + ')' : '') + '\n     ' + e.msg });
        out.push({ c: 'err', s: '  ' + String(e.line).padStart(4) + '  ' + srcLine + '\n****  ' + ' '.repeat(Math.max(0, e.col - 1)) + '$' + e.code });
      });
      if (stmts.some(function (s) { return s.t === 'solve'; })) out.push({ c: 'err', s: '*** Error 257: ' + ERR[257] });
      out.push({ c: 'err', s: '--- Compilation errors: ' + errors.length + '. The first message is usually the important one (W3).' });
      return { ok: false, out: out, errors: errors, syms: syms, solve: null };
    }

    // ---------- execution ----------
    function evalSpec(spec, cond, env, cb) {
      (function rec(k) {
        if (k === spec.length) { guard(); if (!cond || truthy(val(cond, env))) cb(); return; }
        var sp = spec[k];
        sp.set.tuples.forEach(function (tp) {
          sp.names.forEach(function (n, j) { env[lw(n)] = tp[j]; });
          rec(k + 1);
        });
        sp.names.forEach(function (n) { delete env[lw(n)]; });
      })(0);
    }
    function lin(c, t) { return { c: c || 0, t: t || {} }; }
    function isConst(a) { for (var k in a.t) return false; return true; }
    function add(a, b, s) { var r = lin(a.c + s * b.c, {}), k; for (k in a.t) r.t[k] = a.t[k]; for (k in b.t) r.t[k] = (r.t[k] || 0) + s * b.t[k]; return r; }
    function scale(a, f) { var r = lin(a.c * f, {}); for (var k in a.t) r.t[k] = a.t[k] * f; return r; }
    function truthy(a) { return Math.abs(a.c) > 1e-12 || !isConst(a); }
    function labelsOf(r, env) { return r.args.map(function (a) { return a.lit !== undefined ? a.lit : env[a.idx]; }); }
    var runErr = null;
    var curLine = null;
    function RE(code, line, symn) { runErr = { code: code, line: line || curLine, col: 1, msg: ERR[code], sym: symn || '' }; throw { gamsRun: runErr }; }
    function uniform(lo, hi) { rngSeed = (rngSeed * 1103515245 + 12345) % 2147483648; return lo + (hi - lo) * (rngSeed / 2147483648); }
    function val(n, env) {
      switch (n.t) {
        case 'num': return lin(n.v);
        case 'neg': return scale(val(n.a, env), -1);
        case 'bin':
          var a = val(n.a, env), b = val(n.b, env);
          if (n.op === '+') return add(a, b, 1); if (n.op === '-') return add(a, b, -1);
          if (n.op === '*') { if (isConst(a)) return scale(b, a.c); if (isConst(b)) return scale(a, b.c); RE(300, n.p); }
          if (n.op === '/') { if (!isConst(b)) RE(300); return scale(a, 1 / b.c); }
          if (!isConst(a) || !isConst(b)) RE(300); return lin(Math.pow(a.c, b.c));
        case 'dollar': return truthy(val(n.c, env)) ? val(n.a, env) : lin(0);
        case 'cmp': var x = val(n.a, env).c, y = val(n.b, env).c; return lin({ lt: x < y, le: x <= y, gt: x > y, ge: x >= y, ne: x !== y, eq: x === y }[n.op] ? 1 : 0);
        case 'and': return lin(truthy(val(n.a, env)) && truthy(val(n.b, env)) ? 1 : 0);
        case 'or': return lin(truthy(val(n.a, env)) || truthy(val(n.b, env)) ? 1 : 0);
        case 'xor': return lin(truthy(val(n.a, env)) !== truthy(val(n.b, env)) ? 1 : 0);
        case 'not': return lin(truthy(val(n.a, env)) ? 0 : 1);
        case 'ord': return lin(setOf(n.name).index[lw(env[lw(n.name)])] || 0);
        case 'card': return lin(setOf(n.name).tuples.length);
        case 'fn': var v = n.args.map(function (q) { var r = val(q, env); if (!isConst(r)) RE(300); return r.c; });
          return lin({ abs: Math.abs(v[0]), sqrt: Math.sqrt(v[0]), exp: Math.exp(v[0]), log: Math.log(v[0]), round: Math.round(v[0]), floor: Math.floor(v[0]), ceil: Math.ceil(v[0]), min: Math.min.apply(null, v), max: Math.max.apply(null, v), power: Math.pow(v[0], v[1]), sqr: v[0] * v[0], mod: v[0] % v[1], sign: v[0] > 0 ? 1 : v[0] < 0 ? -1 : 0, uniform: n.name === 'uniform' ? uniform(v[0], v[1]) : 0 }[n.name]);
        case 'sum':
          var acc = n.fn === 'prod' ? lin(1) : n.fn === 'smin' ? lin(Infinity) : n.fn === 'smax' ? lin(-Infinity) : lin(0), e2 = Object.assign({}, env);
          evalSpec(n.spec, n.cond, e2, function () {
            var b2 = val(n.body, e2);
            if (n.fn === 'sum') acc = add(acc, b2, 1);
            else { if (!isConst(b2)) RE(300); acc = lin(n.fn === 'prod' ? acc.c * b2.c : n.fn === 'smin' ? Math.min(acc.c, b2.c) : Math.max(acc.c, b2.c)); }
          });
          return acc;
        case 'ref':
          var s = syms[n.name], labs = labelsOf(n, env);
          if (s.kind === 'alias') s = syms[s.of];
          if (s.kind === 'set') return lin(labs.length ? (s.members[key(labs)] ? 1 : 0) : s.tuples.length);
          if (s.kind === 'param') { if (!s.assigned) RE(66, null, s.name); return lin(s.data[key(labs)] || 0); }
          if (s.kind === 'var') {
            var k = n.name + '(' + key(labs) + ')';
            if (!n.suffix) { var t = {}; t[k] = 1; varCols[k] = { sym: s, labs: labs }; return lin(0, t); }
            if (n.suffix === 'l') return lin(s.l[key(labs)] || 0);
            if (n.suffix === 'm') return lin(s.m[key(labs)] || 0);
            var bb = bounds(s, labs); return lin(n.suffix === 'lo' ? bb[0] : bb[1]);
          }
          if (s.kind === 'eq') return lin(n.suffix === 'm' ? s.m[key(labs)] || 0 : s.l[key(labs)] || 0);
          RE(140);
      }
    }
    function bounds(s, labs) {
      var d = { positive: [0, Infinity], negative: [-Infinity, 0], free: [-Infinity, Infinity], binary: [0, 1], integer: [0, Infinity], sos1: [0, Infinity], sos2: [0, Infinity] }[s.type] || [-Infinity, Infinity];
      var o = s.b[key(labs)]; return [o && o.lo !== undefined ? o.lo : d[0], o && o.up !== undefined ? o.up : d[1]];
    }
    var varCols = {};
    function fmt(v) { if (v === Infinity) return '+INF'; if (v === -Infinity) return '-INF'; var r = Math.round(v * 1000) / 1000; return r.toFixed(3); }
    function doSolve(st) {
      var mdl = syms[st.model], eqs = mdl.eqs.indexOf('all') >= 0 ? Object.keys(syms).filter(function (k) { return syms[k].kind === 'eq'; }) : mdl.eqs;
      var objS = syms[st.obj];
      if (!st.sense) RE(256, st.line);
      if (!objS || objS.kind !== 'var' || objS.dims !== 0 || objS.type !== 'free') RE(301, st.line, st.obj);
      varCols = {}; var rows = [];
      eqs.forEach(function (en) {
        var e = syms[en], env = {};
        evalSpec(e.def.specs, e.def.cond, env, function () {
          var L = val(e.def.lhs, env), R = val(e.def.rhs, env), d = add(L, R, -1);
          rows.push({ eq: e, labs: e.def.specs.map(function (sp) { return env[lw(sp.names[0])]; }), t: d.t, b: -d.c, op: { '=e=': '=', '=l=': '<=', '=g=': '>=' }[e.def.op] });
        });
      });
      var objKey = st.obj + '()'; varCols[objKey] = { sym: objS, labs: [] };
      var keys = Object.keys(varCols), col = {}; keys.forEach(function (k, i) { col[k] = i; });
      if (rows.length * keys.length > 4000000 || now() > deadline) RE(303, st.line);
      guard(rows.length * keys.length / 50);
      var hasInt = keys.some(function (k) { return /^(binary|integer)$/.test(varCols[k].sym.type); });
      if (hasInt && st.type === 'lp') RE(65, st.line, keys.filter(function (k) { return /^(binary|integer)$/.test(varCols[k].sym.type); })[0].split('(')[0]);
      var P = { sense: st.sense, c: keys.map(function (k) { return k === objKey ? 1 : 0; }), A: [], ops: [], b: [], lb: [], ub: [], int: [] };
      rows.forEach(function (r) { var a = new Array(keys.length).fill(0); for (var k in r.t) a[col[k]] += r.t[k]; P.A.push(a); P.ops.push(r.op); P.b.push(r.b); });
      keys.forEach(function (k) { var b = bounds(varCols[k].sym, varCols[k].labs); P.lb.push(b[0]); P.ub.push(b[1]); P.int.push(st.type === 'mip' && /^(binary|integer)$/.test(varCols[k].sym.type)); });
      var SV = getSolver(), left = Math.max(1, deadline - now());
      var R = st.type === 'mip' ? SV.solve(P, { nodeLimit: nodeLimit, timeLimitMs: left, onNode: function () { if (now() > deadline + 50) RE(303, st.line); } }) : SV.solveLP(P);
      if (R.status === 'limit' && !R.x) R = { status: 'limit', x: null, obj: null, tree: R.tree };
      var okX = (R.status === 'optimal' || R.status === 'limit') && R.x;
      var nInt = P.int.filter(Boolean).length;
      out.push({ c: 'ok', s: '\n               S O L V E      S U M M A R Y\n\n     MODEL   ' + (mdl.name + ' ').padEnd(20) + 'OBJECTIVE  ' + objS.name + '\n     TYPE    ' + (st.type || 'lp').toUpperCase().padEnd(20) + 'DIRECTION  ' + (st.sense === 'max' ? 'MAXIMIZE' : 'MINIMIZE') + '\n     SOLVER  RC-' + (nInt ? 'B&B' : 'Simplex').padEnd(15) + 'FROM LINE  ' + st.line + '\n' });
      var stat = R.status === 'optimal' ? '1 Optimal' : R.status === 'limit' ? (R.x ? '8 Integer Solution (limit reached, best found)' : '14 No Solution Returned (limit reached)') : R.status === 'infeasible' ? (nInt ? '10 Integer Infeasible' : '4 Infeasible') : R.status === 'unbounded' ? '3 Unbounded' : '14 No Solution Returned';
      out.push({ c: R.status === 'optimal' ? 'ok' : 'err', s: '**** SOLVER STATUS     1 Normal Completion\n**** MODEL STATUS      ' + stat + (okX ? '\n**** OBJECTIVE VALUE  ' + fmt(R.obj).padStart(16) : '') + '\n     ' + rows.length + ' single equations, ' + keys.length + ' single variables' + (nInt ? ', ' + nInt + ' discrete' : '') });
      lastSolve = { status: R.status, obj: okX ? R.obj : null, gap: R.gap, bound: R.bound, type: st.type, sense: st.sense, model: mdl.name, rows: rows.length, cols: keys.length, tree: R.tree ? R.tree.length : 0 };
      if (!okX) return;
      keys.forEach(function (k, i) { var vc = varCols[k]; vc.sym.l[key(vc.labs)] = R.x[i]; });
      // equation marginals: LP duals (for MIP: duals of the final LP with integers fixed)
      var duals = R.duals;
      if (!duals && st.type === 'mip') { var Q = JSON.parse(JSON.stringify(P)); Q.lb = P.lb.map(function (l, i) { return P.int[i] ? R.x[i] : l; }); Q.ub = P.ub.map(function (u, i) { return P.int[i] ? R.x[i] : u; }); Q.lb = Q.lb.map(function (v) { return v === null ? -Infinity : v; }); Q.ub = Q.ub.map(function (v) { return v === null ? Infinity : v; }); var R2 = SV.solveLP(Q); duals = R2.duals || []; }
      rows.forEach(function (r, i) { var lv = 0; for (var k in r.t) lv += r.t[k] * R.x[col[k]]; r.eq.l[key(r.labs)] = lv; r.eq.m[key(r.labs)] = duals ? duals[i] || 0 : 0; });
      keys.forEach(function (k, j) { var rc = P.c[j]; rows.forEach(function (r, i) { rc -= (duals ? duals[i] || 0 : 0) * (r.t[k] ? r.t[k] : 0); }); var vc = varCols[k]; vc.sym.m[key(vc.labs)] = Math.abs(rc) < 1e-9 ? 0 : Math.round(rc * 1e6) / 1e6; });
    }
    function checkRun(labs, s) { labs.forEach(function (l, k) { var d = s.dom[k] && setOf(s.dom[k]); if (d && !d.index[lw(l)] && d.dims === 1) RE(170, null, l); }); }
    function doAssign(st) {
      var s = syms[st.sym], env = {};
      evalSpec(st.specs, null, env, function () {
        if (st.cond && !truthy(val(st.cond, env))) return;
        var labs = st.targs.map(function (a) { return a.lit !== undefined ? a.lit : env[a.idx]; }), v = val(st.rhs, env);
        if (!isConst(v)) RE(300, st.line);
        if (s.kind === 'param') { if (s.dom.length) checkRun(labs, s); s.data[key(labs)] = v.c; s.assigned = true; }
        else if (s.kind === 'set') {
          if (v.c) { if (s.dom.length) checkRun(labs, s); addTuple(s, labs); }
          else if (s.members[key(labs)]) { delete s.members[key(labs)]; s.tuples = s.tuples.filter(function (t) { return key(t) !== key(labs); }); s.index = {}; s.tuples.forEach(function (t, i) { if (t.length === 1) s.index[lw(t[0])] = i + 1; }); }
        }
        else if (s.kind === 'var') { var o = s.b[key(labs)] = s.b[key(labs)] || {}; if (st.suffix === 'fx') { o.lo = o.up = v.c; } else if (st.suffix === 'lo') o.lo = v.c; else if (st.suffix === 'up') o.up = v.c; else if (st.suffix === 'l') s.l[key(labs)] = v.c; }
      });
    }
    function doDisplay(st) {
      st.items.forEach(function (it) {
        var ln = '----   ' + String(st.line).padStart(4) + ' ';
        if (it.str) return out.push({ c: '', s: ln + it.str });
        var s = syms[it.name]; if (s.kind === 'alias') s = syms[s.of];
        var kind = s.kind === 'var' ? 'VARIABLE' : s.kind === 'eq' ? 'EQUATION' : s.kind === 'set' ? 'SET' : 'PARAMETER';
        var head = ln + kind + ' ' + s.name + (it.suffix ? '.' + it.suffix.toUpperCase() : ''), text = s.text ? '  ' + s.text : '';
        if (s.kind === 'set') return out.push({ c: '', s: head + text + '\n\n' + (s.tuples.length ? s.tuples.map(function (t) { return t.join('.'); }).join(',    ') : '( EMPTY )') });
        var dims = s.dims || 0;
        function get(labs) {
          var k = key(labs);
          if (s.kind === 'param') return s.data[k] || 0;
          if (it.suffix === 'm') return s.m[k] || 0;
          if (s.kind === 'var' && (it.suffix === 'lo' || it.suffix === 'up')) { var bb = bounds(s, labs); return it.suffix === 'lo' ? bb[0] : bb[1]; }
          return s.l[k] || 0;
        }
        if (dims === 0) return out.push({ c: '', s: head.padEnd(32) + '=  ' + fmt(get([])).padStart(12) + text });
        // all label tuples in set (domain) order
        var doms = s.dom.map(function (d) { var st2 = setOf(d); return st2 && st2.dims === 1 ? st2.tuples.map(function (t) { return t[0]; }) : null; });
        var labsList = [];
        if (!doms.every(Boolean)) { var store = s.kind === 'param' ? s.data : it.suffix === 'm' ? s.m : s.l; labsList = Object.keys(store).map(function (k) { return k.split(''); }); doms = doms.map(function (d, k) { var seen = {}, o = []; labsList.forEach(function (l) { if (!seen[l[k]]) { seen[l[k]] = 1; o.push(l[k]); } }); return d || o; }); }
        else (function rec(k, acc) { if (k === dims) { labsList.push(acc); return; } doms[k].forEach(function (l) { rec(k + 1, acc.concat([l])); }); })(0, []);
        var nz = labsList.filter(function (l) { var v = get(l); return v !== 0 && !(Math.abs(v) < 1e-9); });
        if (!nz.length) return out.push({ c: '', s: head + text + '\n\n                    ( ALL       0.000 )' });
        if (dims === 1) {
          var w = Math.max.apply(null, nz.map(function (l) { return l[0].length; })), vw = Math.max.apply(null, nz.map(function (l) { return fmt(get(l)).length; })), cells = nz.map(function (l) { return l[0].padStart(w) + ' ' + fmt(get(l)).padStart(vw); }), rowsTxt = [];
          for (var q = 0; q < cells.length; q += 4) rowsTxt.push(cells.slice(q, q + 4).join(',    '));
          return out.push({ c: '', s: head + text + '\n\n' + rowsTxt.join(',\n') });
        }
        // 2-D (and more): rows = all but last index, columns = last index, both in set order
        var rowsL = [], colsL = [], seenR = {}, seenC = {};
        nz.forEach(function (l) { var r = l.slice(0, -1).join('.'); if (!seenR[r]) { seenR[r] = 1; rowsL.push(r); } seenC[lw(l[l.length - 1])] = 1; });
        doms[dims - 1].forEach(function (c) { if (seenC[lw(c)]) colsL.push(c); });
        var rw = Math.max(8, Math.max.apply(null, rowsL.map(function (r) { return r.length; })) + 2), cw = Math.max(12, Math.max.apply(null, colsL.map(function (c) { return c.length + 2; })));
        var t = head + text + '\n\n';
        for (var c0 = 0; c0 < colsL.length; c0 += 6) { // GAMS wraps wide tables into column blocks
          var blk = colsL.slice(c0, c0 + 6);
          t += (c0 ? '\n    +   ' : '').padEnd(rw) + blk.map(function (c) { return c.padStart(cw); }).join('') + '\n\n';
          rowsL.forEach(function (r) { var cellsR = blk.map(function (c) { var v = get(r.split('.').concat([c])); return (v && Math.abs(v) > 1e-9 ? fmt(v) : '').padStart(cw); }); if (cellsR.join('').trim()) t += r.padEnd(rw) + cellsR.join('') + '\n'; });
        }
        out.push({ c: '', s: t.replace(/\n+$/, '') });
      });
    }
    out.push({ c: '', s: '--- Executing' });
    try {
      stmts.forEach(function (st) {
        curLine = st.line;
        if (st.t === 'solve') { out.push({ c: 'muted', s: '--- Generating ' + (st.type || 'lp').toUpperCase() + ' model ' + syms[st.model].name }); doSolve(st); }
        else if (st.t === 'assign') doAssign(st);
        else if (st.t === 'display') doDisplay(st);
      });
    } catch (ex) {
      var e = ex && ex.gamsRun ? ex.gamsRun : { code: 0, line: curLine, col: 1, msg: 'Internal interpreter error: ' + (ex && ex.message ? ex.message : String(ex)), sym: '' };
      out.push({ c: 'err', s: '*** Error ' + e.code + (e.line ? ' (line ' + e.line + ')' : '') + (e.sym ? '  symbol "' + e.sym + '"' : '') + '\n     ' + e.msg });
      if (e.code === 65 || e.code === 66) out.push({ c: 'err', s: '*** Error 256: ' + ERR[256] });
      return { ok: false, out: out, errors: [e], syms: syms, solve: lastSolve };
    }
    out.push({ c: 'muted', s: '--- Job cook.gms Stop' });
    return { ok: true, out: out, errors: [], syms: syms, solve: lastSolve };
  }

  // helpers for lesson checks
  function level(res, name, labels) { var s = res.syms[String(name).toLowerCase()]; if (!s) return undefined; return s.l[(labels || []).map(function (l) { return String(l).toLowerCase(); }).join('\u0001')] || 0; }
  function marginal(res, name, labels) { var s = res.syms[String(name).toLowerCase()]; if (!s) return undefined; return s.m[(labels || []).map(function (l) { return String(l).toLowerCase(); }).join('\u0001')] || 0; }
  return { run: run, level: level, marginal: marginal };
})();
RC.gams = RC.gams || {}; RC.gams.interpreter = GAMS;
if (typeof module !== 'undefined') module.exports = GAMS;
