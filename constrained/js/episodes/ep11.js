/* Episode 11 — The Grand Tour (finale). CVRP on the Rhine-Ruhr map: 7 customers, 26 t, 3 trucks of 10 t.
   AURA 319 km (one truck 19 t), optimum 412 km from Düsseldorf, 420 km from Bochum after the depot loss,
   NULLPUNKT bid 425 km. All numbers verified in tests/ep11.test.js. */
Content.episodes[11] = {
  title: 'The Grand Tour', pin: [0.62, 0.86], reward: 1200, cards: ['cvrp', 'capcut', 'levels'], debriefBg: 'office',
  blurb: 'Dawn. The board meets at six. NULLPUNKT bids 425 km for tomorrow\'s deliveries. AURA says 319. One of its trucks carries 19 t.',
  teaches: 'CVRP · capacity cuts · design / configuration / deployment',
  debrief: 'AURA\'s 319 km put 19 t on a 10‑t truck: Vane\'s patch had removed the capacity row Σ a<sub>i</sub>y<sub>ik</sub> ≤ C. You checked every truck\'s load and length, put capacity back as cuts x(S) ≤ |S| − ⌈a(S)/C⌉, and split the 7 deliveries into three legal trucks: <b>412 km</b>, beating NULLPUNKT\'s 425. When Vane took the Düsseldorf depot, yesterday\'s clusters cost 432 km from Bochum. Re‑clustering found <b>420 km</b>, and the contract stayed with Kranich. A depot is a design decision; routes are deployment. When the first changes, the second must be solved again.',
  steps: [
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'worried', 'Six in the morning. The board is upstairs, and so is NULLPUNKT\'s offer: they will run our dawn deliveries for <b>425 km</b> of truck mileage, same rate per km as ours.'],
      ['greta', 'neutral', 'Seven customers, <b>26 t</b> in total. Three trucks, <b>10 t</b> each, all from the Düsseldorf depot. Fewer km than 425 and the contract stays ours.'],
      ['aura', 'smile', 'DAWN RUN COMPUTED. 3 TRUCKS. 319 KM. NULLPUNKT BEATEN BY 106 KM. CONFIDENCE: 118 %.', 'mainframe'],
      ['mila', 'angry', 'Truck C on AURA\'s card: Wuppertal, Hagen, Dortmund, Essen, Duisburg. That is <b>19 tonnes</b>. My truck takes ten.', 'road'],
      ['prof', 'neutral', 'Then you are in a capacitated vehicle routing problem. Each customer i has a demand a<sub>i</sub>. y<sub>ik</sub> = 1 means truck k serves i. And for every truck: Σ<sub>i</sub> a<sub>i</sub>·y<sub>ik</sub> ≤ C.', 'archive'],
      ['prof', 'smile', 'Two questions at once: who rides on which truck, and in what order. The order is your round trip from last week. The "who" is new.', 'archive'],
      ['aura', 'worried', 'CAPACITY ROW … SET TO C = ∞ BY MAINTENANCE PATCH 8. PATCH SIGNED: N. HOLDING.', 'mainframe']
    ] },
    { type: 'vane', tier: 'T2', title: 'NULLPUNKT MAINTENANCE PATCH 8 · "UNLIMITED PAYLOAD"', eq: 'Σ<sub>i</sub> a<sub>i</sub>·y<sub>ik</sub> ≤ C  →  C = ∞',
      text: 'Small trucks are a state of mind. My machine dreams bigger than your axles. Enjoy presenting 319 to the board. — C.V.',
      note: 'Check AURA\'s plan truck by truck, find the overload, and restore capacity as cuts. Then build a plan that beats 425 km.' },
    { type: 'mode', mode: 'cvrp', cfg: { part: 'plan' } },
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'smile', 'Four hundred and twelve. Every truck under ten tonnes. The board is reaching for the pen.'],
      ['mila', 'smile', 'Hagen and Dortmund in one go, the west in another, Köln with Wuppertal. Drivable before breakfast.', 'road'],
      ['vane', 'smug', 'Lovely. Truly. Shame about the depot.', 'tower'],
      ['vane', 'smug', 'NULLPUNKT bought the lease on your Düsseldorf yard at 5:40. The gate is chained. My bid still stands.', 'tower']
    ] },
    { type: 'vane', tier: 'T3', title: 'NULLPUNKT PROPERTY NOTICE · "DEPOT REPOSSESSED"', eq: 'depot 0 (Düsseldorf)  →  CLOSED',
      text: 'Your trucks may start wherever you like, as long as it is not my yard. Bochum, perhaps? Such a long way from Köln. — C.V.',
      note: 'Every route starts from the Bochum yard now. Same 7 customers, same 3 trucks of 10 t, same bid of 425 km. Re‑plan.' },
    { type: 'mode', mode: 'cvrp', cfg: { part: 'replan' } },
    { type: 'talk', bg: 'office', lines: [
      ['greta', 'smile', 'Four hundred and twenty, from Bochum. The board signs. Kranich keeps the run.'],
      ['greta', 'angry', 'And then I showed them the patches. Patch 7 deleted the short‑cycle rule. Patch 8 set capacity to infinity. Every one signed N. Holding.'],
      ['prof', 'smile', 'A black box can hide a backdoor. A model you can read cannot. Each line on our board has a meaning, and Vane\'s lines had none.', 'archive'],
      ['vane', 'angry', 'Transparency. How… provincial.', 'tower'],
      ['vane', 'smug', 'Every constraint has a price, my dear. Today, it seems, I paid it.', 'tower'],
      ['aura', 'neutral', 'BACKDOOR REMOVED. PATCHES 7 AND 8 REVERTED. NEW RULE: AURA SHOWS ITS MODEL BEFORE ITS ANSWER.', 'mainframe'],
      ['aura', 'smile', 'CONFIDENCE: 100 %. NOT MORE. AURA HAS LEARNED WHAT 100 MEANS.', 'mainframe'],
      ['mila', 'smile', 'An honest computer and a rookie who reads models. I might even take a day off.', 'road'],
      ['greta', 'smile', 'Welcome to Kranich, dispatcher. Permanently.']
    ] }
  ]
};

Content.cards.cvrp = { title: 'Capacitated vehicle routing (CVRP)', body: 'K identical trucks of capacity C serve customers 1…N with demands a<sub>i</sub> from depot 0. y<sub>ik</sub> = 1: truck k serves i. x<sub>ijk</sub> = 1: truck k drives i → j without a stop. Every customer is served by exactly one truck, each truck stays within C, and flow preservation links x to y. Clustering (who) and sequencing (order) are decided together.', f: 'min Σ_k Σ_i Σ_j c_ij·x_ijk\nΣ_k y_ik = 1          ∀ i = 1..N\nΣ_i a_i·y_ik ≤ C      ∀ k\nΣ_j x_ijk = Σ_j x_jik = y_ik\nΣ_{i,j∈S} x_ijk ≤ |S| − 1  ∀ S, k\nRhine-Ruhr: 26 t, 3 × 10 t → 412 km', pit: 'Dropping the capacity row gives a plan that looks shorter (319 km) and puts 19 t on one 10‑t truck.' };
Content.cards.capcut = { title: 'Capacity cut', body: 'For a customer set S with total demand a(S), at least ⌈a(S)/C⌉ truck visits are needed, so S splits into that many separate lines and the legs inside S are at most |S| − ⌈a(S)/C⌉. With a(S) ≤ C it is the ordinary short‑cycle cut.', f: 'x(S) ≤ |S| − ⌈a(S)/C⌉\nS = {W,HA,DO,E,DU}: 19 t → x(S) ≤ 5 − 2 = 3\nall 7: 26 t → x(S) ≤ 7 − 3 = 4', pit: 'Round up, not down: ⌈2.6⌉ = 3. Writing |S| − 1 for a heavy set lets an overloaded truck survive.' };
Content.cards.levels = { title: 'Planning levels', body: '<b>Design</b>: network structure such as depot locations, valid for years, rough data. <b>Configuration</b>: flows and capacities on that network, weeks to months, aggregated data. <b>Deployment</b>: concrete trucks and requests, exact data, decided in under a day. Location → flows → routing.', f: 'Design         depots (UFLP / CWLP)\nConfiguration  flows (transport problem, tariffs)\nDeployment     routes (SPP, TSP, CVRP)', pit: 'A design change (a lost depot) invalidates the deployment plan: re‑cluster, do not just re‑order stops (432 vs 420 km).' };
