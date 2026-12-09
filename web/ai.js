// Kanban EV — self-learning AI: linear afterstate value function learned by TD self-play
(function (root) {
  'use strict';
  const R = (typeof require !== 'undefined') ? require : null;
  const D = R ? R('./data.js') : root.KEVDATA;
  const C = R ? R('./engine_core.js') : root.KEVCORE;
  const E = R ? R('./engine.js') : root.KEVENGINE;
  const S = R ? R('./scoring.js') : root.KEVSCORE;
  const RD = R ? R('./dept_rd.js') : root.KEVRD;

  const NF = 56;
  function feats(s, seat) {
    const p = s.players[seat]; const f = new Array(NF).fill(0);
    const others = s.players.filter(q => q.seat !== seat);
    const cars = S.cars(p), upg = p.designs.filter(d => d.upg), tested = p.designs.filter(d => d.tested);
    let i = 0;
    f[i++] = p.pp / 50;
    f[i++] = (p.pp - others.reduce((a, q) => a + q.pp, 0) / Math.max(1, others.length)) / 30;
    f[i++] = p.shiftBank / 6; f[i++] = Math.min(p.shiftBank, 5) / 5;
    f[i++] = p.books / 4; f[i++] = p.vouch / 3;
    f[i++] = p.parts.reduce((a, b) => a + b, 0) / 6;
    f[i++] = p.desk.length / 4;
    f[i++] = p.desk.filter(d => d.part >= 0).length / 4;
    f[i++] = upg.length / 5; f[i++] = tested.length / 5;
    f[i++] = cars.length / 5;
    f[i++] = cars.reduce((a, c) => a + D.MODEL_VALUE[c.model], 0) / 20;
    f[i++] = S.certCount(p) / 5;
    f[i++] = p.train.reduce((a, b) => a + b, 0) / 25;
    f[i++] = p.train.filter(t => t >= 5).length / 5;
    f[i++] = (p.speech.board + (p.genSpeech || 0)) / 4;
    f[i++] = p.chargers.length / 5;
    f[i++] = Math.max(0, p.certSection) / 5;
    // training rank relative to others
    let lead = 0, behind = 0;
    for (let d = 0; d < 5; d++) { const mx = Math.max(...others.map(q => q.train[d]), 0); if (p.train[d] > mx) lead++; if (p.train[d] < Math.min(...others.map(q => q.train[d]), 9) && s.n > 1) behind++; }
    f[i++] = lead / 5; f[i++] = behind / 5;
    // car/test synergy
    f[i++] = p.desk.filter(d => s.pace.includes(d.model)).length / 4;
    f[i++] = s.pace.length / 4;
    // models tracks: upgrades on my car models
    let up = 0; cars.forEach(c => { up += s.upgSlots[c.model].filter(x => x != null).length; }); f[i++] = up / 15;
    // designs on desk that match cars in garages (future test)
    f[i++] = p.desk.filter(d => d.part >= 0 && cars.some(c => c.model === d.model)).length / 4;
    // part value of tested/upg
    f[i++] = upg.reduce((a, d) => a + RD.valueOf(s, d.part), 0) / 25;
    // sandra exposure: assembly empty parts etc
    f[i++] = (p.cars.filter(Boolean).length <= 2 ? 1 : 0);
    f[i++] = (S.upgd(p).length <= 2 ? 1 : 0);
    f[i++] = (p.desk.length <= 2 ? 1 : 0);
    f[i++] = (p.parts.reduce((a, b) => a + b, 0) <= 2 ? 1 : 0);
    // progress of game
    f[i++] = Math.min(1, s.day / 20);
    f[i++] = (s.cycle + s.week) / 6;
    // hand
    f[i++] = p.hand ? p.hand.length / 3 : 0;
    f[i++] = p.kanban.length / 2;
    // assembly progress for models I hold designs of
    let asmP = 0; p.desk.forEach(d => { asmP += s.asm[d.model].length / D.ASM_SPACES[d.model]; }); f[i++] = asmP / 4;
    // per-dept certification flags
    for (let d = 0; d < 5 && i < NF; d++) f[i++] = p.certLevel[d] >= 1 ? 1 : 0;
    // training positions near cert/expert
    f[i++] = p.train.filter(t => t === 2 || t === 4).length / 5;
    f[i++] = 1;
    i = 44;
    f[i++] = (s.ctx && s.ctx.seat === seat) ? s.ctx.used / 4 : 0;
    f[i++] = (p.lastUsed || 0) / 4;
    f[i++] = (p.lastWaste || 0) / 4;
    f[i++] = (p.locks.bank + p.locks.books + p.locks.vouch) / 4;
    // --- interaction with rivals: threats, denial, forcing Sandra's penalty onto rivals, positioning for next turns
    i = 48; const rv = others.filter(q => !q.bot);
    const mxr = fn => rv.length ? Math.max(...rv.map(fn)) : 0;
    f[i++] = mxr(q => S.cars(q).length) / 5 - cars.length / 5;                       // rival garage lead
    f[i++] = mxr(q => q.designs.filter(d => d.upg).length) / 5 - upg.length / 5;     // rival upgrade lead
    f[i++] = mxr(q => q.desk.filter(d => s.pace.includes(d.model)).length) / 4;      // rival can use the test track now
    f[i++] = mxr(q => q.shiftBank) / 6 - p.shiftBank / 6;                            // bank lead of rivals (tempo)
    const sd = s.sandraPos ? s.sandraPos.dept : 0; let exposedRv = 0, exposedMe = 0;
    if (!s.opts.nice) { const mn = Math.min(...s.players.filter(q => !q.bot).map(q => q.train[sd])); rv.forEach(q => { if (q.train[sd] === mn) exposedRv++; }); if (p.train[sd] === mn) exposedMe = 1; }
    f[i++] = exposedRv / 3; f[i++] = exposedMe;                                       // who Sandra will evaluate next
    f[i++] = mxr(q => q.certLevel.filter(l => l >= 1).length) / 5 - S.certCount(p) / 5;
    f[i++] = mxr(q => q.pp) / 50 - p.pp / 50;
    return f;
  }
  const dot = (w, f) => { let v = 0; for (let k = 0; k < NF; k++) v += (w[k] || 0) * f[k]; return v; };

  // action evaluation by afterstate
  function afterValue(s, a, seat, w) {
    const t = C.clone(s);
    t.rng = (Math.random() * 4294967295) >>> 0;
    E.apply(t, a);
    const f = feats(t, seat);
    return { v: dot(w, f), f, t };
  }

  const LEVELS = { 1: { temp: 1.2, eps: 0.12, wsel: 'easy' }, 2: { temp: 0.45, eps: 0.03, wsel: 'mid' }, 3: { temp: 0.12, eps: 0.0, wsel: 'hard' } };

  function candidates(s, L, cap) {
    if (L.length <= cap) return L;
    const keep = L.filter(a => a.k === 'end' || a.k === 'pass');
    const rest = L.filter(a => !(a.k === 'end' || a.k === 'pass'));
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    return keep.concat(rest.slice(0, cap - keep.length));
  }

  // returns {action, feat}
  function choose(s, L, w, level, opts) {
    opts = opts || {};
    const seat = s.cur === 'S' ? 0 : s.cur;
    if (L.length === 1) { const r = afterValue(s, L[0], seat, w); return { action: L[0], f: r.f, v: r.v }; }
    const cap = opts.cap || 36;
    const cs = candidates(s, L, cap);
    const lv = LEVELS[level] || LEVELS[3];
    if (Math.random() < lv.eps) { const a = cs[Math.floor(Math.random() * cs.length)]; const r = afterValue(s, a, seat, w); return { action: a, f: r.f, v: r.v }; }
    const sc = cs.map(a => afterValue(s, a, seat, w));
    const T = opts.temp != null ? opts.temp : lv.temp;
    const mx = Math.max(...sc.map(x => x.v));
    const ex = sc.map(x => Math.exp((x.v - mx) / T)); const z = ex.reduce((a, b) => a + b, 0);
    let r = Math.random() * z, k = 0; for (; k < ex.length - 1; k++) { r -= ex[k]; if (r <= 0) break; }
    return { action: cs[k], f: sc[k].f, v: sc[k].v };
  }

  const initWeights = () => { const w = new Array(NF).fill(0); w[0] = 0.5; w[1] = 0.5; w[2] = 0.1; w[11] = 0.2; w[9] = 0.2; w[13] = 0.2; w[44] = 0.15; w[46] = -0.15; return w; };
  const padW = w => { while (w.length < NF) w.push(0); return w; };

  const API = { NF, padW, feats, choose, initWeights, LEVELS, dot, afterValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVAI = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
