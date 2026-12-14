// Kanban EV — UI (3D board + HUD + decision popups). Uses KEV* globals (engine.js etc. loaded before).
(function () {
  'use strict';
  const D = KEVDATA, SO = window.KEVSOLO, E = KEVENGINE, AI = KEVAI, RD = KEVRD, B = KEVBASIC, S = KEVSCORE;
  const $ = id => document.getElementById(id);
  const PN = D.PART_NAMES, MN = D.MODEL_NAMES, DN = D.DEPTS;
  const FX = window.KEVFX || new Proxy({}, { get: () => () => { } });
  let state = null, weights = null, level = [], humanSeats = [0], three = null, busy = false, learn = null;
  const LS = 'kevAI.v1';
  const CORE = window.KEVCORE;
  let undoStack = [], undoMsg = '', curRun = null, lastRival = null, replaying = false, stopReplay = false;
  let camMode = 'on1'; try { camMode = localStorage.getItem('kev.cam') || 'on1'; } catch (e) { }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let confirmOn = false; try { confirmOn = localStorage.getItem('kev.confirm') === '1'; } catch (e) { }
  let net = null, incoming = [], forceList = false;   // net = { role:'host'|'guest', my:seat }
  const SV = 'kev.save.';

  // ---------- helpers ----------
  const pname = p => (D.COLOR_NAMES[p.color] || p.color) + (p.bot ? ' (colega)' : '') + (humanSeats.includes(p.seat) || p.bot ? '' : ' (IA ' + ['', 'fácil', 'media', 'difícil'][level[p.seat] || 2] + ')');
  const partTxt = x => PN[x];
  const dsgTxt = d => d.part < 0 ? 'Diseño ' + MN[d.model] + ' (sin pieza)' : 'Diseño ' + MN[d.model] + ' · ' + PN[d.part];
  function describe(s, a) {
    const p = s.players[s.cur === 'S' ? 0 : s.cur];
    switch (a.k) {
      case 'ok': return 'OK';
      case 'srec': return 'Intercambiar en el reciclaje: ' + PN[a.a] + ' ↔ ' + PN[a.b];
      case 'ocert': return 'Colocar marcador de certificación en el hueco ' + (a.slot + 1) + ': ' + benTxt(D.CERT_TRACK[0][a.slot]);
      case 'opick': return 'Tomar ' + PN[a.part] + ' + ' + (a.design.src ? ({ first0: 'diseño de la pila superior', first1: 'diseño de la pila inferior', central: 'diseño de la pila central' })[a.design.src] : 'diseño ' + dsgTxt(s.design.rows[a.design.row][a.design.col]));
      case 'select': return DN[a.dept] + ' — puesto ' + (a.slot === 0 ? 'superior' : 'inferior') + ' (' + D.DEPT_SHIFTS[a.dept][a.slot] + ' turnos)';
      case 'adminPick': return 'Administración: trabajar además en ' + DN[a.dept];
      case 'train': return 'Entrenar en ' + DN[a.dept] + ' (1 turno)';
      case 'book': return 'Estudiar 1 libro → entrenar en ' + DN[a.dept];
      case 'design': return 'Tomar ' + dsgTxt(s.design.rows[a.row][a.col]) + (a.col === 2 ? ' (+1 turno en banco)' : a.col === 3 ? ' (+1 libro)' : '');
      case 'adesign': return 'Diseño avanzado: pila ' + ({ first0: 'superior', first1: 'inferior', central: 'central' })[a.src];
      case 'kanban': return 'Pedido Kanban: carta ' + (a.card + 1) + (a.top ? ' (4 arriba)' : ' (4 abajo)') + (a.rot ? ' girada' : '');
      case 'collect': return 'Recoger ' + (a.n || 'todas las') + ' pieza' + (a.n === 1 ? '' : 's') + ' de ' + PN[a.part];
      case 'voucher': return 'Recibir vale de piezas';
      case 'recycle': return 'Reciclar: dar ' + PN[a.give] + ' ↔ tomar ' + PN[a.take];
      case 'provide': return 'Aportar ' + PN[a.part] + (a.voucher ? ' (vale)' : '') + ' al ' + MN[a.model] + (a.path && a.path.length ? ' · ruta ' + a.path.join('') : '');
      case 'claim': return 'Reclamar coche ' + MN[s.pace[a.slot]] + ' (posición ' + (a.slot + 1) + ', ' + RD.claimCost(a.slot) + ' t.) con ' + 'diseño #' + a.design + ' → garaje ' + (a.garage + 1) + (a.tile != null ? ' con ficha: ' + D.GAR_TEXT[p.reserve[a.tile].id] : '');
      case 'upgrade': { const d = p.desk.find(x => x.id === a.design); return (a.free ? '(gratis, pieza de la reserva) ' : '') + 'Mejorar ' + MN[d.model] + ' · ' + PN[d.part] + (a.voucher ? ' (vale)' : '') + ' en hueco ' + (a.slot + 1) + (a.double ? ' · DOBLE' : ''); }
      case 'charger': return 'Tomar cargador ' + (a.id + 1) + ': ' + D.CHARGER_TEXT[a.id];
      case 'ospecial': return 'Ficha especial de garaje: ' + D.GAR_TEXT[a.id];
      case 'flip': return 'Activar ficha del garaje ' + (a.garage + 1) + ': ' + D.GAR_TEXT[p.garageTiles[a.garage].id];
      case 'train2': return 'Ficha especial: entrenar en ' + DN[a.a] + ' y en ' + DN[a.b];
      case 'sdesign': return 'Ficha especial: tomar ' + dsgTxt(s.design.rows[a.row][a.col]);
      case 'end': return 'Terminar turno';
      case 'certslot': { const f = B.certFreeSlots(s, p); return 'Marcador de certificación → hueco ' + (a.slot + 1) + ': ' + benTxt(D.CERT_TRACK[f.sec][a.slot]); }
      case 'award': return 'Premio: ' + D.AWARD_TEXT[a.type];
      case 'mtg': return (a.play != null ? 'Jugar objetivo #' + a.play + ' ' : '') + (a.place != null ? 'Hablar en #' + a.place + ' (+' + E.mtgPlaceScore(s, p, a.place) + ' PP)' : '(sin hablar)');
      case 'pass': return 'Pasar';
      case 'emcard': return 'Dejar objetivo #' + a.card + ' en la mesa de reuniones';
    }
    return a.k;
  }
  function benTxt(b) { const t = []; if (b.pp) t.push(b.pp + ' PP'); if (b.bank) t.push(b.bank + ' turno(s) banco'); if (b.book) t.push(b.book + ' libro(s)'); if (b.vouch) t.push(b.vouch + ' vale(s)'); if (b.speech) t.push('ficha de discurso'); return t.join(' + ') || 'nada'; }
  function goalTxt(id) {
    const g = D.PERF.find(x => x.id === id); const A = Array.isArray(g.arg) ? g.arg : [];
    const what = { cars: () => 'coche', models: () => 'modelo distinto', model: () => 'coche ' + MN[g.arg], upg_part: () => 'diseño mejorado de ' + PN[g.arg], upg: () => 'diseño mejorado', tested: () => 'diseño probado',
      parts2: () => 'pieza de ' + A.map(x => PN[x]).join('/'), gar: () => 'coche en garajes ' + A.map(x => x + 1).join('/'), cert: () => 'certificación ' + DN[g.arg], desk: () => 'diseño en escritorio', books: () => 'libro',
      certs: () => 'departamento certificado', parts: () => 'pieza', bank: () => 'turno en banco', speech: () => 'ficha de discurso', chargers: () => 'cargador', chargerpos: () => 'cargador en posición ' + (g.arg + 1) }[g.kind]();
    return '#' + id + ' · ' + g.unit + ' PP por ' + what + ' (máx ' + g.slots.join('/') + ')';
  }

  // ---------- HUD ----------
  function renderHUD() {
    const s = state;
    $('top').innerHTML = `Día <b>${s.day}</b> · Ciclo <b>${s.cycle}</b> · Semana <b>${s.week}</b> · Fase: <b>${phaseName(s)}</b>` + (s.meeting ? ' · <span class="warn">¡Reunión al final del día!</span>' : '') + ` · Sandra: <b>${DN[s.sandraPos.dept]}</b>`;
    $('players').innerHTML = s.players.map(p => p.bot ? botCard(s, p) : `<div class="pl zc ${s.cur === p.seat ? 'cur' : ''}" style="border-color:${D.COLOR_HEX[p.color]}"><b style="color:${D.COLOR_HEX[p.color]}">${pname(p)}</b>
      <div>PP <b>${p.pp}</b> · Banco ${p.shiftBank} · Libros ${p.books} · Vales ${p.vouch} · Discurso ${p.speech.board}${p.genSpeech ? '+' + p.genSpeech + 'g' : ''}</div>
      <div>Piezas: ${p.parts.map((n, i) => n ? n + '×' + PN[i].slice(0, 4) : '').filter(Boolean).join(' ') || '—'}</div>
      <div>Escritorio: ${p.desk.map(d => MN[d.model].slice(0, 3) + (d.part >= 0 ? '/' + PN[d.part].slice(0, 3) : '')).join(', ') || '—'}</div>
      <div>Mejorados: ${p.designs.filter(d => d.upg).map(d => MN[d.model].slice(0, 3) + '/' + PN[d.part].slice(0, 3) + (d.tested ? '✔' : '')).join(', ') || '—'}</div>
      <div>Garajes: ${p.cars.map(c => c ? MN[c.model].slice(0, 3) : '·').join(' ')} · Cert: ${p.certLevel.map((l, i) => l ? DN[i].slice(0, 3) : '').filter(Boolean).join(',') || '—'}</div>
      <div>Entren.: ${p.train.join('·')} · Cargadores: ${p.chargers.map(x => x + 1).join(',') || '—'}</div></div>`).join('');
    const asm = [0, 1, 2, 3, 4].map(m => `${MN[m]}: [${s.asm[m].map(x => PN[x].slice(0, 3)).join(',')}] mejoras ${s.upgSlots[m].filter(x => x != null).length}`).join('<br>');
    $('board').innerHTML = `<b>Pista de pruebas</b>: ${s.pace.map(m => MN[m].slice(0, 3)).join(' ') || '—'} (coche guía en ${s.paceCar})<br><b>Ensamblaje</b><br>${asm}<br><b>Reciclaje</b>: ${s.recycle.map(x => PN[x]).join(', ') || '—'}<br><b>Almacenes</b>: ${s.wh.map((n, i) => PN[i].slice(0, 4) + ' ' + n).join(' · ')}<br><b>Demanda</b>: ${s.demandTiles.map((t, i) => MN[D.DEMANDS[t][0]] + ' (' + s.demandTok[i] + ')').join(' · ')}<br><b>Valor de piezas</b>: ${s.val.map((v, i) => PN[i].slice(0, 4) + ' ' + (2 + v)).join(' · ')}<br><b>Objetivos finales</b>: ${s.fgTiles.map(i => D.FG[i].map(c => D.fgText(c)).join(' | ')).join('<br>')}`;
    if (s.solo) $('board').innerHTML += soloPanel(s);
    if (s.mtg) $('board').innerHTML += `<br><b>Reunión</b>: ` + s.mtg.table.map(id => goalTxt(id) + ' [libres ' + s.mtg.slots[id].join('/') + ']').join('<br>');
    $('log').innerHTML = s.log.slice(-8).map(l => '<div>' + logTxt(l) + '</div>').join('');
    if (three) three.update(s);
  }
  function botCard(s, p) {
    const h = s.solo.hold[p.seat];
    return `<div class="pl zc ${s.cur === p.seat ? 'cur' : ''}" style="border-color:${D.COLOR_HEX[p.color]}"><b style="color:${D.COLOR_HEX[p.color]}">${D.COLOR_NAMES[p.color]} (colega)</b>
      <div>Entren.: ${p.train.join('·')} · Cert: ${p.certLevel.map((l, i) => l ? DN[i].slice(0, 3) : '').filter(Boolean).join(',') || '—'}</div>
      <div>Coches: ${p.kept.map(m => MN[m].slice(0, 3)).join(' ') || '—'} · Diseños mejorados: ${p.designs.filter(d => d.upg).length}</div>
      <div>Hoy: ${h ? 'Plan n.º ' + h.plan + ' → ' + DN[p.dept] + ' (' + (p.slot ? 'abajo' : 'arriba') + ')' : '—'}</div></div>`;
  }
  function soloPanel(s) {
    const st = s.solo;
    return `<br><b>Solitario</b> · dificultad: ${st.diff.map(i => SO.DIFF_TEXT[i]).join(', ') || 'ninguna'}<br>PP quitados por los colegas: <b>${st.lost}</b><br>Columna de Plan: ${st.plan.col.map(i => 'n.º ' + i + ' (' + DN[SO.PLAN_DEPT[i]] + ')').join(' | ') || '—'}<br>Pila de diseños compartida: ${st.stack.length} · Piezas de los colegas: ${st.parts.map((n, i) => n ? n + '×' + PN[i].slice(0, 4) : '').filter(Boolean).join(' ') || '—'}`;
  }
  function logTxt(l) {
    if (typeof l === 'string') return l;
    if (l.t === 'sandra') return 'Sandra evalúa ' + DN[l.dept] + ': ' + (l.ev.map(e => e.t === 'sandraPenalty' ? D.PLAYER_COLORS[e.seat] + ' pierde ' + e.loss + ' PP' : e.t === 'sandraReward' ? D.PLAYER_COLORS[e.seat] + ' gana ' + e.gain : D.PLAYER_COLORS[e.seat] + ' evita penalización').join('; ') || 'sin efectos');
    if (l.t === 'speak') return D.PLAYER_COLORS[l.seat] + ' habla en #' + l.goal + ': +' + l.pts + ' PP';
    if (l.t === 'week') return 'Puntuación de fin de semana: ' + l.ev.map(e => D.PLAYER_COLORS[e.seat] + ' +' + e.pp).join(', ');
    if (l.t === 'provide') return D.PLAYER_COLORS[l.seat] + ' aporta ' + PN[l.part] + ' al ' + MN[l.model];
    if (l.t === 'factory') return D.PLAYER_COLORS[l.seat] + ' cumple objetivo de fábrica';
    return JSON.stringify(l);
  }
  const phaseName = s => ({ orient: 'Orientación', select: 'Selección de departamento', work: s.ctx ? 'Trabajo en ' + DN[s.ctx.dept] + ' (' + s.ctx.shifts + ' turnos)' : 'Trabajo', meeting: 'Reunión', endmeeting: 'Fin de reunión', over: 'Fin' })[s.phase] || s.phase;

  // ---------- decision popup ----------
  function groups(s, L) {
    const g = {};
    L.forEach(a => { const key = a.k === 'ocert' || a.k === 'opick' ? a.k : a.k; (g[key] = g[key] || []).push(a); });
    return g;
  }
  const KN = { select: 'Elegir puesto', train: 'Entrenar', book: 'Estudiar', design: 'Tomar diseño', adesign: 'Diseño avanzado', kanban: 'Pedido Kanban', collect: 'Recoger piezas', voucher: 'Vale de piezas', recycle: 'Reciclar', provide: 'Aportar pieza', claim: 'Reclamar coche', upgrade: 'Mejorar diseño', charger: 'Cargador', ospecial: 'Ficha especial', flip: 'Activar ficha de garaje', train2: 'Entrenar 2 departamentos', sdesign: 'Diseño (ficha especial)', end: 'Terminar', adminPick: 'Departamento extra', ocert: 'Certificación inicial', opick: 'Pieza y diseño iniciales', certslot: 'Certificación', award: 'Premio', mtg: 'Reunión', pass: 'Pasar', emcard: 'Objetivo para la mesa' };
  function showDecision() {
    const s = state, L = E.legal(s), pop = $('popup');
    const who = s.players[s.cur === 'S' ? 0 : s.cur];
    const gs = groups(s, L);
    if (document.body.classList.contains('land') && !forceList) {
      const opts = Object.keys(gs).map(k => `<optgroup label="${KN[k] || k}">` + gs[k].map(a => `<option value="${L.indexOf(a)}">${describe(s, a).replace(/<[^>]+>/g, '')}</option>`).join('') + '</optgroup>').join('');
      pop.innerHTML = `<div class="lb"><b style="color:${D.COLOR_HEX[who.color]}">${pname(who)}</b><span class="lph">${phaseName(s)}</span><select id="actsel">${opts}</select><button id="actgo">▶ Ejecutar</button><button id="actlist">☰ Lista</button></div>`;
      pop.style.display = 'block';
      $('actgo').onclick = () => runAct(L[+$('actsel').value]);
      $('actlist').onclick = () => { forceList = true; showDecision(); };
      return;
    }
    let h = `<div class="ph"><b style="color:${D.COLOR_HEX[who.color]}">${pname(who)}</b> — ${phaseName(s)} <button id="xclose" title="ocultar">✕</button></div><div class="pb">`;
    if (s.mtg) h += `<div class="note">Objetivos en la mesa: ${s.mtg.table.map(goalTxt).join('<br>')}<br>Tu mano: ${who.hand.map(goalTxt).join('<br>')}</div>`;
    Object.keys(gs).forEach(k => {
      const arr = gs[k];
      h += `<details ${arr.length < 8 || k === 'end' ? 'open' : ''}><summary>${KN[k] || k} (${arr.length})</summary>` + arr.map(a => `<button class="act" data-i="${L.indexOf(a)}">${describe(s, a)}</button>`).join('') + '</details>';
    });
    h += '</div>';
    pop.innerHTML = h; pop.style.display = 'block';
    $('xclose').onclick = () => { pop.style.display = 'none'; $('reopen').style.display = 'block'; };
    pop.querySelectorAll('.act').forEach(b => b.onclick = () => runAct(L[+b.dataset.i]));
  }
  function runAct(a) {
    const pop = $('popup'); const go = () => { forceList = false; pop.style.display = 'none'; if (net && net.role === 'guest') { KEVNET.send({ t: 'req', a }); bar('Enviado al anfitrión…'); setTimeout(() => bar(''), 1200); } else doAction(a); };
    if (confirmOn) { let d = ''; try { d = describe(state, a); } catch (e) { d = a.k; } confirmBox(d, go, () => { }); } else go();
  }
  function confirmBox(txt, ok, cancel) {
    const m = $('modal'); m.innerHTML = `<div class="mb"><b>¿Confirmar esta acción?</b><div style="margin:8px 0;font-size:14px">${txt}</div><button id="cfok">Confirmar</button> <button id="cfno" style="background:#7a2e2e">Cancelar</button></div>`; m.style.display = 'flex';
    $('cfok').onclick = () => { m.style.display = 'none'; ok(); }; $('cfno').onclick = () => { m.style.display = 'none'; cancel && cancel(); };
  }
  $('reopen') && ($('reopen').onclick = () => { $('reopen').style.display = 'none'; showDecision(); });

  // announce automatic engine events (OK popup) — e.g. Sandra
  function announce(msg, cb) {
    const m = $('modal'); m.innerHTML = `<div class="mb">${msg}<br><button id="okb">OK</button></div>`; m.style.display = 'flex'; FX.play('chime');
    $('okb').onclick = () => { m.style.display = 'none'; cb && cb(); };
  }

  // ---------- game flow ----------
  function isHuman(s) { const c = s.cur === 'S' ? 0 : s.cur; return net ? c === net.my : humanSeats.includes(c); }
  function remoteTurn(s) { const c = s.cur === 'S' ? 0 : s.cur; return !!net && c !== net.my && humanSeats.includes(c); }
  // rivals' observable resources: used to decide whether an undo would take back a random benefit given to a rival
  function rivalSig(seat) {
    return JSON.stringify(state.players.filter(p => p.seat !== seat).map(p => [p.pp, p.shiftBank, p.books, p.vouch, p.parts, p.desk.length, p.cars.length, p.designs.length, p.hand ? p.hand.length : 0, p.train, p.chargers]));
  }
  function applyRec(a, byHuman) {
    if (three) { if (byHuman) three.clearHighlights(); else if (three.markNext) three.markNext(); three.setAnimMs && three.setAnimMs(byHuman ? 450 : 600 * camF()); }
    if (net && net.role === 'host') { try { KEVNET.send({ t: 'act', a }); } catch (e) { } }
    if (byHuman) { if (curRun && curRun.acts.length) lastRival = curRun; curRun = null; }
    else { if (!curRun) curRun = { start: CORE.clone(state), acts: [] }; curRun.acts.push(a); if (undoStack.length) { undoStack = []; } }
    E.apply(state, a);
    if (byHuman) FX.human();
  }
  function doAction(a) {
    const seat = state.cur === 'S' ? 0 : state.cur;
    const before = state.log.length;
    const snap = CORE.clone(state), rng0 = state.rng, sig0 = rivalSig(seat);
    applyRec(a, true);
    if (!net) undoStack.push({ st: snap, label: describe(snap, a) });
    if (state.rng !== rng0 && rivalSig(seat) !== sig0) { undoStack = []; undoMsg = 'No se puede deshacer más atrás: tu última acción dio un beneficio a un rival que depende del azar y no sería el mismo al repetirla.'; }
    else undoMsg = '';
    afterApply(before);
  }
  function undo() {
    if (replaying || !undoStack.length) return;
    const u = undoStack.pop(); state = u.st; undoMsg = ''; $('modal').style.display = 'none';
    renderHUD(); loop();
  }
  function afterApply(before) {
    FX.logs(state.log.slice(before)); FX.state(state, humanSeats, p => D.COLOR_HEX[p.color]);
    const newLogs = state.log.slice(before).filter(l => l && l.t === 'sandra');
    renderHUD();
    if (state.over) return endGame();
    if (newLogs.length && humanSeats.length) { const l = newLogs[0]; return announce('Sandra evalúa ' + DN[l.dept] + '.<br>' + logTxt(l), () => loop()); }
    loop();
  }
  function loop() {
    if (state.over) return endGame();
    renderHUD();
    if (state.pending && state.pending.type === 'bot') {
      const pd = state.pending; const go = () => { const b = state.log.length; applyRec({ k: 'ok' }, false); afterApply(b); };
      $('popup').style.display = 'none'; $('reopen').style.display = 'none';
      if (humanSeats.length) return announce(pd.text, go);
      return setTimeout(go, 0);
    }
    if (isHuman(state)) { if (curRun && curRun.acts.length) { lastRival = curRun; curRun = null; } refreshCtl(); if (!net && humanSeats.length) saveTo('auto'); bar(''); showDecision(); return; }
    $('popup').style.display = 'none'; $('reopen').style.display = 'none';
    refreshCtl();
    if (net && (net.role === 'guest' || remoteTurn(state))) { bar(net.role === 'guest' || remoteTurn(state) ? 'Esperando al otro jugador…' : ''); return; }
    setTimeout(aiStep, window.KEV_FAST ? 0 : (camMode === 'off' ? 250 : 400 * camF()));
  }
  function aiStep() {
    const s = state; if (s.over) return;
    const L = E.legal(s); if (!L.length) { return; }
    const seat = s.cur === 'S' ? 0 : s.cur;
    if (s.phase === 'work' && s.ctx) { s.ctx.n = (s.ctx.n || 0) + 1; if (s.ctx.n > 40) { const e = L.find(a => a.k === 'end'); if (e) { const b = s.log.length; applyRec(e, false); return afterApply(b); } } }
    const r = AI.choose(s, L, weights[['', 'easy', 'mid', 'hard'][level[seat] || 3]] || weights.w, level[seat] || 3);
    if (learn) learn.record(seat, r);
    let desc = ''; try { desc = describe(s, r.action); } catch (e) { desc = r.action.k; }
    try { if (three && three.highlightZone) { const zz = zoneOf(r.action, seat); if (r.action.k !== 'end') three.highlightZone(zz[0], zz[1], 120000); } } catch (e) { }
    const fire = () => {
      const b = s.log.length; applyRec(r.action, false);
      if (r.action.k !== 'end' && r.action.k !== 'recycle') { const ls = D.PLAYER_COLORS[seat] + ': ' + desc; s.log.push(ls); if (net && net.role === 'host') { try { KEVNET.send({ t: 'log', s: ls }); } catch (e) { } } }
      afterApply(b);
    };
    if (camMode !== 'off' && three && three.focus && !window.KEV_FAST && r.action.k !== 'end') {
      const f = camF(); const z = zoneOf(r.action, seat); bar(pname(s.players[seat]) + ': ' + desc);
      three.focus(z[0], z[1], 700 * f); setTimeout(fire, 1100 * f);
    } else fire();
  }
  function camF() { return camMode === 'on05' ? 2 : 1; }
  function zoneOf(a, seat) {
    switch (a.k) {
      case 'design': case 'adesign': case 'sdesign': return ['design'];
      case 'select': return ['stn'];
      case 'collect': case 'voucher': case 'kanban': case 'recycle': return ['wh'];
      case 'provide': case 'claim': return ['asm'];
      case 'upgrade': return ['upg'];
      case 'mtg': case 'emcard': case 'award': return ['test'];
      default: return ['player', seat];
    }
  }
  function bar(txt) { const b = $('aibar'); if (!txt) { b.style.display = 'none'; return; } b.textContent = txt; b.style.display = 'block'; }
  // ---------- replay of the rival's previous turn ----------
  async function replay(speedF) {
    if (!lastRival || replaying || !three) return;
    replaying = true; stopReplay = false; $('popup').style.display = 'none'; $('reopen').style.display = 'none'; refreshCtl();
    const rs = CORE.clone(lastRival.start); three.update(rs);
    for (const a of lastRival.acts) {
      if (stopReplay) break;
      const seat = rs.cur === 'S' ? 0 : rs.cur; let d = ''; try { d = a.k === 'ok' && rs.pending ? rs.pending.text : describe(rs, a); } catch (e) { d = a.k; }
      const who = rs.players[seat] ? pname(rs.players[seat]) : '';
      bar('🎬 Repetición — ' + who + ': ' + String(d).replace(/<[^>]+>/g, ''));
      const z = zoneOf(a, seat); three.focus(z[0], z[1], 600 * speedF); await wait(900 * speedF);
      if (stopReplay) break;
      try { E.apply(rs, a); } catch (e) { break; }
      three.update(rs); await wait(700 * speedF);
    }
    bar(''); replaying = false; renderHUD(); refreshCtl(); if (!state.over && isHuman(state) && !state.pending) showDecision();
  }
  function refreshCtl() {
    const u = $('ctlundo'); if (!u) return;
    u.disabled = replaying || !undoStack.length || !isHuman(state); u.title = undoStack.length ? 'Deshacer: ' + undoStack[undoStack.length - 1].label : (undoMsg || 'Nada que deshacer en este turno');
    u.textContent = '↶ Deshacer' + (undoStack.length ? ' (' + undoStack.length + ')' : '');
    $('ctlmsg').textContent = undoMsg;
    const has = !!lastRival && !replaying; $('ctlrp1').disabled = !has; $('ctlrph').disabled = !has; $('ctlstop').style.display = replaying ? '' : 'none';
  }
  function logAI(seat, a) { if (a.k === 'end' || a.k === 'recycle') return; state.log.push(D.PLAYER_COLORS[seat] + ': ' + describe(stateForDesc(), a)); }
  function stateForDesc() { return state; }

  function endGame() {
    $('popup').style.display = 'none';
    const f = state.final;
    if (state.solo) return soloEnd(f);
    $('modal').innerHTML = `<div class="mb"><h3>Fin de la partida</h3>` + f.map(x => `<div>${D.PLAYER_COLORS[x.seat]}: <b>${x.total}</b> PP (base ${x.parts.base}, objetivos finales ${x.parts.fg}, banco ${x.parts.bank}, fichas/libros/vales ${x.parts.tokens}, coches ${x.parts.cars}, entrenamiento ${x.parts.training}, probados ${x.parts.tested})</div>`).join('') + `<br><b>Ganador: ${D.PLAYER_COLORS[state.winner]}</b><br><button id="okb">Menú</button></div>`;
    $('modal').style.display = 'flex'; $('okb').onclick = () => { $('modal').style.display = 'none'; $('menu').style.display = 'flex'; };
    FX.endSummary(f, state);
    onlineLearn();
  }

  function soloEnd(f) {
    const s = state, h = f[0];
    $('modal').innerHTML = `<div class="mb"><h3>${s.fired ? 'Estás despedido' : 'Has superado el periodo de prueba'}</h3>
      <div>Rango: <b>${s.soloRank}</b></div><div>Puntuación final: <b>${h.total}</b> PP</div>
      <div>Tus PP al terminar: ${h.parts.base} · objetivos finales ${h.parts.fg} · banco ${h.parts.bank} · fichas/libros/vales ${h.parts.tokens} · coches ${h.parts.cars} · cargadores ${h.parts.chargers || 0} · entrenamiento ${h.parts.training} · probados ${h.parts.tested}</div>
      <div>Los colegas te restan ${-h.parts.colleagues} PP en la puntuación final (Turczi ${f[1].total}, Lacerda ${f[2].total}).</div><button id="okb">OK</button></div>`;
    $('modal').style.display = 'flex'; $('okb').onclick = () => { $('modal').style.display = 'none'; $('menu').style.display = 'flex'; };
  }

  // ---------- online learning (persisted) ----------
  function onlineLearn() {
    try {
      const seatsAI = state.players.filter(p => !humanSeats.includes(p.seat));
      const w = weights.w; const t = state.final.map(f => f.total);
      // simple outcome-based TD on recorded afterstates of AI seats
      seatsAI.forEach(p => {
        const rec = (learn && learn.recs[p.seat]) || []; if (!rec.length) return;
        const best = Math.max(...t.filter((_, i) => i !== p.seat)); const target = Math.tanh((t[p.seat] - best) / 40);
        const alpha = 0.002; for (let i = 0; i < rec.length; i++) { const f = rec[i].f; const v = AI.dot(w, f); const d = Math.max(-0.5, Math.min(0.5, target - v)); for (let k = 0; k < AI.NF; k++) w[k] += alpha * d * f[k] * (i / rec.length); }
      });
      localStorage.setItem(LS, JSON.stringify({ w, games: ((JSON.parse(localStorage.getItem(LS) || '{}').games) || 0) + 1 }));
    } catch (e) { }
  }
  function newLearn() { const recs = {}; return { recs, record(seat, r) { (recs[seat] = recs[seat] || []).push({ f: r.f }); if (recs[seat].length > 600) recs[seat].shift(); } }; }

  // ---------- menu ----------
  function startGame(forOnline) {
    const solo = $('np').value === 'solo'; const n = solo ? 3 : +$('np').value; const exp = $('exp').checked;
    D.PLAYER_COLORS.splice(0, 4, 'blue', solo ? 'white' : 'orange', solo ? 'black' : 'purple', 'yellow');
    humanSeats = [0]; level = [0]; for (let i = 1; i < n; i++) level.push(solo ? 0 : +$('lv').value);
    if ($('allai').checked) { humanSeats = []; level = level.map((x, i) => (!solo || i === 0) ? +$('lv').value : 0); }
    const nd = +$('sdiff').value; const soloDiff = solo ? (nd === 9 ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : nd === 0 ? [] : null) : undefined;
    let sd = soloDiff; if (solo && sd === null) { const a = [1, 2, 3, 4, 5, 6, 7, 8, 9]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } sd = a.slice(0, nd); }
    lastOpts = { solo, soloDiff: sd, players: n, seed: (Math.random() * 4294967295) >>> 0, expansion: exp, special: $('special').checked, nice: $('nice').checked, planner: $('planner').checked, expert: $('expert').checked, delayed: $('delayed').checked };
    if (forOnline) { if (solo) { alert('El modo online es para 2–4 jugadores (no solitario).'); return null; } return lastOpts; }
    state = E.setup(lastOpts); net = null;
    begin();
  }
  let lastOpts = null;
  function begin() {
    FX.reset(); learn = newLearn(); undoStack = []; undoMsg = ''; curRun = null; lastRival = null; replaying = false; forceList = false; bar('');
    $('menu').style.display = 'none'; $('modal').style.display = 'none'; $('popup').style.display = 'none';
    if (three) { three.clearHighlights(); three.setup(state); }
    refreshCtl(); loop();
  }

  // ---------- saved games ----------
  function snapshot() { const st = CORE.clone(state); st.log = st.log.slice(-150); return { t: Date.now(), n: state.players.length, day: state.day, cycle: state.cycle, week: state.week, solo: !!state.solo, humanSeats, level, colors: D.PLAYER_COLORS.slice(0, 4), st }; }
  function saveTo(slot) { try { localStorage.setItem(SV + slot, JSON.stringify(snapshot())); return true; } catch (e) { return false; } }
  function getSave(slot) { try { return JSON.parse(localStorage.getItem(SV + slot) || 'null'); } catch (e) { return null; } }
  function loadSlot(slot) {
    const sv = getSave(slot); if (!sv) return; net = null; state = sv.st; humanSeats = sv.humanSeats; level = sv.level; D.PLAYER_COLORS.splice(0, 4, ...sv.colors); begin();
  }
  function renderSaves() {
    const box = $('saves'); if (!box) return; const sl = ['auto', '1', '2', '3'];
    box.innerHTML = '<b>Partidas guardadas</b>' + sl.map(k => { const sv = getSave(k); const name = k === 'auto' ? 'Autoguardado' : 'Ranura ' + k;
      return `<div class="sv"><span>${name}: ${sv ? `${sv.solo ? 'Solitario' : sv.n + ' jug.'} · Día ${sv.day} · Ciclo ${sv.cycle} · Semana ${sv.week} · ${new Date(sv.t).toLocaleString()}` : '<i>vacía</i>'}</span>${sv ? `<button data-l="${k}">Cargar</button><button data-d="${k}" class="del">🗑</button>` : ''}</div>`; }).join('');
    box.querySelectorAll('[data-l]').forEach(b => b.onclick = () => loadSlot(b.dataset.l));
    box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { if (confirm('¿Borrar esta partida guardada?')) { try { localStorage.removeItem(SV + b.dataset.d); } catch (e) { } renderSaves(); } });
  }
  function saveDialog() {
    if (!state || state.over) return; const m = $('modal');
    m.innerHTML = '<div class="mb"><b>Guardar partida en…</b>' + ['1', '2', '3'].map(k => { const sv = getSave(k); return `<button class="sl" data-s="${k}" style="display:block;width:100%">Ranura ${k}${sv ? ' (sobrescribir: Día ' + sv.day + ')' : ' (vacía)'}</button>`; }).join('') + '<button id="slx" style="background:#555">Cancelar</button></div>'; m.style.display = 'flex';
    m.querySelectorAll('.sl').forEach(b => b.onclick = () => { saveTo(b.dataset.s); m.style.display = 'none'; bar('Partida guardada en la ranura ' + b.dataset.s); setTimeout(() => bar(''), 1500); }); $('slx').onclick = () => { m.style.display = 'none'; };
  }
  function toMenu() { if (state && !state.over && !net) saveTo('auto'); $('popup').style.display = 'none'; $('menu').style.display = 'flex'; renderSaves(); }

  // ---------- zone breakdown (double tap on the map) & card zoom ----------
  function zoneInfo(s, z) {
    const li = a => '<ul style="margin:4px 0 0 16px;padding:0">' + a.map(x => '<li>' + x + '</li>').join('') + '</ul>';
    if (z.zone === 'stn') return '<b>Puestos de trabajo</b>' + li(s.ws.map((r, d) => DN[d] + ': ' + r.map((w, k) => (k ? 'inferior ' : 'superior ') + (w == null ? 'libre' : w === 'S' ? 'Sandra' : pname(s.players[w]))).join(' · ')).concat(['Sandra: ' + (s.sandraPos.slot < 0 ? 'en su escritorio' : DN[s.sandraPos.dept])]));
    if (z.zone === 'wh') return '<b>Almacenes</b>' + li(s.wh.map((n, x) => PN[x] + ': ' + n));
    if (z.zone === 'design') return '<b>Diseños en la mesa de I+D</b>' + li(s.design.rows.map((r, i) => 'Fila ' + (i + 1) + ': ' + r.map(d => d ? MN[d.model] + (d.part >= 0 ? ' / ' + PN[d.part] : ' (en blanco)') : '—').join(', ')));
    if (z.zone === 'asm') return '<b>Ensamblaje</b>' + li([0, 1, 2, 3, 4].map(m => MN[m] + ': ' + (s.asm[m].map(x => PN[x]).join(', ') || 'sin piezas')))
      + '<b>Cinta transportadora</b>' + li(Object.keys(s.conveyor).map(n => n + ': ' + MN[s.conveyor[n]]).concat(Object.keys(s.conveyor).length ? [] : ['vacía']));
    if (z.zone === 'upg') return '<b>Espacios de mejora</b>' + li([0, 1, 2, 3, 4].map(m => MN[m] + ': ' + (s.upgSlots[m].filter(x => x != null).map(x => PN[x]).join(', ') || 'ninguna')));
    if (z.zone === 'test') return '<b>Pista de pruebas</b>' + li(['Coche guía en la casilla ' + s.paceCar + ' de ' + s.trackLen, 'Coches en pista: ' + (s.pace.map(m => MN[m]).join(', ') || '—')]);
    if (z.zone === 'player') { const c = $('players').children[z.seat]; return c ? c.innerHTML : null; }
    return null;
  }
  function showInfo(html) { if (!html) return; const m = $('modal'); m.innerHTML = `<div class="mb zoomed">${html}<br><button id="infox">Cerrar</button></div>`; m.style.display = 'flex'; $('infox').onclick = () => { m.style.display = 'none'; }; }
  let lastT = { t: 0, el: null };
  document.addEventListener('pointerup', e => {
    const c = e.target.closest && e.target.closest('.zc'); if (!c) return; const n = performance.now();
    if (lastT.el === c && n - lastT.t < 400) { lastT = { t: 0, el: null }; showInfo(c.innerHTML); } else lastT = { t: n, el: c };
  });
  function applyDevice() {
    const w = window.innerWidth, h = window.innerHeight, sh = Math.min(w, h), b = document.body.classList;
    const land = w > h && h <= 560; b.toggle('land', land); b.toggle('portrait', h >= w);
    b.toggle('dev-phone', sh < 600); b.toggle('dev-tablet', sh >= 600 && sh < 1000 && Math.max(w, h) < 1500); b.toggle('dev-pc', !(sh < 600) && !(sh >= 600 && sh < 1000 && Math.max(w, h) < 1500));
    if (state && !state.over && $('menu').style.display === 'none' && isHuman(state) && !state.pending && $('modal').style.display !== 'flex') showDecision();
  }

  // ---------- online (WebRTC, no game server) ----------
  function netModal(html) { const m = $('modal'); m.innerHTML = '<div class="mb" style="width:min(520px,92vw)">' + html + '</div>'; m.style.display = 'flex'; return m; }
  function copyTxt(id) { const e = $(id); e.select(); try { navigator.clipboard.writeText(e.value); } catch (x) { document.execCommand('copy'); } }
  async function onlineHost() {
    const opts = startGame(true); if (!opts) return; const n = opts.players;
    netModal('<b>Online — crear partida</b><p>Generando código…</p>');
    let offer; try { offer = await KEVNET.host(); } catch (e) { return netModal('<b>No se pudo crear la conexión</b><br>' + e.message + '<br><button id="nx">Cerrar</button>'), $('nx').onclick = () => { $('modal').style.display = 'none'; }; }
    netModal(`<b>Online — crear partida</b><p>1) Envía este código al otro jugador (mensaje, correo…):</p><textarea id="offc" rows="4" style="width:100%" readonly>${offer}</textarea><button id="offcp">Copiar</button>
      <p>2) Cuando te devuelva su código de respuesta, pégalo aquí:</p><textarea id="ansc" rows="4" style="width:100%"></textarea><button id="ansok">Conectar</button> <button id="nx" style="background:#555">Cancelar</button><div id="nst" class="warn"></div>`);
    $('offcp').onclick = () => copyTxt('offc'); $('nx').onclick = () => { KEVNET.close(); $('modal').style.display = 'none'; };
    KEVNET.on('open', () => {
      $('modal').style.display = 'none'; net = { role: 'host', my: 0 }; const lv = +$('lv').value;
      D.PLAYER_COLORS.splice(0, 4, 'blue', 'orange', 'purple', 'yellow'); humanSeats = [0, 1]; level = [0, 0]; for (let i = 2; i < n; i++) level.push(lv);
      state = E.setup(opts); KEVNET.send({ t: 'init', st: CORE.clone(state), colors: D.PLAYER_COLORS.slice(0, 4), humanSeats, level }); begin();
    });
    wireNet();
    $('ansok').onclick = async () => { try { await KEVNET.accept($('ansc').value); $('nst').textContent = 'Conectando…'; } catch (e) { $('nst').textContent = 'Código no válido: ' + e.message; } };
  }
  async function onlineJoin() {
    netModal('<b>Online — unirse</b><p>Pega aquí el código que te envió el anfitrión:</p><textarea id="offc" rows="4" style="width:100%"></textarea><button id="joinok">Generar respuesta</button> <button id="nx" style="background:#555">Cancelar</button><div id="nst" class="warn"></div>');
    $('nx').onclick = () => { KEVNET.close(); $('modal').style.display = 'none'; };
    KEVNET.on('open', () => { $('nst').textContent = 'Conectado. Esperando a que el anfitrión empiece…'; });
    wireNet();
    $('joinok').onclick = async () => {
      $('nst').textContent = 'Generando respuesta…';
      try { const ans = await KEVNET.join($('offc').value); netModal(`<b>Online — unirse</b><p>Envía este código de respuesta al anfitrión y espera:</p><textarea id="ansc" rows="4" style="width:100%" readonly>${ans}</textarea><button id="anscp">Copiar</button> <button id="nx" style="background:#555">Cancelar</button><div id="nst" class="warn">Esperando conexión…</div>`);
        $('anscp').onclick = () => copyTxt('ansc'); $('nx').onclick = () => { KEVNET.close(); $('modal').style.display = 'none'; }; } catch (e) { $('nst').textContent = 'Código no válido: ' + e.message; }
    };
  }
  function wireNet() {
    KEVNET.on('msg', m => {
      if (m.t === 'init') { state = m.st; humanSeats = m.humanSeats; level = m.level; D.PLAYER_COLORS.splice(0, 4, ...m.colors); net = { role: 'guest', my: 1 }; $('modal').style.display = 'none'; begin(); }
      else if (m.t === 'log') { if (state) { state.log.push(m.s); renderHUD(); } }
      else if (m.t === 'act' || m.t === 'req') incoming.push(m);
    });
    KEVNET.on('close', () => { if (net) { net = null; announce('Se perdió la conexión con el otro jugador. La partida queda en este dispositivo (puedes guardarla y seguirla contra la IA).', () => { }); } });
  }
  setInterval(() => {
    if (!net || !incoming.length || replaying || $('modal').style.display === 'flex') return; const m = incoming.shift(); const before = state.log.length;
    if (m.t === 'act' && net.role === 'guest') { const mine = (state.cur === 'S' ? 0 : state.cur) === net.my; if (!mine) { if (!curRun) curRun = { start: CORE.clone(state), acts: [] }; curRun.acts.push(m.a); if (three && three.markNext) three.markNext(); } else if (curRun && curRun.acts.length) { lastRival = curRun; curRun = null; }
      try { E.apply(state, m.a); } catch (e) { return; } afterApply(before); }
    else if (m.t === 'req' && net.role === 'host') { const L = E.legal(state), j = JSON.stringify(m.a); if ((state.cur === 'S' ? 0 : state.cur) !== 1 || !L.some(x => JSON.stringify(x) === j)) return; applyRec(m.a, false); afterApply(before); }
  }, 120);

  async function init() {
    weights = await (await fetch('weights.json')).json();
    try { const st = JSON.parse(localStorage.getItem(LS) || 'null'); if (st && st.w && st.w.length === weights.w.length) { weights.hard = st.w.slice(); weights.w = st.w.slice(); } } catch (e) { }
    $('start').onclick = () => startGame();
    const needNet = f => () => { if (!window.RTCPeerConnection || !navigator.onLine) return FX.toast('El modo online necesita conexión y WebRTC; no está disponible ahora.'); f(); };
    $('onhost').onclick = needNet(onlineHost); $('onjoin').onclick = needNet(onlineJoin); renderSaves();
    const cf = $('confirmopt'); cf.checked = confirmOn; cf.onchange = () => { confirmOn = cf.checked; try { localStorage.setItem('kev.confirm', confirmOn ? '1' : '0'); } catch (e) { } refreshConf(); };
    $('ctlconf').onclick = () => { confirmOn = !confirmOn; cf.checked = confirmOn; try { localStorage.setItem('kev.confirm', confirmOn ? '1' : '0'); } catch (e) { } refreshConf(); };
    function refreshConf() { $('ctlconf').textContent = confirmOn ? '✔ Confirmar: sí' : '✔ Confirmar: no'; } refreshConf();
    $('ctlpcs').onclick = () => { if (three) { const on = !three.piecesVisible(); three.setPieces(on); $('ctlpcs').textContent = on ? '🧩 Ocultar fichas' : '🧩 Mostrar fichas'; } };
    $('ctlpanel').onclick = () => { document.body.classList.toggle('showside'); };
    $('ctlsave').onclick = saveDialog; $('ctlmenu').onclick = toMenu;
    window.addEventListener('resize', applyDevice); window.addEventListener('orientationchange', () => setTimeout(applyDevice, 250)); applyDevice();
    $('ctlundo').onclick = undo; $('ctlrp1').onclick = () => replay(1); $('ctlrph').onclick = () => replay(2); $('ctlstop').onclick = () => { stopReplay = true; };
    const cs = $('ctlcam'); cs.value = camMode; cs.onchange = () => { camMode = cs.value; try { localStorage.setItem('kev.cam', camMode); } catch (e) { } };
    // ajustes, tutorial y guardado al salir
    const mkb = (txt, f, host, before) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = f; host.insertBefore(b, before || null); return b; };
    mkb('⚙', () => FX.settings(() => three, () => { if (three && state) three.update(state); }), $('ctl'), $('ctlmsg'));
    const st = $('start'); mkb('Tutorial', () => { $('np').value = 'solo'; if ($('sdiff')) $('sdiff').value = '0'; startGame(); setTimeout(() => FX.startTutorial(), 600); }, st.parentNode, st.nextSibling);
    mkb('Ajustes', () => FX.settings(() => three, () => { }), st.parentNode, st.nextSibling);
    const flush = () => { if (state && !state.over && !net && humanSeats.length && $('menu').style.display === 'none') saveTo('auto'); };
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => FX.toast('Modo sin conexión listo: ya puedes jugar sin internet.')).catch(() => { });
    window.KEVUI = { get state() { return state; }, get three() { return three; } };
    await new Promise(r => { const t = setInterval(() => { if (window.KEV3D) { clearInterval(t); r(); } }, 50); setTimeout(r, 4000); });
    if (window.KEV3D) { three = window.KEV3D.create($('three')); three.onDouble = z => { try { showInfo(zoneInfo(state, z)); } catch (e) { } };  FX.applyOpts(three); }
  }
  init();
})();
