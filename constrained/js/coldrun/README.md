# Cold Run generators

Cold Run gives the player a plain task, the full toolbox and no hints, then marks every item when the work is handed in. `core.js` holds the framework. Each topic group has one file `js/coldrun/<group>.js` that calls `ColdRun.register`. To wire a new file in, add a `<script>` tag for it to `index.html` after `core.js` (and before `main.js`). `tests/coldrun.test.js` finds new files on its own.

Public build: never use the blocked word for tests/assessments in any file (the test greps for it). Use neutral names, write your own prose, and give units everywhere.

## API

```js
ColdRun.register({
  id: 'transport-nwc', topic: 'Transport', title: 'North-west corner start',
  tools: ['table', 'answers'],            // the tools the task really needs (for information only; the player may pick any tool)
  gen(rng, classic) -> inst,              // classic=true: the fixed instance from the episodes; otherwise perturb the data with rng
  statement(inst) -> html,                // plain task, data tables with units, no hints
  solve(inst) -> sol,                     // reuse G.modes.*.core / ORSolver / CVRPKit; must be deterministic
  check(inst, work, sol) -> M.score(items),
  perfectWork(sol) -> work,               // the full-marks work; drives the "model solution" view and ColdRun.fill(k)
  // optional, these feed the tools:
  answers(inst) -> [{key, label, unit}],  // Answer fields
  board(inst) -> {palette:[tokens], lines:[line labels]},  // Token board (omit lines = the player adds free lines)
  sketch(inst) -> {nodes:{id:[x,y] in 0..1}, edges:[[a,b,label]], directed, extra(P) -> svg},  // Graph sketch; P([x,y]) -> svg coords
  explain(inst, sol) -> html              // short text shown above the model solution
})
```

`ColdRun.rng(seed)` returns a seeded PRNG `r()` in [0,1), plus `r.int(lo,hi)` (inclusive), `r.pick(arr)`, `r.shuffle(arr)` and `r.seed`. The same seed always gives the same task. Keep `inst` and `sol` JSON-safe: the test compares them with `JSON.stringify`.

## `work` shape (always complete; closed tools are empty)

```js
{
  tables:  [{head:['fixed','A',...], rows:[['C','∞',...], ...]}],   // every cell is a string, in the player's column order
  tokens:  [{label:'Objective', items:['min','Σ(i,j)∈A','c_ij','x_ij']}, ...],
  graph:   {edges:[['C','G'], ...] /* in click order */, nodes:['A', ...]},
  tree:    [{id:0, parent:null, fix:'', F:'12.5', status:'branch'|'prune-bound'|'prune-infeasible'|'incumbent'|''}, ...],
  answers: {key: 'string typed by the player'}
}
```

Find your table by its headers (`M.findTable`), not by its position. If it is missing, still return **every** item, marked ✗ with the reason "work missing". `max` must not depend on the work.

## Marking helpers (`ColdRun.M`)

| helper | use |
|---|---|
| `num(s)` | `'3/4'`, `'−2'`, `'1,5'`, `'€1,500'`, `'12 km'`, `'∞'` → number (`NaN` if unreadable) |
| `numEq(got, exp, tol=1e-6)` | relative tolerance; fractions and decimals are equal |
| `label(s)`, `labelEq(got, exp, {marks:false})` | `'4 (G) *'` → `{v:4, pred:'G', marks:'*'}`; marks are sorted from `*!|` |
| `findTable(work, ['A','B'])` | → `{rows, col(name), get(row, name)}`; empty rows are dropped, headers match case-insensitively |
| `matchRows(got, exp, sim, ordered)` | expected row → index of the matching row in `got` (or −1); unordered = greedy on `sim(gotRow, expRow)` |
| `lin(tokens)` | explicit row → `{c:{var:coef}, op:'='|'<='|'>='|null, rhs}` (both sides allowed); `null` if it is not linear |
| `rowEq(a, b)` | the same row up to a factor (a negative factor flips ≤/≥) |
| `seqEq(tokens, ['min Σ(i,j)∈A c_ij x_ij', ...])` | symbolic lines; `·` is ignored |
| `line(work, label)` | the items of the token line with that label (`[]` if there is none) |
| `path(s, ids)`, `graphPath(work, start, directed)` | `'C-G-A'` / `'C → G'` / `'CGA'` → id array; a path from the marked edges |
| `item(label, ok, expected, got, why, pts=1)`, `score(items)` | build the result; `why` is one line that teaches |

If the method allows ties or other orders, accept every valid choice. `paths.js` shows one way: the Dijkstra checker replays the method and follows the player's pick whenever it is a valid tie.

## Checklist

- [ ] `gen` covers the classic instance (`classic=true`) and fresh seeds; reject degenerate draws (for example, an infeasible case) inside `gen` by drawing again from the same rng.
- [ ] `solve` reuses existing cores and is not a new solver.
- [ ] `perfectWork(sol)` scores full marks for the classic instance and seeds 1..20.
- [ ] Every table cell, answer and token line in `perfectWork` is checked by **exactly one** item. The test corrupts each one and expects exactly one ✗. Do not put unchecked columns (such as an iteration counter) in `perfectWork`.
- [ ] Empty work scores less than full marks with the same `max`, and does not throw.
- [ ] The statement gives units, defines the notation needed to answer, and contains no hints.
- [ ] Add a `<script>` tag to `index.html` and run `node tests/coldrun.test.js`.
