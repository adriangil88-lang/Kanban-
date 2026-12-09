// Kanban EV — static game data (decoded from the Steam Workshop mod + rulebooks)
(function (root) {
  'use strict';

  const PART_NAMES = ['Autopilot', 'Batería', 'Carrocería', 'Transmisión', 'Electrónica', 'Motor'];
  const PART_EN = ['Autopilot System', 'Battery', 'Body', 'Drivetrain', 'Electronics', 'Motor'];
  // warehouses: top row Motor, Autopilot, Battery ; bottom row Body(?), ... order as drawn on the board
  const WH_TOP = [5, 0, 1];
  const WH_BOT = [3, 2, 4];       // Drivetrain(pink), Body(tan), Electronics(grey) as drawn left->right
  const TOP_SET = [true, true, false, false, false, true]; // part -> belongs to top warehouses
  const PART_COLORS = ['#7a2326', '#0f7885', '#b2b06f', '#a34f8a', '#3a3a40', '#57892b'];

  const MODEL_NAMES = ['Utilitario', 'Concept', 'Deportivo', 'SUV', 'Camión'];
  const MODEL_EN = ['City Car', 'Concept Car', 'Sports Car', 'SUV', 'Truck'];
  const MODEL_VALUE = [2, 6, 5, 3, 4];
  const MODEL_COLORS = ['#9bc53d', '#222222', '#c8402f', '#3a79c4', '#bdbdbd'];
  const LANES = [1, 3, 0, 4, 2];          // top -> bottom lane order (model ids)
  const ASM_SPACES = [3, 4, 4, 3, 3];     // assembly spaces per model

  // upgrade space bonuses per model (6 spaces: top row 3, bottom row 3)
  const B = { bank: { t: 'bank' }, book: { t: 'book' } };
  const pp = n => ({ t: 'pp', n });
  const UPG = [
    [B.bank, B.bank, B.bank, pp(4), pp(3), B.book],          // City
    [B.bank, null, null, null, null, B.book],                // Concept
    [B.bank, null, null, pp(1), null, B.book],               // Sports
    [B.bank, B.bank, null, pp(3), pp(2), B.book],            // SUV
    [B.bank, B.bank, null, pp(2), null, B.book],             // Truck
  ];

  // conveyor graph. nodes: lane starts 'S<m>', plates, exits
  // positions: S0..S4 (model start), plates: T,R2,L2,R3,L3,R4,L4,B ; exits X2(1pp) X3(2pp) X4(1pp)
  const CONV = {
    start: { 1: 'ST1', 3: 'ST3', 0: 'ST0', 4: 'ST4', 2: 'ST2' },
    firstPlate: { 1: 'T', 3: 'R2', 0: 'R3', 4: 'R4', 2: 'B' },
    next: {
      ST1: ['T'], ST3: ['R2'], ST0: ['R3'], ST4: ['R4'], ST2: ['B'],
      T: ['R2'],
      R2: ['L2', 'R3'],
      L2: ['X2', 'L3'],
      R3: ['L3'],
      L3: ['X3'],
      R4: ['L4', 'R3'],
      L4: ['X4', 'L3'],
      B: ['R4'],
    },
    exitPP: { X2: 1, X3: 2, X4: 1 },
    // for solo bot preferences: vertical option index
    vertical: { R2: 'R3', L2: 'L3', R4: 'R3', L4: 'L3' },
    left: { R2: 'L2', L2: 'X2', R4: 'L4', L4: 'X4' },
  };

  // Kanban Order cards (parts as 0-based ids); slots s1..s6 ; s1=s2 double
  const KANBAN = [
    [1, 1, 4, 6, 2, 3], [5, 5, 4, 6, 2, 3], [1, 1, 4, 6, 5, 3], [3, 3, 4, 6, 5, 2],
    [5, 5, 4, 6, 1, 2], [3, 3, 4, 6, 2, 1], [3, 3, 4, 6, 5, 1], [2, 2, 4, 6, 3, 5],
    [2, 2, 4, 6, 3, 1], [1, 1, 4, 6, 2, 5], [2, 2, 4, 6, 5, 1], [5, 5, 4, 6, 1, 3],
  ].map(c => c.map(x => x - 1));

  // Demand tiles: [model, speech tokens]
  const DEMANDS = [[4, 2], [2, 1], [3, 3], [1, 1], [0, 3]];

  // Certification track: 6 sections x 4 slots ; benefit {pp,bank,book,vouch,speech}
  const CERT_TRACK = [
    [{ bank: 1 }, { book: 1 }, { vouch: 1 }, {}],
    [{ pp: 3 }, { bank: 1 }, { book: 1 }, { vouch: 1 }],
    [{ pp: 2, speech: 1 }, { bank: 1, speech: 1 }, { pp: 1, speech: 1 }, { speech: 1 }],
    [{ pp: 4 }, { bank: 2 }, { book: 2 }, { vouch: 2 }],
    [{ pp: 2, speech: 1 }, { bank: 1, speech: 1 }, { pp: 1, speech: 1 }, { speech: 1 }],
    [{ pp: 5 }, { pp: 3 }, { pp: 1 }, {}],
  ];

  const DEPTS = ['I+D', 'Ensamblaje', 'Logística', 'Diseño', 'Administración'];
  const DEPT_EN = ['R&D', 'Assembly', 'Logistics', 'Design', 'Administration'];
  const DEPT_SHIFTS = [[2, 3], [2, 3], [2, 3], [2, 3], [1, 2]];   // [top, bottom]
  const TRAIN_MAX = 5, TRAIN_CERT = 3;

  // Garage bonus tiles
  const GAR_BASIC = ['speech', 'bank2', 'vouch2', 'book2'];
  const GAR_BASIC_LOCK = 'mix';           // voucher+speech+book+bank1
  const GAR_EXPERT = ['none', 'bank1', 'vouch1', 'book1'];
  const GAR_EXPERT_LOCK = 'speech1';
  const GAR_SPECIAL = ['upgrade', 'train2', 'shift5', 'sandra', 'design', 'carvalue', 'speechtile'];
  const GAR_TEXT = {
    speech: '1 ficha de Discurso genérica', bank2: '2 turnos en banco', vouch2: '2 vales de piezas', book2: '2 libros',
    mix: '1 vale + 1 discurso genérico + 1 libro + 1 turno en banco', none: 'sin bonificación', bank1: '1 turno en banco',
    vouch1: '1 vale de piezas', book1: '1 libro', speech1: '1 ficha de Discurso genérica',
    upgrade: 'En un turno futuro: mejora 1 diseño de tu escritorio con una pieza de la reserva',
    train2: 'En un turno futuro: entrena una vez en 2 departamentos distintos',
    shift5: 'En un turno futuro: puedes gastar hasta 5 turnos (en vez de 4)',
    sandra: 'Evita una de las penalizaciones de Sandra',
    design: 'En un turno futuro: toma 1 diseño (con su beneficio)',
    carvalue: 'Puntúa el valor final del coche aparcado aquí',
    speechtile: 'Pon una ficha de Discurso sobre esta loseta; al usarla en una reunión se voltea',
  };

  // Performance goals. unit = PP each, slots = multipliers available (descending)
  // kinds: cars, models, model(m), upg_part(p), upg, tested, parts2([a,b]), gar([g1,g2]), cert(d), desk, books, certs, parts, bank, speech, chargers, chargerpos(k)
  const PERF = [];
  const addP = (id, kind, arg, unit, slots, exp) => PERF.push({ id, kind, arg, unit, slots, exp: !!exp });
  addP(1, 'cars', null, 2, [3, 2, 1]);
  addP(2, 'models', null, 3, [3, 2, 1]);
  [4, 0, 1, 2, 3].forEach((m, i) => addP(3 + i, 'model', m, 4, [2, 1]));           // 3 Truck,4 City,5 Concept,6 Sports,7 SUV
  [5, 4, 2, 0, 3, 1].forEach((p, i) => addP(8 + i, 'upg_part', p, 4, [2, 1]));    // 8 Motor,9 Elec,10 Body,11 Auto,12 Drive,13 Battery
  addP(14, 'upg', null, 2, [3, 2, 1]);
  addP(15, 'tested', null, 4, [2, 1]);
  addP(16, 'parts2', [5, 4], 2, [3, 2, 1]);
  addP(17, 'parts2', [2, 0], 2, [3, 2, 1]);
  addP(18, 'parts2', [1, 3], 2, [3, 2, 1]);
  addP(19, 'gar', [0, 1], 4, [2, 1]);
  addP(20, 'gar', [1, 2], 4, [2, 1]);
  addP(21, 'gar', [3, 4], 4, [2, 1]);
  for (let d = 0; d < 5; d++) addP(22 + d, 'cert', d, 4, [1]);
  addP(27, 'desk', null, 2, [3, 2, 1]);
  addP(28, 'books', null, 2, [3, 2, 1]);
  addP(29, 'certs', null, 3, [3, 2, 1]);
  addP(30, 'parts', null, 2, [3, 2, 1]);
  addP(31, 'bank', null, 2, [3, 2, 1]);
  addP(32, 'speech', null, 3, [3, 2, 1]);
  addP(33, 'chargers', null, 2, [3, 2, 1], true);
  for (let k = 0; k < 5; k++) addP(34 + k, 'chargerpos', k, 4, [1], true);
  // sheet index in the mod deck image (8 cols x 5 rows, reversed order): card n -> index
  function perfSheetIndex(id) {
    if (id <= 32) return 32 - id;               // 32 -> 0 ... 1 -> 31
    return 70 - id;                             // expansion: S6 (id 38) -> 32 ... S1 (id 33) -> 37
  }

  // Final goal tiles: list of [pp, cond]
  const FG = [
    // base 11
    [[7, 'sameModel3'], [6, 'upgParts3'], [8, 'certAll']],
    [[8, 'cars5'], [6, 'upg4'], [7, 'cert4']],
    [[8, 'diffModels4'], [7, 'upgSame3'], [6, 'cert', [2, 1]]],
    [[6, 'bank7'], [8, 'books3'], [7, 'trained2']],
    [[8, 'model2', 0], [7, 'upgPart2', 1], [6, 'cert', [0, 1]]],
    [[8, 'model2', 3], [7, 'upgPart2', 3], [6, 'cert', [2, 3]]],
    [[8, 'model2', 4], [7, 'upgPart2', 4], [6, 'cert', [1, 3]]],
    [[7, 'model2', 2], [8, 'upg5'], [6, 'cert', [4]]],
    [[8, 'model2', 1], [7, 'upgPart2', 2], [6, 'cert', [0, 3]]],
    [[7, 'sameModel3'], [7, 'tested5'], [7, 'certLE3']],
    [[8, 'diffModels5'], [8, 'testedParts5'], [8, 'trainedLE1']],
    // expansion 4
    [[6, 'bank7'], [8, 'chargers4'], [7, 'trained2']],
    [[8, 'diffModels4'], [7, 'upgSame3'], [6, 'certLogChg1']],
    [[7, 'vouch2'], [6, 'chg24'], [8, 'certAll']],
    [[7, 'books2'], [6, 'chg35'], [8, 'speech2']],
  ];
  const FG_BASE = 11;
  function fgText(c) {
    const [pp, k, a] = c;
    const m = MODEL_NAMES, P = PART_NAMES, D = DEPTS;
    switch (k) {
      case 'sameModel3': return `${pp} PP si tienes al menos 3 coches del mismo modelo`;
      case 'upgParts3': return `${pp} PP si tienes diseños mejorados de al menos 3 piezas distintas`;
      case 'certAll': return `${pp} PP si estás certificado en los 5 departamentos`;
      case 'cars5': return `${pp} PP si tienes 5 coches`;
      case 'upg4': return `${pp} PP si tienes al menos 4 diseños mejorados`;
      case 'cert4': return `${pp} PP si estás certificado en 4 departamentos`;
      case 'diffModels4': return `${pp} PP si tienes 4 coches de modelos distintos`;
      case 'upgSame3': return `${pp} PP si tienes al menos 3 diseños mejorados de la misma pieza`;
      case 'cert': return `${pp} PP si estás certificado en ${a.map(d => D[d]).join(' y ')}`;
      case 'bank7': return `${pp} PP si tienes al menos 7 turnos en banco`;
      case 'books3': return `${pp} PP si tienes al menos 3 libros en tu tablero`;
      case 'trained2': return `${pp} PP si completaste el entrenamiento en al menos 2 departamentos`;
      case 'model2': return `${pp} PP si tienes al menos 2 ${m[a]}`;
      case 'upgPart2': return `${pp} PP si tienes al menos 2 diseños mejorados de ${P[a]}`;
      case 'upg5': return `${pp} PP si tienes al menos 5 diseños mejorados`;
      case 'tested5': return `${pp} PP si tienes al menos 5 diseños probados`;
      case 'certLE3': return `${pp} PP si estás certificado en 3 o menos departamentos`;
      case 'diffModels5': return `${pp} PP si tienes 5 coches de modelos distintos`;
      case 'testedParts5': return `${pp} PP si tienes diseños probados de al menos 5 piezas distintas`;
      case 'trainedLE1': return `${pp} PP si completaste el entrenamiento en solo 0 o 1 departamentos`;
      case 'chargers4': return `${pp} PP si tienes al menos 4 cargadores`;
      case 'certLogChg1': return `${pp} PP si estás certificado en Logística y tienes un cargador en la posición 1`;
      case 'vouch2': return `${pp} PP si tienes al menos 2 vales de piezas`;
      case 'chg24': return `${pp} PP si tienes cargadores en las posiciones 2 y 4`;
      case 'books2': return `${pp} PP si tienes al menos 2 libros`;
      case 'chg35': return `${pp} PP si tienes cargadores en las posiciones 3 y 5`;
      case 'speech2': return `${pp} PP si tienes al menos 2 fichas de Discurso en tu tablero`;
    }
    return k;
  }

  const AWARDS = ['pp2', 'bank1', 'vouch1', 'book1'];   // 5 of each
  const AWARD_TEXT = { pp2: '2 PP', bank1: '1 turno en banco', vouch1: '1 vale de piezas', book1: '1 libro' };

  const CHARGER_TEXT = [
    'Cada vez que trabajes en I+D: puedes mejorar 1 diseño con una pieza de la reserva.',
    'Cada vez que trabajes en Ensamblaje: no tienes que aportar las piezas mejoradas antes que las no mejoradas.',
    'Cada vez que trabajes en Logística: ganas 2 turnos en banco en vez de 1 al colocar una carta de Kanban.',
    'Cada vez que trabajes en Diseño: al tomar un diseño de la pila central, ganas 1 libro.',
    'Cada vez que trabajes en Administración: puedes trabajar 1 turno extra.',
  ];

  const CLAIM_COST = [1, 2, 2, 3];
  const PLAYER_COLORS = ['blue', 'orange', 'purple', 'yellow'];
  const COLOR_NAMES = { blue: 'Azul', orange: 'Naranja', purple: 'Morado', yellow: 'Amarillo', white: 'Sr. Turczi', black: 'Sr. Lacerda' };
  const COLOR_HEX = { blue: '#4d94c1', orange: '#d57137', purple: '#8b4f80', yellow: '#d8c22b', white: '#f1f1ea', black: '#6b6f78' };

  const API = {
    PART_NAMES, PART_EN, WH_TOP, WH_BOT, TOP_SET, PART_COLORS, MODEL_NAMES, MODEL_EN, MODEL_VALUE, MODEL_COLORS, LANES, ASM_SPACES,
    UPG, CONV, KANBAN, DEMANDS, CERT_TRACK, DEPTS, DEPT_EN, DEPT_SHIFTS, TRAIN_MAX, TRAIN_CERT,
    GAR_BASIC, GAR_BASIC_LOCK, GAR_EXPERT, GAR_EXPERT_LOCK, GAR_SPECIAL, GAR_TEXT, PERF, perfSheetIndex, FG, FG_BASE, fgText,
    AWARDS, AWARD_TEXT, CHARGER_TEXT, CLAIM_COST, PLAYER_COLORS, COLOR_NAMES, COLOR_HEX,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.KEVDATA = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
