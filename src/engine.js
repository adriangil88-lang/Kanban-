// Kanban EV — main engine: setup, phases, legal actions, apply
(function (root) {
  'use strict';
  const R = (typeof require !== 'undefined') ? require : null;
  const D = R ? R('./data.js') : root.KEVDATA;
  const C = R ? R('./engine_core.js') : root.KEVCORE;
  const A = R ? R('./assembly.js') : root.KEVASM;
  const B = R ? R('./dept_basic.js') : root.KEVBASIC;
  const RD = R ? R('./dept_rd.js') : root.KEVRD;
  const S = R ? R('./scoring.js') : root.KEVSCORE;
  const SO = R ? R('./solo.js') : root.KEVSOLO;

  const clone = C.clone;
  const log = (s, m) => { s.log.push(m); if (s.log.length > 400) s.log.shift(); };

  // ======================= SETUP =======================
  function setup(opts) {
    if (opts && opts.solo) opts = Object.assign({}, opts, { players: 3 });
    opts = Object.assign({ players: 2, seed: 1, expansion: true, special: true, nice: false, planner: false, expert: false, delayed: false, ai: [] }, opts || {});
    const s = C.newGame(opts);
    A.initAssembly(s); B.initDesigns(s); B.initWarehouses(s); B.initCert(s);
    s.val = [0, 0, 0, 0, 0, 0];
    s.upgSlots = [0, 1, 2, 3, 4].map(() => [null, null, null, null, null, null]);
    s.upgradedParts = [[], [], [], [], []];
    s.trackLen = s.n === 2 ? 6 : s.n === 3 ? 8 : 10; s.stripes = [0, s.trackLen / 2]; s.paceCar = 0; s.meeting = false;
    s.cycle = 0; s.week = 0; s.day = 1;
    s.ws = D.DEPTS.map(() => [null, null]);        // workstation occupancy: seat or 'S'
    s.sandraPos = { dept: 4, slot: -1 };           // at her desk
    s.expertFirst = [false, false, false, false, false];
    s.awardsLeft = D.DEPTS.map(() => C.shuffle(s, D.AWARDS.slice()).slice(0, opts.solo ? 1 : s.n >= 4 ? 3 : 2));  // solitario: un solo premio por departamento  // libro paso 22: 3 premios por departamento (2 con 2-3 jugadores)
    s.tok = { books: 16, vouch: 11 };  // libro: «All components are limited» (16 libros, 11 vales)
    s.chargerPool = 2 + 3 * s.n;
    s.ctx = null; s.pending = null; s.mtg = null;
    // factory goals: claim cars 2..5 / upgraded designs 2..5 / certs 2..5, speech tokens per rules
    const mk = () => { const two = C.shuffle(s, [2, 3, 4, 5]).slice(0, 2).sort((x, y) => x - y);
      const tk = s.n === 2 ? [1, 1] : s.n === 3 ? [2, 1] : [2, 2];
      return [{ req: two[0], tok: tk[0] }, { req: two[1], tok: tk[1] }]; };
    s.factory = { claim: mk(), upg: mk(), cert: mk() };
    s.factoryGot = s.players.map(() => ({ claim: [false, false], upg: [false, false], cert: [false, false] }));
    // initial warehouses from top kanban card (card returns to bottom)
    const top = s.kanbanDeck.pop(); s.kanbanDeck.unshift(top);
    D.KANBAN[top].forEach(x => { if (s.supply[x] > 0) { s.supply[x]--; s.wh[x]++; } });
    s.supply = s.supply.map(() => 4);  // fix below after recount
    s.supply = [0, 1, 2, 3, 4, 5].map(i => 10 - s.wh[i]);  // libro: 60 piezas, 10 por tipo
    s.recycle = [];
    for (let i = 0; i < 3; i++) { const cand = [0, 1, 2, 3, 4, 5].filter(x => !s.recycle.includes(x) && s.supply[x] > 0); const x = cand[C.ri(s, cand.length)]; s.recycle.push(x); s.supply[x]--; }
    // players
    s.players.forEach((p, i) => {
      p.ai = (opts.ai && opts.ai[i]) || 0;
      p.pp = s.opts.nice ? 0 : 15;
      p.vouch = 1; s.tok.vouch--;
      p.kanban = [s.kanbanDeck.pop(), s.kanbanDeck.pop()];
      p.hand = [s.perfDeck.pop(), s.perfDeck.pop(), s.perfDeck.pop()];
      p.garageTiles = garageTilesFor(s, p);
      p.certSection = -1; p.certSlot = -1; p.trainOrder = [0, 0, 0, 0, 0];
      p.doubleUsed = false; p.doubleUnlocked = false;
    });
    s.tick = 0;
    s.perfRow = [s.perfDeck.pop(), s.perfDeck.pop(), s.perfDeck.pop(), s.perfDeck.pop()];
    s.startSeat = C.ri(s, s.n);
    s.orient = { step: 1, order: Array.from({ length: s.n }, (_, i) => (s.startSeat + i) % s.n), idx: 0 };
    s.specialPool = (s.opts.expansion && s.opts.special) ? D.GAR_SPECIAL.filter(x => !(s.opts.nice && x === 'sandra')) : [];
    s.turnNo = 0;
    s.phase = 'orient';
    s.cur = s.orient.order[0];
    if (s.opts.solo) SO.init(s);
    return s;
  }

  function garageTilesFor(s, p) {
    const expert = s.opts.expert;
    const basic = expert ? D.GAR_EXPERT : D.GAR_BASIC;
    const lock = expert ? D.GAR_EXPERT_LOCK : D.GAR_BASIC_LOCK;
    const tiles = basic.map(id => ({ id, flipped: false }));
    tiles.push({ id: lock, flipped: false });
    if (s.opts.delayed) { p.reserve = tiles.slice(0, 4); return [null, null, null, null, tiles[4]]; }
    return tiles;
  }

  // ======================= helpers =======================
  const certOrder = s => s.players.slice().sort((a, b) => (b.certSection - a.certSection) || (b.certSlot - a.certSlot)).map(p => p.seat);
  function wsOrder(s) {
    const out = [];
    for (let d = 0; d < 5; d++) for (let k = 0; k < 2; k++) if (s.ws[d][k] != null) out.push({ who: s.ws[d][k], dept: d, slot: k });
    return out;
  }
  const baseShifts = (d, slot) => D.DEPT_SHIFTS[d][slot];

  // ======================= phase driver =======================
  // advance automatically over non-decisions; returns when someone must act
  function advance(s) {
    let guard = 0;
    while (guard++ < 200) {
      if (s.pending || s.over) return s;
      if (s.phase === 'work' && s.ctx == null) {
        if (!startNextWork(s)) continue;
      }
      return s;
    }
    return s;
  }

  function startSelect(s) {
    s.phase = 'select';
    s.selOrder = [];
    if (s.day === 1) { s.selOrder = certOrder(s); }
    else {
      const cur = wsOrder(s);
      cur.forEach(o => { if (o.who !== 'S') s.selOrder.push(o.who); });
      // sandra picks at her current position among players
      const sIdx = cur.findIndex(o => o.who === 'S');
      if (sIdx >= 0) {
        const before = cur.slice(0, sIdx).filter(o => o.who !== 'S').length;
        s.selOrder.splice(before, 0, 'S');
      } else s.selOrder.push('S');
    }
    s.prevDepts = s.players.map(p => p.dept);
    s.ws = D.DEPTS.map(() => [null, null]);
    if (s.day === 1) s.ws[4][0] = null;
    s.selIdx = 0; s.sandraMoved = false;
    if (s.solo) { if (s.day > 1) SO.refillPlan(s); s.solo.eodDone = false; }
    skipSandraSel(s);
  }
  function skipSandraSel(s) {
    while (s.selIdx < s.selOrder.length && s.selOrder[s.selIdx] === 'S') {
      sandraMove(s); s.sandraMoved = true;
      s.selIdx++;
    }
    if (s.selIdx >= s.selOrder.length) { startWork(s); return; }
    s.cur = s.selOrder[s.selIdx];
    if (s.solo && s.players[s.cur].bot) SO.selectPending(s);
  }
  function sandraMove(s) {
    if (s.day === 1) return;
    // day 1: stays at desk. later: next empty workstation of next department top->bottom; at desk -> restart
    let d = s.sandraPos.dept;
    for (let step = 0; step < 6; step++) {
      d = (d + 1) % 5;
      if (d === 4) { s.sandraPos = { dept: 4, slot: -1 }; return; }
      const free = s.ws[d].findIndex(x => x == null);
      if (free >= 0) { s.ws[d][free] = 'S'; s.sandraPos = { dept: d, slot: free }; return; }
    }
  }

  function startWork(s) {
    s.phase = 'work';
    s.workOrder = wsOrder(s).filter(o => o.who !== 'S').map(o => ({ ...o }));
    // sandra sits at a workstation or desk; her turn happens in order
    const sw = wsOrder(s).findIndex(o => o.who === 'S');
    s.workList = wsOrder(s).map(o => ({ ...o }));
    if (s.sandraPos.dept === 4 && s.sandraPos.slot < 0) {
      // at desk: acts in Administration order position (after admin workstations)
      s.workList.push({ who: 'S', dept: 4, slot: 2 });
    }
    s.workIdx = 0;
    s.ctx = null;
  }

  function startNextWork(s) {
    if (s.workIdx >= s.workList.length) { endDay(s); return true; }
    s.turnNo++;
    const w = s.workList[s.workIdx++];
    if (w.who === 'S') { sandraTurn(s, w.dept); return false; }
    const p = s.players[w.who];
    if (p.bot) { SO.workPending(s, w); return false; }
    p.dept = w.dept; p.slot = w.slot;
    const base = baseShifts(w.dept, w.slot);
    const xb = (w.dept === 4 && p.chargers.includes(4)) ? 1 : 0;
    s.ctx = { seat: w.who, dept: w.dept, other: null, adminBonus: xb, base: base + xb, shifts: base + xb, spent: 0, used: 0, claimed: [], claimCount: 0,
      didKanban: false, didVouch: false, touchedDesign: false, bankUsed: 0, homeworkDone: 0, adminShifts: 0, trainOnce: [0, 0, 0, 0, 0],
      cleaned: false, chargerTaken: false };
    s.cur = w.who;
    if (w.dept === 1 && !s.ctx.cleaned) { A.cleanOut(s); s.ctx.cleaned = true; }
    return true;
  }

  function sandraTurn(s, dept) {
    if (s.day > 1) {
      const ev = RD.sandraEvaluate(s, dept);
      log(s, { t: 'sandra', dept, ev });
      // departmental task
      if (dept === 0) {
        { // libro: «Advance the Pace Car 1 space» sin condición (aunque no haya coches en la pista de pruebas)
          const old = s.paceCar; s.paceCar = (s.paceCar + 1) % s.trackLen;
          if (RD.crossedStripe(s, old, 1)) s.meeting = true;
        }
      } else if (dept === 1) { s.asm.forEach((a, m) => { a.forEach(x => s.supply[x]++); s.asm[m] = []; }); }
      else if (dept === 2) { for (let x = 0; x < 6; x++) if (s.wh[x] > 1) { s.supply[x] += s.wh[x] - 1; s.wh[x] = 1; } }
      else if (dept === 3) {
        const n = s.n === 2 ? 8 : 4; const rem = [];
        for (let c = 3; c >= 0 && rem.length < n; c--) for (let r = 0; r < 2 && rem.length < n; r++) { const t = s.design.rows[r][c]; if (t) { rem.push(t); s.design.rows[r][c] = null; } }
        C.shuffle(s, rem); s.design.central.unshift(...rem);
        B.refillDesigns(s);
      } else if (dept === 4) { log(s, { t: 'week', ev: RD.endOfWeek(s) }); if (s.solo) { SO.endOfWeek(s); SO.checkFire(s); } }
    }
  }

  function endDay(s) {
    if (s.solo && !s.solo.eodDone) { SO.endOfDay(s); if (s.pending) return; }
    // meeting?
    if (s.meeting) { startMeeting(s); return; }
    finishDay(s);
  }
  function finishDay(s) {
    s.ctx = null;
    if ((s.cycle >= 2 && s.week >= 3) || (s.cycle >= 3 && s.week >= 2)) { endGame(s); return; }
    s.day++;
    startSelect(s);
  }
  function endGame(s) { s.phase = 'over'; s.over = true; if (s.solo) { SO.finish(s); return; } s.final = RD.finalTotals(s); s.winner = pickWinner(s.final); }
  function pickWinner(f) {
    return f.slice().sort((a, b) => b.total - a.total || b.tie[0] - a.tie[0] || b.tie[1] - a.tie[1] || b.tie[2] - a.tie[2])[0].seat;
  }

  // ======================= MEETING =======================
  function startMeeting(s) {
    s.phase = 'meeting';
    s.mtg = { order: certOrder(s), idx: 0, passes: 0, played: s.players.map(() => false), table: s.perfRow.slice(), slots: {}, placed: {}, used: s.players.map(() => 0), hand: null };
    s.mtg.table.forEach(id => { s.mtg.slots[id] = D.PERF.find(g => g.id === id).slots.slice(); s.mtg.placed[id] = []; });
    s.cur = s.mtg.order[0];
    if (s.solo) botMeetingLoop(s);
  }
  // solo: Colleagues act automatically (announced) in certification order
  function botMeetingLoop(s) {
    let g = 0;
    while (s.phase === 'meeting' && g++ < 20) {
      const m = s.mtg, p = s.players[s.cur];
      if (!p.bot) return;
      if (!(m.botDone && m.botDone[p.seat])) { SO.meetingPending(s); return; }
      m.passes++; m.idx = (m.idx + 1) % m.order.length;
      if (m.passes >= m.order.length) { endMeeting(s); return; }
      s.cur = m.order[m.idx];
    }
  }
  const tileReady = p => { const t = p.garageTiles[4]; return !!(t && t.special && t.id === 'speechtile' && !t.flipped && p.cars[4] && p.tileSpeech); };
  function mtgGoalUnits(s, p, id) { return S.perfUnits(p, D.PERF.find(g => g.id === id)); }
  function mtgPlaceScore(s, p, id) {
    const g = D.PERF.find(x => x.id === id); const slots = s.mtg.slots[id];
    const mult = slots[0]; return g.unit * Math.min(mtgGoalUnits(s, p, id), mult);
  }
  function mtgLegal(s, p) {
    const m = s.mtg; const acts = [];
    const tokAvail = p.speech.board > 0 || tileReady(p); const canPlace = id => m.slots[id].length > 0 && !m.placed[id].includes(p.seat) && tokAvail;
    const tableIds = m.table.slice();
    if (!m.played[p.seat]) {
      p.hand.forEach(h => {
        acts.push({ k: 'mtg', play: h, place: null });
        const g = D.PERF.find(x => x.id === h);
        if (tokAvail) acts.push({ k: 'mtg', play: h, place: h });
        // libro/Reference book: si juegas tu Objetivo y colocas ficha en el mismo turno, la ficha va en el Objetivo que has jugado
      });
      tableIds.forEach(t => { if (canPlace(t)) acts.push({ k: 'mtg', play: null, place: t }); });
    } else {
      acts.push({ k: 'pass' });
      tableIds.forEach(t => { if (canPlace(t)) acts.push({ k: 'mtg', play: null, place: t }); });
    }
    // dedupe: placing on a goal just played is legal only if that goal is the played one
    return acts.filter(a => !(a.play != null && a.place != null && a.play !== a.place && !m.played[p.seat] && false));
  }
  function mtgApply(s, p, a) {
    const m = s.mtg;
    if (a.k === 'pass') { m.passes++; } else {
      m.passes = 0;
      if (a.play != null) {
        p.hand.splice(p.hand.indexOf(a.play), 1);
        m.table.push(a.play); const g = D.PERF.find(x => x.id === a.play);
        m.slots[a.play] = g.slots.slice(); m.placed[a.play] = []; m.played[p.seat] = true;
        m.playedBy = m.playedBy || {}; m.playedBy[a.play] = p.seat;
      }
      if (a.place != null) {
        const pts = mtgPlaceScore(s, p, a.place);
        m.slots[a.place].shift(); m.placed[a.place].push(p.seat);
        if (tileReady(p)) { p.garageTiles[4].flipped = true; m.tileUsed = (m.tileUsed || []); m.tileUsed.push(p.seat); } else { p.speech.board--; m.used[p.seat]++; }
        B.gainPP(s, p, pts); log(s, { t: 'speak', seat: p.seat, goal: a.place, pts });
      }
    }
    // next turn
    m.idx = (m.idx + 1) % m.order.length;
    if (m.passes >= m.order.length) { endMeeting(s); return; }
    s.cur = m.order[m.idx];
    if (s.solo) botMeetingLoop(s);
  }
  function endMeeting(s) {
    const m = s.mtg;
    s.players.forEach(p => {
      p.speech.supply += m.used[p.seat] + ((m.tileUsed || []).includes(p.seat) ? (p.tileSpeech = false, 1) : 0);
      // generic tokens -> own tokens onto board
      while ((p.genSpeech || 0) > 0 && p.speech.supply > 0 && p.speech.board < B.speechSlots(p)) { p.genSpeech--; p.speech.supply--; p.speech.board++; }
    });
    s.perfDisc.push(...m.table);
    s.phase = 'endmeeting';
    s.em = { order: s.solo ? [0, 0] : m.order.slice(), idx: 0, cards: [] };
    s.mtg = null;
    s.cur = s.em.order[0];
    s.meeting = false;
  }
  function emApply(s, a) {
    const p = s.players[s.cur];
    p.hand.splice(p.hand.indexOf(a.card), 1);
    s.em.cards.push(a.card);
    s.em.idx++;
    if (s.em.idx >= s.em.order.length) {
      const row = s.em.cards.slice();
      while (row.length < 4) row.push(drawPerf(s));
      if (s.solo) C.shuffle(s, row);
      s.perfRow = row.filter(x => x != null);
      if (s.solo) { const q = s.players[0]; let g = 0; while (q.hand.length < 4 && g++ < 6) { const c = drawPerf(s); if (c != null) q.hand.push(c); } }
      else s.players.forEach(q => { q.hand.push(drawPerf(s)); q.hand.push(drawPerf(s)); q.hand = q.hand.filter(x => x != null); });
      if (s.cycle < 3) s.cycle++;
      s.em = null;
      if (s.solo && SO.checkFire(s)) return;
      finishDay(s);
    } else s.cur = s.em.order[s.em.idx];
  }
  function drawPerf(s) {
    if (!s.perfDeck.length) { s.perfDeck = C.shuffle(s, s.perfDisc.splice(0)); }
    return s.perfDeck.length ? s.perfDeck.pop() : null;
  }

  // ======================= WORK ACTIONS =======================
  // shifts accounting
  function shiftCap(p) { return B.shiftCap(p); }
  function maxMore(s, p) {
    const c = s.ctx;
    const total = c.base + c.bankUsed + (p.chargers.includes(4) && c.dept === 4 && !c.chargerAdmin ? 0 : 0);
    return Math.min(B.usableBank(p) - 0, shiftCap(p) - (c.base + c.bankUsed + (c.adminBonus || 0)));
  }
  function canPay(s, p, n) { const c = s.ctx; return c.shifts + Math.max(0, Math.min(B.usableBank(p), shiftCap(p) - c.base - c.bankUsed)) >= n; }
  function pay(s, p, n) {
    const c = s.ctx;
    while (c.shifts < n) { c.shifts++; c.bankUsed++; p.shiftBank--; }
    c.shifts -= n; c.used += n;
  }
  function deptsOf(s) { const c = s.ctx; return c.other == null ? [c.dept] : [c.dept, c.other]; }
  const taskDepts = s => { const c = s.ctx; return c.dept === 4 ? (c.other == null ? [] : [c.other]) : [c.dept]; };

  function legalWork(s) {
    const c = s.ctx, p = s.players[c.seat]; const out = [];
    const td = taskDepts(s);
    // admin: choose the other department first (once, before spending anything is not required; allowed anytime before tasks)
    if (c.dept === 4 && c.other == null) {
      for (let d = 0; d < 4; d++) if (!(s.n === 2 && false)) out.push({ k: 'adminPick', dept: d });
    }
    const can1 = canPay(s, p, 1);
    // training (any department of the turn)
    deptsOf(s).forEach(d => { if (can1 && p.train[d] < D.TRAIN_MAX) out.push({ k: 'train', dept: d }); });
    // homework
    deptsOf(s).forEach(d => { if (B.usableBooks(p) > 0 && p.train[d] < D.TRAIN_MAX) out.push({ k: 'book', dept: d }); });
    if (td.includes(3) && can1) {
      const rows = s.design.rows;
      if (p.desk.length < B.deskCap(p)) {
        for (let r = 0; r < 2; r++) for (let col = 0; col < 4; col++) if (rows[r][col]) out.push({ k: 'design', row: r, col });
        if (p.certLevel[3] >= 1) { if (s.design.first[0].length) out.push({ k: 'adesign', src: 'first0' }); if (s.design.first[1].length) out.push({ k: 'adesign', src: 'first1' }); if (s.design.central.length) out.push({ k: 'adesign', src: 'central' }); }
      }
    }
    if (td.includes(2) && can1) {
      if (!c.didKanban && p.kanban.length) p.kanban.forEach(card => { [true, false].forEach(top => [false, true].forEach(rot => out.push({ k: 'kanban', card, top, rot }))); });
      for (let x = 0; x < 6; x++) { const mx = Math.min(s.wh[x], B.storageCap(p) - B.partsHeld(p)); for (let n = 1; n <= mx; n++) out.push({ k: 'collect', part: x, n }); }   // libro: «cualquier número de piezas de un almacén» (elige el jugador)
      if (p.certLevel[2] >= 1 && !c.didVouch && s.tok.vouch > 0) out.push({ k: 'voucher' });
    }
    if (td.includes(1)) recycleActions(s, p, out), assemblyActions(s, p, out, can1);
    if (td.includes(0)) { recycleActions(s, p, out); rdActions(s, p, out); }
    if (c.dept === 4 && can1 && !c.chargerTaken && s.opts.expansion) for (let k = 0; k < 5; k++) if (s.chargerPool > 0 && !p.chargers.includes(k)) out.push({ k: 'charger', id: k });
    specialActions(s, p, out);
    out.push({ k: 'end' });
    return out;
  }
  function specialActions(s, p, out) {
    const c = s.ctx;
    if (s.opts.delayed) p.garageTiles.forEach((t, g) => { if (t && !t.flipped && !t.special && p.cars[g] && t.turnId !== s.turnNo && g < 4) out.push({ k: 'flip', garage: g }); });
    const t = p.garageTiles[4];
    if (!t || !t.special || t.flipped || !p.cars[4] || t.turnId === s.turnNo) return;
    if (t.id === 'upgrade') RD.upgradeOptions(s, p).forEach(o => { if (s.supply[o.part] > 0) o.free.forEach(slot => out.push({ k: 'upgrade', design: o.designId, slot, voucher: false, supply: true, free: true, special: true, double: false })); });
    if (t.id === 'train2') for (let d1 = 0; d1 < 5; d1++) for (let d2 = d1 + 1; d2 < 5; d2++) if (p.train[d1] < D.TRAIN_MAX && p.train[d2] < D.TRAIN_MAX) out.push({ k: 'train2', a: d1, b: d2 });
    if (t.id === 'design' && p.desk.length < B.deskCap(p)) for (let r = 0; r < 2; r++) for (let col = 0; col < 4; col++) if (s.design.rows[r][col]) out.push({ k: 'sdesign', row: r, col });
  }

  function recycleActions(s, p, out) {
    if (out.some(a => a.k === 'recycle')) return;
    s.recycle.forEach(t => { for (let g = 0; g < 6; g++) if (p.parts[g] > 0 && g !== t && !s.recycle.includes(g)) out.push({ k: 'recycle', give: g, take: t }); });
  }

  function pathVariants(s, model) {
    const res = []; const seen = new Set();
    const queue = [[]];
    while (queue.length) {
      const vec = queue.shift(); let used = 0;
      const t = clone({ conveyor: s.conveyor, carSupply: s.carSupply });
      const tmp = { conveyor: t.conveyor, carSupply: t.carSupply };
      const ev = A.movePath(tmp, model, (node, opts) => { const v = vec[used] != null ? vec[used] : 0; used++; return v; });
      const key = JSON.stringify(ev.filter(e => e.t === 'move' || e.t === 'exit').map(e => e.to || 'X' + e.pp));
      if (!seen.has(key)) { seen.add(key); res.push(vec.slice(0, used)); }
      if (used > vec.length) { for (let b = 1; b < 2; b++) queue.push(vec.concat([b])); }
      if (res.length > 12) break;
    }
    return res.length ? res : [[]];
  }

  function assemblyActions(s, p, out, can1) {
    if (!can1) return;
    const hasCharger = p.chargers.includes(1);
    for (let m = 0; m < 5; m++) {
      if (s.asm[m].length >= D.ASM_SPACES[m]) continue;
      const allowed = A.allowedParts(s, m, p, hasCharger);
      allowed.forEach(x => {
        const variants = pathVariants(s, m);
        if (p.parts[x] > 0) variants.forEach(v => out.push({ k: 'provide', model: m, part: x, voucher: false, path: v }));
        else if (usableV(p) > 0 && s.supply[x] > 0) variants.forEach(v => out.push({ k: 'provide', model: m, part: x, voucher: true, path: v }));
      });
    }
  }
  const usableV = p => B.usableVouch(p);

  function rdActions(s, p, out) {
    const c = s.ctx; const can1 = canPay(s, p, 1);
    // claim: one car per action, cost by slot
    const maxSlots = Math.min(4, s.pace.length);
    for (let slot = 0; slot < maxSlots; slot++) {
      if (c.claimed.includes(slot)) continue;
      const cost = RD.claimCost(slot);
      if (!canPay(s, p, cost)) continue;
      const freeG = RD.garageEmpty(p).filter(g => !c.pend || true);
      if (!freeG.length) continue;
      p.desk.filter(d => d.model === s.pace[slot]).forEach(d => {
        const seen = new Set();
        const gs = s.opts.planner ? [freeG[0]] : freeG;
        gs.forEach(g => { if (s.opts.delayed && g < 4 && p.reserve.length) p.reserve.forEach((t, ti) => { if (!out.some(o => o.k === 'claim' && o.slot === slot && o.design === d.id && o.garage === g && p.reserve[o.tile].id === t.id)) out.push({ k: 'claim', slot, design: d.id, garage: g, tile: ti }); }); else out.push({ k: 'claim', slot, design: d.id, garage: g }); });
      });
    }
    // upgrade
    if (can1) {
      const opts = RD.upgradeOptions(s, p);
      opts.forEach(o => {
        const partSrcs = [];
        if (p.parts[o.part] > 0) partSrcs.push({ voucher: false, part: o.part });
        else if (usableV(p) > 0 && s.supply[o.part] > 0) partSrcs.push({ voucher: true, part: o.part });
        partSrcs.forEach(ps => o.free.forEach(slot => {
          out.push({ k: 'upgrade', design: o.designId, slot, voucher: ps.voucher, double: false });
          if (p.certLevel[0] >= 1 && !p.doubleUsed && !s.doubleDone?.[o.part]) out.push({ k: 'upgrade', design: o.designId, slot, voucher: ps.voucher, double: true });
        }));
      });
    }
    if (p.chargers.includes(0) && !c.chargerUp) {
      RD.upgradeOptions(s, p).forEach(o => { if (s.supply[o.part] > 0) o.free.forEach(slot => out.push({ k: 'upgrade', design: o.designId, slot, voucher: false, supply: true, free: true, double: false })); });
    }
  }

  // ======================= APPLY =======================
  function legal(s) {
    if (s.over) return [];
    if (s.pending) return pendingLegal(s);
    switch (s.phase) {
      case 'orient': return orientLegal(s);
      case 'select': return selectLegal(s);
      case 'work': return legalWork(s);
      case 'meeting': return mtgLegal(s, s.players[s.cur]);
      case 'endmeeting': return s.players[s.cur].hand.slice().map(card => ({ k: 'emcard', card }));
    }
    return [];
  }

  function orientLegal(s) {
    const p = s.players[s.cur]; const o = s.orient;
    if (o.step === 1) {
      const out = [];
      s.certSlots[0].forEach((v, i) => { if (v == null) out.push({ k: 'ocert', slot: i }); });
      return out;
    }
    if (o.step === 3) return s.specialPool.map(id => ({ k: 'ospecial', id }));
    return expandOrient(s, p);
  }
  function expandOrient(s, p) {
    const out = [];
    const parts = []; for (let x = 0; x < 6; x++) if (s.supply[x] > 0) parts.push(x);
    const dsg = [];
    s.design.rows.forEach((r, ri) => r.forEach((t, ci) => { if (t) dsg.push({ row: ri, col: ci }); }));
    ['first0', 'first1', 'central'].forEach(src => { const st = src === 'central' ? s.design.central : s.design.first[+src.slice(5)]; if (st.length) dsg.push({ src }); });
    // car part is taken from Logistics (warehouses)
    const whParts = []; for (let x = 0; x < 6; x++) if (s.wh[x] > 0) whParts.push(x);
    whParts.forEach(x => dsg.forEach(d => out.push({ k: 'opick', part: x, design: d })));
    return out;
  }
  function selectLegal(s) {
    const who = s.selOrder[s.selIdx]; const p = s.players[who]; const out = [];
    for (let d = 0; d < 5; d++) {
      if (s.day > 1 && p.dept === d) continue;
      if ((s.n === 2 || s.solo) && s.sandraPos.dept === d && !(s.solo && s.players[who].bot)) continue;
      for (let k = 0; k < 2; k++) { if (s.ws[d][k] == null) out.push({ k: 'select', dept: d, slot: k }); }
    }
    return out;
  }
  function sandraNextWillBe() { return -1; }

  function pendingLegal(s) {
    const pd = s.pending;
    switch (pd.type) {
      case 'cert': { const f = B.certFreeSlots(s, s.players[pd.seat]); return f.slots.map(slot => ({ k: 'certslot', slot })); }
      case 'award': return pd.options.map(t => ({ k: 'award', type: t }));
      case 'garage': return [{ k: 'ok' }];
      case 'bot': return [{ k: 'ok' }];
      case 'solorec': return pd.opts.map((o, i) => ({ k: 'srec', i, a: o[0], b: o[1] }));
    }
    return [];
  }

  function apply(s, a) {
    const ev = [];
    if (s.pending) { applyPending(s, a); return afterAction(s); }
    switch (s.phase) {
      case 'orient': applyOrient(s, a); break;
      case 'select': applySelect(s, a); break;
      case 'work': applyWork(s, a); break;
      case 'meeting': mtgApply(s, s.players[s.cur], a); break;
      case 'endmeeting': emApply(s, a); break;
    }
    return afterAction(s);
  }
  function afterAction(s) { advance(s); if (s.solo) SO.track(s); return s; }

  function applyOrient(s, a) {
    const o = s.orient; const p = s.players[s.cur];
    if (o.step === 1 && a.k === 'ocert') {
      s.certSlots[0][a.slot] = p.seat; p.certSection = 0; p.certSlot = a.slot;
      B.applyBenefit(s, p, D.CERT_TRACK[0][a.slot]); B.unlockGains(p);
      if (s.solo) {
        SO.placeMarkers(s, a.slot); SO.orientTake(s); B.unlockGains(p);
        if (s.specialPool.length) { o.step = 3; o.idx = 0; o.order = [0]; s.cur = 0; } else startSelect(s);
        return;
      }
      o.idx++;
      if (o.idx >= o.order.length) { o.step = 2; o.idx = 0; o.order = certOrder(s); s.cur = o.order[0]; } else s.cur = o.order[o.idx];
    } else if (o.step === 2 && a.k === 'opick') {
      s.wh[a.part]--; p.parts[a.part]++;
      let d = a.design;
      let t;
      if (d.row != null) { t = s.design.rows[d.row][d.col]; s.design.rows[d.row][d.col] = null; }
      else if (d.src === 'central') t = s.design.central.pop();
      else { const r = +d.src.slice(5); t = s.design.first[r].pop(); }
      p.desk.push(t); p.designs.push(t);
      o.idx++;
      if (o.idx >= o.order.length) {
        B.refillDesigns(s); s.players.forEach(q => B.unlockGains(q));
        if (s.specialPool.length) { o.step = 3; o.idx = 0; o.order = certOrder(s).reverse(); s.cur = o.order[0]; }
        else startSelect(s);
      } else s.cur = o.order[o.idx];
    } else if (o.step === 3 && a.k === 'ospecial') {
      s.specialPool.splice(s.specialPool.indexOf(a.id), 1);
      p.garageTiles[4] = { id: a.id, flipped: false, special: true, turnId: -1 };
      if (a.id === 'speechtile' && p.speech.supply > 0) { p.speech.supply--; p.tileSpeech = true; }
      o.idx++;
      if (o.idx >= o.order.length) startSelect(s); else s.cur = o.order[o.idx];
    }
  }
  function applySelect(s, a) {
    const who = s.selOrder[s.selIdx]; const p = s.players[who];
    s.ws[a.dept][a.slot] = who; p.dept = a.dept; p.slot = a.slot;
    s.selIdx++;
    skipSandraSel(s);
  }

  function checkFactory(s, p) {
    const f = s.factory, g = s.factoryGot[p.seat];
    const nCars = S.cars(p).length, nUpg = S.upgd(p).length + p.desk.filter(d => d.upg).length, nCert = S.certCount(p);
    [['claim', nCars], ['upg', nUpg], ['cert', nCert]].forEach(([k, v]) => {
      f[k].forEach((e, i) => { if (!g[k][i] && v >= e.req && e.tok > 0) { g[k][i] = true; e.tok--; B.gainSpeech(s, p, 1); log(s, { t: 'factory', seat: p.seat, k, i }); } });
    });
  }

  function applyWork(s, a) {
    const c = s.ctx; const p = s.players[c.seat];
    switch (a.k) {
      case 'adminPick': c.other = a.dept; if (a.dept === 1 && !c.cleaned) { A.cleanOut(s); c.cleaned = true; } break;
      case 'train': pay(s, p, 1); doTrain(s, p, a.dept); break;
      case 'book': { p.books--; s.tok.books++; doTrain(s, p, a.dept); break; }
      case 'design': { pay(s, p, 1); const r = B.takeDesign(s, p, { row: a.row, col: a.col }); c.touchedDesign = true; break; }
      case 'adesign': { pay(s, p, 1); B.takeDesign(s, p, a.src); c.touchedDesign = true; break; }
      case 'kanban': { pay(s, p, 1); B.issueKanban(s, p, a.card, a.top, a.rot); c.didKanban = true; break; }
      case 'collect': { pay(s, p, 1); B.collectParts(s, p, a.part, a.n || 99); break; }
      case 'voucher': { pay(s, p, 1); B.receiveVoucher(s, p); c.didVouch = true; break; }
      case 'recycle': A.recycleSwap(s, p, a.give, a.take); break;
      case 'provide': {
        pay(s, p, 1);
        if (a.voucher) { p.vouch--; s.tok.vouch++; s.supply[a.part]--; } else p.parts[a.part]--;
        s.asm[a.model].push(a.part);
        let used = 0; const vec = a.path || [];
        const ev = A.movePath(s, a.model, () => { const v = vec[used] != null ? vec[used] : 0; used++; return v; });
        ev.forEach(e => { if (e.t === 'exit') { A.enterTest(s, p, e.model, e.pp); } });
        log(s, { t: 'provide', seat: p.seat, model: a.model, part: a.part, ev });
        break;
      }
      case 'claim': {
        pay(s, p, RD.claimCost(a.slot));
        const m = s.pace[a.slot];
        const i = p.desk.findIndex(d => d.id === a.design); const d = p.desk.splice(i, 1)[0];
        p.designs = p.designs.filter(z => z.id !== d.id); s.design.central.unshift(d);
        c.claimed.push(a.slot);
        p.cars[a.garage] = { model: m };
        if (s.opts.delayed && a.garage < 4) { const rt = p.reserve.splice(a.tile || 0, 1)[0]; rt.turnId = s.turnNo; p.garageTiles[a.garage] = rt; }
        else if (p.garageTiles[a.garage] && p.garageTiles[a.garage].special) { p.garageTiles[a.garage].turnId = s.turnNo; if (p.garageTiles[a.garage].id === 'carvalue') { p.garageTiles[a.garage].flipped = true; B.gainPP(s, p, D.MODEL_VALUE[m]); } }
        else applyGarage(s, p, a.garage);
        RD.updateTested(p);
        checkFactory(s, p);
        break;
      }
      case 'upgrade': {
        const d = p.desk.find(x => x.id === a.design);
        if (a.free) { if (a.special) p.garageTiles[4].flipped = true; else c.chargerUp = true; s.supply[d.part]--; }
        else { pay(s, p, 1); if (a.voucher) { p.vouch--; s.tok.vouch++; s.supply[d.part]--; } else p.parts[d.part]--; }
        const wasDouble = a.double;
        const r = RD.applyUpgrade(s, p, a.design, a.slot, true, wasDouble);
        if (wasDouble) { p.doubleUsed = true; s.doubleDone = s.doubleDone || {}; s.doubleDone[d.part] = true; }
        // upgraded design moves off desk to side
        d.upg = true; p.designs = p.designs.filter(z => z.id !== d.id); p.designs.push(d);
        RD.updateTested(p); checkFactory(s, p);
        break;
      }
      case 'charger': { pay(s, p, 1); p.chargers.push(a.id); s.chargerPool--; c.chargerTaken = true; if (a.id === 4) { /* admin charger: +1 extra shift */ } break; }
      case 'flip': { applyGarageForce(s, p, a.garage); break; }
      case 'train2': { doTrain(s, p, a.a); if (!s.pending) doTrain(s, p, a.b); else s.pending.chain = a.b; p.garageTiles[4].flipped = true; break; }
      case 'sdesign': { B.takeDesign(s, p, { row: a.row, col: a.col }); c.touchedDesign = true; p.garageTiles[4].flipped = true; break; }
      case 'end': endTurn(s, p); return;
    }
    if (s.pending) return;
  }

  function doTrain(s, p, dept) {
    const ev = B.trainStep(s, p, dept);
    p.trainOrder[dept] = ++s.tick;
    ev.forEach(e => {
      if (e.t === 'firstExpert' && s.solo) B.gainPP(s, p, 3);
      if (e.t === 'certify' && s.solo && !s.solo.firstCert[e.dept]) { s.solo.firstCert[e.dept] = true; B.gainPP(s, p, 2); }
      if (e.t === 'certify') { B.completeCert(s, p, e.dept); if (e.dept === 0) p.doubleUnlocked = true; s.pending = { type: 'cert', seat: p.seat, dept: e.dept }; checkFactory(s, p); }
      if (e.t === 'award') { const left = s.awardsLeft[e.dept]; if (left.length) s.pending = Object.assign(s.pending || {}, { type: s.pending ? s.pending.type : 'award', seat: p.seat, dept: e.dept, options: left.slice(), after: s.pending ? 'award' : null }); }
    });
  }
  function applyPending(s, a) {
    const pd = s.pending; const p = s.players[pd.seat];
    if (pd.type === 'bot') { s.pending = null; SO.resolve(s, pd); if (pd.kind === 'meeting') afterBotMeeting(s); else if (pd.kind === 'select') { s.selIdx++; skipSandraSel(s); } return; }
    if (pd.type === 'solorec') { SO.recycSwap(s, a.a, a.b); s.pending = null; return; }
    if (a.k === 'certslot') {
      B.moveCertMarker(s, p, a.slot);
      if (pd.after === 'award') { s.pending = { type: 'award', seat: pd.seat, dept: pd.dept, options: pd.options }; return; }
      s.pending = null;
      if (pd.chain != null) { const q = pd.chain; doTrain(s, p, q); }
    } else if (a.k === 'award') {
      const left = s.awardsLeft[pd.dept]; left.splice(left.indexOf(a.type), 1);
      applyAward(s, p, a.type); s.pending = null;
    }
  }
  function afterBotMeeting(s) {
    const m = s.mtg; m.passes = m.botPlaced ? 0 : m.passes + 1;
    m.idx = (m.idx + 1) % m.order.length;
    if (m.passes >= m.order.length) { endMeeting(s); return; }
    s.cur = m.order[m.idx]; botMeetingLoop(s);
  }
  function applyAward(s, p, t) {
    if (t === 'pp2') B.gainPP(s, p, 2); else if (t === 'bank1') B.gainBank(s, p, 1); else if (t === 'vouch1') B.gainVouch(s, p, 1); else if (t === 'book1') B.gainBook(s, p, 1);
  }

  function applyGarage(s, p, g) {
    const tile = p.garageTiles[g]; if (!tile || tile.flipped || tile.special) return;
    if (s.opts.delayed && g < 4) return;
    tile.flipped = true;
    const id = tile.id;
    if (id === 'speech' || id === 'speech1') B.gainSpeech(s, p, 1);
    else if (id === 'bank2') B.gainBank(s, p, 2); else if (id === 'bank1') B.gainBank(s, p, 1);
    else if (id === 'vouch2') B.gainVouch(s, p, 2); else if (id === 'vouch1') B.gainVouch(s, p, 1);
    else if (id === 'book2') B.gainBook(s, p, 2); else if (id === 'book1') B.gainBook(s, p, 1);
    else if (id === 'mix') { B.gainVouch(s, p, 1); B.gainSpeech(s, p, 1); B.gainBook(s, p, 1); B.gainBank(s, p, 1); }
  }

  function applyGarageForce(s, p, g) { const t = p.garageTiles[g]; if (!t) return; const sv = s.opts.delayed; s.opts.delayed = false; applyGarage(s, p, g); s.opts.delayed = sv; }
  function endTurn(s, p) {
    const c = s.ctx;
    p.lastUsed = c.used; p.lastWaste = c.shifts;
    { const t5 = p.garageTiles[4]; if (t5 && t5.special && t5.id === 'shift5' && !t5.flipped && (c.base + c.bankUsed) > 4) t5.flipped = true; }
    // remove claimed cars from test track, advance pace car
    if (c.claimed.length) {
      c.claimed.sort((x, y) => y - x).forEach(i => s.pace.splice(i, 1));
      const old = s.paceCar; s.paceCar = (s.paceCar + c.claimed.length) % s.trackLen;
      if (RD.crossedStripe(s, old, c.claimed.length)) s.meeting = true;
    }
    if (c.touchedDesign) B.refillDesigns(s);
    A.refreshDemand(s);
    B.unlockGains(p);
    p.extra = {};
    s.ctx = null;
  }

  const API = { setup, legal, apply, advance, clone, certOrder, wsOrder, mtgPlaceScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVENGINE = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
