/* ROCK CANDY — content/catalogue.js: the 8 products and the raw ingredients of design/03_simulation.md §1.
   Units (CONTRACTS_M0 §2): quantities in integer dag (10 g; 1 kg = 100 dag), money in integer cents,
   prices in cents per kg. Model parameters (eps, beta, gamma, eta, crate, a, b) keep 03's real values.
   stoveH / labourH are hours per batch (multiples of 0.5, exact in binary floating point). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.content = RC.content || {};
RC.content.catalogue = (function () {
  'use strict';

  // recipe: dag per batch.  yield: dag per batch.  P0: cents/kg.  pack: packaging cents/kg produced (03 §1.2).
  // eta: sales heat per kg (03 heat units; state heat is stored in tenths).  crate: crates per kg (v_p).
  // a / b: Halloween / Thanksgiving bumps.  rest: 'tank' (BR, 7 days, sellable from w+1) or 'bench' (hours).
  // vc: 03 §6.3 variable cost per batch in cents (non-sugar ingredients at legal prices + energy + packaging + wages);
  //     kept for reference — the M0 sim charges ingredients when bought and energy+packaging+wages when cooked.
  var products = [
    { id: 'HC', name: 'Hard candy',       recipe: { SUG: 1000, CS: 400, FC: 6 },                          stoveH: 1.5, labourH: 2, tankDays: 0, rest: null, restH: 0,  yield: 1250, shelfWk: 52,  P0: 3200, pack: 50,  eps: 1.6, beta: 3.0, gamma: 3,  eta: 0.012, crate: 0.100, a: 0.6, b: 0,   vc: 7675 },
    { id: 'BR', name: 'Blue rock candy',  recipe: { SUG: 2000, FC: 2 },                                   stoveH: 2,   labourH: 1, tankDays: 7, rest: 'tank', restH: 0, yield: 1200, shelfWk: 104, P0: 9500, pack: 50,  eps: 1.3, beta: 2.0, gamma: 10, eta: 0.050, crate: 0.100, a: 0.2, b: 0,   vc: 4390,
      byproduct: { item: 'SYR', qty: 600 } },                                    // decision §10.3: 6 kg syrup per batch, substitutes CS 1:1
    { id: 'GU', name: 'Gummies',          recipe: { SUG: 500, CS: 500, GEL: 120, FC: 15 },                stoveH: 2,   labourH: 4, tankDays: 0, rest: 'bench', restH: 48, yield: 1200, shelfWk: 40,  P0: 4400, pack: 50,  eps: 1.8, beta: 3.0, gamma: 3,  eta: 0.010, crate: 0.100, a: 0.5, b: 0,   vc: 15375 },
    { id: 'CA', name: 'Soft caramels',    recipe: { SUG: 500, CS: 400, BUT: 100, CRM: 300, FC: 5 },       stoveH: 2.5, labourH: 2, tankDays: 0, rest: null, restH: 0,  yield: 1050, shelfWk: 26,  P0: 4800, pack: 50,  eps: 1.7, beta: 2.5, gamma: 4,  eta: 0.010, crate: 0.100, a: 0.3, b: 0.4, vc: 10530 },
    { id: 'FU', name: 'Chocolate fudge',  recipe: { SUG: 600, CS: 100, BUT: 100, CRM: 300, CHO: 150, FC: 3 }, stoveH: 2, labourH: 3, tankDays: 0, rest: null, restH: 0,  yield: 1050, shelfWk: 3,   P0: 4600, pack: 50,  eps: 1.9, beta: 2.5, gamma: 4,  eta: 0.010, crate: 0.100, a: 0.1, b: 0.5, vc: 14380, ages: true },
    { id: 'LO', name: 'Lollipops',        recipe: { SUG: 800, CS: 350, FC: 5 },                           stoveH: 1.5, labourH: 4, tankDays: 0, rest: null, restH: 0,  yield: 1050, shelfWk: 52,  P0: 4000, pack: 50,  eps: 1.8, beta: 3.0, gamma: 2,  eta: 0.012, crate: 0.150, a: 0.7, b: 0,   vc: 13420, sticksCents: 1000 },
    { id: 'CC', name: 'Cotton candy',     recipe: { SUG: 500, FC: 5 },                                    stoveH: 3,   labourH: 2, tankDays: 0, rest: null, restH: 0,  yield: 480,  shelfWk: 1,   P0: 8000, pack: 200, eps: 2.2, beta: 3.0, gamma: 2,  eta: 0.020, crate: 0.500, a: 0.5, b: 0,   vc: 7985, ages: true },
    { id: 'TR', name: 'Chocolate truffles', recipe: { SUG: 50, BUT: 50, CRM: 250, CHO: 450, FC: 2 },      stoveH: 0.5, labourH: 6, tankDays: 0, rest: 'bench', restH: 12, yield: 750, shelfWk: 3,   P0: 9500, pack: 150, eps: 1.5, beta: 2.0, gamma: 6,  eta: 0.015, crate: 0.125, a: 0.1, b: 0.6, vc: 25415, ages: true }
  ];

  // price: base (legal / cheapest) price in cents/kg.  capDag: per-player weekly cap (null = unlimited).
  // Smuggler tiers: incremental pieces {fromDag, toDag, price}; allUnits tiers apply one price to every unit.
  var ingredients = [
    { id: 'SUG', name: 'Refined sugar', unit: 'dag', price: 300, sources: [
      { src: 'legal', name: 'Ration permit', price: 300, capDag: 4000 },
      { src: 'bakery', name: 'Bakery industrial quota', price: 320, capDag: 20000, needs: 'BAKERY' },
      { src: 'smugA', name: 'Smuggler A (the border run)', node: 'N8', fee: 8000, capDag: 80000, marketCapDag: 120000, allUnits: false,
        tiers: [{ fromDag: 0, toDag: 10000, price: 700 }, { fromDag: 10000, toDag: 30000, price: 550 }, { fromDag: 30000, toDag: 80000, price: 450 }] },
      { src: 'smugB', name: 'Smuggler B (the trading post)', node: 'N7', fee: 0, capDag: 60000, marketCapDag: 90000, allUnits: true,
        tiers: [{ fromDag: 100, toDag: 15000, price: 650 }, { fromDag: 15000, toDag: 40000, price: 580 }, { fromDag: 40000, toDag: 60000, price: 510 }] }
    ], blackHeatPer100kg: 0.5 },
    { id: 'SUGb', name: 'Raw beet sugar', unit: 'dag', price: 333, sources: [{ src: 'beet', name: 'Beet plot (N9)', price: 333, capDag: 15000, node: 'N9' }], notFor: ['BR'] },
    { id: 'CS',  name: 'Corn syrup', unit: 'dag', price: 220, sources: [
      { src: 'grocery', name: 'Licensed grocery', price: 220, capDag: 6000 },
      { src: 'black', name: 'Black market', price: 400, capDag: null }
    ] },
    { id: 'GEL', name: 'Gelatin 250 bloom', unit: 'dag', price: 1500, sources: [{ src: 'grocery', name: 'Grocery', price: 1500, capDag: null }] },
    { id: 'BUT', name: 'Butter', unit: 'dag', price: 900, sources: [{ src: 'grocery', name: 'Grocery', price: 900, capDag: null }] },
    { id: 'CRM', name: 'Cream 35 %', unit: 'dag', price: 500, sources: [{ src: 'grocery', name: 'Grocery', price: 500, capDag: null }], perishable: true },
    { id: 'CHO', name: 'Couverture chocolate', unit: 'dag', price: 1600, sources: [{ src: 'black', name: 'Black market', price: 1600, capDag: 4000 }], contraband: true },
    { id: 'FC',  name: 'Flavour and colour kit', unit: 'dag', price: 4500, sources: [{ src: 'grocery', name: 'Grocery', price: 4500, capDag: null }] },
    // By-product of BR (decision §10.3): not bought; substitutes CS 1:1 in every recipe. Valued at the CS price.
    { id: 'SYR', name: 'Rock-candy mother syrup', unit: 'dag', price: 220, sources: [{ src: 'byproduct', name: 'BR batches (6 kg each)', price: 0, capDag: null }], substitutes: 'CS' }
  ];

  var byId = {};
  products.forEach(function (p) { byId[p.id] = p; });
  ingredients.forEach(function (r) { byId[r.id] = r; });

  return {
    products: products,
    ingredients: ingredients,
    productIds: products.map(function (p) { return p.id; }),
    ingredientIds: ingredients.map(function (r) { return r.id; }),
    product: function (id) { return byId[id] && byId[id].recipe ? byId[id] : null; },
    ingredient: function (id) { return byId[id] && byId[id].sources ? byId[id] : null; }
  };
})();
if (typeof module !== 'undefined') module.exports = RC.content.catalogue;
