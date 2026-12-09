// Kanban EV — R&D (claim cars, upgrade designs), Sandra, end-of-week, final scoring
(function (root) {
  'use strict';
  const D = (typeof require !== 'undefined') ? require('./data.js') : root.KEVDATA;
  const C = (typeof require !== 'undefined') ? require('./engine_core.js') : root.KEVCORE;
  const B = (typeof require !== 'undefined') ? require('./dept_basic.js') : root.KEVBASIC;
  const S = (typeof require !== 'undefined') ? require('./scoring.js') : root.KEVSCORE;

  // Design tiles: {id, model, part (-1 = blank, cannot upgrade), upg, tested}
  function makeDesigns(s) {
    const tiles = [];
    let id = 0;
    for (let m = 0; m < 5; m++) for (let part = -1; part < 6; part++) tiles.push({ id: id++, model: m, part, upg: false, tested: false });
    return C.shuffle(s, tiles);
  }

  // ---- value track: s.val[part] = index into [2..6]; double flags
  const valueOf = (s, part) => 2 + s.val[part];

  // ---- claim cars. picks: array of {slot (0-based position behind pace car), designId, garage}
  // costs: 1,2,2,3 shifts cumulative per car claimed (position-based)
  function claimCost(slot) { return D.CLAIM_COST[slot]; }
  function canClaim(s, p, slot, designId) {
    if (slot >= s.pace.length) return false;
    const d = p.desk.find(x => x.id === designId);
    return !!d && d.model === s.pace[slot];
  }
  function garageEmpty(p) { const out = []; for (let i = 0; i < 5; i++) if (!p.cars[i] && (i < 4 || p.certLevel[1] >= 1)) out.push(i); return out; }

  // claim several cars in one task. picks must reference distinct slots / designs / garages
  function claimCars(s, p, picks) {
    let cost = 0;
    const slots = picks.map(x => x.slot);
    if (new Set(slots).size !== slots.length) return { ok: false, err: 'dup' };
    const free = garageEmpty(p);
    if (picks.length > free.length) return { ok: false, err: 'garage' };
    for (const x of picks) { if (!canClaim(s, p, x.slot, x.designId)) return { ok: false, err: 'design' }; cost += claimCost(x.slot); }
    return { ok: true, cost };
  }
  // applies after shifts have been paid by caller. returns events incl. meeting trigger
  function applyClaim(s, p, picks, tileFor) {
    const ev = [];
    const models = picks.map(x => s.pace[x.slot]);
    picks.forEach(x => {
      const i = p.desk.findIndex(d => d.id === x.designId);
      const d = p.desk.splice(i, 1)[0];
      p.designs = p.designs.filter(z => z.id !== d.id);
      s.design.central.unshift(d);
    });
    // remove cars from track (descending order) and advance pace car
    const sorted = picks.map(x => x.slot).sort((a, b) => b - a);
    sorted.forEach(i => s.pace.splice(i, 1));
    const old = s.paceCar;
    s.paceCar = (s.paceCar + picks.length) % s.trackLen;
    if (crossedStripe(s, old, picks.length)) { s.meeting = true; ev.push({ t: 'meetingMarker' }); }
    // park (benefit handled by caller via garage placement)
    return { ev, models };
  }
  function crossedStripe(s, from, n) {
    for (let k = 1; k <= n; k++) if (s.stripes.includes((from + k) % s.trackLen)) return true;
    return false;
  }
  function parkCar(s, p, model, garage) {
    p.cars[garage] = { model };
    const tile = p.garageTiles[garage];
    const ev = [];
    if (tile && !tile.flipped) { ev.push({ t: 'garageBonus', id: tile.id }); }
    updateTested(p);
    return ev;
  }
  function updateTested(p) {
    p.designs.forEach(d => { d.tested = !!d.upg && p.cars.some(c => c && c.model === d.model); });
  }

  // ---- upgrade a design: designId must be on desk, has part >=0
  function upgradeOptions(s, p) {
    const out = [];
    p.desk.forEach(d => {
      if (d.part < 0 || d.upg) return;
      const free = s.upgSlots[d.model].map((v, i) => v == null ? i : -1).filter(i => i >= 0);
      if (free.length) out.push({ designId: d.id, model: d.model, part: d.part, free });
    });
    return out;
  }
  function applyUpgrade(s, p, designId, slot, usePart, double) {
    const di = p.desk.findIndex(d => d.id === designId);
    const d = p.desk[di];
    if (!d || d.part < 0 || d.upg || s.upgSlots[d.model][slot] != null) return { ok: false };
    const ev = [];
    s.upgSlots[d.model][slot] = d.part;
    // upgraded parts list for assembly ordering
    s.upgradedParts[d.model] = s.upgradedParts[d.model] || [];
    s.upgradedParts[d.model].push(d.part);
    const b = D.UPG[d.model][slot];
    if (b) {
      if (b.t === 'bank') B.gainBank(s, p, 1);
      else if (b.t === 'book') B.gainBook(s, p, 1);
      else if (b.t === 'pp') B.gainPP(s, p, b.n);
      ev.push({ t: 'upgBonus', b });
    }
    let steps = double ? 2 : 1;
    s.val[d.part] = Math.min(4, s.val[d.part] + steps);
    d.upg = true;
    p.desk.splice(di, 1);
    B.gainPP(s, p, double ? valueOf(s, d.part) : 0);
    B.gainPP(s, p, 2);
    updateTested(p);
    return { ok: true, ev };
  }

  // ---- Sandra evaluation
  function sandraCriteria(s, p, dept) {
    switch (dept) {
      case 0: return S.upgd(p).length;          // upgraded designs (held side tiles)
      case 1: return S.cars(p).length;
      case 2: return B.partsHeld(p);
      case 3: return p.desk.length;
      case 4: return S.certCount(p);
    }
    return 0;
  }
  function sandraEvaluate(s, dept) {
    const ev = [];
    const track = s.players.map(p => p.train[dept]);
    const target = s.opts.nice ? Math.max(...track) : Math.min(...track);
    s.players.forEach(p => {
      if (p.train[dept] !== target || p.bot) return;
      const v = sandraCriteria(s, p, dept);
      if (!s.opts.nice) {
        if (v <= 2) {
          let loss = 1 + Math.max(0, 5 - p.shiftBank);
          const g = p.garageTiles.findIndex((t, gi) => t && t.id === 'sandra' && !t.flipped && p.cars[gi]);
          if (g >= 0) { p.garageTiles[g].flipped = true; ev.push({ t: 'sandraAvoid', seat: p.seat }); }
          else { B.gainPP(s, p, -loss); ev.push({ t: 'sandraPenalty', seat: p.seat, loss }); }
        }
      } else if (v >= 2) {
        const gain = Math.max(0, p.shiftBank - 5);
        if (gain) { B.gainPP(s, p, gain); ev.push({ t: 'sandraReward', seat: p.seat, gain }); }
      }
    });
    return ev;
  }

  // ---- end-of-week scoring
  function endOfWeek(s) {
    const ev = [];
    s.players.forEach(p => {
      let tot = 0;
      p.cars.forEach(c => {
        if (!c) return;
        const upgs = s.upgSlots[c.model].filter(x => x != null).length;
        const tested = p.designs.filter(d => d.tested && d.model === c.model).length;
        tot += upgs + tested;
      });
      B.gainPP(s, p, tot); ev.push({ t: 'weekScore', seat: p.seat, pp: tot });
    });
    if (s.week < 3) s.week++;
    return ev;
  }

  // ---- final scoring (final goal selection by player achievements already chosen in p.fgPick)
  function finalScore(s, p) {
    const out = { fg: 0, bank: p.shiftBank, tokens: 0, cars: 0, train: 0, tested: 0 };
    // final goal: spend speech tokens (own + generic) per achievement; best achievements first
    const tokens = p.speech.board + (p.genSpeech || 0) + p.speech.supply * 0;
    const ach = [];
    s.fgTiles.forEach(ti => D.FG[ti].forEach(c => { if (S.fgHolds(p, c)) ach.push(c[0]); }));
    ach.sort((a, b) => b - a);
    out.fg = ach.slice(0, tokens).reduce((a, b) => a + b, 0);
    out.tokensUsed = Math.min(tokens, ach.length);
    out.tokens = Math.max(0, p.speech.board + (p.genSpeech || 0) - out.tokensUsed) + p.books + p.vouch;
    out.cars = S.cars(p).reduce((a, c) => a + D.MODEL_VALUE[c.model], 0);
    out.chargers = p.chargers.length * S.cars(p).length;
    out.tested = p.designs.filter(d => d.tested).reduce((a, d) => a + valueOf(s, d.part), 0);
    return out;
  }
  function trainingPoints(s) {
    const pts = new Array(s.n).fill(0);
    for (let d = 0; d < 5; d++) {
      const arr = s.players.map(p => ({ seat: p.seat, pos: p.train[d], t: (p.trainOrder && p.trainOrder[d]) || 0 }))
        .filter(x => x.pos > 0).sort((a, b) => b.pos - a.pos || b.t - a.t);
      [5, 3, 1].forEach((v, i) => { if (arr[i]) pts[arr[i].seat] += v; });
    }
    return pts;
  }
  function finalTotals(s) {
    const tp = trainingPoints(s);
    return s.players.map(p => {
      const f = finalScore(s, p);
      const total = p.pp + f.fg + f.bank + f.tokens + f.cars + f.chargers + tp[p.seat] + f.tested;
      return { seat: p.seat, total, parts: Object.assign({ training: tp[p.seat], base: p.pp }, f),
        tie: [S.cars(p).length, p.designs.filter(d => d.tested).length, p.shiftBank] };
    });
  }

  const API = { makeDesigns, valueOf, canClaim, claimCost, claimCars, applyClaim, garageEmpty, crossedStripe, parkCar, updateTested,
    upgradeOptions, applyUpgrade, sandraEvaluate, sandraCriteria, endOfWeek, finalScore, finalTotals, trainingPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVRD = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
