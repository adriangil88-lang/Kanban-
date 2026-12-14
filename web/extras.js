// Environment (sky + table from the mod) and the pieces the board shows: goals, awards, demand,
// certification markers, banked shifts, chargers, garage bonus tiles, training.
(function () {
  const THREE = window.THREE, D = window.KEVDATA;
  const IMG = { sky: 'sky.jpg', table: 'table.jpg' };
  const TXC = {}, GEO = {};
  const PXU = 230; // canvas pixels per world unit

  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrap(c, text, x, y, maxW, lh, maxLines) {
    const words = String(text).split(' '); let line = '', n = 0;
    for (let i = 0; i < words.length; i++) {
      const t = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(t).width > maxW && line) { c.fillText(line, x, y); y += lh; line = words[i]; if (++n >= maxLines - 1) { line = words.slice(i).join(' '); break; } } else line = t;
    }
    c.fillText(line, x, y); return y;
  }
  // cached canvas texture: key identifies the content, fn paints it
  function tex(key, w, h, fn) {
    if (TXC[key]) return TXC[key];
    const cv = document.createElement('canvas'); cv.width = Math.round(w * PXU); cv.height = Math.round(h * PXU);
    const c = cv.getContext('2d'); fn(c, cv.width, cv.height);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; TXC[key] = t; return t;
  }
  function tile(key, w, h, fn, thick) {
    const t = tex(key, w, h, fn); const gk = w + 'x' + h + 'x' + (thick || 0.03);
    const g = GEO[gk] || (GEO[gk] = new THREE.BoxGeometry(w, thick || 0.03, h));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })); m.receiveShadow = true; return m;
  }
  const HEX = k => D.COLOR_HEX[k] || '#888';

  // ---------- environment ----------
  function env(scene, W, H) {
    const L = new THREE.TextureLoader();
    L.load(IMG.sky, t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; scene.background = t; });
    const tt = L.load(IMG.table); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 8;
    const TW = 34, TD = 30, cz = 2.5;
    const top = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.4, TD), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.32, metalness: 0.12 }));
    top.position.set(0, -0.24, cz); top.receiveShadow = true; scene.add(top);
    const wood = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.8 });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9, 1.1), wood); l.position.set(a * (TW / 2 - 1.2), -4.9, cz + b * (TD / 2 - 1.2)); scene.add(l); });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(TW - 1.2, 0.5, TD - 1.2), wood); apron.position.set(0, -0.7, cz); scene.add(apron);
  }

  // ---------- labels ----------
  const MN = ['Utilitario', 'Concept', 'Deportivo', 'SUV', 'Camión'], PN = ['Autopilot', 'Batería', 'Carrocería', 'Transmisión', 'Electrónica', 'Motor'];
  const DS = ['I+D', 'Ensamblaje', 'Logística', 'Diseño', 'Admin.'];
  function perfLabel(g) {
    switch (g.kind) {
      case 'cars': return 'Coches en garajes'; case 'models': return 'Modelos distintos';
      case 'model': return 'Coches ' + MN[g.arg]; case 'upg_part': return 'Mejoras de ' + PN[g.arg];
      case 'upg': return 'Diseños mejorados'; case 'tested': return 'Coches probados';
      case 'parts2': return 'Piezas ' + PN[g.arg[0]] + ' + ' + PN[g.arg[1]]; case 'gar': return 'Coches en garajes ' + (g.arg[0] + 1) + ' y ' + (g.arg[1] + 1);
      case 'cert': return 'Certificado en ' + DS[g.arg]; case 'desk': return 'Diseños en tu escritorio';
      case 'books': return 'Libros'; case 'certs': return 'Certificaciones'; case 'parts': return 'Piezas en total';
      case 'bank': return 'Turnos en banco'; case 'speech': return 'Fichas de discurso';
      case 'chargers': return 'Cargadores'; case 'chargerpos': return 'Cargador n.º ' + (g.arg + 1);
    } return g.kind;
  }
  const GAR_SHORT = { speech: 'Discurso', bank2: '2 turnos banco', vouch2: '2 vales', book2: '2 libros', mix: 'Vale, Disc., Libro, Banco', none: 'Sin bonif.', bank1: '1 turno banco', vouch1: '1 vale', book1: '1 libro', speech1: 'Discurso',
    upgrade: 'Mejora futura', train2: 'Entrena ×2', shift5: '5 turnos', sandra: 'Evita Sandra', design: 'Toma diseño', carvalue: 'Valor del coche', speechtile: 'Ficha discurso' };

  // ---------- drawing ----------
  function draw(s, cx) {
    const { put, W, H, dyn, tok, box, mx, mz } = cx; const P = (x, z, y, m) => { m.position.set(x, y, z); dyn.add(m); return m; };
    const nz = -H / 2; // north edge of the board (z)
    // === final goals (3 tiles, 3 goals each) ===
    (s.fgTiles || []).forEach((fi, i) => {
      const goals = D.FG[fi]; if (!goals) return;
      const m = tile('fg' + fi, 3.1, 1.9, (c, w, h) => {
        c.fillStyle = '#e9e4d4'; rr(c, 0, 0, w, h, 26); c.fill(); c.strokeStyle = '#6b6b5a'; c.lineWidth = 6; c.stroke();
        c.fillStyle = '#3a3a30'; c.font = 'bold 30px sans-serif'; c.textAlign = 'left'; c.fillText('Objetivo final ' + (fi + 1), 22, 44);
        goals.forEach((g, k) => { const y0 = 62 + k * 128; c.fillStyle = k === 0 ? '#c9d9a8' : k === 1 ? '#f1d9a0' : '#bcd6df'; rr(c, 14, y0, w - 28, 116, 14); c.fill();
          c.fillStyle = '#222'; c.font = 'bold 40px sans-serif'; c.fillText(g[0] + ' PP', 28, y0 + 52); c.font = '27px sans-serif'; wrap(c, D.fgText(g).replace(/^\d+ PP (si )?/, ''), 28, y0 + 90, w - 60, 28, 2); });
      });
      P(-9.7 + i * 3.35, nz - 1.35, 0.02, m);
    });
    // === factory goals (claim / upgrade / certification) ===
    const FK = [['claim', 'Coches en garajes', '#c9d9a8'], ['upg', 'Diseños mejorados', '#f1d9a0'], ['cert', 'Certificaciones', '#bcd6df']];
    let fx = 0.2;
    FK.forEach(([k, name, col]) => (s.factory && s.factory[k] || []).forEach((e, i) => {
      const got = s.factoryGot.map((g, seat) => g[k][i] ? s.players[seat].color : null).filter(Boolean);
      const m = tile('fac' + k + e.req + '_' + e.tok + '_' + got.join(','), 1.55, 1.55, (c, w, h) => {
        c.fillStyle = col; rr(c, 0, 0, w, h, 24); c.fill(); c.strokeStyle = '#555'; c.lineWidth = 5; c.stroke();
        c.fillStyle = '#222'; c.textAlign = 'center'; c.font = 'bold 26px sans-serif'; c.fillText(name, w / 2, 40);
        c.font = 'bold 110px sans-serif'; c.fillText(e.req, w / 2, 170); c.font = '24px sans-serif'; c.fillText('Fichas: ' + e.tok, w / 2, 215);
        got.forEach((cc, j) => { c.fillStyle = HEX(cc); c.beginPath(); c.arc(40 + j * 38, h - 36, 15, 0, 7); c.fill(); c.stroke(); });
      });
      P(fx, nz - 1.3, 0.02, m); fx += 1.7;
    }));
    // === performance goals row ===
    (s.perfRow || []).forEach((id, i) => {
      const g = D.PERF.find(p => p.id === id); if (!g) return;
      const m = tile('perf' + id, 1.5, 2.1, (c, w, h) => {
        c.fillStyle = g.exp ? '#d9c9ef' : '#f2eee0'; rr(c, 0, 0, w, h, 24); c.fill(); c.strokeStyle = '#444'; c.lineWidth = 5; c.stroke();
        c.fillStyle = '#222'; c.textAlign = 'center'; c.font = 'bold 24px sans-serif'; c.fillText('Rendimiento n.º ' + id, w / 2, 36);
        c.font = 'bold 30px sans-serif'; wrap(c, perfLabel(g), w / 2, 100, w - 30, 34, 4);
        c.font = 'bold 54px sans-serif'; c.fillText(g.unit + ' PP', w / 2, h - 110); c.font = '24px sans-serif'; c.fillText('por unidad · máx. ×' + g.slots[0], w / 2, h - 70);
        c.fillText('cupos: ' + g.slots.join(' / '), w / 2, h - 36);
      });
      P(-10 + i * 1.65, nz - 3.5, 0.02, m);
    });
    // === demand tiles ===
    const MH = ['#9bc53d', '#444', '#c8402f', '#3a79c4', '#bdbdbd'];
    (s.demandTiles || []).forEach((id, i) => {
      const d = D.DEMANDS[id]; if (!d) return;
      const m = tile('dem' + id, 1.3, 1.3, (c, w, h) => {
        c.fillStyle = '#efe9d8'; rr(c, 0, 0, w, h, 22); c.fill(); c.strokeStyle = '#444'; c.lineWidth = 5; c.stroke();
        c.fillStyle = MH[d[0]]; rr(c, 20, 20, w - 40, 80, 12); c.fill(); c.fillStyle = d[0] === 1 ? '#fff' : '#111'; c.textAlign = 'center'; c.font = 'bold 34px sans-serif'; c.fillText(MN[d[0]], w / 2, 74);
        c.fillStyle = '#222'; c.font = 'bold 28px sans-serif'; c.fillText('Demanda', w / 2, 140); c.font = '26px sans-serif'; c.fillText('discursos: ' + d[1], w / 2, 190); c.fillText('(fichas ' + ((s.demandTok || [])[i] != null ? s.demandTok[i] : '-') + ')', w / 2, 232);
      });
      P(-3.6 + i * 1.45, nz - 3.4, 0.02, m);
    });
    // === awards on the certification track (remaining per section) ===
    const SX = [112, 222, 330, 438, 546, 652];
    (s.awardsLeft || []).forEach((pair, i) => {
      const lines = pair.map(a => D.AWARD_TEXT[a] || a);
      const m = tile('aw' + pair.join(','), 1.25, 0.8, (c, w, h) => {
        c.fillStyle = '#f0e2b6'; rr(c, 0, 0, w, h, 16); c.fill(); c.strokeStyle = '#666'; c.lineWidth = 4; c.stroke();
        c.fillStyle = '#222'; c.textAlign = 'center'; c.font = 'bold 22px sans-serif'; c.fillText('Premios · tramo ' + (i + 1), w / 2, 32); c.font = '23px sans-serif'; c.fillText(lines[0], w / 2, 90); c.fillText(lines[1], w / 2, 140);
      });
      P(2.2 + i * 1.35, nz - 3.4, 0.02, m);
    });
    // === supplies ===
    { const T = s.tok || {}; const m = tile('sup' + (T.books | 0) + '_' + (T.vouch | 0) + '_' + (s.chargerPool | 0) + '_' + ((s.carSupply && s.carSupply.length) | 0), 2.2, 1.2, (c, w, h) => {
        c.fillStyle = 'rgba(30,34,40,.92)'; rr(c, 0, 0, w, h, 18); c.fill(); c.fillStyle = '#f2f2f2'; c.textAlign = 'left'; c.font = 'bold 30px sans-serif'; c.fillText('Reserva', 20, 40);
        c.font = '28px sans-serif'; c.fillText('Libros: ' + (T.books | 0), 20, 86); c.fillText('Vales: ' + (T.vouch | 0), 20, 126); c.fillText('Cargadores: ' + (s.chargerPool | 0), 20, 166); c.fillText('Piezas almacén: ' + (s.wh || []).reduce((a, b) => a + b, 0), 20, 206);
      }); P(7.9, nz - 5.3, 0.02, m); }
    // === special garage tile pool ===
    (s.specialPool || []).forEach((id, i) => {
      const m = tile('sp' + id, 0.95, 0.95, (c, w, h) => { c.fillStyle = '#b9d7c0'; rr(c, 0, 0, w, h, 16); c.fill(); c.strokeStyle = '#333'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#123'; c.textAlign = 'center'; c.font = 'bold 26px sans-serif'; wrap(c, GAR_SHORT[id] || id, w / 2, 60, w - 20, 30, 3); });
      P(-10 + i * 1.05, nz - 5.4, 0.02, m);
    });
    // === certification markers on the certification track ===
    (s.certSlots || []).forEach((sec, si) => sec.forEach((seat, k) => { if (seat == null) return; const p = s.players[seat]; if (!p) return;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 20), new THREE.MeshStandardMaterial({ color: new THREE.Color(HEX(p.color)), roughness: 0.4 })); c.castShadow = true;
      put(c, [SX[si] + (k - 1.5) * 24, 678], 0.09); }));
    // === per player trays: garage bonus tiles, chargers, banked shifts, training ===
    const TZ = H / 2 + 7.2;
    const BK = window.KEVX_TEX && window.KEVX_TEX.bank;
    s.players.forEach((p, i) => {
      const ccx = -6 + i * 5.4;
      if (!p.garageTiles) { return; }
      p.garageTiles.forEach((gt, g) => {
        const m = tile('gt' + gt.id + (gt.flipped ? 'f' : '') + '_' + p.color, 0.92, 0.92, (c, w, h) => {
          c.fillStyle = gt.flipped ? '#9a9a90' : '#efe4c8'; rr(c, 0, 0, w, h, 16); c.fill(); c.strokeStyle = HEX(p.color); c.lineWidth = 8; c.stroke();
          c.fillStyle = '#222'; c.textAlign = 'center'; c.font = 'bold 25px sans-serif'; c.fillText('Garaje ' + (g + 1), w / 2, 36); c.font = 'bold 26px sans-serif'; wrap(c, GAR_SHORT[gt.id] || gt.id, w / 2, 92, w - 22, 30, 3);
          if (gt.flipped) { c.fillStyle = 'rgba(0,0,0,.35)'; c.font = 'bold 28px sans-serif'; c.fillText('usada', w / 2, h - 24); }
        });
        P(ccx - 2.2 + g * 1.05, TZ, 0.02, m);
      });
      // banked shifts (mod's +1 disc), chargers, training bars
      for (let j = 0; j < (p.shiftBank || 0); j++) {
        let m; const u = BK && BK[p.color];
        if (u) { const t = (TXC['bk' + p.color] = TXC['bk' + p.color] || new THREE.TextureLoader().load(u)); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), [new THREE.MeshStandardMaterial({ color: HEX(p.color) }), new THREE.MeshStandardMaterial({ map: t }), new THREE.MeshStandardMaterial({ color: HEX(p.color) })]); }
        else m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 24), new THREE.MeshStandardMaterial({ color: HEX(p.color) }));
        m.castShadow = true; P(ccx - 2.2 + (j % 8) * 0.34, TZ + 1.25 + Math.floor(j / 8) * 0.34, 0.06, m);
      }
      (p.chargers || []).forEach((id, j) => {
        const m = tile('ch' + id, 0.7, 0.7, (c, w, h) => { c.fillStyle = '#0e8d8a'; rr(c, 0, 0, w, h, 14); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 60px sans-serif'; c.fillText('⚡', w / 2, 80); c.font = 'bold 40px sans-serif'; c.fillText(id + 1, w / 2, 138); });
        P(ccx + 0.3 + j * 0.8, TZ + 1.45, 0.03, m);
      });
      const tr = (p.train || []).join(',');
      const m = tile('tr' + tr + '_' + (p.certLevel || []).join(','), 2.6, 0.62, (c, w, h) => {
        c.fillStyle = 'rgba(20,24,28,.85)'; rr(c, 0, 0, w, h, 12); c.fill(); c.textAlign = 'center';
        for (let d = 0; d < 5; d++) { const x0 = 10 + d * (w - 20) / 5, cw = (w - 20) / 5 - 8; c.fillStyle = (p.certLevel && p.certLevel[d] >= 1) ? '#e4c14a' : '#4b565f'; rr(c, x0, 8, cw, h - 16, 8); c.fill(); c.fillStyle = '#fff'; c.font = '19px sans-serif'; c.fillText(DS[d], x0 + cw / 2, 40); c.font = 'bold 34px sans-serif'; c.fillText(((p.train && p.train[d]) || 0) + '/3', x0 + cw / 2, 90); }
      });
      P(ccx + 0.1, TZ - 1.15, 0.02, m);
    });
  }
  window.KEVX = { env, draw, IMG };
})();
