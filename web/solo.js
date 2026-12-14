// Kanban EV — solo mode (Solo Rules & Reference Book): Mr Turczi and Mr Lacerda, the Colleagues
(function (root) {
  'use strict';
  const R = (typeof require !== 'undefined') ? require : null;
  const D = R ? R('./data.js') : root.KEVDATA;
  const C = R ? R('./engine_core.js') : root.KEVCORE;
  const A = R ? R('./assembly.js') : root.KEVASM;
  const B = R ? R('./dept_basic.js') : root.KEVBASIC;
  const RD = R ? R('./dept_rd.js') : root.KEVRD;
  const S = R ? R('./scoring.js') : root.KEVSCORE;

  // ---- decoded card data ----
  // Plan cards 1..10 (+ 11 = Reshuffle). department by number; recycling part printed at the bottom
  const PLAN_DEPT = [-1, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  const PLAN_RECYCLE = { 1: [1], 3: [4, 3], 5: [2], 7: [5], 9: [0] };   // Battery; Electronics+Drivetrain; Body; Motor; Autopilot
  const RESHUFFLE = 11;
  // Selection cards (18): [part, row] row 0 = top, 1 = bottom
  const SEL = [[3, 0], [4, 1], [4, 0], [1, 1], [1, 0], [1, 1], [3, 1], [0, 0], [0, 1], [2, 1], [5, 0], [5, 0], [4, 0], [5, 1], [0, 0], [3, 1], [2, 0], [2, 1]];
  const SANDRA_MODEL = [1, 3, 0, 4, 2];          // R&D Concept, Assembly SUV, Logistics City, Design Truck, Admin Sports
  const DIFF_TEXT = ['', 'Lacerda certificado', 'Discurso fácil (2 PP)', 'Ventaja de certificación', 'Mejoras productivas', 'Mejoras optimizadas', 'Cuotas aumentadas', 'Horas extra forzadas', 'A la altura de los colegas', 'Cláusula de despido inmediato'];
  const BOTNAME = { T: 'Sr. Turczi', L: 'Sr. Lacerda' };
  const TOPNAME = ['arriba', 'abajo'];

  const has = (s, id) => s.solo.diff.includes(id);
  const human = s => s.players[0];
  const speechPP = s => has(s, 2) ? 2 : 1;
  function loss(s, n) { if (n) { human(s).pp -= n; s.solo.lost += n; } }
  const botOf = (s, k) => s.players.find(p => p.bot === k);
  const certified = (s, p, d) => p.bot === 'L' && (has(s, 1) || p.certLevel[d] >= 1);

  // ---------------- setup ----------------
  function init(s) {
    const opts = s.opts;
    const st = s.solo = { diff: [], lost: 0, maxPP: 15, plan: { deck: [], disc: [], col: [] }, sel: { deck: [], disc: [] }, hold: {}, partCnt: {}, stack: [],
      parts: [0, 0, 0, 0, 0, 0], firstCert: [false, false, false, false, false], weeks: 0, eodDone: false, log: [] };
    // difficulty cards
    let dd = opts.soloDiff;
    if (dd == null || dd === 'random') dd = C.shuffle(s, [1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 2);
    st.diff = dd.slice().sort((a, b) => a - b);
    // colleagues
    const T = s.players[1], L = s.players[2];
    T.bot = 'T'; L.bot = 'L'; T.color = 'white'; L.color = 'black';
    s.players.forEach(p => { if (p.bot) { if (s.tok) s.tok.vouch += p.vouch; p.pp = 0; p.hand = []; p.kanban = []; p.speech = { board: 0, supply: 0 }; p.vouch = 0; p.kept = []; p.ai = 0; } });
    L.train = [1, 1, 1, 1, 1];
    // human: 4 performance goals, one factory goal per type with one token, one award per track with one token
    const h = human(s); h.hand.push(s.perfDeck.pop());
    ['claim', 'upg', 'cert'].forEach(k => { const e = s.factory[k][C.ri(s, 2)]; s.factory[k] = [{ req: e.req, tok: 1 }]; });
    s.factoryGot = s.players.map(() => ({ claim: [false], upg: [false], cert: [false] }));
    s.awardsLeft = s.awardsLeft.map(a => a.slice(0, 1));
    // shared design stack: 4 random upgradeable designs from the Central stack, then reshuffle
    const up = s.design.central.filter(t => t.part >= 0);
    C.shuffle(s, up);
    st.stack = up.slice(0, 4);
    s.design.central = s.design.central.filter(t => !st.stack.includes(t));
    C.shuffle(s, s.design.central);
    // Plan deck: 10 cards shuffled, 3 face-up in column, Reshuffle at the bottom
    const pd = C.shuffle(s, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    st.plan.col = [pd.pop(), pd.pop(), pd.pop()];
    pd.unshift(RESHUFFLE); st.plan.deck = pd;
    st.sel.deck = C.shuffle(s, SEL.map((_, i) => i));
    s.orient = { step: 1, order: [0], idx: 0 };
    s.cur = 0;
  }

  // after the human chose a Certification space in the leftmost section
  function placeMarkers(s, slot) {
    const T = botOf(s, 'T'), L = botOf(s, 'L');
    const ls = slot === 3 ? 2 : 3, ts = slot === 1 ? 0 : 1;   // libro solitario: Lacerda 1.ª posición (o 2.ª), Turczi 3.ª (o 4.ª), contando desde la derecha
    [[L, ls], [T, ts]].forEach(([p, sl]) => { s.certSlots[0][sl] = p.seat; p.certSection = 0; p.certSlot = sl; });
  }
  // replaces the normal "New Employee Orientation" picks
  function orientTake(s) {
    const p = human(s);
    const t = s.design.central.pop(); if (t) { p.desk.push(t); p.designs.push(t); }
    let miss = -1; for (let x = 0; x < 6; x++) if (s.wh[x] === 0 && miss < 0) miss = x;
    if (miss >= 0 && s.supply[miss] > 0) { s.supply[miss]--; p.parts[miss]++; }
    s.solo.log.push({ t: 'orient', part: miss, design: t && t.id });
  }

  // ---------------- decks ----------------
  function peekSel(s) {
    const x = s.solo.sel; if (!x.deck.length) { x.deck = C.shuffle(s, x.disc.splice(0)); }
    return x.deck[x.deck.length - 1];
  }
  const drawSel = s => { const k = peekSel(s); s.solo.sel.deck.pop(); return k; };

  function refillPlan(s) {
    const pl = s.solo.plan;
    const draw = () => { if (!pl.deck.length) pl.deck = C.shuffle(s, pl.disc.splice(0)); return pl.deck.pop(); };
    let guard = 0;
    while (pl.col.length < 3 && guard++ < 60) {
      const c = draw(); if (c == null) break;
      if (c === RESHUFFLE) pl.disc.push(c); else pl.col.push(c);
    }
    if (pl.disc.length && pl.disc[pl.disc.length - 1] === RESHUFFLE) {
      pl.deck = C.shuffle(s, pl.deck.concat(pl.disc.splice(0)));
    }
  }

  // ---------------- selection phase ----------------
  function selectPending(s) {
    const who = s.selOrder[s.selIdx]; const p = s.players[who];
    const k = peekSel(s); const card = SEL[k]; const col = s.solo.plan.col;
    const ci = card[1] === 0 ? 0 : col.length - 1; const plan = col[ci];
    const want = PLAN_DEPT[plan]; const slot = p.bot === 'T' ? 0 : 1;
    let d = -1;
    for (let j = 0; j < 5; j++) { const dd = (want + j) % 5; if (s.ws[dd][slot] == null && !(s.day > 1 && p.dept === dd)) { d = dd; break; } }
    const text = `${BOTNAME[p.bot]} voltea la carta de Selección (pieza: ${D.PART_NAMES[card[0]]}, fila ${TOPNAME[card[1]]}) y toma la carta de Plan n.º ${plan} (${D.DEPTS[want]}). `
      + (d === want ? `Se coloca en el puesto de ${slot ? 'abajo' : 'arriba'} de ${D.DEPTS[d]}.` : `El puesto no es válido, así que pasa al siguiente departamento válido: ${D.DEPTS[d]} (puesto de ${slot ? 'abajo' : 'arriba'}).`);
    s.pending = { type: 'bot', kind: 'select', seat: who, text, ci, plan, dept: d, slot };
    s.cur = who;
  }
  function selectResolve(s, pd) {
    const p = s.players[pd.seat]; const st = s.solo;
    const k = drawSel(s);
    st.plan.col.splice(pd.ci, 1);
    st.hold[p.seat] = { plan: pd.plan, sel: k };
    st.partCnt[p.seat] = 0;
    s.ws[pd.dept][pd.slot] = p.seat; p.dept = pd.dept; p.slot = pd.slot;
    st.log.push({ t: 'bsel', seat: p.seat, plan: pd.plan, dept: pd.dept });
  }

  // ---------------- work phase ----------------
  function workText(s, p) {
    const dept = p.dept, h = s.solo.hold[p.seat];
    const c = certified(s, p, dept);
    const n = c ? 2 : 1;
    const nm = BOTNAME[p.bot];
    const base = `${nm} trabaja en ${D.DEPTS[dept]}${c && p.bot === 'L' ? ' (certificado)' : ''}: avanza 1 en el entrenamiento de ${D.DEPTS[dept]}`;
    const per = [
      `; mejora ${n} diseño(s) de la pila compartida (con pieza de la reserva)${p.bot === 'L' ? ' y reclama el coche que sigue al coche guía' : ' y reclama el coche de mayor valor de la pista de pruebas'}.`,
      `; provee ${n} pieza(s) necesaria(s) (pieza de las cartas de Selección; coche según la posición de Sandra).`,
      `;${p.bot === 'L' ? ' emite una Orden Kanban y' : ''} selecciona ${n} tipo(s) de pieza de los almacenes.`,
      `; toma los 2 diseños de la columna de la posición de Sandra${c && p.bot === 'L' ? ' y el diseño superior de la pila central' : ''}.`,
      `; avanza ${n} vez/veces en el entrenamiento del departamento donde está Sandra.`][dept];
    return base + per;
  }
  function workPending(s, w) {
    const p = s.players[w.who]; p.dept = w.dept; p.slot = w.slot;
    s.pending = { type: 'bot', kind: 'work', seat: w.who, text: workText(s, p) };
    s.cur = w.who;
  }

  function pickPart(s, p, ok) {
    const st = s.solo; const n = st.partCnt[p.seat]++; let part;
    if (n === 0) part = SEL[st.hold[p.seat].sel][0];
    else if (n === 1) { const o = s.players.find(q => q.bot && q.seat !== p.seat); part = SEL[st.hold[o.seat].sel][0]; }
    else { const k = drawSel(s); part = SEL[k][0]; st.sel.disc.push(k); }
    for (let j = 0; j < 6; j++) { const x = (part + j) % 6; if (ok(x)) return x; }
    return -1;
  }
  function addPart(s, x) {
    const st = s.solo; st.parts[x]++;
    if (st.parts.reduce((a, b) => a + b, 0) > 6) {
      const held = [0, 1, 2, 3, 4, 5].filter(i => st.parts[i] > 0);
      const mn = Math.min(...held.map(i => s.val[i])); const tied = held.filter(i => s.val[i] === mn);
      const t = tied[C.ri(s, tied.length)]; st.parts[t]--; s.supply[t]++;
    }
  }
  function botCertify(s, p, dept) {
    p.certLevel[dept] = 1;
    if (!s.solo.firstCert[dept]) { s.solo.firstCert[dept] = true; loss(s, 2); }
    const sec = p.certSection + 1; if (sec >= D.CERT_TRACK.length) return;
    let sl; if (p.bot === 'L') sl = s.certSlots[sec][3] === 0 ? 2 : 3; else sl = s.certSlots[sec][1] === 0 ? 0 : 1;   // 1.ª/2.ª (Lacerda) y 3.ª/4.ª (Turczi) contando desde la derecha
    if (s.certSlots[sec][sl] != null) { sl = [0, 1, 2, 3].find(i => s.certSlots[sec][i] == null); if (sl == null) return; }
    s.certSlots[p.certSection][p.certSlot] = null;
    s.certSlots[sec][sl] = p.seat; p.certSection = sec; p.certSlot = sl;
    if (has(s, 3)) { const b = D.CERT_TRACK[sec][sl]; loss(s, (b.pp || 0) + (b.speech || 0) * speechPP(s)); }
  }
  function botTrain(s, p, dept) {
    if (p.train[dept] >= D.TRAIN_MAX) { if (has(s, 7) && human(s).shiftBank > 0) { const h = human(s); h.shiftBank--; if (h.locks.bank > h.shiftBank) h.locks.bank = h.shiftBank; } return; }
    p.train[dept]++; p.trainOrder[dept] = ++s.tick;
    if (p.train[dept] === D.TRAIN_CERT) botCertify(s, p, dept);
    if (p.train[dept] === D.TRAIN_MAX && !s.expertFirst[dept]) { s.expertFirst[dept] = true; loss(s, 3 + speechPP(s)); }
  }
  function botUpgrade(s, p) {
    const stk = s.solo.stack;
    for (let tries = 0; tries < stk.length; tries++) {
      const t = stk[stk.length - 1];
      const free = s.upgSlots[t.model].findIndex(v => v == null);
      if (free < 0 || s.supply[t.part] <= 0) { stk.unshift(stk.pop()); continue; }
      stk.pop(); s.supply[t.part]--;
      s.upgSlots[t.model][free] = t.part; s.upgradedParts[t.model].push(t.part);
      const before = s.val[t.part]; s.val[t.part] = Math.min(4, before + 1);
      loss(s, before >= 4 ? 6 : RD.valueOf(s, t.part));
      const b = D.UPG[t.model][free];
      if (b) { if (b.t === 'pp' && has(s, 4)) loss(s, b.n); else if (b.t !== 'pp' && has(s, 5)) loss(s, 1); }
      t.upg = true; p.designs.push(t); return true;
    }
    return false;
  }
  function botClaim(s, p, idx) {
    if (!s.pace.length) return false;
    const m = s.pace.splice(idx, 1)[0]; p.kept.push(m);
    const old = s.paceCar; s.paceCar = (s.paceCar + 1) % s.trackLen;
    if (RD.crossedStripe(s, old, 1)) s.meeting = true;
    return true;
  }
  function botProvide(s, p) {
    A.cleanOut(s);
    const part = pickPart(s, p, x => s.supply[x] > 0);
    if (part < 0) return false;
    const m0 = SANDRA_MODEL[s.sandraPos.dept]; const i0 = D.LANES.indexOf(m0);
    for (let k = 0; k < 5; k++) {
      const m = D.LANES[(i0 + k) % 5];
      if (!A.allowedParts(s, m, null, false).includes(part)) continue;
      s.supply[part]--; s.asm[m].push(part);
      const ev = A.movePath(s, m, (node, opts) => { if (p.bot === 'T') return 0; const v = D.CONV.vertical[node]; const j = v ? opts.indexOf(v) : -1; return j >= 0 ? j : 0; });
      ev.forEach(e => {
        if (e.t !== 'exit') return;
        loss(s, e.pp);
        for (let i = 0; i < 2; i++) if (D.DEMANDS[s.demandTiles[i]][0] === e.model && s.demandTok[i] > 0) { s.demandTok[i]--; loss(s, speechPP(s)); break; }
        if (s.pace.length >= 4) { const r = s.pace.shift(); s.carSupply[r]++; }
        s.pace.push(e.model);
      });
      return true;
    }
    return false;
  }
  function botKanban(s) {
    const idx = s.kanbanDeck.pop(); const card = D.KANBAN[idx].slice();
    const rot = !D.TOP_SET[card[0]];
    const c = rot ? card.slice().reverse() : card;
    const four = c.slice(0, 4), two = c.slice(4);
    const top4 = s.sandraPos.dept <= 2;
    (top4 ? four : two).forEach(x => { if (D.TOP_SET[x] && s.supply[x] > 0) { s.supply[x]--; s.wh[x]++; } });
    (top4 ? two : four).forEach(x => { if (!D.TOP_SET[x] && s.supply[x] > 0) { s.supply[x]--; s.wh[x]++; } });
    s.kanbanDeck.unshift(idx);
  }
  function botSelectParts(s, p) {
    const x = pickPart(s, p, y => s.wh[y] > 0); if (x < 0) return;
    s.supply[x] += s.wh[x] - 1; s.wh[x] = 0; addPart(s, x);
  }
  function botDesign(s, p, c) {
    const sd = s.sandraPos.dept; const got = [];
    for (let r = 0; r < 2; r++) {
      let t;
      if (sd === 0) { t = s.design.first[r].pop(); if (t && !s.design.first[r].length) { const q = s.design.central.pop(); if (q) s.design.first[r].push(q); } }
      else { t = s.design.rows[r][sd - 1]; s.design.rows[r][sd - 1] = null; }
      if (t) got.push(t);
    }
    if (c && p.bot === 'L') { const t = s.design.central.pop(); if (t) got.push(t); }
    got.forEach(t => { if (t.part >= 0) s.solo.stack.unshift(t); else { s.design.central.unshift(t); loss(s, 2); } });
    B.refillDesigns(s);
  }

  function workResolve(s, pd) {
    const p = s.players[pd.seat]; const dept = p.dept;
    botTrain(s, p, dept);
    const c = certified(s, p, dept); const n = c ? 2 : 1;
    switch (dept) {
      case 0: {
        for (let i = 0; i < n; i++) botUpgrade(s, p);
        if (p.bot === 'L') botClaim(s, p, 0);
        else { let bi = -1, bv = -1; s.pace.forEach((m, i) => { if (D.MODEL_VALUE[m] > bv) { bv = D.MODEL_VALUE[m]; bi = i; } }); if (bi >= 0) botClaim(s, p, bi); }
        break;
      }
      case 1: for (let i = 0; i < n; i++) botProvide(s, p); break;
      case 2: if (p.bot === 'L') botKanban(s); for (let i = 0; i < n; i++) botSelectParts(s, p); break;
      case 3: botDesign(s, p, c); break;
      case 4: for (let i = 0; i < n; i++) botTrain(s, p, s.sandraPos.dept); break;
    }
    s.solo.log.push({ t: 'bwork', seat: p.seat, dept });
  }

  // ---------------- end of day ----------------
  function endOfDay(s) {
    const st = s.solo; st.eodDone = true;
    const rem = st.plan.col[0];
    const parts = rem != null ? (PLAN_RECYCLE[rem] || []) : [];
    let opts = [];
    if (parts.length) {
      const k = drawSel(s); st.sel.disc.push(k); const sp = SEL[k][0];
      parts.forEach(a => { if (a !== sp && (s.recycle.includes(a) !== s.recycle.includes(sp))) opts.push([a, sp]); });
      st.lastRec = { sel: sp, opts: opts.length };
    }
    discardHold(s);
    if (opts.length === 1) recycSwap(s, opts[0][0], opts[0][1]);
    else if (opts.length > 1) { s.pending = { type: 'solorec', seat: 0, opts, text: 'Reciclaje de fin de día: hay más de un intercambio válido; elige cuál realizar.' }; s.cur = 0; }
  }
  function discardHold(s) {
    const st = s.solo;
    Object.keys(st.hold).forEach(k => { st.plan.disc.push(st.hold[k].plan); st.sel.disc.push(st.hold[k].sel); });
    st.hold = {};
  }
  function recycSwap(s, a, b) {
    const out = s.recycle.includes(a) ? a : b, inn = out === a ? b : a;
    s.recycle.splice(s.recycle.indexOf(out), 1); s.recycle.push(inn);
    s.supply[out]++; if (s.supply[inn] > 0) s.supply[inn]--;
  }

  // ---------------- end of week ----------------
  function endOfWeek(s) {
    const st = s.solo; st.weeks++;
    s.players.forEach(p => {
      if (!p.bot) return;
      const n = p.designs.filter(d => d.upg).length;
      loss(s, n * (has(s, 6) ? 3 : 2));
      p.designs = p.designs.filter(d => !d.upg);
    });
    if (has(s, 8)) loss(s, 2 * st.weeks);
  }

  // ---------------- meeting ----------------
  function meetingPending(s) {
    const m = s.mtg; const p = s.players[s.cur];
    const n = p.bot === 'L' ? s.cycle + 1 : 3;
    s.pending = { type: 'bot', kind: 'meeting', seat: p.seat, text: `${BOTNAME[p.bot]} participa en la reunión con ${n} ficha(s) de Discurso genérica(s), colocándolas ${p.bot === 'L' ? 'de izquierda a derecha con el multiplicador máximo' : 'de derecha a izquierda con un solo multiplicador'}.` };
  }
  function meetingResolve(s, pd) {
    const m = s.mtg; const p = s.players[pd.seat];
    const tab = m.table.slice(); if (p.bot === 'T') tab.reverse();
    let n = p.bot === 'L' ? s.cycle + 1 : 3; let placed = 0;
    for (const id of tab) {
      if (n <= 0) break;
      if (!m.slots[id].length || m.placed[id].includes(p.seat)) continue;
      const g = D.PERF.find(x => x.id === id);
      const mult = p.bot === 'L' ? m.slots[id][0] : 1;
      m.slots[id].shift(); m.placed[id].push(p.seat); loss(s, g.unit * mult); n--; placed++;
    }
    m.botDone = m.botDone || {}; m.botDone[p.seat] = true; m.botPlaced = placed;
  }

  // ---------------- tracking / firing ----------------
  function track(s) {
    const st = s.solo; if (!st) return;
    const h = human(s); if (h.pp > st.maxPP) st.maxPP = h.pp;
    if (has(s, 9) && h.pp <= 0 && st.maxPP > 0 && !s.over && s.phase !== 'orient') fire(s);
  }
  function fire(s) {
    s.fired = true; s.over = true; s.phase = 'over'; s.pending = null;
    s.final = finalTotals(s); s.winner = 2; s.soloRank = 'Despedido';
  }
  function checkFire(s) { if (human(s).pp <= 0 && !s.over) { fire(s); return true; } return false; }

  // ---------------- final scoring ----------------
  function lead(s, d) {
    return s.players.map(p => ({ seat: p.seat, pos: p.train[d], t: p.trainOrder[d] || 0 })).filter(x => x.pos > 0).sort((a, b) => b.pos - a.pos || b.t - a.t)[0];
  }
  function finalTotals(s) {
    const h = human(s); const f = RD.finalScore(s, h);
    let lh = 0; const lb = { 1: 0, 2: 0 };
    for (let d = 0; d < 5; d++) { const l = lead(s, d); if (!l) continue; if (l.seat === 0) lh++; else lb[l.seat]++; }
    const scoreBot = p => {
      const designs = p.designs.filter(d => d.upg).length + (p.bot === 'L' ? Math.ceil(s.solo.stack.length / 2) : Math.floor(s.solo.stack.length / 2));
      const cars = p.kept.reduce((a, m) => a + D.MODEL_VALUE[m], 0);
      return { train: 5 * lb[p.seat], designs: 2 * designs, cars, parts: 0 };
    };
    const bt = s.players[1], bl = s.players[2];
    const sT = scoreBot(bt), sL = scoreBot(bl);
    const partsVal = [0, 1, 2, 3, 4, 5].reduce((a, x) => a + s.solo.parts[x] * RD.valueOf(s, x), 0);
    sL.parts = partsVal;
    const botTot = o => o.train + o.designs + o.cars + o.parts;
    const humanPos = h.pp + f.fg + f.bank + f.tokens + f.cars + f.chargers + f.tested + 5 * lh;
    const total = humanPos - botTot(sT) - botTot(sL);
    return [
      { seat: 0, total, parts: Object.assign({ training: 5 * lh, base: h.pp, colleagues: -(botTot(sT) + botTot(sL)) }, f), tie: [S.cars(h).length, h.designs.filter(d => d.tested).length, h.shiftBank] },
      { seat: 1, total: botTot(sT), parts: sT, tie: [0, 0, 0] },
      { seat: 2, total: botTot(sL), parts: sL, tie: [0, 0, 0] },
    ];
  }
  function rank(s, total) {
    const h = human(s); const cars = S.cars(h); const diff = new Set(cars.map(c => c.model)).size;
    const testedD = h.designs.filter(d => d.tested); const tv = testedD.reduce((a, d) => a + RD.valueOf(s, d.part), 0);
    const bank = h.shiftBank, certs = S.certCount(h), tn = testedD.length;
    const sameModel = [0, 1, 2, 3, 4].some(m => cars.filter(c => c.model === m).length >= 5 && testedD.filter(d => d.model === m).length >= 6);
    const allModels = diff >= 5 && [0, 1, 2, 3, 4].every(m => testedD.some(d => d.model === m));
    if ((sameModel || allModels) && s.solo.maxPP < 20 && total >= 50) return 'MUSK-A-TIER';
    if (total >= 50 && diff >= 5 && tv >= 30 && bank >= 8 && certs >= 5) return 'EL CEO';
    if (total >= 30 && cars.length >= 3 && tv >= 12 && bank >= 5 && certs >= 4) return 'GERENTE DE FÁBRICA';
    if (total >= 15 && tn >= 2 && bank >= 2 && certs >= 2) return 'SUPERVISOR ADJUNTO';
    if (total >= 1 && tn >= 2) return 'BECARIO';
    return 'Sin rango (superviviente)';
  }
  function finish(s) {
    const f = finalTotals(s); s.final = f; const t = f[0].total;
    if (t <= 0) { s.fired = true; s.soloRank = 'Despedido'; s.winner = 2; }
    else { s.fired = false; s.soloRank = rank(s, t); s.winner = 0; }
  }

  // ---------------- resolve dispatch ----------------
  function resolve(s, pd) {
    const before = s.solo.lost; const p = s.players[pd.seat];
    if (pd.kind === 'select') selectResolve(s, pd);
    else if (pd.kind === 'work') workResolve(s, pd);
    else if (pd.kind === 'meeting') meetingResolve(s, pd);
    const d = s.solo.lost - before;
    if (pd.kind === 'select') s.log.push(BOTNAME[p.bot] + ' elige ' + D.DEPTS[p.dept] + (p.slot ? ' (abajo)' : ' (arriba)'));
    else s.log.push(BOTNAME[p.bot] + (pd.kind === 'meeting' ? ' en la reunión' : ' en ' + D.DEPTS[p.dept]) + (d ? ': te quita ' + d + ' PP' : ''));
  }

  const API = { init, placeMarkers, orientTake, refillPlan, selectPending, workPending, resolve, endOfDay, discardHold, recycSwap, endOfWeek,
    meetingPending, track, checkFire, fire, finalTotals, finish, rank, DIFF_TEXT, BOTNAME, PLAN_DEPT, SEL, has };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVSOLO = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
