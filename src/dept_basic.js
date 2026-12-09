// Kanban EV — Design, Logistics, training/certification/awards rules
(function (root) {
  'use strict';
  const D = (typeof require !== 'undefined') ? require('./data.js') : root.KEVDATA;
  const C = (typeof require !== 'undefined') ? require('./engine_core.js') : root.KEVCORE;

  // ---------- gains (locked until end of turn) ----------
  function gainBank(s, p, n) { p.locks.bank += n; p.shiftBank += n; }
  function gainBook(s, p, n) { n = Math.min(n, s.tok ? s.tok.books : n); if (n <= 0) return; if (s.tok) s.tok.books -= n; p.locks.books += n; p.books += n; }
  function gainVouch(s, p, n) { n = Math.min(n, s.tok ? s.tok.vouch : n); if (n <= 0) return; if (s.tok) s.tok.vouch -= n; p.locks.vouch += n; p.vouch += n; }
  const usableBank = p => p.shiftBank - p.locks.bank;
  const usableBooks = p => p.books - p.locks.books;
  const usableVouch = p => p.vouch - p.locks.vouch;
  function unlockGains(p) { p.locks.bank = 0; p.locks.books = 0; p.locks.vouch = 0; }
  function gainPP(s, p, n) { p.pp += n; if (p.pp < 0 && !s.solo) p.pp = 0; }

  // Generic Speech token: returns to supply; player's own token moves onto the board if a slot is free
  function speechSlots(p) { return 4 + (p.certLevel[4] >= 1 ? 1 : 0); }
  function gainSpeech(s, p, n) {
    for (let i = 0; i < n; i++) {
      if (p.speech.supply > 0 && p.speech.board < speechSlots(p)) { p.speech.supply--; p.speech.board++; }
      else p.genSpeech = (p.genSpeech || 0) + 1;
    }
  }

  // ---------- capacities ----------
  const storageCap = p => 5 + (p.certLevel[2] >= 1 ? 1 : 0);
  const deskCap = p => 4 + (p.certLevel[3] >= 1 ? 1 : 0);
  const partsHeld = p => p.parts.reduce((a, b) => a + b, 0);
  const shiftCap = p => 4 + (p.garageTiles.some(t => t && t.id === 'shift5' && !t.used) ? 1 : 0);

  // ---------- Design department ----------
  // s.design = { rows: [[4 slots],[4 slots]], first: [stackTop, stackBottom], central: [] }
  // slots hold design tiles {id, part} or null; index 0..3 left->right; cols 2,3 give benefit (bank, book)
  function initDesigns(s) {
    const tiles = [];
    let id = 0;
    for (let m = 0; m < 5; m++) for (let part = -1; part < 6; part++) tiles.push({ id: id++, model: m, part, upg: false, tested: false });
    C.shuffle(s, tiles);
    s.design = { rows: [[], []], first: [[], []], central: [] };
    const take = n => tiles.splice(0, n);
    s.design.first[0] = take(5); s.design.first[1] = take(5);
    s.design.central = take(tiles.length - 8);
    s.design.rows[0] = take(4); s.design.rows[1] = take(4);
  }
  function designColBenefit(col) { return col === 2 ? 'bank' : col === 3 ? 'book' : null; }

  // refill at end of turn: slide right, fill from first office stack else central
  function refillDesigns(s) {
    const d = s.design;
    for (let r = 0; r < 2; r++) {
      const row = d.rows[r].filter(Boolean);
      const out = new Array(4).fill(null);
      for (let i = 0; i < row.length; i++) out[4 - row.length + i] = row[i];
      d.rows[r] = out;
    }
    for (let r = 0; r < 2; r++) {
      for (let i = 3; i >= 0; i--) {
        if (d.rows[r][i]) continue;
        let t = d.first[r].pop();
        if (!t) t = d.central.pop();
        d.rows[r][i] = t || null;
      }
    }
    // if still empty spaces, fill top row first from whatever remains
    for (let r = 0; r < 2; r++) for (let i = 3; i >= 0; i--) if (!d.rows[r][i]) { const t = d.central.pop(); if (t) d.rows[r][i] = t; }
  }

  // take design from display (row,col). advanced: from stacks (src: 'first0'|'first1'|'central')
  function takeDesign(s, p, src) {
    if (p.desk.length >= deskCap(p)) return { ok: false, err: 'desk-full' };
    let tile, ev = [];
    if (typeof src === 'object' && src.row != null) {
      tile = s.design.rows[src.row][src.col];
      if (!tile) return { ok: false, err: 'empty' };
      s.design.rows[src.row][src.col] = null;
      const b = designColBenefit(src.col);
      if (b === 'bank') { gainBank(s, p, 1); ev.push('bank'); }
      if (b === 'book') { gainBook(s, p, 1); ev.push('book'); }
      p.extra.well = p.extra.well || 0; p.extra.well++;
      // all four benefit-column designs in one turn: +1 bank +1 book extra
      p.extra.wellCols = p.extra.wellCols || [];
      p.extra.wellCols.push(src.row + ':' + src.col);
      const need = ['0:2', '1:2', '0:3', '1:3'];
      if (need.every(k => p.extra.wellCols.includes(k)) && !p.extra.wellDone) { gainBank(s, p, 1); gainBook(s, p, 1); p.extra.wellDone = true; ev.push('wellAll'); }
    } else if (src === 'first0' || src === 'first1') {
      const r = src === 'first0' ? 0 : 1;
      tile = s.design.first[r].pop();
      if (!tile) return { ok: false, err: 'empty' };
      if (!s.design.first[r].length) { const c = s.design.central.pop(); if (c) s.design.first[r].push(c); }
    } else if (src === 'central') {
      tile = s.design.central.pop();
      if (!tile) return { ok: false, err: 'empty' };
      if (p.chargers.includes(3)) { gainBook(s, p, 1); ev.push('chargerBook'); }
    }
    p.desk.push(tile); p.designs.push(tile);
    return { ok: true, tile, ev };
  }

  // ---------- Logistics ----------
  // s.wh[part] = count (6 warehouses)
  function initWarehouses(s) { s.wh = [0, 0, 0, 0, 0, 0]; }
  function issueKanban(s, p, cardIdx, topGetsFour, orient180) {
    if (p.extra.kanbanDone) return { ok: false, err: 'once' };
    const idx = p.kanban.indexOf(cardIdx); if (idx < 0) return { ok: false };
    let card = D.KANBAN[cardIdx].slice();
    if (orient180) card = card.slice().reverse();
    const four = card.slice(0, 4), two = card.slice(4);
    const topSide = topGetsFour ? four : two;
    const botSide = topGetsFour ? two : four;
    const added = [];
    topSide.forEach(x => { if (D.TOP_SET[x] && s.supply[x] > 0) { s.supply[x]--; s.wh[x]++; added.push(x); } });
    botSide.forEach(x => { if (!D.TOP_SET[x] && s.supply[x] > 0) { s.supply[x]--; s.wh[x]++; added.push(x); } });
    p.kanban.splice(idx, 1); s.kanbanDeck.unshift(cardIdx);
    gainBank(s, p, p.chargers.includes(2) ? 2 : 1);
    const top = s.kanbanDeck.pop(); p.kanban.push(top);   // deck: draw from top (end), returned cards go to bottom (front)
    p.extra.kanbanDone = true;
    return { ok: true, added };
  }
  function collectParts(s, p, part, n) {
    n = Math.min(n, s.wh[part], storageCap(p) - partsHeld(p));
    if (n <= 0) return { ok: false };
    s.wh[part] -= n; p.parts[part] += n; return { ok: true, n };
  }
  function receiveVoucher(s, p) {
    if (p.certLevel[2] < 1 || p.extra.vouchDone) return { ok: false };
    p.extra.vouchDone = true; gainVouch(s, p, 1); return { ok: true };
  }

  // ---------- Training / certification / awards ----------
  // advance training one step; returns events. Handles certification and expert.
  function trainStep(s, p, dept) {
    const ev = [];
    if (p.train[dept] >= D.TRAIN_MAX) return ev;
    p.train[dept]++;
    if (p.train[dept] === D.TRAIN_CERT) { s.pendingCert = s.pendingCert || []; ev.push({ t: 'certify', dept }); }
    if (p.train[dept] === D.TRAIN_MAX) {
      if (!s.expertFirst) s.expertFirst = [false, false, false, false, false];
      if (!s.expertFirst[dept]) { s.expertFirst[dept] = true; gainSpeech(s, p, 1); ev.push({ t: 'firstExpert', dept }); }
      ev.push({ t: 'award', dept });
    }
    return ev;
  }

  // certification: p.certLevel[dept]=1 ; then marker moves to a free slot in next section
  // s.certSlots[section] = array of 4 player seats or null
  function initCert(s) { s.certSlots = D.CERT_TRACK.map(() => [null, null, null, null]); }
  function certFreeSlots(s, p) {
    const sec = (p.certSection || 0) + 1;
    if (sec >= D.CERT_TRACK.length) return { sec, slots: [] };
    const slots = [];
    s.certSlots[sec].forEach((v, i) => { if (v == null) slots.push(i); });
    return { sec, slots };
  }
  function applyBenefit(s, p, b) {
    if (b.pp) gainPP(s, p, b.pp);
    if (b.bank) gainBank(s, p, b.bank);
    if (b.book) gainBook(s, p, b.book);
    if (b.vouch) gainVouch(s, p, b.vouch);
    if (b.speech) gainSpeech(s, p, b.speech);
  }
  function moveCertMarker(s, p, slot) {
    const { sec, slots } = certFreeSlots(s, p);
    if (!slots.includes(slot)) return false;
    if (p.certSection != null && s.certSlots[p.certSection]) {
      const i = s.certSlots[p.certSection].indexOf(p.seat); if (i >= 0) s.certSlots[p.certSection][i] = null;
    }
    s.certSlots[sec][slot] = p.seat; p.certSection = sec; p.certSlot = slot;
    applyBenefit(s, p, D.CERT_TRACK[sec][slot]);
    return true;
  }
  function completeCert(s, p, dept) { p.certLevel[dept] = 1; }

  const API = {
    gainBank, gainBook, gainVouch, usableBank, usableBooks, usableVouch, unlockGains, gainPP, gainSpeech, speechSlots,
    storageCap, deskCap, partsHeld, shiftCap,
    initDesigns, refillDesigns, takeDesign, initWarehouses, issueKanban, collectParts, receiveVoucher,
    trainStep, initCert, certFreeSlots, applyBenefit, moveCertMarker, completeCert,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVBASIC = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
