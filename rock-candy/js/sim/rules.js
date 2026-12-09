/* ROCK CANDY — sim/rules.js: rule constants by version (design/03_simulation.md, M0 subset).
   RULES[v] is frozen; never edit a released version, add RULES[v+1] instead (06_tech §determinism).
   Units: money cents, quantities dag (10 g), heat in TENTHS (state heat 0..1000 = 03's 0..100),
   quality / reliability in per mille. Rates that are not money or quantities keep 03's real values. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.rules = (function () {
  'use strict';

  function content() {
    if ((!RC.content || !RC.content.catalogue || !RC.content.county) && typeof require !== 'undefined') {
      require('../content/catalogue.js'); require('../content/county.js');
    }
    return RC.content;
  }

  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.keys(o).forEach(function (k) { deepFreeze(o[k]); });
    }
    return o;
  }

  function build1() {
    var C = content(), cat = C.catalogue, m0 = C.m0;
    var P0 = {}, eta = {};
    m0.products.forEach(function (p) { P0[p] = cat.product(p).P0; eta[p] = cat.product(p).eta; });
    var m = {};
    m0.territories.forEach(function (j) { m[j] = C.county.node(j).m; });
    return {
      v: 1,
      scenario: 'm0',
      products: m0.products.slice(),            // ['HC','BR']
      ingredients: m0.ingredients.slice(),      // ['SUG','CS','FC'] (+ by-product SYR)
      items: ['HC', 'BR', 'SUG', 'CS', 'FC', 'SYR'],   // inventory keys, fixed order
      territories: m0.territories.slice(),      // ['N1','N3','N4','N12']
      hub: m0.hub,                              // 'N11' pass-through only
      kitchenNode: m0.kitchenNode,              // 'N5'
      invNodes: ['N1', 'N3', 'N4', 'N5', 'N11', 'N12'],   // nodes that hold inventory (county order)
      season: { weeks: 12, halloween: 8, thanksgiving: 12 },

      // --- start (03 §2.5, §9) -------------------------------------------------------------
      start: { cash: 1000000, heat: 0, rep: 900, brand: 0,   // $10 000; R = 0.9; b = 0
               kitchens: [{ id: 'K1', kind: 'FREEZER', node: 'N5' }],
               fleet: [{ id: 'V1', kind: 'VAN', node: 'N5' }] },

      // --- buying (03 §1.2; M0: no price breaks, no order fee) -----------------------------
      // buy[item][src] = { price cents/kg, capDag per player per week (null = unlimited) }
      buy: {
        SUG: { legal: { price: 300, capDag: 4000 },                         // ration 40 kg at $3.00
               smugA: { price: 700, capDag: 80000, marketCapDag: 120000 } }, // flat = 03's first tier $7.00/kg
        CS:  { grocery: { price: 220, capDag: 6000 } },                     // 60 kg/wk at $2.20
        FC:  { grocery: { price: 4500, capDag: null } }                     // $45.00/kg
      },
      blackHeatPer100kg: 5,          // tenths: +0.5 heat per 100 kg black-market sugar

      // --- cooking -------------------------------------------------------------------------
      energyPerStoveH: 600,          // $6 per stove hour
      wagePerLabourH: 2500,          // $25 per crew hour used
      packPerKg: { HC: 50, BR: 50 }, // $0.50/kg produced
      byproduct: { BR: { item: 'SYR', qty: 600, substitutes: 'CS' } },     // 6 kg per BR batch (decision §10.3)
      kitchens: {
        // FREEZER = the ice-cream truck, 03's RV kitchen stats (decision §9.2)
        FREEZER: { name: 'The Freezer (ice-cream truck)', stoveH: 30, labourH: 40, tanks: 2, q: 700, fixed: 30000,
                   value: 800000, heatBase: 10, heatPerWeek: 1, heatCap: 20, mobile: true,
                   sites: ['N4', 'N5', 'N9', 'N11'], relocatePerKm: 80, relocateCapLoss: 0.2 }
      },
      tankWeeks: 1,                  // BR cooked in week w is sellable from w+1
      rush: { utilPm: 900, penalty: 30 },    // stove utilisation > 90 % -> q − 0.03

      // --- vehicles and transport (03 §2.3) -------------------------------------------------
      vehicles: {
        VAN: { name: 'Van', fixed: 15000, value: 600000, capDag: 30000, crates: 30, perKm: 80, speed: 1.0, heatMul: 1.0, maxDriveMin: 600 }
      },
      driverPerH: 2500,
      // M0 freight is proportional (teaching-first, ROCK_CANDY_DESIGN §10): every kg pays c_ij = rate × road km (cents/kg,
      // rounded to whole cents per kg), exactly the cost in the Hitchcock tableau. Van runs still drive (heat, map), but
      // the bill is Σ kg × c_ij. Counting vans (N = ⌈Q/K⌉, fixed charge per run) is the M1 lesson.
      freight: { centsPerKgKm: 10 },
      local: { km: 5, kmh: 30, heat: 5, stopPm: 5 },

      // --- market (03 §4) -------------------------------------------------------------------
      P0: P0,                                   // cents/kg
      priceBounds: { lo: 0.3, hi: 3.0 },        // plan prices clamped to [ceil(0.3·P0), floor(3·P0)]
      market: { rho: 2.0, theta: 0.5, lambdaS: 0.6, qRef: 750, maxPasses: 5,
                npc: { priceFrac: 1.10, q: 550, rep: 1000, brand: 0.8, capFrac: 0.25 },
                reliability: { keep: 0.7, fill: 0.3 },
                brand: { up: 0.15, upFill: 0.8, down: 0.30, max: 1.2 } },

      // --- heat (03 §5.1; raids disabled in M0) ---------------------------------------------
      heat: { max: 1000, deltaPm: 700, eta: eta, m: m,
              cornerTenthsPerKg: 0,     // master §10.2: unsold stock carries no heat (03 §5.1 had 0.01/kg = 0.1 tenths)
              stopHeat: 50, dirtyFree: 2000000, raids: false },

      // --- money ----------------------------------------------------------------------------
      fixedPerWeek: 45000,          // FREEZER $300 + van $150
      loanRatePct: 10,              // negative cash -> emergency loan at 10 %/wk
      netWorth: { assetFrac: 0.5 }  // 50 % of facility + vehicle value; inventory at ingredient cost
    };
  }

  var cache = {};
  function get(v) {
    v = v || 1;
    if (v !== 1) throw new Error('rules: unknown version ' + v);
    if (!cache[v]) cache[v] = deepFreeze(build1());
    return cache[v];
  }

  return { get: get, latest: 1 };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.rules;
