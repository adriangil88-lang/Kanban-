// Kanban EV — engine core: PRNG, state creation, setup, helpers
(function (root) {
  'use strict';
  const D = (typeof require !== 'undefined') ? require('./data.js') : root.KEVDATA;

  // ---- seeded PRNG (mulberry32), state kept inside game state so clones are deterministic
  function rnd(s) {
    s.rng = (s.rng + 0x6D2B79F5) >>> 0;
    let t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(s, n) { return Math.floor(rnd(s) * n); }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(s, i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const clone = o => JSON.parse(JSON.stringify(o));

  function newPlayer(color, seat, opts) {
    return {
      color, seat, pp: 0, ai: 0,                 // ai: 0 human, 1..3 level
      dept: -1,                                   // department selected this day
      train: [0, 0, 0, 0, 0],                     // training track positions
      cert: [-1, -1, -1, -1, -1],                 // slot index taken in certification section (>=0) or -1
      certLevel: [0, 0, 0, 0, 0],                 // certification section reached
      shiftBank: 0, books: 0, vouch: 0,           // banked shifts, books, part vouchers
      locks: { bank: 0, books: 0, vouch: 0 },
      parts: [0, 0, 0, 0, 0, 0],                  // parts in storage
      desk: [],                                   // design tiles {part, upg, tested}
      designs: [],                                // owned design tiles
      cars: [null, null, null, null, null],       // garages: {model, tested?, lockTile}
      garageTiles: [null, null, null, null, null],
      speech: { board: 1, supply: 4 },            // speech tokens
      chargers: [],                               // charger ids taken (0..4)
      kanban: [],                                 // kanban cards in hand/on board
      shifts: 0,                                  // shifts available this task
      done: false,
      extra: {},
    };
  }

  function newGame(opts) {
    opts = opts || {};
    const n = opts.players || 2;
    const s = {
      rng: (opts.seed == null ? 12345 : opts.seed) >>> 0,
      n, opts: Object.assign({ expansion: true, nice: false, planner: false, expert: false, delayed: false, solo: false }, opts),
      phase: 'select', day: 1, cycle: 0, week: 0, turn: 0, cur: 0,
      pace: [],            // test track cars
      partValue: 0,        // index into 2..6 track
      sandra: 0,
      log: [], pending: null, over: false,
      conveyor: {}, lanes: [[], [], [], [], []],
      awards: {}, perfDeck: [], perfDisc: [], perfRow: [],
      fgTiles: [], players: [],
      supply: [4, 4, 4, 4, 4, 4],
    };
    for (let i = 0; i < n; i++) s.players.push(newPlayer(D.PLAYER_COLORS[i], i, opts));
    // awards: 5 of each type, shuffled
    D.AWARDS.forEach(a => { s.awards[a] = 5; });
    // performance goals deck
    const ids = D.PERF.filter(p => s.opts.expansion || !p.exp).map(p => p.id);
    s.perfDeck = shuffle(s, ids);
    for (let i = 0; i < 3 && s.perfDeck.length; i++) s.perfRow.push(s.perfDeck.pop());
    // final goals: libro paso 19: UNA sola loseta de Objetivo final al azar
    const pool = D.FG.map((_, i) => i).filter(i => s.opts.expansion || i < D.FG_BASE);
    s.fgTiles = shuffle(s, pool).slice(0, 1);
    // set up conveyor with a car on each lane start and first plate
    D.LANES.forEach(m => { s.conveyor['ST' + m] = m; s.conveyor[D.CONV.firstPlate[m]] = m; });
    s.kanbanDeck = shuffle(s, D.KANBAN.map((_, i) => i));
    return s;
  }

  const API = { rnd, ri, shuffle, clone, newPlayer, newGame, D };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVCORE = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
