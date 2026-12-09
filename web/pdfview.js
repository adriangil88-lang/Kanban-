// Kanban EV — visor de PDFs del proyecto (desplegable + buscador). Carga perezosa de pdf.js y de los PDFs incrustados.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const css = `#pv{position:fixed;inset:0;z-index:40;background:#0d1014;display:none;flex-direction:column}
#pv .bar{display:flex;flex-wrap:wrap;gap:6px;padding:6px;background:#1d242c;align-items:center}
#pv select,#pv input,#pv button{font-size:14px;padding:6px 8px;border-radius:6px;border:1px solid #456;background:#253140;color:#fff}
#pv input[type=search]{flex:1;min-width:120px}#pv .main{flex:1;display:flex;min-height:0}
#pv .res{width:min(260px,38vw);overflow:auto;background:#12171c;font-size:12px;border-right:1px solid #345}
#pv .res div{padding:6px;border-bottom:1px solid #234;cursor:pointer}#pv .res div.on{background:#2d4a6a}
#pv .pg{flex:1;overflow:auto;text-align:center;background:#222;touch-action:pan-x pan-y pinch-zoom}
#pv .wrap{position:relative;display:inline-block;margin:6px auto;background:#fff}#pv canvas{display:block}
#pv .ov{position:absolute;left:0;top:0;pointer-events:none}
#pvb{padding:6px 8px;background:#2d4a6a;color:#fff;border:1px solid #567;border-radius:6px;font-size:12px}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'pv';
  root.innerHTML = `<div class="bar"><select id="pvsel"></select><button id="pvprev">◀</button><span id="pvpn"></span><button id="pvnext">▶</button><button id="pvzo">−</button><button id="pvzi">+</button>
<input type="search" id="pvq" placeholder="Buscar palabra o frase…"><button id="pvgo">Buscar</button><button id="pvmp">▲</button><button id="pvmn">▼</button><button id="pvx">✕</button></div>
<div class="main"><div class="res" id="pvres"></div><div class="pg" id="pvpg"><div class="wrap"><canvas id="pvc"></canvas><canvas class="ov" id="pvo"></canvas></div></div></div>`;
  document.body.appendChild(root);
  const btn = document.createElement('button'); btn.id = 'pvb'; btn.textContent = '📖 Reglas'; (document.getElementById('ctl') || document.body).appendChild(btn);

  function lazy(name) {
    return new Promise((res, rej) => {
      const emb = document.querySelector('script[data-lazy="' + name + '"]');
      const s = document.createElement('script');
      if (emb) { s.textContent = emb.textContent; document.head.appendChild(s); return res(); }
      s.src = name; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + name)); document.head.appendChild(s);
    });
  }
  const norm = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let docs = [], cur = null, page = 1, scale = 1.3, matches = [], mi = -1, ready = null, rendering = 0;

  async function init() {
    if (ready) return ready;
    ready = (async () => {
      await lazy('pdflib.js'); await lazy('pdfworker.js'); await lazy('pdfdata.js');
      const pj = window.pdfjsLib;
      pj.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([window.KEV_PDFWORKER], { type: 'text/javascript' }));
      const sel = $('pvsel');
      for (let i = 0; i < window.KEV_PDF.length; i++) {
        const d = window.KEV_PDF[i]; const bin = atob(d.b64); const u8 = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
        const pdf = await pj.getDocument({ data: u8 }).promise;
        docs.push({ name: d.name, pdf, text: null }); const o = document.createElement('option'); o.value = i; o.textContent = d.name; sel.appendChild(o);
      }
      window.KEV_PDF = null; // free base64
    })();
    return ready;
  }
  async function pageText(doc, n) {
    if (!doc.text) doc.text = {};
    if (doc.text[n]) return doc.text[n];
    const pg = await doc.pdf.getPage(n); const tc = await pg.getTextContent();
    const items = tc.items.filter(it => it.str && it.str.trim()); let flat = '', map = [];
    items.forEach((it, ii) => { for (let k = 0; k < it.str.length; k++) { const ch = it.str[k]; if (/\s/.test(ch)) continue; flat += norm(ch)[0] || ch.toLowerCase(); map.push([ii, k]); } });
    return (doc.text[n] = { items, flat, map });
  }
  async function render() {
    const my = ++rendering; const doc = cur; const pg = await doc.pdf.getPage(page);
    const vp = pg.getViewport({ scale: scale * (window.devicePixelRatio > 1 ? 1.5 : 1) });
    const cssW = vp.width / (window.devicePixelRatio > 1 ? 1.5 : 1), cssH = vp.height / (window.devicePixelRatio > 1 ? 1.5 : 1);
    const c = $('pvc'), o = $('pvo'); c.width = vp.width; c.height = vp.height; o.width = vp.width; o.height = vp.height;
    c.style.width = o.style.width = cssW + 'px'; c.style.height = o.style.height = cssH + 'px';
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    if (my !== rendering) return;
    $('pvpn').textContent = page + ' / ' + doc.pdf.numPages;
    const pt = await pageText(doc, page); const ctx = o.getContext('2d'); ctx.clearRect(0, 0, o.width, o.height);
    matches.forEach((m, idx) => {
      if (m.doc !== doc || m.page !== page) return;
      ctx.fillStyle = idx === mi ? 'rgba(255,140,0,.55)' : 'rgba(255,230,0,.45)';
      m.parts.forEach(([ii, a, b]) => {
        const it = pt.items[ii]; const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
        const h = Math.hypot(tx[2], tx[3]), w = it.width * vp.scale, L = it.str.length || 1;
        ctx.fillRect(tx[4] + w * a / L, tx[5] - h, w * (b - a) / L, h * 1.15);
      });
    });
  }
  async function search() {
    const q = norm($('pvq').value).replace(/\s+/g, ''); matches = []; mi = -1; const res = $('pvres'); res.innerHTML = '';
    if (!q) return render();
    res.innerHTML = '<div>Buscando…</div>';
    for (let n = 1; n <= cur.pdf.numPages; n++) {
      const pt = await pageText(cur, n); let from = 0, i;
      while ((i = pt.flat.indexOf(q, from)) >= 0) {
        const parts = {}; for (let k = i; k < i + q.length; k++) { const [ii, ch] = pt.map[k]; (parts[ii] = parts[ii] || [ch, ch + 1]); parts[ii][0] = Math.min(parts[ii][0], ch); parts[ii][1] = Math.max(parts[ii][1], ch + 1); }
        const first = pt.map[i][0]; const ctxs = pt.items.slice(Math.max(0, first - 1), first + 3).map(t => t.str).join(' ');
        matches.push({ doc: cur, page: n, parts: Object.keys(parts).map(ii => [+ii, parts[ii][0], parts[ii][1]]), snip: ctxs.slice(0, 90) }); from = i + q.length;
      }
    }
    res.innerHTML = matches.length ? matches.map((m, k) => `<div data-k="${k}"><b>p.${m.page}</b> ${m.snip.replace(/</g, '&lt;')}</div>`).join('') : '<div>Sin resultados</div>';
    res.querySelectorAll('[data-k]').forEach(d => d.onclick = () => go(+d.dataset.k));
    if (matches.length) go(0);
  }
  function go(k) {
    if (!matches.length) return; mi = (k + matches.length) % matches.length; page = matches[mi].page;
    $('pvres').querySelectorAll('[data-k]').forEach(d => d.classList.toggle('on', +d.dataset.k === mi));
    const el = $('pvres').querySelector('[data-k="' + mi + '"]'); if (el) el.scrollIntoView({ block: 'nearest' });
    render();
  }
  async function open() {
    root.style.display = 'flex'; $('pvpn').textContent = 'Cargando…';
    try { await init(); } catch (e) { $('pvpn').textContent = 'Error: ' + e.message; return; }
    if (!cur) { cur = docs[0]; }
    render();
  }
  btn.onclick = open; $('pvx').onclick = () => { root.style.display = 'none'; };
  $('pvsel').onchange = () => { cur = docs[+$('pvsel').value]; page = 1; matches = []; mi = -1; $('pvres').innerHTML = ''; if ($('pvq').value) search(); else render(); };
  $('pvprev').onclick = () => { if (page > 1) { page--; render(); } };
  $('pvnext').onclick = () => { if (cur && page < cur.pdf.numPages) { page++; render(); } };
  $('pvzi').onclick = () => { scale = Math.min(4, scale * 1.25); render(); }; $('pvzo').onclick = () => { scale = Math.max(0.5, scale / 1.25); render(); };
  $('pvgo').onclick = search; $('pvq').onkeydown = e => { if (e.key === 'Enter') search(); };
  $('pvmp').onclick = () => go(mi - 1); $('pvmn').onclick = () => go(mi + 1);
  window.KEVPDF = { open };
})();
