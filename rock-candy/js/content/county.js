/* ROCK CANDY — content/county.js: the Mesa Dulce county graph of design/03_simulation.md §3.
   12 nodes, 24 undirected road arcs, reference demand D0 (kg/wk), territory heat multipliers m_j,
   and the precomputed all-pairs shortest-distance table (integer km).

   Node names: 03 fixes the ROLES, design/01_story.md §2.4 supplies the PLACES. Mapping used here:
     N1  Downtown             -> Dulce Springs (county seat; SEA field office downtown)
     N2  Northern suburbs     -> Lago Turquesa (reservoir, north of town)
     N3  College town         -> Alcott (Kessler State University)
     N4  West barrio          -> Las Brasas (working-class town, volume buyers)
     N5  Desert wash (start)  -> Copper Flats (trailer park, cheapest kitchen site, "starting node for most crews")
     N6  Industrial park      -> Calavera Mine (abandoned silver mine and works)
     N7  Trading post (east)  -> El Vacio ("Last Chance Gas & Bait", Smuggler B)
     N8  Border crossing      -> Puerto Seco (border town, Smuggler A)
     N9  Beet farmland        -> Rancho Hueso (ranch; rents barns "for hay")
     N10 Casino strip         -> Fort Carrizo (the strip of bars outside the base gate)
     N11 Truck-stop junction  -> Saguaro Junction (rail yard + truck stop, main hub)
     N12 Retirement community -> Santa Rosalia (adobe village; grandmothers who remember real caramel)

   Arc fields: km (integer), min (integer minutes, rounded from 03), heat (integer TENTHS of 03 heat per loaded
   traversal: HW 10, CITY 15, BACK 6, TRACK 3, CP 25), stopPm (stop probability per mille), kmh. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.content = RC.content || {};
RC.content.county = (function () {
  'use strict';

  var ROAD = {
    HW:    { kmh: 90, heat: 10, stopPm: 30 },
    CITY:  { kmh: 40, heat: 15, stopPm: 20 },
    BACK:  { kmh: 60, heat: 6,  stopPm: 15 },
    TRACK: { kmh: 35, heat: 3,  stopPm: 5 },
    CP:    { kmh: 90, heat: 25, stopPm: 120 }
  };

  function z() { return { HC: 0, BR: 0, GU: 0, CA: 0, FU: 0, LO: 0, CC: 0, TR: 0 }; }
  function d(HC, BR, GU, CA, FU, LO, CC, TR) { return { HC: HC, BR: BR, GU: GU, CA: CA, FU: FU, LO: LO, CC: CC, TR: TR }; }

  // m: territory heat multiplier (0 for non-territories). base: D0 kg/wk at P0 and q_ref (03 §3.2).
  // sites: kitchen kinds allowed (FREEZER = 03's RV kitchen, decision §9.2). stash: stash-house site.
  var nodes = [
    { id: 'N1',  name: 'Dulce Springs',    x: 50, y: 40, role: 'Downtown',             territory: true,  m: 1.3, base: d(80, 30, 60, 40, 30, 40, 20, 30), sites: ['BAKERY'], stash: true, special: 'legal grocery (flavour only)' },
    { id: 'N2',  name: 'Lago Turquesa',    x: 50, y: 65, role: 'Northern suburbs',     territory: true,  m: 1.0, base: d(60, 20, 70, 50, 50, 60, 30, 30), sites: ['BASEMENT'], stash: false },
    { id: 'N3',  name: 'Alcott',           x: 20, y: 60, role: 'College town',         territory: true,  m: 1.2, base: d(40, 24, 120, 20, 20, 50, 40, 16), sites: ['BASEMENT'], stash: false },
    { id: 'N4',  name: 'Las Brasas',       x: 15, y: 30, role: 'West barrio',          territory: true,  m: 0.8, base: d(70, 16, 50, 30, 20, 60, 20, 10), sites: ['BASEMENT', 'FREEZER'], stash: false },
    { id: 'N5',  name: 'Copper Flats',     x: 25, y: 10, role: 'Desert wash',          territory: false, m: 0,   base: z(), sites: ['FREEZER'], stash: false, special: 'start location' },
    { id: 'N6',  name: 'Calavera Mine',    x: 70, y: 30, role: 'Industrial park',      territory: false, m: 0,   base: z(), sites: ['BAKERY'], stash: true },
    { id: 'N7',  name: 'El Vacio',         x: 90, y: 45, role: 'Trading post (east)',  territory: false, m: 0,   base: z(), sites: [], stash: false, special: 'Smuggler B' },
    { id: 'N8',  name: 'Puerto Seco',      x: 60, y: 5,  role: 'Border crossing',      territory: false, m: 0,   base: z(), sites: [], stash: false, special: 'Smuggler A' },
    { id: 'N9',  name: 'Rancho Hueso',     x: 85, y: 75, role: 'Beet farmland',        territory: false, m: 0,   base: z(), sites: ['FREEZER'], stash: false, special: 'beet plot' },
    { id: 'N10', name: 'Fort Carrizo',     x: 75, y: 60, role: 'Casino strip',         territory: true,  m: 1.5, base: d(30, 50, 30, 30, 20, 20, 50, 60), sites: [], stash: false },
    { id: 'N11', name: 'Saguaro Junction', x: 40, y: 25, role: 'Truck-stop junction',  territory: false, m: 0,   base: z(), sites: ['FREEZER'], stash: true, special: 'main hub' },
    { id: 'N12', name: 'Santa Rosalia',    x: 30, y: 45, role: 'Retirement community', territory: true,  m: 0.7, base: d(60, 10, 20, 70, 70, 20, 10, 40), sites: ['BASEMENT'], stash: true }
  ];

  // [id, a, b, type, km, minutes (rounded from 03's one-decimal values)]
  var ARCS = [
    ['A1', 'N1', 'N2', 'HW', 30, 20],   ['A2', 'N1', 'N11', 'HW', 22, 15],   ['A3', 'N1', 'N12', 'CITY', 25, 38],
    ['A4', 'N1', 'N6', 'HW', 27, 18],   ['A5', 'N1', 'N10', 'CP', 38, 25],   ['A6', 'N2', 'N3', 'BACK', 36, 36],
    ['A7', 'N2', 'N10', 'HW', 31, 21],  ['A8', 'N2', 'N12', 'BACK', 34, 34], ['A9', 'N3', 'N12', 'CITY', 22, 33],
    ['A10', 'N3', 'N4', 'BACK', 36, 36], ['A11', 'N4', 'N12', 'CITY', 25, 38], ['A12', 'N4', 'N11', 'BACK', 31, 31],
    ['A13', 'N4', 'N5', 'TRACK', 27, 46], ['A14', 'N5', 'N11', 'TRACK', 25, 43], ['A15', 'N5', 'N8', 'TRACK', 42, 72],
    ['A16', 'N8', 'N11', 'CP', 34, 23],  ['A17', 'N8', 'N6', 'BACK', 32, 32], ['A18', 'N6', 'N11', 'HW', 36, 24],
    ['A19', 'N6', 'N7', 'BACK', 30, 30], ['A20', 'N7', 'N10', 'BACK', 25, 25], ['A21', 'N7', 'N9', 'TRACK', 36, 62],
    ['A22', 'N9', 'N10', 'BACK', 22, 22], ['A23', 'N9', 'N2', 'BACK', 44, 44], ['A24', 'N6', 'N10', 'CP', 36, 24]
  ];
  var arcs = ARCS.map(function (r) {
    var t = ROAD[r[3]];
    return { id: r[0], a: r[1], b: r[2], type: r[3], km: r[4], min: r[5], heat: t.heat, stopPm: t.stopPm, kmh: t.kmh };
  });

  // All-pairs shortest km (Floyd–Warshall over the 24 arcs, precomputed; tests/sim_a.test.js re-derives it).
  var DIST = [
    [0, 30, 47, 50, 47, 27, 57, 56, 60, 38, 22, 25],
    [30, 0, 36, 59, 77, 57, 56, 86, 44, 31, 52, 34],
    [47, 36, 0, 36, 63, 74, 92, 101, 80, 67, 67, 22],
    [50, 59, 36, 0, 27, 67, 97, 65, 103, 88, 31, 25],
    [47, 77, 63, 27, 0, 61, 91, 42, 107, 85, 25, 52],
    [27, 57, 74, 67, 61, 0, 30, 32, 58, 36, 36, 52],
    [57, 56, 92, 97, 91, 30, 0, 62, 36, 25, 66, 82],
    [56, 86, 101, 65, 42, 32, 62, 0, 90, 68, 34, 81],
    [60, 44, 80, 103, 107, 58, 36, 90, 0, 22, 82, 78],
    [38, 31, 67, 88, 85, 36, 25, 68, 22, 0, 60, 63],
    [22, 52, 67, 31, 25, 36, 66, 34, 82, 60, 0, 47],
    [25, 34, 22, 25, 52, 52, 82, 81, 78, 63, 47, 0]
  ];
  var dist = {};
  for (var i = 0; i < 12; i++) for (var j = 0; j < 12; j++) dist[nodes[i].id + '|' + nodes[j].id] = DIST[i][j];

  // Intra-node delivery (03 §2.3): 5 km at 30 km/h, heat 0.5 (5 tenths), stop 0.005.
  var local = { km: 5, kmh: 30, min: 10, heat: 5, stopPm: 5 };

  var byId = {};
  nodes.forEach(function (n) { byId[n.id] = n; });

  return {
    nodes: nodes,
    arcs: arcs,
    dist: dist,
    roads: ROAD,
    local: local,
    nodeIds: nodes.map(function (n) { return n.id; }),
    territories: nodes.filter(function (n) { return n.territory; }).map(function (n) { return n.id; }),
    node: function (id) { return byId[id] || null; },
    km: function (a, b) { var v = dist[a + '|' + b]; return v === undefined ? null : v; }
  };
})();

// M0 subset (CONTRACTS_M0 §2).
RC.content.m0 = {
  products: ['HC', 'BR'],
  ingredients: ['SUG', 'CS', 'FC'],
  territories: ['N1', 'N3', 'N4', 'N12'],
  hub: 'N11',
  kitchenNode: 'N5'
};
if (typeof module !== 'undefined') module.exports = RC.content.county;
