// Kanban EV — scoring helpers (final goals, performance goals, end-game values)
(function (root) {
  'use strict';
  const D = (typeof require !== 'undefined') ? require('./data.js') : root.KEVDATA;

  const cars = p => p.cars.filter(Boolean);
  const upgd = p => p.designs.filter(d => d.upg);
  const certCount = p => p.certLevel.filter(l => l >= 1).length;
  const isCert = (p, d) => p.train[d] >= D.TRAIN_CERT || p.certLevel[d] >= 1;
  const modelCount = (p, m) => cars(p).filter(c => c.model === m).length;
  const upgPart = (p, part) => upgd(p).filter(d => d.part === part).length;
  const trainedDepts = p => p.train.filter(t => t >= D.TRAIN_MAX).length;
  const distinctModels = p => new Set(cars(p).map(c => c.model)).size;
  const maxSameModel = p => Math.max(0, ...[0, 1, 2, 3, 4].map(m => modelCount(p, m)));
  const maxUpgSame = p => Math.max(0, ...[0, 1, 2, 3, 4, 5].map(x => upgPart(p, x)));
  const testedCount = p => p.designs.filter(d => d.tested).length;
  const testedParts = p => new Set(p.designs.filter(d => d.tested).map(d => d.part)).size;
  const partsTotal = p => p.parts.reduce((a, b) => a + b, 0);
  const chargerAt = (p, k) => p.chargers.includes(k);

  // returns true if the final-goal condition holds for player p
  function fgHolds(p, c) {
    const [, k, a] = c;
    switch (k) {
      case 'sameModel3': return maxSameModel(p) >= 3;
      case 'upgParts3': return new Set(upgd(p).map(d => d.part)).size >= 3;
      case 'certAll': return certCount(p) >= 5;
      case 'cars5': return cars(p).length >= 5;
      case 'upg4': return upgd(p).length >= 4;
      case 'cert4': return certCount(p) >= 4;
      case 'diffModels4': return distinctModels(p) >= 4;
      case 'upgSame3': return maxUpgSame(p) >= 3;
      case 'cert': return a.every(d => p.certLevel[d] >= 1);
      case 'bank7': return p.shiftBank >= 7;
      case 'books3': return p.books >= 3;
      case 'trained2': return trainedDepts(p) >= 2;
      case 'model2': return modelCount(p, a) >= 2;
      case 'upgPart2': return upgPart(p, a) >= 2;
      case 'upg5': return upgd(p).length >= 5;
      case 'tested5': return testedCount(p) >= 5;
      case 'certLE3': return certCount(p) <= 3;
      case 'diffModels5': return distinctModels(p) >= 5;
      case 'testedParts5': return testedParts(p) >= 5;
      case 'trainedLE1': return trainedDepts(p) <= 1;
      case 'chargers4': return p.chargers.length >= 4;
      case 'certLogChg1': return p.certLevel[2] >= 1 && chargerAt(p, 0);
      case 'vouch2': return p.vouch >= 2;
      case 'chg24': return chargerAt(p, 1) && chargerAt(p, 3);
      case 'books2': return p.books >= 2;
      case 'chg35': return chargerAt(p, 2) && chargerAt(p, 4);
      case 'speech2': return p.speech.board >= 2;
    }
    return false;
  }

  // performance goal: number of "units" for player
  function perfUnits(p, g) {
    switch (g.kind) {
      case 'cars': return cars(p).length;
      case 'models': return distinctModels(p);
      case 'model': return modelCount(p, g.arg);
      case 'upg_part': return upgPart(p, g.arg);
      case 'upg': return upgd(p).length;
      case 'tested': return testedCount(p);
      case 'parts2': return g.arg.reduce((t, x) => t + p.parts[x], 0);
      case 'gar': return g.arg.reduce((t, i) => t + (p.cars[i] ? 1 : 0), 0);
      case 'cert': return p.certLevel[g.arg] >= 1 ? 1 : 0;
      case 'desk': return p.desk.length;
      case 'books': return p.books;
      case 'certs': return certCount(p);
      case 'parts': return partsTotal(p);
      case 'bank': return p.shiftBank;
      case 'speech': return p.speech.board;
      case 'chargers': return p.chargers.length;
      case 'chargerpos': return chargerAt(p, g.arg) ? 1 : 0;
    }
    return 0;
  }

  // Sandra-independent end-game value of a car: model value x part value (per mod rules reference)
  function carValue(s, car) { return D.MODEL_VALUE[car.model]; }

  const API = { cars, upgd, certCount, isCert, modelCount, upgPart, trainedDepts, distinctModels, maxSameModel, maxUpgSame, testedCount, testedParts, partsTotal, chargerAt, fgHolds, perfUnits, carValue };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVSCORE = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
