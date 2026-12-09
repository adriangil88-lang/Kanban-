// Kanban EV — conexión directa entre navegadores (WebRTC DataChannel). Sin servidor de partida:
// los dos jugadores intercambian a mano un código (oferta / respuesta). Se usa un servidor STUN público
// solo para descubrir la dirección; los datos de la partida no pasan por él.
(function () {
  'use strict';
  const CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] };
  let pc = null, ch = null, role = null, cid = 0; const buf = {}; const H = { open: null, msg: null, close: null };
  const enc = d => btoa(unescape(encodeURIComponent(JSON.stringify(d))));
  const dec = s => JSON.parse(decodeURIComponent(escape(atob(s.trim()))));
  function waitIce(p) { return new Promise(res => { if (p.iceGatheringState === 'complete') return res(); const t = setTimeout(res, 6000); p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); res(); } }); }); }
  function wire(c) {
    ch = c; c.onopen = () => H.open && H.open(); c.onclose = () => H.close && H.close(); c.onerror = () => H.close && H.close();
    c.onmessage = e => { try { const m = JSON.parse(e.data);
      if (m && m.__c) { const b = (buf[m.id] = buf[m.id] || []); b[m.i] = m.d; if (b.filter(x => x != null).length === m.n) { delete buf[m.id]; H.msg && H.msg(JSON.parse(b.join(''))); } }
      else H.msg && H.msg(m); } catch (err) { } };
  }
  async function host() {
    close(); role = 'host'; pc = new RTCPeerConnection(CFG); wire(pc.createDataChannel('kev', { ordered: true }));
    pc.onconnectionstatechange = () => { if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) H.close && H.close(); };
    await pc.setLocalDescription(await pc.createOffer()); await waitIce(pc);
    return enc({ t: 'offer', sdp: pc.localDescription.sdp });
  }
  async function accept(code) { const d = dec(code); if (d.t !== 'answer') throw new Error('Ese código no es una respuesta'); await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }); }
  async function join(code) {
    const d = dec(code); if (d.t !== 'offer') throw new Error('Ese código no es una oferta'); close(); role = 'guest'; pc = new RTCPeerConnection(CFG);
    pc.ondatachannel = e => wire(e.channel);
    pc.onconnectionstatechange = () => { if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) H.close && H.close(); };
    await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await waitIce(pc);
    return enc({ t: 'answer', sdp: pc.localDescription.sdp });
  }
  function send(o) {
    if (!(ch && ch.readyState === 'open')) return false; const s = JSON.stringify(o);
    if (s.length <= 12000) { ch.send(s); return true; }
    const n = Math.ceil(s.length / 12000), id = ++cid; for (let i = 0; i < n; i++) ch.send(JSON.stringify({ __c: 1, id, i, n, d: s.slice(i * 12000, (i + 1) * 12000) })); return true;
  }
  function close() { try { ch && ch.close(); } catch (e) { } try { pc && pc.close(); } catch (e) { } pc = ch = null; role = null; }
  window.KEVNET = { host, accept, join, send, close, on(k, f) { H[k] = f; }, get role() { return role; }, get open() { return !!ch && ch.readyState === 'open'; } };
})();
