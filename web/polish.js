/* Kanban EV — pulido: audio sintetizado, háptica, números flotantes, ajustes, accesibilidad, tutorial, resumen final */
(function () {
  const $ = id => document.getElementById(id);
  const KEY = 'kev.opts';
  const o = { sound: true, vol: 0.6, haptic: true, font: 1, hc: false, cb: false, shadows: true, tutorialDone: false };
  try { Object.assign(o, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } };

  // ---------- audio (WebAudio, sin ficheros) ----------
  let ac = null, master = null;
  function ctx() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.connect(ac.destination); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    master.gain.value = o.vol; return ac;
  }
  function tone(f, d, type, v, when, f2) {
    const a = ctx(); if (!a) return; const t = a.currentTime + (when || 0);
    const os = a.createOscillator(), g = a.createGain(); os.type = type || 'sine'; os.frequency.setValueAtTime(f, t);
    if (f2) os.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    os.connect(g); g.connect(master); os.start(t); os.stop(t + d + 0.05);
  }
  function noise(d, v, fc, when, q) {
    const a = ctx(); if (!a) return; const t = a.currentTime + (when || 0);
    const n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fc || 1500; f.Q.value = q || 1;
    const g = a.createGain(); g.gain.value = v || 0.3; s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  const SND = {
    tap: () => tone(620, 0.05, 'triangle', 0.12),
    place: () => { noise(0.07, 0.35, 2200); tone(110, 0.12, 'sine', 0.35, 0, 60); },
    card: () => noise(0.16, 0.25, 3500, 0, 0.6),
    coin: () => { tone(880, 0.09, 'square', 0.1); tone(1320, 0.16, 'square', 0.1, 0.07); },
    loss: () => { tone(330, 0.14, 'sawtooth', 0.12, 0, 200); },
    turn: () => { tone(523, 0.18, 'sine', 0.2); tone(784, 0.28, 'sine', 0.2, 0.12); },
    chime: () => tone(660, 0.25, 'sine', 0.18),
    cert: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.09)),
    car: () => { tone(80, 0.5, 'sawtooth', 0.14, 0, 220); noise(0.3, 0.1, 400); },
    sandra: () => { tone(98, 0.2, 'sine', 0.4); tone(82, 0.3, 'sine', 0.4, 0.22); },
    week: () => { tone(392, 0.2, 'triangle', 0.18); tone(523, 0.2, 'triangle', 0.18, 0.15); tone(659, 0.35, 'triangle', 0.18, 0.3); },
    win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.22, i * 0.12)),
    err: () => tone(160, 0.2, 'square', 0.12)
  };
  function play(n) { if (!o.sound || !SND[n]) return; try { SND[n](); } catch (e) { } }
  function vib(p) { if (o.haptic && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } }
  // desbloqueo de audio y sonido de toque en todos los botones
  document.addEventListener('pointerdown', e => { if (o.sound) ctx(); const b = e.target.closest && e.target.closest('button,select,summary'); if (b && !b.disabled) { play('tap'); vib(8); } }, true);

  // ---------- eventos de partida ----------
  const MAP = { move: 'place', newcar: 'car', certify: 'cert', award: 'cert', book: 'card', bank: 'coin', pp: 'coin', factory: 'cert', speak: 'chime', sandra: 'sandra', week: 'week', provide: 'place', clean: 'place', exit: 'place', bwork: 'place', bsel: 'place' };
  let lastCur = null, lastPP = null;
  function logs(ls) {
    const seen = {}; (ls || []).forEach(l => { if (l && l.t && MAP[l.t] && !seen[MAP[l.t]]) { seen[MAP[l.t]] = 1; play(MAP[l.t]); } });
    if (ls && ls.some(l => l && (l.t === 'certify' || l.t === 'award' || l.t === 'factory'))) vib([20, 40, 20]);
  }
  function floatTxt(txt, color) {
    const d = document.createElement('div'); d.className = 'fxfloat'; d.textContent = txt; d.style.color = color || '#fff';
    d.style.left = (30 + Math.random() * 40) + '%'; document.body.appendChild(d); setTimeout(() => d.remove(), 1700);
  }
  function state(s, humanSeats, colorHex) {
    if (!s || !s.players) return;
    const pp = s.players.map(p => p.pp);
    if (lastPP && lastPP.length === pp.length) pp.forEach((v, i) => { const d = v - lastPP[i]; if (d) { floatTxt((d > 0 ? '+' : '') + d + ' PP', colorHex ? colorHex(s.players[i]) : '#fff'); play(d > 0 ? 'coin' : 'loss'); } });
    lastPP = pp;
    const cur = s.cur === 'S' ? 0 : s.cur;
    if (cur !== lastCur && humanSeats && humanSeats.includes(cur) && !s.over) { play('turn'); vib(30); }
    lastCur = cur;
  }
  function reset() { lastPP = null; lastCur = null; }

  // ---------- estilo, ajustes y accesibilidad ----------
  const css = document.createElement('style');
  css.textContent = `
.fxfloat{position:fixed;top:64px;z-index:40;font-size:26px;font-weight:700;text-shadow:0 2px 6px #000,0 0 3px #000;pointer-events:none;animation:fxup 1.6s ease-out forwards}
@keyframes fxup{0%{opacity:0;transform:translateY(10px) scale(.7)}15%{opacity:1;transform:translateY(0) scale(1.15)}100%{opacity:0;transform:translateY(-60px) scale(1)}}
#top,#side,#popup,.mb,#aibar{zoom:var(--fz,1)}
body.hc{--bg:#000}body.hc #top,body.hc #side,body.hc #popup,body.hc .mb{background:#000!important;color:#fff}
body.hc button.act,body.hc #ctl button,body.hc #ctl select{background:#000;border:2px solid #fff;color:#fff}body.hc .pl{border-width:3px!important;background:#000}body.hc .note,body.hc #log{color:#fff}
#fxset{position:fixed;inset:0;background:#000a;z-index:50;display:none;align-items:center;justify-content:center}
#fxset .mb label{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:8px 0}
#fxtour{position:fixed;inset:0;z-index:45;display:none;pointer-events:none}
#fxspot{position:fixed;border-radius:8px;box-shadow:0 0 0 9999px #000a;border:2px solid #ffd54f;transition:all .25s;pointer-events:none}
#fxtip{position:fixed;max-width:min(340px,88vw);background:#1c232b;border:1px solid #ffd54f;border-radius:10px;padding:12px;pointer-events:auto;font-size:14px;line-height:1.4}
#fxtip button{margin:8px 6px 0 0;padding:8px 14px;border:0;border-radius:6px;background:#2d6a4f;color:#fff;font-size:14px}#fxtip button.sk{background:#444}
.bar{display:flex;height:16px;border-radius:4px;overflow:hidden;margin:3px 0 8px;background:#0d1014}.bar i{display:block;height:100%}
.leg{font-size:11px;color:#9ab;display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}.leg b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:3px;vertical-align:middle}`;
  document.head.appendChild(css);

  const OKABE = [0x009e73, 0x222222, 0xd55e00, 0x0072b2, 0xf0e442];
  const NORMAL = [0x9bc53d, 0x222222, 0xc8402f, 0x3a79c4, 0xbdbdbd];
  function applyOpts(three, redraw) {
    document.documentElement.style.setProperty('--fz', o.font);
    document.body.classList.toggle('hc', !!o.hc);
    if (three) { three.setPalette && three.setPalette(o.cb ? OKABE : NORMAL); three.setShadows && three.setShadows(o.shadows); }
    if (redraw) redraw();
  }
  function settings(getThree, redraw) {
    let m = $('fxset'); if (!m) { m = document.createElement('div'); m.id = 'fxset'; document.body.appendChild(m); }
    m.innerHTML = `<div class="mb"><h3>Ajustes</h3>
<label>Sonido <input type="checkbox" id="fs1" ${o.sound ? 'checked' : ''}></label>
<label>Volumen <input type="range" id="fs2" min="0" max="1" step="0.05" value="${o.vol}"></label>
<label>Vibración (Android) <input type="checkbox" id="fs3" ${o.haptic ? 'checked' : ''}></label>
<label>Tamaño del texto <input type="range" id="fs4" min="0.9" max="1.6" step="0.1" value="${o.font}"></label>
<label>Alto contraste <input type="checkbox" id="fs5" ${o.hc ? 'checked' : ''}></label>
<label>Colores para daltónicos <input type="checkbox" id="fs6" ${o.cb ? 'checked' : ''}></label>
<label>Sombras 3D <input type="checkbox" id="fs7" ${o.shadows ? 'checked' : ''}></label>
<button id="fsok">Cerrar</button></div>`;
    m.style.display = 'flex';
    const g = i => $('fs' + i);
    const sync = () => { o.sound = g(1).checked; o.vol = +g(2).value; o.haptic = g(3).checked; o.font = +g(4).value; o.hc = g(5).checked; o.cb = g(6).checked; o.shadows = g(7).checked; persist(); applyOpts(getThree(), redraw); };
    for (let i = 1; i <= 7; i++) g(i).oninput = g(i).onchange = sync;
    g(2).onchange = () => { sync(); play('coin'); };
    $('fsok').onclick = () => { m.style.display = 'none'; };
  }

  // ---------- tutorial guiado ----------
  const STEPS = [
    { t: '<b>Bienvenido a Kanban EV.</b> Este paseo de 1 minuto te enseña la pantalla. Es una partida en solitario real: puedes saltarlo cuando quieras.' },
    { sel: '#top', t: 'Barra superior: día, ciclo, semana, fase actual y dónde está Sandra, la directora de fábrica que puntúa los departamentos.' },
    { sel: '#side', alt: '#ctlpanel', t: 'Panel de jugadores: PP, turnos en banco, libros, vales, piezas y diseños de cada uno. En el móvil se abre con el botón «Panel». Doble toque en un jugador para ver el desglose.' },
    { sel: '#three', t: 'El tablero 3D: arrastra para mover la cámara, pellizca para hacer zoom, y haz <b>doble toque</b> sobre una zona para ver todo lo que hay en ella.' },
    { sel: '#popup', wait: 'human', t: 'Aquí se te pregunta qué hacer. <b>Elige una acción</b> (por ejemplo, un departamento) para continuar el paseo.' },
    { sel: '#ctlundo', t: '«Deshacer» revierte tus acciones del turno, salvo que hayan dado a un rival un beneficio que depende del azar.' },
    { sel: '#ctlrp1', t: 'Estos botones repiten el último turno del rival a velocidad normal o a la mitad.' },
    { sel: '#ctlcam', t: 'Durante el turno de la IA la cámara te guía hacia donde actúa. Aquí cambias la velocidad o la desactivas.' },
    { sel: '#ctlconf', t: '«Confirmar» te muestra un resumen antes de ejecutar cada acción, útil para no equivocarte con el dedo.' },
    { sel: '#ctlsave', t: 'Guarda en 3 ranuras; además hay autoguardado en cada turno. Desde el menú puedes consultar las reglas en PDF con buscador.' },
    { t: '<b>Listo.</b> En «Ajustes» (⚙) tienes sonido, texto grande, alto contraste y colores para daltónicos. ¡A fabricar coches!' }
  ];
  let ti = -1;
  function tour(i) {
    ti = i; let t = $('fxtour');
    if (!t) { t = document.createElement('div'); t.id = 'fxtour'; t.innerHTML = '<div id="fxspot"></div><div id="fxtip"></div>'; document.body.appendChild(t); }
    if (i < 0 || i >= STEPS.length) { t.style.display = 'none'; ti = -1; o.tutorialDone = true; persist(); return; }
    const st = STEPS[i]; t.style.display = 'block';
    let el = st.sel && document.querySelector(st.sel); const vis = e => e && e.getBoundingClientRect().width > 4 && getComputedStyle(e).display !== 'none';
    if (!vis(el) && st.alt) el = document.querySelector(st.alt);
    const sp = $('fxspot'), tip = $('fxtip'), W = innerWidth, H = innerHeight;
    if (vis(el)) { const r = el.getBoundingClientRect(); sp.style.display = 'block'; sp.style.left = r.left - 4 + 'px'; sp.style.top = r.top - 4 + 'px'; sp.style.width = r.width + 8 + 'px'; sp.style.height = r.height + 8 + 'px'; if (st.sel === '#three') sp.style.boxShadow = '0 0 0 0 transparent'; else sp.style.boxShadow = '0 0 0 9999px #000a'; }
    else { sp.style.display = 'none'; }
    tip.innerHTML = st.t + '<br>' + (st.wait ? '' : '<button id="fxn">' + (i === STEPS.length - 1 ? 'Terminar' : 'Siguiente') + '</button>') + '<button class="sk" id="fxs">Saltar</button>';
    const r = vis(el) ? el.getBoundingClientRect() : null;
    const tipTop = r ? (r.top > H / 2 ? Math.max(8, r.top - 190) : Math.min(H - 200, r.bottom + 12)) : H / 2 - 90;
    tip.style.top = (st.wait ? 70 : tipTop) + 'px'; tip.style.left = Math.max(8, Math.min(W - 350, r ? r.left : W / 2 - 170)) + 'px';
    if ($('fxn')) $('fxn').onclick = () => tour(i + 1); $('fxs').onclick = () => tour(-1);
  }
  function human() { if (ti >= 0 && STEPS[ti].wait === 'human') tour(ti + 1); }
  function endSummary(f, s) {
    const m = $('modal'); if (!m || !f) return;
    const parts = [['base', 'Base', '#8ecae6'], ['fg', 'Objetivos finales', '#ffb703'], ['bank', 'Banco', '#90be6d'], ['tokens', 'Fichas', '#c77dff'], ['cars', 'Coches', '#f94144'], ['chargers', 'Cargadores', '#43aa8b'], ['colleagues', 'Colegas', '#777']];
    const mx = Math.max(10, ...f.map(x => Math.max(x.total, 1)));
    const rows = f.map(x => { const tot = Math.max(x.total, 1); const segs = parts.map(([k, , c]) => { const v = Math.max(0, x.parts && x.parts[k] || 0); return v ? `<i style="width:${(v / mx * 100).toFixed(1)}%;background:${c}" title="${k}: ${v}"></i>` : ''; }).join(''); return `<div>${(window.KEVDATA && KEVDATA.PLAYER_COLORS ? KEVDATA.PLAYER_COLORS[x.seat] : 'J' + x.seat)}: <b>${x.total}</b> PP</div><div class="bar">${segs}</div>`; }).join('');
    const leg = '<div class="leg">' + parts.map(([, n, c]) => `<span><b style="background:${c}"></b>${n}</span>`).join('') + '</div>';
    const mb = m.querySelector('.mb'); if (mb && !mb.querySelector('.bar')) { const h = mb.querySelector('h3'); const box = document.createElement('div'); box.innerHTML = '<div style="margin-top:8px"><b>De dónde salen los puntos</b></div>' + rows + leg; (h ? h.after(box) : mb.prepend(box)); }
    play('win'); vib([30, 60, 30, 60, 60]);
  }
  function toast(t, ms) { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:#000d;border:1px solid #9cb;border-radius:20px;padding:8px 16px;z-index:60;font-size:13px;max-width:88vw;text-align:center'; document.body.appendChild(d); setTimeout(() => d.remove(), ms || 3500); }
  const chip = document.createElement('div'); chip.id = 'fxoff'; chip.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9;background:#2d6a4fcc;color:#fff;border-radius:12px;padding:3px 10px;font-size:11px;display:none;pointer-events:none';
  chip.textContent = '● Sin conexión: todo funciona igual (menos el modo online)'; document.addEventListener('DOMContentLoaded', () => document.body.appendChild(chip));
  const net = () => { chip.style.display = navigator.onLine ? 'none' : 'block'; if (!navigator.onLine) toast('Sin conexión: el juego, la IA y las reglas funcionan igual.'); };
  window.addEventListener('offline', net); window.addEventListener('online', () => { chip.style.display = 'none'; });
  window.addEventListener('load', () => { if (!navigator.onLine) net(); });
  window.KEVFX = { toast, play, vib, logs, state, reset, settings, applyOpts, tour, human, endSummary, opts: o, startTutorial: () => tour(0) };
})();
