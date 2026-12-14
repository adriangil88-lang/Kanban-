// Kanban EV — assembly line: conveyor, recycling, clean-out, test track entry, demand
(function (root) {
  'use strict';
  const D = (typeof require !== 'undefined') ? require('./data.js') : root.KEVDATA;
  const C = (typeof require !== 'undefined') ? require('./engine_core.js') : root.KEVCORE;
  const CV = D.CONV;

  // s.asm[m] = array of part ids on that model's assembly spaces (length <= ASM_SPACES[m])
  // s.carSupply[m] = cars left in supply (8 per type, minus those placed)
  function initAssembly(s) {
    s.asm = [[], [], [], [], []];
    s.carSupply = [8, 8, 8, 8, 8];
    s.recycle = [];            // up to 3 different parts
    s.demand = [];             // [{model, tokens}] two tiles
    s.demandStack = D.DEMANDS.map((_, i) => i);
    C.shuffle(s, s.demandStack);
    s.demandTiles = [s.demandStack.pop(), s.demandStack.pop()];
    s.demandTok = s.demandTiles.map(i => D.DEMANDS[i][1]);
    s.carSupply.forEach((_, m) => { s.carSupply[m] -= 2; });   // car on lane start + first plate
    s.demandAside = [];
  }

  // clean out: full models return parts to supply
  function cleanOut(s) {
    const ev = [];
    for (let m = 0; m < 5; m++) {
      if (s.asm[m].length >= D.ASM_SPACES[m]) {
        s.asm[m].forEach(p => { s.supply[p]++; });
        s.asm[m] = [];
        ev.push({ t: 'clean', model: m });
      }
    }
    return ev;
  }

  // parts required next on a model: upgraded parts of designs (tile upgrades in R&D) first
  // s.upgraded[part] = true if any design for that part has been upgraded (from R&D)
  function allowedParts(s, m, p, ignoreOrder) {
    const cur = s.asm[m];
    if (cur.length >= D.ASM_SPACES[m]) return [];
    const out = [];
    const upg = (s.upgradedParts && s.upgradedParts[m]) || [];
    const missingUpg = upg.filter(x => !cur.includes(x));
    for (let x = 0; x < 6; x++) {
      if (cur.includes(x)) continue;
      if (!ignoreOrder && missingUpg.length && !missingUpg.includes(x)) continue;
      out.push(x);
    }
    return out;
  }

  // Move a car through the conveyor. choose(node, opts) -> option index (deterministic default 0)
  function movePath(s, model, choose) {
    const ev = [];
    const start = 'ST' + model;
    if (s.conveyor[start] == null) return ev;
    let node = start;
    let car = s.conveyor[start];
    delete s.conveyor[start];
    const seen = new Set();
    while (car != null) {
      const opts = CV.next[node];
      let nxt;
      if (!opts) break;
      if (opts.length === 1) nxt = opts[0];
      else nxt = opts[choose ? choose(node, opts) : 0];
      if (seen.has(nxt)) break; seen.add(nxt);
      if (nxt in CV.exitPP) {
        ev.push({ t: 'exit', model: car, pp: CV.exitPP[nxt], from: node });
        car = null;
        break;
      }
      const other = s.conveyor[nxt];
      s.conveyor[nxt] = car;
      ev.push({ t: 'move', model: car, from: node, to: nxt });
      car = other;
      node = nxt;
    }
    // new car at start of the line
    if (s.carSupply[model] > 0) { s.carSupply[model]--; s.conveyor[start] = model; ev.push({ t: 'newcar', model }); }
    return ev;
  }

  // conveyor choices that exist for a model's move (for UI): returns number of branching nodes possible
  function branchNodes() { return Object.keys(CV.next).filter(k => CV.next[k].length > 1); }

  // car leaves conveyor -> test track, scoring pp, demand tokens
  function enterTest(s, pl, model, pp) {
    pl.pp += pp;
    let got = 0;
    for (let i = 0; i < 2; i++) {
      if (D.DEMANDS[s.demandTiles[i]][0] === model && s.demandTok[i] > 0) {
        s.demandTok[i]--; got++;
        // ficha de discurso genérica: se devuelve a la reserva y una ficha propia pasa al tablero (si no hay hueco, queda al lado)
        if (pl.speech.supply > 0 && pl.speech.board < 4 + (pl.certLevel[4] >= 1 ? 1 : 0)) { pl.speech.supply--; pl.speech.board++; } else pl.genSpeech = (pl.genSpeech || 0) + 1;
        break;
      }
    }
    if (s.pace.length >= 4) { const r = s.pace.shift(); s.carSupply[r]++; }     // libro: el coche retirado vuelve a la reserva
    s.pace.push(model);
    return got;
  }

  // end of turn: replace emptied demand tiles
  function refreshDemand(s) {
    let changed = false;
    for (let i = 0; i < 2; i++) {
      if (s.demandTok[i] === 0) {
        s.demandAside.push(s.demandTiles[i]);
        s.demandTiles[i] = s.demandStack.pop();
        s.demandTok[i] = D.DEMANDS[s.demandTiles[i]][1];
        changed = true;
      }
    }
    if (changed) { s.demandStack.push(...s.demandAside); s.demandAside = []; C.shuffle(s, s.demandStack); }
    return changed;
  }

  // Recycling: swap a part from storage with one in the pool (pool parts must be different)
  function recycleSwap(s, pl, give, take) {
    const i = s.recycle.indexOf(take);
    if (i < 0 || pl.parts[give] <= 0) return false;
    if (s.recycle.includes(give) && give !== take) return false;
    pl.parts[give]--; s.recycle.splice(i, 1); s.recycle.push(give);
    pl.parts[take]++;
    return true;
  }

  const API = { initAssembly, cleanOut, allowedParts, movePath, branchNodes, enterTest, refreshDemand, recycleSwap };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVASM = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
