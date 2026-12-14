const THREE = window.THREE;

const D = window.KEVDATA;
const W = 16, H = W * 2234 / 4000;
const mx = px => (px / 1400 - 0.5) * W;
const mz = py => (py / 782 - 0.5) * H;

// board-pixel coordinates (1400x782 reference grid)
const paceXY = (L, i) => { const th = i * 2 * Math.PI / L; return [305 - 125 * Math.sin(th), 178 - 53 * Math.cos(th)]; };
const PLATE = { T: [1170, 85], R2: [1095, 130], L2: [1170, 135], R3: [1095, 205], L3: [1170, 205], R4: [1095, 260], L4: [1170, 262], B: [1170, 300] };
const LANEY = { 1: 85, 3: 135, 0: 205, 4: 262, 2: 300 };
const START = m => [1285, LANEY[m]];
const EXIT = { X2: [1030, 135], X3: [1030, 205], X4: [1030, 262] };
const UPGX = { 0: 190, 3: 305, 4: 420, 2: 535, 1: 650 };
const WHPOS = { 5: [1018, 372], 0: [1090, 372], 1: [1160, 372], 3: [1018, 470], 2: [1090, 470], 4: [1160, 470] };
const MODEL_HEX = [0x9bc53d, 0x222222, 0xc8402f, 0x3a79c4, 0xbdbdbd];
const PART_HEX = [0x7a2326, 0x0f7885, 0xb2b06f, 0xa34f8a, 0x3a3a40, 0x57892b];

function ppPos(pp) {
  const v = ((pp % 80) + 80) % 80;
  if (v <= 30) return [35 + v * 44.4, 33];
  if (v <= 50) return [1365, 33 + (v - 30) * 35.6];
  return [1365 - (v - 50) * 44.4, 750];
}

function create(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x1a1d21); if (window.KEVX) KEVX.env(scene, W, H);
  const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.add(new THREE.AmbientLight(0xffffff, 0.7)); scene.add(new THREE.HemisphereLight(0xfff4e0, 0x38424f, 0.4));
  const dl = new THREE.DirectionalLight(0xfff1dc, 0.8); dl.position.set(4, 12, 6); dl.castShadow = true;
  dl.shadow.mapSize.set(2048, 2048); dl.shadow.camera.left = -13; dl.shadow.camera.right = 13; dl.shadow.camera.top = 10; dl.shadow.camera.bottom = -10; dl.shadow.camera.near = 1; dl.shadow.camera.far = 30; dl.shadow.bias = -0.0004; dl.shadow.radius = 3; scene.add(dl);
  let shadowsOn = true, prSet = Math.min(window.devicePixelRatio || 1, 3), frames = 0, tAcc = 0, tPrev = performance.now();
  const tex = new THREE.TextureLoader();
  const bt = tex.load('board_2k.jpg'); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9 }));
  board.rotation.x = -Math.PI / 2; board.receiveShadow = true; scene.add(board);
  const ovT = { 2: tex.load('ov2.png'), 3: tex.load('ov3.png') }; let ovMesh = null;
  function setOverlay(n) {
    if (ovMesh) { scene.remove(ovMesh); ovMesh = null; }
    if (n >= 4) return;
    const t = ovT[n]; t.colorSpace = THREE.SRGBColorSpace;
    ovMesh = new THREE.Mesh(new THREE.PlaneGeometry(mx(465) - mx(145), mz(255) - mz(75)), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    ovMesh.rotation.x = -Math.PI / 2; ovMesh.position.set(mx(305), 0.012, mz(165)); scene.add(ovMesh);
  }
  const pbtC = {}; const pbtOf = c => { if (!pbtC[c]) { const t = tex.load({ blue: 'pb_blue.jpg', orange: 'pb_orange.jpg', purple: 'pb_purple.jpg', yellow: 'pb_yellow.jpg' }[c]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pbtC[c] = t; } return pbtC[c]; };
  const pbs = [];
  const dyn = new THREE.Group(); scene.add(dyn);

  // orbit
  const o = { th: 0, ph: 0.62, r: 13, tx: 0, tz: 1.0 };
  function setCam() {
    const y = o.r * Math.cos(o.ph), rr = o.r * Math.sin(o.ph);
    cam.position.set(o.tx + rr * Math.sin(o.th), y, o.tz + rr * Math.cos(o.th)); cam.lookAt(o.tx, 0, o.tz);
  }
  const ptrs = new Map(); let last = 0;
  const el = renderer.domElement;
  el.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointerup', e => ptrs.delete(e.pointerId)); el.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
  el.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (ptrs.size === 1) {
      if (e.shiftKey || e.buttons === 2) { o.tx -= dx * 0.01; o.tz -= dy * 0.01; } else { o.th -= dx * 0.006; o.ph = Math.max(0.05, Math.min(1.45, o.ph - dy * 0.006)); }
    } else if (ptrs.size === 2) {
      const ids = [...ptrs.keys()]; const other = ptrs.get(ids.find(i => i !== e.pointerId));
      const d0 = Math.hypot(p.x - other.x, p.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      o.r = Math.max(4, Math.min(24, o.r * d0 / Math.max(1, d1))); o.tx -= dx * 0.004; o.tz -= dy * 0.004;
    }
    p.x = e.clientX; p.y = e.clientY;
  });
  el.addEventListener('wheel', e => { o.r = Math.max(4, Math.min(24, o.r * (1 + e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });
  el.addEventListener('contextmenu', e => e.preventDefault());

  function resize() { const w = container.clientWidth, h = container.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  window.addEventListener('resize', resize); resize();
  let goal = null, anims = [], hlItems = [], animMs = 600, markNext = false;
  const hl = new THREE.Group(); scene.add(hl);
  function loop() {
    if (goal) { const k = Math.min(1, (performance.now() - goal.t0) / goal.dur); const e = k * k * (3 - 2 * k);
      o.tx = goal.a.tx + (goal.b.tx - goal.a.tx) * e; o.tz = goal.a.tz + (goal.b.tz - goal.a.tz) * e; o.r = goal.a.r + (goal.b.r - goal.a.r) * e;
      o.ph = goal.a.ph + (goal.b.ph - goal.a.ph) * e; if (k >= 1) goal = null; }
    const now = performance.now();
    if (anims.length) { anims = anims.filter(a => { const k = Math.min(1, (now - a.t0) / a.dur); const e = k * k * (3 - 2 * k);
      a.m.position.set(a.from.x + (a.to.x - a.from.x) * e, a.to.y + (a.from.y - a.to.y) * (1 - e) + Math.sin(Math.PI * k) * 0.3, a.from.z + (a.to.z - a.from.z) * e); if (k >= 1) { a.m.position.copy(a.to); return false; } return true; }); }
    hlItems = hlItems.filter(h => { const k = (now - h.t0) / h.dur; if (k >= 1) { hl.remove(h.m); return false; } const pulse = 0.55 + 0.45 * Math.sin((now - h.t0) / 180); h.m.material.opacity = (h.zone ? 0.18 + 0.22 * pulse : 0.9 * (1 - k * k) * (0.6 + 0.4 * pulse)); return true; });
    setCam(); renderer.render(scene, cam); requestAnimationFrame(loop);
    // resolución adaptativa: si el dispositivo no llega a ~35 fps, baja la resolución de render
    const tn = performance.now(); tAcc += tn - tPrev; tPrev = tn; if (++frames >= 90) { const avg = tAcc / frames; frames = 0; tAcc = 0; if (avg > 29 && prSet > 1) { prSet = Math.max(1, prSet - 0.25); renderer.setPixelRatio(prSet); resize(); } } } loop();
  el.addEventListener('pointerdown', () => { goal = null; });
  // guided camera: zone centres on the 1400x782 board grid (or the player board of a seat)
  function zoneTarget(zone, seat) {
    switch (zone) {
      case 'design': return { tx: mx(330), tz: mz(560), r: 8 };
      case 'wh': return { tx: mx(1090), tz: mz(420), r: 7 };
      case 'stn': return { tx: mx(760), tz: mz(415), r: 9 };
      case 'asm': return { tx: mx(1190), tz: mz(190), r: 9 };
      case 'upg': return { tx: mx(420), tz: mz(405), r: 9 };
      case 'test': return { tx: mx(305), tz: mz(165), r: 8 };
      case 'goals': return { tx: 0.5, tz: -H / 2 - 2.8, r: 15 };
      case 'player': return { tx: -6 + (seat || 0) * 5.4, tz: H / 2 + 4.6, r: 8 };
      default: return { tx: 0, tz: 1.0, r: 13 };
    }
  }
  const ZONE_PX = { stn: [722, 800, 140, 690], design: [230, 490, 500, 625], wh: [990, 1190, 345, 505], asm: [1275, 1400, 55, 330], upg: [110, 700, 378, 452], test: [150, 460, 80, 250] };
  function zoneRect(zone, seat) {
    if (zone === 'player') return { x: -6 + (seat || 0) * 5.4, z: H / 2 + 3.2, w: 5.2, h: 5.2 };
    const r = ZONE_PX[zone]; if (!r) return null; return { x: mx((r[0] + r[1]) / 2), z: mz((r[2] + r[3]) / 2), w: (r[1] - r[0]) / 1400 * W, h: (r[3] - r[2]) / 782 * H };
  }
  function highlightZone(zone, seat, ms) {
    const r = zoneRect(zone, seat); if (!r) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.3, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(r.x, 0.2, r.z); hl.add(m); hlItems.push({ m, t0: performance.now(), dur: ms || 60000, zone: true });
  }
  function clearHighlights() { hlItems.forEach(h => hl.remove(h.m)); hlItems = []; }
  function ring(pos) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 28), new THREE.MeshBasicMaterial({ color: 0xff9d00, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.25, pos.z); hl.add(m); hlItems.push({ m, t0: performance.now(), dur: 9000 });
  }
  function pickZone(cx, cy) {
    const rc = renderer.domElement.getBoundingClientRect(); const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1), cam);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt = new THREE.Vector3(); if (!ray.ray.intersectPlane(pl, pt)) return null;
    const px = (pt.x / W + 0.5) * 1400, py = (pt.z / H + 0.5) * 782;
    if (pt.z < -H / 2 - 0.2 && pt.z > -H / 2 - 7 && Math.abs(pt.x) < 17) return { zone: 'goals' };
    if (py > 782) { const seat = Math.round((pt.x + 6) / 5.4); return seat >= 0 && seat <= 3 ? { zone: 'player', seat } : null; }
    for (const k of Object.keys(ZONE_PX)) { const r = ZONE_PX[k]; if (px >= r[0] && px <= r[1] && py >= r[2] && py <= r[3]) return { zone: k }; }
    return null;
  }
  let lastTap = { t: 0, x: 0, y: 0 };
  el.addEventListener('pointerup', e => { const n = performance.now(); if (n - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 22) { lastTap.t = 0; const z = pickZone(e.clientX, e.clientY); if (z && z.zone === 'goals') api.focus('goals', 0, 800); else if (z && api.onDouble) api.onDouble(z); } else lastTap = { t: n, x: e.clientX, y: e.clientY }; });
  function focus(zone, seat, ms) {
    const b = zoneTarget(zone, seat); b.ph = zone === 'goals' ? 0.35 : 0.62;
    goal = { a: { tx: o.tx, tz: o.tz, r: o.r, ph: o.ph }, b, t0: performance.now(), dur: Math.max(1, ms || 700) };
  }

  const box = (w, h, d, col) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
  function put(m, [px, py], y) { m.position.set(mx(px), y, mz(py)); dyn.add(m); return m; }
  const carGeo = {}, carMat = {};
  const carMesh = (m) => {
    const C = window.KEV_CARS && window.KEV_CARS[m];
    if (C) {
      if (!carGeo[m]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(C.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(C.uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(C.nor, 3));
        carGeo[m] = g; const t = new THREE.TextureLoader().load(C.tex); t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; carMat[m] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
      }
      const mesh = new THREE.Mesh(carGeo[m], carMat[m]); mesh.scale.setScalar(0.19); mesh.position.y = 0.1; const grp = new THREE.Group(); grp.add(mesh); return grp;
    }
    return carMeshBox(m);
  };
  const carMeshBox = (m) => { const g = new THREE.Group(); const b = box(0.5, 0.12, 0.28, MODEL_HEX[m]); b.position.y = 0.08; const t = box(0.26, 0.1, 0.22, MODEL_HEX[m]); t.position.set(-0.03, 0.17, 0); g.add(b, t); return g; };

  // textured tokens/tiles from the mod's own meshes (web/tex.js)
  const geoC = {}, matC = {}, texL = new THREE.TextureLoader();
  function geoOf(k) {
    if (geoC[k]) return geoC[k]; const M = window.KEV_MESH && window.KEV_MESH[k]; if (!M) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2)); g.setIndex(M.idx); g.computeVertexNormals(); return (geoC[k] = g);
  }
  function matOf(url) { if (!matC[url]) { const t = texL.load(url); t.encoding = THREE.sRGBEncoding; matC[url] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }); } return matC[url]; }
  function partTok(x, w) {
    const T = window.KEV_TEX, g = geoOf('part'); if (!T || !g) return box(w * 0.85, 0.08, w * 0.85, PART_HEX[x]);
    const m = new THREE.Mesh(g, matOf(T.parts[x])); m.scale.setScalar(w); return m;
  }
  function designTile(t, w) {
    const T = window.KEV_TEX, g = geoOf('design'); if (!T || !g) { const b = box(w, 0.03, w, t.part < 0 ? 0x888888 : PART_HEX[t.part]); return b; }
    const m = new THREE.Mesh(g, matOf(T.designs[t.model][t.part + 1])); m.scale.setScalar(w); return m;
  }
  function tok(kind, w, tex) {
    const T = window.KEV_TEX, g = geoOf(kind); if (!T || !g) return box(w * 0.8, 0.06, w * 0.8, 0xcccccc);
    const m = new THREE.Mesh(g, matOf(tex)); m.scale.setScalar(w); return m;
  }
  const keyOf = m => { let o = m; if (!o.geometry) { o.traverse(c => { if (c.geometry && o === m) o = c; }); } const g = o.geometry, mt = o.material; if (!g) return 'x'; const gk = g.type === 'BufferGeometry' ? g.uuid : g.type + JSON.stringify(g.parameters); const mk = mt ? (mt.map ? mt.map.uuid : (mt.color ? mt.color.getHex() : '')) : ''; return gk + '|' + mk; };
  function update(s, opts) {
    const old = {}; dyn.children.forEach(c => { const k = keyOf(c); (old[k] = old[k] || []).push({ pos: c.position.clone(), used: false }); });
    while (dyn.children.length) dyn.remove(dyn.children[0]);
    anims = [];
    // PP markers
    s.players.forEach((p, i) => { if (p.bot && typeof p.pp !== 'number') return; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07 + Math.floor(Math.max(0, p.pp) / 80) * 0.05, 16), new THREE.MeshStandardMaterial({ color: new THREE.Color(D.COLOR_HEX[p.color]) })); const [x, y] = ppPos(Math.max(0, p.pp)); put(c, [x + (i % 2) * 14 - 7, y + (i > 1 ? 14 : 0)], 0.06); });
    // test track
    for (let i = 0; i < 10; i++) { /* spaces implied by board */ }
    const L = s.trackLen; setOverlay(s.n); const pc = box(0.5, 0.1, 0.26, 0xffffff); put(pc, paceXY(L, s.paceCar % L), 0.1);
    s.pace.forEach((m, k) => { const c = carMesh(m); put(c, paceXY(L, ((s.paceCar - 1 - k) % L + L) % L), 0.05); });
    // conveyor cars
    Object.keys(s.conveyor).forEach(node => { const m = s.conveyor[node]; const c = carMesh(m); const pos = node.startsWith('ST') ? START(+node.slice(2)) : PLATE[node]; if (pos) put(c, pos, 0.05); });
    // assembly parts
    s.asm.forEach((arr, m) => arr.forEach((x, k) => { const t = partTok(x, 0.2); put(t, [1300 + k * 20, LANEY[m] - 14], 0.06); }));
    // upgrade spaces
    s.upgSlots.forEach((arr, m) => arr.forEach((x, k) => { if (x == null) return; const t = partTok(x, 0.2); put(t, [UPGX[m] - 40 + (k % 3) * 30, 395 + Math.floor(k / 3) * 22], 0.06); }));
    // warehouses
    s.wh.forEach((n, x) => { for (let k = 0; k < n; k++) { const t = partTok(x, 0.17); put(t, [WHPOS[x][0] + (k % 3) * 14 - 14, WHPOS[x][1] + Math.floor(k / 3) * 10], 0.05 + 0.0 * k); } });
    // designs
    s.design.rows.forEach((row, r) => row.forEach((t, c) => { if (!t) return; const b = designTile(t, 0.36); put(b, [150 + c * 62 + 120, 520 + r * 42], 0.03); }));
    // player boards below main board
    s.players.forEach((p, i) => {
      if (!pbs[i]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 5.2), new THREE.MeshStandardMaterial({ map: pbtOf(p.color), roughness: 0.9 })); m.rotation.x = -Math.PI / 2; scene.add(m); pbs[i] = m; }
      pbs[i].material.map = pbtOf(p.color); pbs[i].position.set(-6 + i * 5.4, 0, H / 2 + 3.2);
    });
    // player-board pieces: parts, desk designs
    s.players.forEach((p, i) => { let k = 0; const bx = -6 + i * 5.4 - 2.3, bz = H / 2 + 5.4;
      p.parts.forEach((n, x) => { for (let j = 0; j < n; j++) { const t = partTok(x, 0.22); t.position.set(bx + (k % 10) * 0.27, 0.06, bz + Math.floor(k / 10) * 0.27); dyn.add(t); k++; } });
      p.desk.forEach((d, j) => { const t = designTile(d, 0.4); t.position.set(bx + 0.2 + j * 0.45, 0.05, bz - 0.5); dyn.add(t); }); });
    // player-board pieces: books, vouchers, speech tokens, workers (mod meshes)
    s.players.forEach((p, i) => { const T = window.KEV_TEX; if (!T) return; const bx = -6 + i * 5.4 - 2.3, bz = H / 2 + 6.0;
      for (let j = 0; j < p.books; j++) { const t = tok('book', 0.3, T.book); t.position.set(bx + j * 0.34, 0.04, bz); dyn.add(t); }
      for (let j = 0; j < p.vouch; j++) { const t = tok('part', 0.26, T.voucher); t.position.set(bx + j * 0.3, 0.05, bz + 0.4); dyn.add(t); }
      for (let j = 0; j < (p.speech.board || 0); j++) { const t = tok('speech', 0.22, T.discs[p.color] || T.speech); t.position.set(bx + 2.4 + j * 0.26, 0.05, bz); dyn.add(t); }
      for (let j = 0; j < (p.genSpeech || 0); j++) { const t = tok('speech', 0.22, T.speech); t.position.set(bx + 2.4 + j * 0.26, 0.05, bz + 0.4); dyn.add(t); }
      const wk = tok('worker', 0.3, T.workers[p.color] || T.workers.blue); wk.position.set(bx + 4.4, 0.2, bz + 0.2); dyn.add(wk); });
    // player-board pieces: garaged cars
    s.players.forEach((p, i) => p.cars.forEach((c, g) => { if (!c) return; const m = carMesh(c.model); m.position.set(-6 + i * 5.4 - 1.9 + g * 0.95, 0.05, H / 2 + 4.2); dyn.add(m); }));
    // workers (and Sandra) on the department workstations, coordinates measured on the board image (px on the 1400x782 grid)
    const STN = [[[772, 167], [772, 198]], [[750, 258], [750, 288]], [[750, 435], [750, 467]], [[772, 522], [772, 556]], [[750, 635], [750, 668]]];
    const WTEX = window.KEV_TEX && window.KEV_TEX.workers;
    s.ws.forEach((row, d) => row.forEach((who, k) => {
      if (who == null) return; let m;
      if (who === 'S') { m = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 14), new THREE.MeshStandardMaterial({ color: 0xc62828 })); m.position.y = 0.3; const g = new THREE.Group(); g.add(m); m = g; }
      else { const pl = s.players[who]; const col = pl ? pl.color : 'blue'; m = (WTEX && WTEX[col]) ? tok('worker', 0.34, WTEX[col]) : box(0.28, 0.4, 0.28, new THREE.Color(D.COLOR_HEX[col] || '#888').getHex()); }
      put(m, STN[d][k], 0.12);
    }));
    // Sandra at her desk (Administration, bottom right picture)
    if (s.sandraPos && s.sandraPos.slot < 0) { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 14), new THREE.MeshStandardMaterial({ color: 0xc62828 })); c.position.y = 0.3; g.add(c); put(g, [1160, 625], 0.05); }
    if (window.KEVX) KEVX.draw(s, { put, W, H, dyn, tok, box, mx, mz });
    // slide pieces from where they were; mark moved/new pieces when the change came from a rival
    const mark = !!(opts && opts.mark) || markNext; markNext = false; let marks = 0;
    dyn.children.forEach(c => {
      c.traverse(m => { if (m.isMesh) m.castShadow = true; });
      const k = keyOf(c), arr = old[k] || []; let best = null, bd = 1e9;
      arr.forEach(o => { if (o.used) return; const d = Math.hypot(o.pos.x - c.position.x, o.pos.z - c.position.z); if (d < bd) { bd = d; best = o; } });
      if (best) best.used = true;
      if (best && bd > 0.02 && bd < 30) { anims.push({ m: c, from: best.pos.clone(), to: c.position.clone(), t0: performance.now(), dur: animMs }); c.position.copy(best.pos); if (mark && marks < 40) { ring(anims[anims.length - 1].to); marks++; } }
      else if (!best && old && Object.keys(old).length && mark && marks < 40) { ring(c.position); marks++; }
    });
  }
  function setup(s) { update(s); }
  const api = { update, setup, focus, setCam(c) { Object.assign(o, c); }, highlightZone, clearHighlights, pickZone, onDouble: null,
    setPalette(a) { MODEL_HEX.splice(0, MODEL_HEX.length, ...a); }, setShadows(on) { shadowsOn = !!on; dl.castShadow = shadowsOn; renderer.shadowMap.enabled = shadowsOn; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }, setPieces(on) { dyn.visible = !!on; }, piecesVisible() { return dyn.visible; }, setAnimMs(ms) { animMs = ms; }, markNext() { markNext = true; } };
  return api;
}
window.KEV3D = { create };
